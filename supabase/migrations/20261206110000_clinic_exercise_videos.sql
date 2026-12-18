-- Video latihan milik klinik: terapis/admin mengunggah video referensi sendiri per latihan; pasien klinik itu
-- memutarnya di portal Clinara. Video klinik didahulukan di atas video bawaan (exercise_video_assets).
-- Berkas disimpan di bucket privat exercise-videos dengan awalan clinic/<clinic_id>/ dan hanya bisa
-- diakses pengguna klinik itu (atau super admin); pasien memutar lewat Edge Function portal-exercise-video
-- (service role + tautan bertanda tangan), tanpa perubahan fungsi tersebut.

create table if not exists public.clinic_exercise_videos (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  exercise_id text not null,
  storage_path text not null,
  duration_seconds integer,
  size_bytes bigint,
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, exercise_id)
);
alter table public.clinic_exercise_videos enable row level security;

create policy clinic_exercise_videos_select on public.clinic_exercise_videos for select to authenticated
  using ((select get_my_role()) = 'super_admin'
      or (clinic_id = (select get_my_clinic_id())
          and (select get_my_role()) in ('owner','admin','clinic_admin','therapist','physiotherapist')));
create policy clinic_exercise_videos_write on public.clinic_exercise_videos for all to authenticated
  using (clinic_id = (select get_my_clinic_id())
         and (select get_my_role()) in ('owner','admin','clinic_admin','therapist','physiotherapist'))
  with check (clinic_id = (select get_my_clinic_id())
         and (select get_my_role()) in ('owner','admin','clinic_admin','therapist','physiotherapist'));

-- Berkas video klinik: baca/tulis hanya di folder klinik sendiri.
create policy exercise_videos_clinic_folder_write on storage.objects for all to authenticated
  using (bucket_id = 'exercise-videos' and name like 'clinic/%'
         and split_part(name, '/', 2) = (select get_my_clinic_id())::text
         and (select get_my_role()) in ('owner','admin','clinic_admin','therapist','physiotherapist'))
  with check (bucket_id = 'exercise-videos' and name like 'clinic/%'
         and split_part(name, '/', 2) = (select get_my_clinic_id())::text
         and (select get_my_role()) in ('owner','admin','clinic_admin','therapist','physiotherapist'));
-- Pembatas: kebijakan baca lama untuk bucket ini tidak boleh membuka folder klinik lain.
create policy exercise_videos_clinic_folder_isolation on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'exercise-videos' or name not like 'clinic/%'
         or (select get_my_role()) = 'super_admin'
         or split_part(name, '/', 2) = (select get_my_clinic_id())::text);

-- Portal: video klinik pasien didahulukan, lalu video bawaan.
create or replace function public.portal_video_path(p_session text, p_exercise_id text)
returns text language plpgsql stable security definer set search_path to 'public', 'extensions' as $$
declare s record; v_path text;
begin
  select * into s from public.portal_resolve_session(p_session);
  if exists (select 1 from public.portal_program_items(s.patient_id) where exercise_id = p_exercise_id) then
    select coalesce(
      (select c.storage_path from public.clinic_exercise_videos c where c.clinic_id = s.clinic_id and c.exercise_id = p_exercise_id),
      (select v.storage_path from public.exercise_video_assets v where v.exercise_id = p_exercise_id)
    ) into v_path;
  end if;
  if v_path is null then
    raise exception 'Video tidak tersedia' using errcode = 'P0002';
  end if;
  return v_path;
end
$$;

create or replace function public.portal_get_program(p_session text)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'extensions' as $$
declare s record;
begin
  select * into s from public.portal_resolve_session(p_session);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.soap_dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'has_video', exists (select 1 from public.exercise_video_assets v where v.exercise_id = e.id)
                   or exists (select 1 from public.clinic_exercise_videos cv where cv.exercise_id = e.id and cv.clinic_id = s.clinic_id),
      'has_illustration', exists (select 1 from public.exercise_illustrations i where i.exercise_id = e.id),
      'done_today', exists (select 1 from public.patient_exercise_logs l
                            where l.patient_id = s.patient_id and l.exercise_id = e.id and l.done_on = current_date and l.is_done))
      order by e.id)
    from public.portal_program_items(s.patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id), '[]'::jsonb);
end
$$;
