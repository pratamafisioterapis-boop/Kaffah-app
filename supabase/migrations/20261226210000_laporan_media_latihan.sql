-- Terapis melaporkan video atau gambar latihan yang tidak cocok; pengelola perpustakaan latihan (owner Kaffah) menerimanya.
create table if not exists public.laporan_media_latihan (
  id uuid primary key default gen_random_uuid(),
  exercise_id text not null references public.plan_exercises(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  media text not null check (media in ('video', 'gambar')),
  alasan text not null check (alasan in ('gerakan', 'cara', 'rusak')),
  pelapor uuid,
  nama_pelapor text,
  created_at timestamptz not null default now(),
  selesai_at timestamptz
);
create unique index if not exists laporan_media_latihan_terbuka
  on public.laporan_media_latihan (exercise_id, clinic_id, media) where selesai_at is null;
create index if not exists laporan_media_latihan_klinik on public.laporan_media_latihan (clinic_id);

alter table public.laporan_media_latihan enable row level security;
revoke all on public.laporan_media_latihan from anon, authenticated;
grant select on public.laporan_media_latihan to authenticated;
drop policy if exists laporan_media_latihan_read on public.laporan_media_latihan;
create policy laporan_media_latihan_read on public.laporan_media_latihan for select to authenticated using (
  (select public.get_my_role()) = 'super_admin'
  or ((select public.get_my_role()) = 'owner' and (select public.get_my_clinic_id()) = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid)
);

-- Menjawab true bila laporan baru, false bila klinik ini sudah melaporkannya dan belum dibereskan.
create or replace function public.laporkan_media_latihan(p_exercise_id text, p_media text, p_alasan text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_clinic uuid := public.get_my_clinic_id();
  v_nama text;
  v_latihan text;
  v_id uuid;
  o record;
begin
  if v_uid is null or v_clinic is null
     or coalesce(public.get_my_role(), '') not in ('therapist', 'physiotherapist', 'owner', 'admin', 'clinic_admin') then
    raise exception 'Hanya staf klinik yang dapat melaporkan latihan' using errcode = '42501';
  end if;
  select name into v_latihan from plan_exercises where id = p_exercise_id and clinic_id is null;
  if v_latihan is null then
    raise exception 'Latihan tidak ditemukan' using errcode = 'P0002';
  end if;
  select name into v_nama from physiotherapists where user_id = v_uid and clinic_id = v_clinic limit 1;

  insert into laporan_media_latihan (exercise_id, clinic_id, media, alasan, pelapor, nama_pelapor)
  values (p_exercise_id, v_clinic, p_media, p_alasan, v_uid, v_nama)
  on conflict (exercise_id, clinic_id, media) where selesai_at is null do nothing
  returning id into v_id;
  if v_id is null then return false; end if;

  for o in select u.id from users u where u.role = 'owner' and u.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' loop
    perform net.http_post(
      url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-push-notification',
      headers := public.internal_fn_headers(),
      body := jsonb_build_object(
        'user_id', o.id,
        'title', initcap(p_media) || ' latihan tidak cocok',
        'body', p_exercise_id || ' - ' || v_latihan || ', dilaporkan ' || coalesce(v_nama, 'staf klinik') || '.',
        'url', '/owner/review-latihan'
      )
    );
  end loop;
  return true;
end $$;

create or replace function public.selesaikan_laporan_media_latihan(p_exercise_id text, p_media text)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  if auth.uid() is null or not (
    coalesce(public.get_my_role(), '') = 'super_admin'
    or (coalesce(public.get_my_role(), '') = 'owner' and public.get_my_clinic_id() = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid)
  ) then
    raise exception 'Tidak diizinkan' using errcode = '42501';
  end if;
  update laporan_media_latihan set selesai_at = now()
   where exercise_id = p_exercise_id and media = p_media and selesai_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.laporkan_media_latihan(text, text, text) from public, anon;
revoke all on function public.selesaikan_laporan_media_latihan(text, text) from public, anon;
grant execute on function public.laporkan_media_latihan(text, text, text) to authenticated;
grant execute on function public.selesaikan_laporan_media_latihan(text, text) to authenticated;
