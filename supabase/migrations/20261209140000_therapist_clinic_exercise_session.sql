-- Latihan yang dilakukan di klinik saat sesi (dari dashboard terapis).
-- Dipisah dari patient_exercise_logs (kepatuhan home program di portal) supaya angka kepatuhan tidak tercampur.

create table if not exists public.clinic_exercise_sessions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  therapist_id uuid references auth.users(id) on delete set null,
  exercise_id text not null references public.plan_exercises(id),
  done_on date not null default current_date,
  dose text,
  duration_seconds integer check (duration_seconds is null or (duration_seconds >= 0 and duration_seconds <= 14400)),
  pain_nrs smallint check (pain_nrs is null or (pain_nrs >= 0 and pain_nrs <= 10)),
  pain_note text check (pain_note is null or char_length(pain_note) <= 500),
  movement_quality text check (movement_quality is null or movement_quality in ('good', 'needs_correction')),
  created_at timestamptz not null default now()
);
create index if not exists clinic_exercise_sessions_patient_idx on public.clinic_exercise_sessions (patient_id, done_on desc);
create index if not exists clinic_exercise_sessions_clinic_idx on public.clinic_exercise_sessions (clinic_id);

alter table public.clinic_exercise_sessions enable row level security;
drop policy if exists clinic_ex_sessions_staff_read on public.clinic_exercise_sessions;
create policy clinic_ex_sessions_staff_read on public.clinic_exercise_sessions for select
  using (get_my_role() = 'super_admin'
    or (get_my_role() in ('owner','admin','clinic_admin','therapist') and clinic_id = get_my_clinic_id()));
-- Tulis hanya lewat fungsi definer di bawah.

-- Pemeriksaan wewenang staf atas pasien; mengembalikan clinic_id pasien.
create or replace function public.therapist_patient_clinic(p_patient_id uuid)
returns uuid language plpgsql stable security definer set search_path to 'public' as $$
declare v_role text := get_my_role(); v_clinic uuid;
begin
  if v_role is null or v_role not in ('super_admin','owner','admin','clinic_admin','therapist') then
    raise exception 'Tidak berwenang' using errcode = '42501';
  end if;
  select clinic_id into v_clinic from public.patients where id = p_patient_id;
  if not found or (v_role <> 'super_admin' and v_clinic is distinct from get_my_clinic_id()) then
    raise exception 'Pasien tidak ditemukan' using errcode = 'P0002';
  end if;
  return v_clinic;
end
$$;
revoke all on function public.therapist_patient_clinic(uuid) from public, anon;
grant execute on function public.therapist_patient_clinic(uuid) to authenticated;

-- Program latihan pasien (dari SOAP terbaru) untuk dipakai terapis; bentuknya sama dengan portal_get_program.
create or replace function public.therapist_get_exercise_program(p_patient_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_clinic uuid; v_timer jsonb;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  select mr.plan_data->'exTimer' into v_timer from public.medical_records mr
    where mr.patient_id = p_patient_id and jsonb_typeof(mr.plan_data->'exercises') = 'object'
      and mr.plan_data->'exercises' <> '{}'::jsonb
    order by mr.created_at desc limit 1;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.soap_dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'exercise_type', e.exercise_type,
      'timer', case when jsonb_typeof(v_timer) = 'object' and jsonb_typeof(v_timer->e.id) = 'object' then v_timer->e.id else null end,
      'has_video', exists (select 1 from public.exercise_video_assets v where v.exercise_id = e.id)
                   or exists (select 1 from public.clinic_exercise_videos cv where cv.exercise_id = e.id and cv.clinic_id = v_clinic),
      'has_illustration', exists (select 1 from public.exercise_illustrations i where i.exercise_id = e.id),
      'done_today', exists (select 1 from public.clinic_exercise_sessions l
                            where l.patient_id = p_patient_id and l.exercise_id = e.id and l.done_on = current_date))
      order by e.id)
    from public.portal_program_items(p_patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id), '[]'::jsonb);
end
$$;
revoke all on function public.therapist_get_exercise_program(uuid) from public, anon;
grant execute on function public.therapist_get_exercise_program(uuid) to authenticated;

