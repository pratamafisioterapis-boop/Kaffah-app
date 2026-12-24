-- Home program: terapis memberi / mengubah latihan di rumah tanpa harus ada sesi atau SOAP hari itu.
-- Isinya sama bentuknya dengan plan_data SOAP: exercises, exDose, exTimer, exType, ditambah
--   exFreq[kode] = { "week": 1..7 kali seminggu, "days": [1..7] (opsional, 1 = Senin), "day": 1..6 kali sehari }.
-- Setiap simpan = baris baru (riwayat). Baris dengan exercises kosong = program dihentikan.
-- Program yang berlaku untuk pasien = yang terakhir diatur terapis: home program atau SOAP (patient_exercise_plan).

create table if not exists public.patient_home_programs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  plan_data jsonb not null default '{}'::jsonb,
  end_date date,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists patient_home_programs_patient_idx on public.patient_home_programs (patient_id, created_at desc);
create index if not exists patient_home_programs_clinic_idx on public.patient_home_programs (clinic_id);
alter table public.patient_home_programs enable row level security;
revoke all on public.patient_home_programs from anon, authenticated;
grant select on public.patient_home_programs to authenticated;
drop policy if exists home_programs_staff_read on public.patient_home_programs;
create policy home_programs_staff_read on public.patient_home_programs for select to authenticated using (
  (select get_my_role()) = 'super_admin'
  or ((select get_my_role()) in ('owner', 'admin', 'clinic_admin', 'therapist') and clinic_id = (select get_my_clinic_id()))
);

-- Kapan latihan di SOAP benar-benar diubah. created_at tidak bisa dipakai (diisi jam 12.00 tanggal kunjungan),
-- updated_at juga tidak (berubah saat memperbaiki salah ketik).
alter table public.medical_records add column if not exists exercises_at timestamptz;

create or replace function public.trg_medical_record_exercises_at()
 returns trigger language plpgsql set search_path to 'public'
as $function$
declare k text; v_changed boolean := tg_op = 'INSERT';
begin
  if not v_changed then
    foreach k in array array['exercises', 'exDose', 'exTimer', 'exType', 'exFreq'] loop
      v_changed := v_changed or coalesce(new.plan_data->k, '{}'::jsonb) is distinct from coalesce(old.plan_data->k, '{}'::jsonb);
    end loop;
  end if;
  if v_changed and jsonb_typeof(new.plan_data->'exercises') = 'object' and new.plan_data->'exercises' <> '{}'::jsonb then
    new.exercises_at := now();
  end if;
  return new;
end
$function$;
drop trigger if exists trg_medical_record_exercises_at on public.medical_records;
create trigger trg_medical_record_exercises_at before insert or update of plan_data on public.medical_records
  for each row execute function public.trg_medical_record_exercises_at();

-- Sumber program yang berlaku. SOAP mengalahkan home program hanya bila latihannya diatur sesudah home program
-- DAN kunjungannya bukan kunjungan lama (SOAP yang telat diisi tidak menimpa home program).
create or replace function public.patient_exercise_plan(p_patient_id uuid)
 returns table(source text, source_id uuid, plan_data jsonb, prescribed_at timestamptz, end_date date, note text)
 language sql stable security definer set search_path to 'public'
as $function$
  with soap as (
    select mr.id, mr.plan_data, mr.created_at, coalesce(mr.exercises_at, mr.created_at) as set_at
    from public.medical_records mr
    where mr.patient_id = p_patient_id
      and jsonb_typeof(mr.plan_data->'exercises') = 'object' and mr.plan_data->'exercises' <> '{}'::jsonb
    order by mr.created_at desc limit 1
  ), home as (
    select h.id, h.plan_data, h.created_at, h.end_date, h.note
    from public.patient_home_programs h
    where h.patient_id = p_patient_id
    order by h.created_at desc limit 1
  ), pick as (
    select exists (select 1 from soap) and not exists (
      select 1 from home h where not exists (
        select 1 from soap s where s.set_at > h.created_at and s.created_at::date >= h.created_at::date)) as use_soap
  )
  select 'soap', s.id, s.plan_data, s.created_at, null::date, null::text from soap s, pick where pick.use_soap
  union all
  select 'home', h.id, h.plan_data, h.created_at, h.end_date, h.note from home h, pick where not pick.use_soap
$function$;

