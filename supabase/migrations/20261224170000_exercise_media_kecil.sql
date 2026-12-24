-- Versi ringan media latihan untuk portal pasien. Berkas asli (video kamera rata-rata 23 MB, foto sampai 2 MB) tetap
-- disimpan; pasien menerima small_path bila sudah dibuat, selain itu berkas aslinya.
-- Pembuatnya: tools/kecilkan-media-latihan.mjs lewat Edge Function exercise-media-kecil.
alter table public.exercise_video_assets add column if not exists small_path text;
alter table public.exercise_illustrations add column if not exists small_path text;
alter table public.exercise_illustration_steps add column if not exists small_path text;

-- Berkas asli diganti (nama berkas bisa tetap sama): versi ringan lama tidak boleh dipakai lagi.
create or replace function public.exercise_media_reset_small()
returns trigger language plpgsql set search_path to 'public'
as $function$
begin
  if new.small_path is not distinct from old.small_path
     and (new.storage_path is distinct from old.storage_path or new.size_bytes is distinct from old.size_bytes) then
    new.small_path := null;
  end if;
  return new;
end
$function$;

drop trigger if exists exercise_media_reset_small on public.exercise_video_assets;
create trigger exercise_media_reset_small before update on public.exercise_video_assets
  for each row execute function public.exercise_media_reset_small();
drop trigger if exists exercise_media_reset_small on public.exercise_illustrations;
create trigger exercise_media_reset_small before update on public.exercise_illustrations
  for each row execute function public.exercise_media_reset_small();
drop trigger if exists exercise_media_reset_small on public.exercise_illustration_steps;
create trigger exercise_media_reset_small before update on public.exercise_illustration_steps
  for each row execute function public.exercise_media_reset_small();

-- Jalur semua media latihan dalam satu panggilan, hanya untuk latihan yang ada di program pasien.
-- Aturannya sama dengan portal_video_path / portal_illustration_path: video klinik didahulukan dari video bawaan.
create or replace function public.exercise_media_paths(p_patient_id uuid, p_clinic_id uuid, p_exercise_ids text[])
returns table (exercise_id text, video_path text, original_path text, image_path text, steps jsonb)
language sql stable security definer set search_path to 'public'
as $function$
  select p.exercise_id,
    coalesce(c.storage_path, v.small_path, v.storage_path),
    coalesce(c.storage_path, v.storage_path),
    coalesce(i.small_path, i.storage_path),
    case when i.exercise_id is null then '[]'::jsonb else coalesce(
      (select jsonb_agg(jsonb_build_object('step_number', s.step_number, 'path', coalesce(s.small_path, s.storage_path)) order by s.step_number)
       from public.exercise_illustration_steps s where s.exercise_id = p.exercise_id), '[]'::jsonb) end
  from (select distinct x.exercise_id from public.portal_program_items(p_patient_id) x where x.exercise_id = any (p_exercise_ids)) p
  left join public.clinic_exercise_videos c on c.clinic_id = p_clinic_id and c.exercise_id = p.exercise_id
  left join public.exercise_video_assets v on v.exercise_id = p.exercise_id
  left join public.exercise_illustrations i on i.exercise_id = p.exercise_id
  where coalesce(c.storage_path, v.storage_path, i.storage_path) is not null
$function$;

create or replace function public.portal_media_paths(p_session text, p_exercise_ids text[])
returns table (exercise_id text, video_path text, original_path text, image_path text, steps jsonb)
language plpgsql stable security definer set search_path to 'public', 'extensions'
as $function$
declare s record;
begin
  select * into s from public.portal_resolve_session(p_session);
  return query select * from public.exercise_media_paths(s.patient_id, s.clinic_id, p_exercise_ids);
end
$function$;

create or replace function public.therapist_media_paths(p_patient_id uuid, p_exercise_ids text[])
returns table (exercise_id text, video_path text, original_path text, image_path text, steps jsonb)
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_clinic uuid;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  return query select * from public.exercise_media_paths(p_patient_id, v_clinic, p_exercise_ids);
end
$function$;

revoke all on function public.exercise_media_paths(uuid, uuid, text[]) from public, anon, authenticated;
revoke all on function public.portal_media_paths(text, text[]) from public, anon, authenticated;
revoke all on function public.therapist_media_paths(uuid, text[]) from public, anon;
grant execute on function public.exercise_media_paths(uuid, uuid, text[]) to service_role;
grant execute on function public.portal_media_paths(text, text[]) to service_role;
grant execute on function public.therapist_media_paths(uuid, text[]) to authenticated, service_role;
