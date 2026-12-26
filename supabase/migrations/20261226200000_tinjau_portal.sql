-- Review portal dan PDF pasien dari grup Telegram, tanpa tanggal lahir (docs/TINJAU_PORTAL.md). Hanya klinik Kaffah.
-- Semua fungsi di sini hanya untuk service_role: pintunya satu, Edge Function portal-tinjau, yang memastikan pembukanya
-- owner lewat tanda tangan Telegram. Login pasien, tautan, dan sesi portal yang ada tidak diubah.

create table if not exists public.portal_tinjauan (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique default left(public.portal_new_token(), 20), -- penunjuk, bukan kunci: tanpa akun owner tidak membuka apa pun
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  medical_record_id uuid not null unique references public.medical_records(id) on delete cascade,
  status text not null default 'menunggu' check (status in ('menunggu', 'oke', 'perbaiki')),
  jenis text check (jenis in ('soap', 'tampilan')),
  catatan text check (char_length(catatan) <= 1000),
  ditandai_at timestamptz,
  sidik text, -- isi SOAP saat ditandai; berubah = sudah diperbaiki, kartunya dikirim lagi
  revisi integer not null default 0,
  chat_id text,
  message_id bigint,
  tanya_message_id bigint, -- pesan "tulis yang perlu diperbaiki" yang menunggu balasan
  dikirim_at timestamptz,
  percobaan integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists portal_tinjauan_antre_idx on public.portal_tinjauan (created_at) where dikirim_at is null;
create index if not exists portal_tinjauan_status_idx on public.portal_tinjauan (status) where status = 'perbaiki';
create index if not exists portal_tinjauan_patient_idx on public.portal_tinjauan (patient_id);

create table if not exists public.portal_tinjau_sesi (
  id uuid primary key default gen_random_uuid(),
  tinjauan_id uuid not null references public.portal_tinjauan(id) on delete cascade,
  sesi_hash text not null unique,
  init_hash text not null unique, -- satu tanda masuk Telegram hanya bisa dipakai sekali
  telegram_user_id bigint not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists portal_tinjau_sesi_tinjauan_idx on public.portal_tinjau_sesi (tinjauan_id);

alter table public.portal_tinjauan enable row level security;
alter table public.portal_tinjau_sesi enable row level security;
revoke all on public.portal_tinjauan, public.portal_tinjau_sesi from public, anon, authenticated;
grant select, insert, update, delete on public.portal_tinjauan, public.portal_tinjau_sesi to service_role;

-- Isi yang direview: SOAP dan hasil setelah terapinya.
create or replace function public.tinjau_sidik(p_record uuid) returns text
language sql stable security definer set search_path to 'public' as $function$
  select md5(jsonb_build_array(m.subjective, m.objective, m.assessment, m.plan, m.plan_data, m.education, m.diagnosis_region,
    t.nyeri, t.utama, t.sistolik, t.diastolik, t.temuan)::text)
  from medical_records m left join soap_setelah_terapi t on t.medical_record_id = m.id where m.id = p_record
$function$;

-- Isi pesan grup. Tanpa rincian klinis, tanggal lahir, nomor HP, atau tautan portal pasien.
create or replace function public.tinjau_kartu(p_id uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object('id', t.id, 'kode', t.kode, 'status', t.status, 'jenis', t.jenis, 'catatan', t.catatan, 'revisi', t.revisi,
    'chat_id', t.chat_id, 'message_id', t.message_id, 'percobaan', t.percobaan,
    'nama', p.full_name,
    'terapis', nullif(btrim(split_part(coalesce(nullif(d.therapist_name, ''), f.name, ''), ',', 1)), ''),
    'tanggal', to_char(coalesce(d.recap_date, clinic_local(m.created_at, t.clinic_id)::date), 'YYYY-MM-DD'),
    'jam', to_char(clinic_local(coalesce(a.appointment_date, d.start_time, m.created_at), t.clinic_id), 'HH24.MI'),
    'sesi_ke', (select count(*) from medical_records x where x.patient_id = t.patient_id and x.created_at <= m.created_at),
    'setelah', exists (select 1 from soap_setelah_terapi s where s.medical_record_id = m.id),
    'tautan', exists (select 1 from patient_portal_links l where l.patient_id = t.patient_id and l.status = 'active' and (l.expires_at is null or l.expires_at > now())),
    'ditandai', to_char(clinic_local(t.ditandai_at, t.clinic_id), 'YYYY-MM-DD HH24.MI'))
  from portal_tinjauan t
  join patients p on p.id = t.patient_id
  join medical_records m on m.id = t.medical_record_id
  left join daily_recaps d on d.id = m.daily_recap_id
  left join appointments a on a.id = d.appointment_id
  left join physiotherapists f on f.id = d.therapist_id
  where t.id = p_id
$function$;

-- Dipanggil cron lewat portal-tinjau: daftarkan SOAP yang siap dicek, lalu kembalikan kartu yang belum terkirim.
-- Siap = hasil setelah terapi sudah diisi (2 menit lalu), atau SOAP sudah 2 jam. Hanya SOAP sesudah grupnya disambungkan.
create or replace function public.tinjau_antre(p_batas integer default 10) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v_klinik constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a'; v_mulai timestamptz;
begin
  select updated_at into v_mulai from telegram_group_routes where route = 'tinjau_portal';
  if not found then return '[]'::jsonb; end if;
  insert into portal_tinjauan (clinic_id, patient_id, medical_record_id)
    select m.clinic_id, m.patient_id, m.id
    from medical_records m left join soap_setelah_terapi s on s.medical_record_id = m.id
    where m.clinic_id = v_klinik and m.patient_id is not null and m.created_at > greatest(v_mulai, now() - interval '24 hours')
      and (s.updated_at < now() - interval '2 minutes' or m.created_at < now() - interval '2 hours')
    on conflict (medical_record_id) do nothing;
  -- SOAP yang diminta diperbaiki sudah berubah: cek ulang.
  update portal_tinjauan t set status = 'menunggu', revisi = revisi + 1, dikirim_at = null, percobaan = 0, tanya_message_id = null
    where t.status = 'perbaiki' and t.jenis = 'soap' and t.sidik is distinct from tinjau_sidik(t.medical_record_id);
  return coalesce((select jsonb_agg(tinjau_kartu(x.id) order by x.created_at) from (
    select id, created_at from portal_tinjauan where dikirim_at is null and percobaan < 5 and (created_at > now() - interval '24 hours' or revisi > 0)
    order by created_at limit least(greatest(p_batas, 1), 20)) x), '[]'::jsonb);
end
$function$;

create or replace function public.tinjau_terkirim(p_id uuid, p_chat text, p_message bigint) returns void
language sql security definer set search_path to 'public' as $function$
  update portal_tinjauan set percobaan = percobaan + 1, chat_id = coalesce(p_chat, chat_id), message_id = coalesce(p_message, message_id),
    dikirim_at = case when p_message is null then dikirim_at else now() end where id = p_id
$function$;

-- Cari pasien Kaffah yang sudah punya SOAP, menurut nama atau nomor RM.
create or replace function public.tinjau_cari(p_kata text) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  with k as (select regexp_replace(btrim(coalesce(p_kata, '')), '([\\%_])', '\\\1', 'g') as kata),
  h as (
    select p.id, p.full_name, p.medical_record_number, m.terakhir
    from k, patients p join lateral (select max(created_at) as terakhir from medical_records where patient_id = p.id) m on m.terakhir is not null
    where p.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' and char_length(k.kata) >= 3
      and (p.full_name ilike '%' || k.kata || '%' or p.nickname ilike '%' || k.kata || '%' or p.medical_record_number ilike k.kata)
    order by m.terakhir desc limit 8)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nama', full_name, 'rm', medical_record_number) order by terakhir desc), '[]'::jsonb) from h
$function$;

-- Kartu SOAP terakhir seorang pasien (dari pencarian). Tidak masuk antrean: langsung dikirim yang meminta.
create or replace function public.tinjau_siapkan(p_patient uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare m record; v_id uuid;
begin
  select id, clinic_id, patient_id into m from medical_records
    where patient_id = p_patient and clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' order by created_at desc limit 1;
  if not found then return null; end if;
  insert into portal_tinjauan (clinic_id, patient_id, medical_record_id, dikirim_at) values (m.clinic_id, m.patient_id, m.id, now())
    on conflict (medical_record_id) do update set dikirim_at = coalesce(portal_tinjauan.dikirim_at, now()) returning id into v_id;
  return tinjau_kartu(v_id);
end
$function$;

create or replace function public.tinjau_tandai(p_id uuid, p_status text, p_jenis text default null, p_catatan text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare t portal_tinjauan; v_user uuid; v_catatan text := nullif(btrim(left(p_catatan, 1000)), '');
begin
  if p_status = 'perbaiki' and (p_jenis is null or v_catatan is null) then raise exception 'Catatan perbaikan wajib diisi' using errcode = 'P0001'; end if;
  update portal_tinjauan set status = p_status, jenis = case when p_status = 'perbaiki' then p_jenis end, catatan = case when p_status = 'perbaiki' then v_catatan end,
      ditandai_at = case when p_status = 'menunggu' then null else now() end, sidik = tinjau_sidik(medical_record_id), tanya_message_id = null
    where id = p_id returning * into t;
  if not found then return null; end if;
  -- Isi SOAP dibetulkan terapisnya: kabari di aplikasi staf. Pasien tidak pernah dikabari.
  if p_status = 'perbaiki' and p_jenis = 'soap' then
    select coalesce(f.user_id, m.created_by) into v_user from medical_records m
      left join daily_recaps d on d.id = m.daily_recap_id left join physiotherapists f on f.id = d.therapist_id where m.id = t.medical_record_id;
    perform soap_first_notify(v_user, 'SOAP perlu diperbaiki', (select full_name from patients where id = t.patient_id) || ': ' || v_catatan, '/therapist');
  end if;
  return tinjau_kartu(p_id);
end
$function$;

create or replace function public.tinjau_daftar_perbaikan() returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(jsonb_agg(tinjau_kartu(id) order by ditandai_at), '[]'::jsonb)
  from (select id, ditandai_at from portal_tinjauan where status = 'perbaiki' order by ditandai_at limit 20) x
$function$;

-- ---- Membuka halaman review ----

-- Dipanggil setelah portal-tinjau memastikan tanda tangan Telegram dan orangnya. Sesi 30 menit, hanya untuk satu SOAP.
create or replace function public.tinjau_masuk(p_kode text, p_user bigint, p_init text) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare t portal_tinjauan; v_sesi text := portal_new_token();
begin
  select * into t from portal_tinjauan where kode = p_kode;
  if not found then return jsonb_build_object('ok', false, 'alasan', 'tidak_ada'); end if;
  delete from portal_tinjau_sesi where created_at < now() - interval '90 days';
  insert into portal_tinjau_sesi (tinjauan_id, sesi_hash, init_hash, telegram_user_id, expires_at)
    values (t.id, portal_hash(v_sesi), portal_hash(p_init), p_user, now() + interval '30 minutes') on conflict (init_hash) do nothing;
  if not found then return jsonb_build_object('ok', false, 'alasan', 'terpakai'); end if;
  return jsonb_build_object('ok', true, 'sesi', v_sesi, 'kartu', tinjau_kartu(t.id), 'branding', (
    select jsonb_build_object('status', 'active', 'clinic_name', name, 'logo_url', logo_url, 'brand_color', coalesce(portal_brand_color, landing_primary_color), 'timezone', clinic_tz(id))
    from clinics where id = t.clinic_id));
end
$function$;

create or replace function public.tinjau_sesi(p_sesi text) returns setof public.portal_tinjauan
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  return query select t.* from portal_tinjau_sesi s join portal_tinjauan t on t.id = s.tinjauan_id
    where s.sesi_hash = portal_hash(p_sesi) and s.revoked_at is null and s.expires_at > now();
  if not found then raise exception 'Sesi review sudah berakhir' using errcode = '28000'; end if;
end
$function$;

create or replace function public.tinjau_tutup() returns integer
language sql security definer set search_path to 'public' as $function$
  with x as (update portal_tinjau_sesi set revoked_at = now() where revoked_at is null and expires_at > now() returning 1) select count(*)::int from x
$function$;

-- Yang dilihat pasien, dibaca lewat fungsi portal yang sama dengan sesi pasien sementara. Seluruhnya digulung balik
-- (subtransaksi dibatalkan setelah hasilnya didapat): tautan sementara, tanda pesan terbaca, dan tulisan apa pun tidak tersimpan.
-- Jadi berlaku juga untuk pasien yang belum punya tautan, dan hanya-baca walau fungsi portal suatu saat menulis.
create or replace function public.tinjau_sebagai_pasien(p_patient uuid, p_clinic uuid, p_apa text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v jsonb; v_link patient_portal_links; s text := portal_new_token();
begin
  begin
    select * into v_link from patient_portal_links where patient_id = p_patient and status <> 'revoked';
    if not found then
      insert into patient_portal_links (clinic_id, patient_id, token_hash, status) values (p_clinic, p_patient, portal_hash(portal_new_token()), 'active') returning * into v_link;
    elsif v_link.status <> 'active' or v_link.expires_at <= now() then
      update patient_portal_links set status = 'active', expires_at = null where id = v_link.id;
    end if;
    insert into patient_portal_sessions (link_id, session_hash, expires_at) values (v_link.id, portal_hash(s), now() + interval '1 minute');
    if p_apa = 'portal' then
      v := jsonb_build_object('home', portal_get_home(s), 'features', portal_get_features(s), 'program', portal_get_program(s), 'goals', portal_get_goals(s),
        'progress', portal_get_progress(s), 'postop', portal_get_postop(s), 'phase', portal_get_phase(s), 'feedback', portal_list_feedback(s));
      v := v || jsonb_build_object('messages', portal_list_messages(s));
    elsif p_apa = 'booking' then
      v := jsonb_build_object('opsi', portal_get_booking_options(s), 'slot', portal_get_booking_slots(s, 14));
    elsif p_apa = 'media' then
      select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v from portal_media_paths(s, array(select jsonb_array_elements_text(p_args->'ids') limit 50)) x;
    end if;
    raise exception 'gulung balik' using errcode = 'TJ000';
  exception when sqlstate 'TJ000' then null;
  end;
  return v;
end
$function$;

-- Bahan PDF Laporan Terapi: baris yang sama dengan yang dibaca tombol PDF Pasien (SoapPatientPdfButton.jsx).
create or replace function public.tinjau_pdf(p_record uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  with m as (select * from medical_records where id = p_record),
  k as (
    select d.id, d.recap_date, d.patient_id, d.actual_patient_id, d.clinic_id, case when jsonb_typeof(d.diagnosis) = 'array' then d.diagnosis else '[]'::jsonb end as diagnosis
    from daily_recaps d, m where d.patient_id = m.patient_id or d.actual_patient_id = m.patient_id),
  o as (select id::text as id, label, is_active from operational_options where clinic_id = (select clinic_id from m)
    and id::text in (select jsonb_array_elements_text(diagnosis) from k))
  select jsonb_build_object(
    'rec', (select jsonb_build_object('id', id, 'patient_id', patient_id, 'daily_recap_id', daily_recap_id, 'subjective', subjective, 'objective', objective,
      'assessment', assessment, 'plan', plan, 'plan_data', plan_data, 'education', education, 'soap_continuation', soap_continuation,
      'diagnosis_region', diagnosis_region, 'created_at', created_at) from m),
    'pasien', (select jsonb_build_object('full_name', p.full_name) from patients p, m where p.id = m.patient_id),
    'recap', (select jsonb_build_object('recap_date', k.recap_date, 'diagnosis', k.diagnosis) from k, m where k.id = m.daily_recap_id),
    'opsi', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label)), '[]'::jsonb) from o where is_active),
    'terapis', (select f.name from physiotherapists f, m where f.user_id = m.created_by limit 1),
    'riwayat', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
      select r.id, r.subjective, r.objective, r.soap_continuation, r.created_at, r.daily_recap_id, r.plan_data->'aktivitas' as aktivitas
      from medical_records r, m where r.patient_id = m.patient_id order by r.created_at desc limit 200) x),
    'kunjungan', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'recap_date', k.recap_date, 'patient_id', k.patient_id, 'actual_patient_id', k.actual_patient_id,
      'diagnosis', (select coalesce(jsonb_agg(coalesce(o.label, case when e.x ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then 'Diagnosa tidak dikenal' else e.x end) order by e.n), '[]'::jsonb)
        from jsonb_array_elements_text(k.diagnosis) with ordinality e(x, n) left join o on o.id = e.x)) order by k.recap_date desc), '[]'::jsonb) from k),
    'setelah', (select jsonb_build_object('nyeri', s.nyeri, 'utama', s.utama, 'sistolik', s.sistolik, 'diastolik', s.diastolik, 'temuan', s.temuan) from soap_setelah_terapi s where s.medical_record_id = p_record),
    'vital', (select jsonb_build_object('systolic', v.systolic, 'diastolic', v.diastolic) from recap_vital_signs v, m where v.recap_id = m.daily_recap_id limit 1))