create or replace function public.patient_exercise_items(p_patient_id uuid)
 returns table(exercise_id text, dose text, freq jsonb, timer jsonb, ex_type text, note text, end_date date)
 language sql stable security definer set search_path to 'public'
as $function$
  select e.key,
    nullif(btrim(x.plan_data->'exDose'->>e.key), ''),
    case when jsonb_typeof(x.plan_data->'exFreq'->e.key) = 'object' then x.plan_data->'exFreq'->e.key end,
    case when jsonb_typeof(x.plan_data->'exTimer'->e.key) = 'object' then x.plan_data->'exTimer'->e.key end,
    case when x.plan_data->'exType'->>e.key in ('isotonic', 'isometric') then x.plan_data->'exType'->>e.key end,
    x.note, x.end_date
  from public.patient_exercise_plan(p_patient_id) x,
       jsonb_each(case when jsonb_typeof(x.plan_data->'exercises') = 'object' then x.plan_data->'exercises' else '{}'::jsonb end) e
  where e.value = 'true'::jsonb and (x.end_date is null or x.end_date >= current_date)
$function$;

create or replace function public.portal_program_items(p_patient_id uuid)
 returns table(exercise_id text, soap_dose text)
 language sql stable security definer set search_path to 'public'
as $function$
  select i.exercise_id, i.dose from public.patient_exercise_items(p_patient_id) i
$function$;

-- Apakah latihan dijadwalkan hari ini. Hari tertentu: ikut harinya. "n kali seminggu" tanpa hari: sampai n hari
-- terpenuhi minggu ini (Senin-Minggu). Tanpa jadwal: setiap hari.
create or replace function public.patient_exercise_due(p_patient_id uuid, p_exercise_id text, p_freq jsonb)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select case
    when jsonb_typeof(p_freq->'days') = 'array' and p_freq->'days' <> '[]'::jsonb
      then p_freq->'days' @> to_jsonb(extract(isodow from current_date)::int)
    when p_freq->>'week' ~ '^[1-6]$'
      then (select count(*) from public.patient_exercise_logs l
            where l.patient_id = p_patient_id and l.exercise_id = p_exercise_id and l.is_done
              and l.done_on >= date_trunc('week', current_date)::date and l.done_on < current_date) < (p_freq->>'week')::int
    else true end
$function$;

-- Latihan yang dihitung untuk hari ini: dijadwalkan, atau tetap dikerjakan pasien.
create or replace function public.portal_program_today(p_patient_id uuid)
 returns table(exercise_id text)
 language sql stable security definer set search_path to 'public'
as $function$
  select i.exercise_id from public.patient_exercise_items(p_patient_id) i
  where public.patient_exercise_due(p_patient_id, i.exercise_id, i.freq)
     or exists (select 1 from public.patient_exercise_logs l
                where l.patient_id = p_patient_id and l.exercise_id = i.exercise_id and l.done_on = current_date and l.is_done)
$function$;

revoke all on function public.patient_exercise_plan(uuid) from public, anon, authenticated;
revoke all on function public.patient_exercise_items(uuid) from public, anon, authenticated;
revoke all on function public.portal_program_items(uuid) from public, anon, authenticated;
revoke all on function public.patient_exercise_due(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.portal_program_today(uuid) from public, anon, authenticated;
grant execute on function public.patient_exercise_plan(uuid) to service_role;
grant execute on function public.patient_exercise_items(uuid) to service_role;
grant execute on function public.portal_program_items(uuid) to service_role;
grant execute on function public.patient_exercise_due(uuid, text, jsonb) to service_role;
grant execute on function public.portal_program_today(uuid) to service_role;

create or replace function public.portal_get_program(p_session text)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'extensions'
as $function$
declare s record;
begin
  select * into s from public.portal_resolve_session(p_session);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'exercise_type', coalesce(p.ex_type, e.exercise_type),
      'timer', p.timer,
      'freq', p.freq,
      'due_today', public.patient_exercise_due(s.patient_id, e.id, p.freq),
      'program_note', p.note, 'program_until', p.end_date,
      'has_video', exists (select 1 from public.exercise_video_assets v where v.exercise_id = e.id)
                   or exists (select 1 from public.clinic_exercise_videos cv where cv.exercise_id = e.id and cv.clinic_id = s.clinic_id),
      'has_illustration', exists (select 1 from public.exercise_illustrations i where i.exercise_id = e.id),
      'done_today', exists (select 1 from public.patient_exercise_logs l
                            where l.patient_id = s.patient_id and l.exercise_id = e.id and l.done_on = current_date and l.is_done))
      order by e.id)
    from public.patient_exercise_items(s.patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id), '[]'::jsonb);
