-- Hasil setelah terapi: satu baris per SOAP, terpisah dari SOAP supaya bisa diisi setelah invoice terbit tanpa revisi.
-- Nyeri wajib; tensi dan pemeriksaan lain opsional. temuan memakai bentuk baris yang sama dengan Objective
-- ("- Label : nilai (sebelumnya ...)"), dibaca lewat bacaTemuan (src/lib/temuanSoap.js).
create table if not exists public.soap_setelah_terapi (
  medical_record_id uuid primary key references public.medical_records(id) on delete cascade,
  clinic_id uuid not null,
  patient_id uuid not null,
  daily_recap_id uuid,
  nyeri smallint not null check (nyeri between 0 and 10),
  sistolik smallint check (sistolik between 30 and 300),
  diastolik smallint check (diastolik between 20 and 200),
  temuan text,
  diisi_oleh uuid,
  diisi_oleh_nama text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tensi_berpasangan check ((sistolik is null) = (diastolik is null) and (sistolik is null or sistolik > diastolik))
);
create index if not exists soap_setelah_terapi_recap_idx on public.soap_setelah_terapi (daily_recap_id);
create index if not exists soap_setelah_terapi_patient_idx on public.soap_setelah_terapi (patient_id);
alter table public.soap_setelah_terapi enable row level security;
revoke all on public.soap_setelah_terapi from anon, authenticated;
grant select on public.soap_setelah_terapi to authenticated;
drop policy if exists soap_setelah_terapi_baca on public.soap_setelah_terapi;
create policy soap_setelah_terapi_baca on public.soap_setelah_terapi for select to authenticated
  using ((select get_my_role()) = 'super_admin' or clinic_id = (select get_my_clinic_id()));