$function$;

-- Bacaan umum untuk PDF (edukasi, penjelasan kasus, latihan). Bukan data pasien; kuncinya dihitung di halaman.
create or replace function public.tinjau_acuan(p_kunci text[], p_diagnosa text[], p_latihan text[]) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  with e as (select diagnosis_key, display_name, what, cause, recovery, advice, do_list, avoid_list, red_list from diagnosis_education where diagnosis_key = any (p_kunci)),
  st as (select exercise_id, step_number, coalesce(small_path, storage_path) as path from exercise_illustration_steps where exercise_id = any (p_latihan)
    union all select i.exercise_id, 0, coalesce(i.small_path, i.storage_path) from exercise_illustrations i where i.exercise_id = any (p_latihan)
      and not exists (select 1 from exercise_illustration_steps s where s.exercise_id = i.exercise_id))
  select jsonb_build_object(
    'edukasi', (select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from e),
    'daftar', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'items', l.items)), '[]'::jsonb) from education_lists l where l.id in (select unnest(array[do_list, avoid_list, red_list]) from e)),
    'penjelasan', (select coalesce(jsonb_agg(jsonb_build_object('diagnosis_key', c.diagnosis_key, 'overview', c.overview, 'mechanism', c.mechanism, 'causes', c.causes, 'risk_factors', c.risk_factors,
      'references_json', c.references_json)), '[]'::jsonb) from diagnosis_case_explanation c where c.status = 'reviewed' and c.diagnosis_key = any (p_diagnosa)),
    'latihan', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'grp', x.grp, 'how_to', x.how_to, 'dose', x.dose, 'progression', x.progression, 'caution', x.caution,
      'exercise_type', x.exercise_type, 'default_freq', x.default_freq)), '[]'::jsonb) from plan_exercises x where x.id = any (p_latihan)),
    'gambar', (select coalesce(jsonb_agg(jsonb_build_object('exercise_id', exercise_id, 'path', path) order by exercise_id, step_number), '[]'::jsonb) from st))
$function$;

-- Satu pintu baca untuk halaman review: sesinya diperiksa dulu di setiap panggilan.
create or replace function public.tinjau_baca(p_sesi text, p_apa text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare t portal_tinjauan;
begin
  select * into t from tinjau_sesi(p_sesi);
  if p_apa in ('portal', 'booking', 'media') then return tinjau_sebagai_pasien(t.patient_id, t.clinic_id, p_apa, coalesce(p_args, '{}'::jsonb)); end if;
  if p_apa = 'pdf' then return tinjau_pdf(t.medical_record_id); end if;
  if p_apa = 'acuan' then
    return tinjau_acuan(array(select jsonb_array_elements_text(p_args->'kunci') limit 40), array(select jsonb_array_elements_text(p_args->'diagnosa') limit 20), array(select jsonb_array_elements_text(p_args->'latihan') limit 50));
  end if;
  if p_apa = 'kartu' then return tinjau_kartu(t.id); end if;
  raise exception 'Permintaan tidak dikenal' using errcode = '22023';
end
$function$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'tinjau\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