end
$function$;

create or replace function public.therapist_get_exercise_program(p_patient_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_clinic uuid;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'exercise_type', coalesce(p.ex_type, e.exercise_type),
      'timer', p.timer,
      'freq', p.freq,
      'has_video', exists (select 1 from public.exercise_video_assets v where v.exercise_id = e.id)
                   or exists (select 1 from public.clinic_exercise_videos cv where cv.exercise_id = e.id and cv.clinic_id = v_clinic),
      'has_illustration', exists (select 1 from public.exercise_illustrations i where i.exercise_id = e.id),
      'done_today', exists (select 1 from public.clinic_exercise_sessions l
                            where l.patient_id = p_patient_id and l.exercise_id = e.id and l.done_on = current_date))
      order by e.id)
    from public.patient_exercise_items(p_patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id), '[]'::jsonb);
end
$function$;

-- Dosis dari dialog "Latihan" mengubah sumber yang sedang berlaku (SOAP atau home program).
create or replace function public.therapist_set_exercise_dose(p_patient_id uuid, p_exercise_id text, p_dose text)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare x record; v_plan jsonb; v_dose text := nullif(left(btrim(coalesce(p_dose, '')), 200), '');
begin
  perform public.therapist_patient_clinic(p_patient_id);
  select * into x from public.patient_exercise_plan(p_patient_id);
  if x.source_id is null or not exists (select 1 from public.portal_program_items(p_patient_id) i where i.exercise_id = p_exercise_id) then
    raise exception 'Latihan tidak ditemukan' using errcode = 'P0002';
  end if;
  v_plan := jsonb_set(
    jsonb_set(x.plan_data, '{exDose}',
      case when v_dose is null then coalesce(x.plan_data->'exDose', '{}'::jsonb) - p_exercise_id
           else coalesce(x.plan_data->'exDose', '{}'::jsonb) || jsonb_build_object(p_exercise_id, v_dose) end, true),
    '{exTimer}', coalesce(x.plan_data->'exTimer', '{}'::jsonb) - p_exercise_id, true);
  if x.source = 'home' then
    update public.patient_home_programs set plan_data = v_plan where id = x.source_id;
  else
    update public.medical_records set plan_data = v_plan where id = x.source_id;
  end if;
end
$function$;