-- Tulis hanya lewat fungsi ini: pemilik SOAP, terapis sesinya, atau owner.
create or replace function public.simpan_setelah_terapi(p_record_id uuid, p_nyeri integer, p_sistolik integer default null, p_diastolik integer default null, p_temuan text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_role text := get_my_role();
  v_user uuid := auth.uid();
  m medical_records;
begin
  select * into m from medical_records where id = p_record_id and clinic_id = get_my_clinic_id();
  if not found then
    raise exception 'SOAP tidak ditemukan.';
  end if;
  if not (coalesce(v_role in ('owner', 'super_admin'), false)
    or (v_role = 'therapist' and (m.created_by = v_user or exists (
      select 1 from daily_recaps d join physiotherapists p on p.id = d.therapist_id where d.id = m.daily_recap_id and p.user_id = v_user)))) then
    raise exception 'Hanya terapis sesi ini atau owner yang dapat mengisi.';
  end if;
  if p_nyeri is null or p_nyeri not between 0 and 10 then
    raise exception 'Nyeri setelah terapi wajib diisi, 0 sampai 10.';
  end if;
  insert into soap_setelah_terapi (medical_record_id, clinic_id, patient_id, daily_recap_id, nyeri, sistolik, diastolik, temuan, diisi_oleh, diisi_oleh_nama)
  values (m.id, m.clinic_id, m.patient_id, m.daily_recap_id, p_nyeri, p_sistolik, p_diastolik, nullif(btrim(p_temuan), ''), v_user, (select full_name from users where id = v_user))
  on conflict (medical_record_id) do update set nyeri = excluded.nyeri, sistolik = excluded.sistolik, diastolik = excluded.diastolik, temuan = excluded.temuan,
    diisi_oleh = excluded.diisi_oleh, diisi_oleh_nama = excluded.diisi_oleh_nama, updated_at = now();
end
$function$;
revoke all on function public.simpan_setelah_terapi(uuid, integer, integer, integer, text) from public, anon;
grant execute on function public.simpan_setelah_terapi(uuid, integer, integer, integer, text) to authenticated, service_role;

-- Pengingat ke terapis: sekali saat sesi berakhir, sekali lagi pukul 20.00 untuk semua yang masih kosong.
-- Hanya klinik SOAP-first. Kartunya sendiri tetap tampil di beranda terapis sampai pukul 23.59.
create table if not exists public.soap_setelah_pengingat (
  recap_id uuid primary key references public.daily_recaps(id) on delete cascade,
  pertama_at timestamptz,
  kedua_at timestamptz
);
alter table public.soap_setelah_pengingat enable row level security;
revoke all on public.soap_setelah_pengingat from anon, authenticated;

create or replace function public.ingatkan_setelah_terapi()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r record;
  v_n integer := 0;
begin
  for r in
    select d.id, d.appointment_id, p.user_id, coalesce(nullif(btrim(d.full_name), ''), nullif(btrim(d.guest_name), ''), 'Pasien') as nama
    from daily_recaps d
    join soap_first_settings s on s.clinic_id = d.clinic_id and s.enabled and d.recap_date >= s.start_date
    join physiotherapists p on p.id = d.therapist_id
    left join appointments a on a.id = d.appointment_id
    left join soap_setelah_pengingat g on g.recap_id = d.id
    where d.recap_date = public.clinic_today(d.clinic_id) and d.soap_completed_at is not null
      and d.special_type is distinct from 'konsultasi' and (a.id is null or a.status in ('confirmed', 'rescheduled')) and g.pertama_at is null
      and now() >= coalesce(d.end_time, coalesce(a.appointment_date, d.start_time) + make_interval(mins => greatest(coalesce(a.duration_minutes, 0), 90)))
      and not exists (select 1 from soap_setelah_terapi t where t.daily_recap_id = d.id)
  loop
    perform soap_first_notify(r.user_id, 'Isi hasil setelah terapi', 'Nyeri ' || r.nama || ' setelah terapi belum diisi.', '/therapist', r.appointment_id);
    insert into soap_setelah_pengingat (recap_id, pertama_at) values (r.id, now()) on conflict (recap_id) do update set pertama_at = now();
    v_n := v_n + 1;
  end loop;

  for r in
    select p.user_id, array_agg(d.id) as ids, count(*) as jumlah
    from daily_recaps d
    join soap_first_settings s on s.clinic_id = d.clinic_id and s.enabled and d.recap_date >= s.start_date
    join physiotherapists p on p.id = d.therapist_id
    join soap_setelah_pengingat g on g.recap_id = d.id and g.pertama_at is not null and g.kedua_at is null
    where d.recap_date = public.clinic_today(d.clinic_id) and extract(hour from public.clinic_local(now(), d.clinic_id)) >= 20
      and g.pertama_at < now() - interval '30 minutes'
      and not exists (select 1 from soap_setelah_terapi t where t.daily_recap_id = d.id)
    group by p.user_id
  loop
    perform soap_first_notify(r.user_id, 'Hasil setelah terapi belum lengkap', r.jumlah || ' pasien hari ini belum diisi. Bisa diisi sampai pukul 23.59.', '/therapist');
    update soap_setelah_pengingat set kedua_at = now() where recap_id = any (r.ids);
    v_n := v_n + 1;
  end loop;
  return v_n;
end
$function$;
revoke all on function public.ingatkan_setelah_terapi() from public, anon, authenticated;
select cron.schedule('soap-setelah-terapi', '*/5 * * * *', 'select public.ingatkan_setelah_terapi()');

-- Portal pasien: hasil setelah terapi ikut di tiap sesi (vas_after, after).
create or replace function public.portal_get_progress(p_session text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'extensions'
as $function$
declare s record; v_cur int;
begin
  select * into s from public.portal_resolve_session(p_session);
  select max(episode_no) into v_cur from public.portal_patient_episodes(s.patient_id);
  return jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('no', n, 'date', d, 'vas', vas, 'update', upd, 'vas_after', sesudah, 'after', temuan) order by n)
      from (select row_number() over (order by e.session_date, e.created_at) as n,
                   e.session_date as d,
                   public.portal_extract_nprs(mr.objective) as vas,
                   public.portal_extract_update(mr.objective) as upd,
                   st.nyeri as sesudah, st.temuan
            from public.portal_patient_episodes(s.patient_id) e
            join public.medical_records mr on mr.id = e.record_id
            left join public.soap_setelah_terapi st on st.medical_record_id = mr.id
            where e.episode_no = v_cur) x), '[]'::jsonb),
    -- letak keluhan dari catatan terbaru episode ini yang menyebutkannya
    'area', (select public.portal_extract_area(mr.subjective)
             from public.portal_patient_episodes(s.patient_id) e
             join public.medical_records mr on mr.id = e.record_id
             where e.episode_no = v_cur and public.portal_extract_area(mr.subjective) is not null
             order by e.session_date desc, e.created_at desc limit 1),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
          'no', h.episode_no, 'label', h.label, 'started_on', h.started_on, 'ended_on', h.ended_on,
          'sessions', h.sessions, 'onset_date', h.onset_date, 'onset_exact', h.onset_exact,
          'vas_first', h.vas_first, 'vas_last', h.vas_last, 'is_current', h.is_current)
        order by h.episode_no desc)
      from public.portal_diagnosis_episodes(s.patient_id) h), '[]'::jsonb));
end
$function$;