-- Ubah dosis latihan di SOAP terbaru yang berisi latihan (ikut terlihat di portal pasien).
-- Pengaturan timer manual latihan itu dihapus agar timer mengikuti dosis baru.
create or replace function public.therapist_set_exercise_dose(p_patient_id uuid, p_exercise_id text, p_dose text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_rec uuid; v_dose text := nullif(left(btrim(coalesce(p_dose, '')), 200), '');
begin
  perform public.therapist_patient_clinic(p_patient_id);
  select mr.id into v_rec from public.medical_records mr
    where mr.patient_id = p_patient_id and jsonb_typeof(mr.plan_data->'exercises') = 'object'
      and mr.plan_data->'exercises' <> '{}'::jsonb
    order by mr.created_at desc limit 1;
  if v_rec is null or not exists (select 1 from public.portal_program_items(p_patient_id) where exercise_id = p_exercise_id) then
    raise exception 'Latihan tidak ditemukan' using errcode = 'P0002';
  end if;
  update public.medical_records mr
     set plan_data = jsonb_set(
           jsonb_set(mr.plan_data, '{exDose}',
             case when v_dose is null then coalesce(mr.plan_data->'exDose', '{}'::jsonb) - p_exercise_id
                  else coalesce(mr.plan_data->'exDose', '{}'::jsonb) || jsonb_build_object(p_exercise_id, v_dose) end, true),
           '{exTimer}', coalesce(mr.plan_data->'exTimer', '{}'::jsonb) - p_exercise_id, true)
   where mr.id = v_rec;
end
$$;
revoke all on function public.therapist_set_exercise_dose(uuid, text, text) from public, anon;
grant execute on function public.therapist_set_exercise_dose(uuid, text, text) to authenticated;

-- Catat latihan yang selesai di klinik.
create or replace function public.therapist_log_clinic_exercise(
  p_patient_id uuid, p_exercise_id text, p_duration integer default null, p_dose text default null,
  p_pain integer default null, p_note text default null, p_quality text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_clinic uuid;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  if not exists (select 1 from public.portal_program_items(p_patient_id) where exercise_id = p_exercise_id) then
    raise exception 'Latihan tidak ditemukan' using errcode = 'P0002';
  end if;
  insert into public.clinic_exercise_sessions
    (clinic_id, patient_id, therapist_id, exercise_id, dose, duration_seconds, pain_nrs, pain_note, movement_quality)
  values (v_clinic, p_patient_id, auth.uid(), p_exercise_id,
    nullif(left(btrim(coalesce(p_dose, '')), 200), ''),
    case when p_duration is null then null else least(greatest(p_duration, 0), 7200) end,
    case when p_pain is null then null else least(greatest(p_pain, 0), 10)::smallint end,
    nullif(left(btrim(coalesce(p_note, '')), 500), ''),
    case when p_quality in ('good', 'needs_correction') then p_quality else null end);
end
$$;
revoke all on function public.therapist_log_clinic_exercise(uuid, text, integer, text, integer, text, text) from public, anon;
grant execute on function public.therapist_log_clinic_exercise(uuid, text, integer, text, integer, text, text) to authenticated;

-- Lokasi video / ilustrasi untuk terapis (dipakai Edge Function portal-exercise-video mode staf, atas nama pengguna).
create or replace function public.therapist_video_path(p_patient_id uuid, p_exercise_id text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v_clinic uuid; v_path text;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  if exists (select 1 from public.portal_program_items(p_patient_id) where exercise_id = p_exercise_id) then
    select coalesce(
      (select c.storage_path from public.clinic_exercise_videos c where c.clinic_id = v_clinic and c.exercise_id = p_exercise_id),
      (select v.storage_path from public.exercise_video_assets v where v.exercise_id = p_exercise_id)) into v_path;
  end if;
  if v_path is null then raise exception 'Video tidak tersedia' using errcode = 'P0002'; end if;
  return v_path;
end
$$;
revoke all on function public.therapist_video_path(uuid, text) from public, anon;
grant execute on function public.therapist_video_path(uuid, text) to authenticated;

create or replace function public.therapist_illustration_path(p_patient_id uuid, p_exercise_id text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v_path text;
begin
  perform public.therapist_patient_clinic(p_patient_id);
  select i.storage_path into v_path from public.exercise_illustrations i
    where i.exercise_id = p_exercise_id
      and exists (select 1 from public.portal_program_items(p_patient_id) where exercise_id = p_exercise_id);
  if v_path is null then raise exception 'Ilustrasi tidak tersedia' using errcode = 'P0002'; end if;
  return v_path;
end
$$;
revoke all on function public.therapist_illustration_path(uuid, text) from public, anon;
grant execute on function public.therapist_illustration_path(uuid, text) to authenticated;