-- Program yang sedang berlaku, untuk halaman Home Program dan SOAP berikutnya. null = belum pernah ada.
create or replace function public.therapist_get_home_program(p_patient_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare v jsonb;
begin
  perform public.therapist_patient_clinic(p_patient_id);
  select jsonb_build_object('source', x.source, 'plan_data', x.plan_data, 'prescribed_at', x.prescribed_at,
      'end_date', x.end_date, 'note', x.note, 'expired', coalesce(x.end_date < current_date, false),
      'by', (select t.name from public.patient_home_programs h join public.physiotherapists t on t.user_id = h.created_by
             where x.source = 'home' and h.id = x.source_id limit 1))
    into v from public.patient_exercise_plan(p_patient_id) x;
  return v;
end
$function$;

create or replace function public.therapist_save_home_program(p_patient_id uuid, p_plan jsonb, p_end_date date default null, p_note text default null)
 returns uuid language plpgsql security definer set search_path to 'public'
as $function$
declare v_clinic uuid; v_id uuid; v_plan jsonb := '{}'::jsonb; k text; v_ex jsonb;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  if v_clinic is null then raise exception 'Klinik pasien tidak dikenali' using errcode = 'P0002'; end if;
  if octet_length(coalesce(p_plan, '{}'::jsonb)::text) > 60000 then raise exception 'Program terlalu besar' using errcode = '22023'; end if;
  if p_end_date < current_date then raise exception 'Tanggal selesai sudah lewat' using errcode = '22023'; end if;
  -- Hanya latihan yang ada di perpustakaan umum atau milik klinik ini.
  select coalesce(jsonb_object_agg(e.id, true), '{}'::jsonb) into v_ex
    from public.plan_exercises e
    where jsonb_typeof(p_plan->'exercises') = 'object' and p_plan->'exercises'->e.id = 'true'::jsonb
      and (e.clinic_id is null or e.clinic_id = v_clinic);
  v_plan := jsonb_build_object('exercises', v_ex);
  foreach k in array array['exDose', 'exTimer', 'exType', 'exFreq'] loop
    if jsonb_typeof(p_plan->k) = 'object' then
      v_plan := v_plan || jsonb_build_object(k, coalesce(
        (select jsonb_object_agg(j.key, j.value) from jsonb_each(p_plan->k) j where v_ex ? j.key), '{}'::jsonb));
    end if;
  end loop;
  insert into public.patient_home_programs (clinic_id, patient_id, plan_data, end_date, note, created_by)
    values (v_clinic, p_patient_id, v_plan, p_end_date, nullif(left(btrim(coalesce(p_note, '')), 500), ''), auth.uid())
    returning id into v_id;
  return v_id;
end
$function$;

-- Pasien yang pernah ditangani terapis (kunjungan terbaru dulu) + program yang berlaku.
create or replace function public.therapist_home_program_patients(p_therapist_id uuid, p_search text default null)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_role text := get_my_role(); v_q text := lower(btrim(coalesce(p_search, ''))); v jsonb;
begin
  if v_role is null or v_role not in ('super_admin', 'owner', 'admin', 'clinic_admin', 'therapist') then
    raise exception 'Tidak berwenang' using errcode = '42501';
  end if;
  if not exists (select 1 from public.physiotherapists t where t.id = p_therapist_id
                 and (v_role = 'super_admin' or t.clinic_id = get_my_clinic_id())) then
    raise exception 'Terapis tidak ditemukan' using errcode = 'P0002';
  end if;
  with seen as (
    select coalesce(d.actual_patient_id, d.patient_id) as pid, max(d.recap_date) as last_visit
    from public.daily_recaps d
    where d.therapist_id = p_therapist_id and d.recap_date <= current_date
    group by 1
  ), top as (
    select p.id, p.full_name, p.medical_record_number, s.last_visit
    from seen s join public.patients p on p.id = s.pid
    where v_q = '' or position(v_q in lower(p.full_name)) > 0
       or position(v_q in lower(coalesce(p.medical_record_number, ''))) > 0
    order by s.last_visit desc, p.full_name limit 60
  )
  select jsonb_agg(jsonb_build_object('id', t.id, 'full_name', t.full_name, 'medical_record_number', t.medical_record_number,
      'last_visit', t.last_visit, 'source', x.source, 'prescribed_at', x.prescribed_at, 'end_date', x.end_date,
      'expired', coalesce(x.end_date < current_date, false),
      'exercise_count', (select count(*) from jsonb_each(case when jsonb_typeof(x.plan_data->'exercises') = 'object'
                          then x.plan_data->'exercises' else '{}'::jsonb end) j where j.value = 'true'::jsonb),
      'last_done', (select max(l.done_on) from public.patient_exercise_logs l where l.patient_id = t.id and l.is_done))
      order by t.last_visit desc, t.full_name) into v
    from top t left join lateral public.patient_exercise_plan(t.id) x on true;
  return coalesce(v, '[]'::jsonb);
end
$function$;

revoke all on function public.therapist_get_home_program(uuid) from public, anon;
revoke all on function public.therapist_save_home_program(uuid, jsonb, date, text) from public, anon;
revoke all on function public.therapist_home_program_patients(uuid, text) from public, anon;
grant execute on function public.therapist_get_home_program(uuid) to authenticated, service_role;
grant execute on function public.therapist_save_home_program(uuid, jsonb, date, text) to authenticated, service_role;
grant execute on function public.therapist_home_program_patients(uuid, text) to authenticated, service_role;

-- Beranda portal menghitung latihan hari ini saja. Isi fungsi lainnya dibiarkan persis seperti yang aktif.
do $do$
declare v_def text := pg_get_functiondef('public.portal_get_home(text)'::regprocedure);
begin
  if position('public.portal_program_today(' in v_def) > 0 then return; end if;
  if position('public.portal_program_items(s.patient_id) p' in v_def) = 0 then
    raise exception 'portal_get_home berubah: bagian hitungan latihan tidak ditemukan';
  end if;
  execute replace(v_def, 'public.portal_program_items(s.patient_id) p', 'public.portal_program_today(s.patient_id) p');
end
$do$;
