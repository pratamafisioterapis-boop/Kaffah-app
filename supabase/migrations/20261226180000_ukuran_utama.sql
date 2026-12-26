-- Ukuran utama per kelompok diagnosa (src/lib/ukuranUtama.js): yang ditanya setelah terapi dan tampil besar di portal tidak selalu nyeri.
-- Semua tambahan bersifat opsional, jadi aplikasi versi lama yang masih terbuka tetap bisa menyimpan.

-- Bentuk satu isian: { kunci, dx, nilai }. nilai: angka 0-10, { alis: 0-3, ... }, atau { teks, status }.
create or replace function public.ukuran_sah(p jsonb)
returns boolean
language sql
immutable
set search_path to 'public'
as $function$
  select coalesce(case
    when jsonb_typeof(p) <> 'object' or length(p::text) > 600 then false
    when p ->> 'kunci' in ('sesak', 'pusing', 'kesemutan', 'kedutan', 'lelah') then p ->> 'nilai' ~ '^(10|[0-9])$' and jsonb_typeof(p -> 'nilai') = 'number'
    when p ->> 'kunci' = 'wajah' then jsonb_typeof(p -> 'nilai') = 'object'
      and (select count(*) = 5 and bool_and(k in ('alis', 'mata', 'senyum', 'pipi', 'cucu') and coalesce(v, '') ~ '^[0-3]$') from jsonb_each_text(case when jsonb_typeof(p -> 'nilai') = 'object' then p -> 'nilai' else '{}' end) x(k, v))
    when p ->> 'kunci' = 'aktivitas' then p -> 'nilai' ->> 'status' in ('belum', 'bantuan', 'sulit', 'lancar') and length(btrim(p -> 'nilai' ->> 'teks')) between 1 and 80
    else false end, false)
$function$;

create or replace function public.ukuran_teks(p jsonb)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select case p ->> 'kunci'
    when 'aktivitas' then (p -> 'nilai' ->> 'teks') || ': ' || case p -> 'nilai' ->> 'status' when 'belum' then 'belum bisa' when 'bantuan' then 'bisa dengan bantuan' when 'sulit' then 'bisa sendiri, masih sulit' else 'sudah lancar' end
    when 'wajah' then 'Gerak wajah: ' || (select count(*) from jsonb_each_text(p -> 'nilai') x(k, v) where v <> '0') || ' dari 5 sudah bergerak'
    else initcap(p ->> 'kunci') || ' ' || (p ->> 'nilai') || '/10' end
$function$;
revoke all on function public.ukuran_sah(jsonb), public.ukuran_teks(jsonb) from public, anon, authenticated;

-- ── Setelah terapi ──
alter table public.soap_setelah_terapi add column if not exists utama jsonb;
alter table public.soap_setelah_terapi alter column nyeri drop not null;
alter table public.soap_setelah_terapi drop constraint if exists ada_isinya;
alter table public.soap_setelah_terapi add constraint ada_isinya check (nyeri is not null or (utama is not null and jsonb_typeof(utama) = 'array' and utama <> '[]'::jsonb));

drop function if exists public.simpan_setelah_terapi(uuid, integer, integer, integer, text);
create or replace function public.simpan_setelah_terapi(p_record_id uuid, p_nyeri integer default null, p_sistolik integer default null, p_diastolik integer default null, p_temuan text default null, p_utama jsonb default null)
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
  if p_nyeri not between 0 and 10 then
    raise exception 'Nyeri setelah terapi harus 0 sampai 10.';
  end if;
  if p_utama is not null and (jsonb_typeof(p_utama) <> 'array' or jsonb_array_length(p_utama) > 4 or exists (select 1 from jsonb_array_elements(p_utama) x where not public.ukuran_sah(x))) then
    raise exception 'Isian ukuran utama tidak dikenali.';
  end if;
  if p_nyeri is null and coalesce(p_utama, '[]'::jsonb) = '[]'::jsonb then
    raise exception 'Hasil setelah terapi belum diisi.';
  end if;
  insert into soap_setelah_terapi (medical_record_id, clinic_id, patient_id, daily_recap_id, nyeri, utama, sistolik, diastolik, temuan, diisi_oleh, diisi_oleh_nama)
  values (m.id, m.clinic_id, m.patient_id, m.daily_recap_id, p_nyeri, p_utama, p_sistolik, p_diastolik, nullif(btrim(p_temuan), ''), v_user, (select full_name from users where id = v_user))
  on conflict (medical_record_id) do update set nyeri = excluded.nyeri, utama = excluded.utama, sistolik = excluded.sistolik, diastolik = excluded.diastolik, temuan = excluded.temuan,
    diisi_oleh = excluded.diisi_oleh, diisi_oleh_nama = excluded.diisi_oleh_nama, updated_at = now();
end
$function$;
revoke all on function public.simpan_setelah_terapi(uuid, integer, integer, integer, text, jsonb) from public, anon;
grant execute on function public.simpan_setelah_terapi(uuid, integer, integer, integer, text, jsonb) to authenticated, service_role;

do $do$
declare v text := pg_get_functiondef('public.ingatkan_setelah_terapi()'::regprocedure);
begin
  if position('''Nyeri '' || r.nama' in v) > 0 then execute replace(v, '''Nyeri '' || r.nama', '''Hasil '' || r.nama'); end if;
end
$do$;

-- ── Portal ──
-- Hanya baris ukuran utama yang boleh dibaca pasien, bukan Objective utuh. Polanya sama dengan GERAK_WAJAH, NAMA_BARIS, dan bacaPendamping.
create or replace function public.portal_ukur(p_objective text)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select nullif(concat_ws(E'\n',
    (select string_agg(left(btrim(b), 90), E'\n' order by n)
     from regexp_split_to_table(coalesce(p_objective, ''), E'\n') with ordinality t(b, n)
     where b ~* '^\s*([-•]\s*)?((meng)?angkat alis|mengerutkan dahi|menutup mata|tersenyum|mengemb[au]ngkan pipi|mencucu|bersiul)\s*:'
        or b ~* '^\s*\*\*(Sesak|Pusing|Kesemutan|Kedutan|Lelah):\*\*\s*\d{1,2}/10'
        or b ~* '^\s*([-•]\s*)?(MMT\s+)?(lengan|tungkai)\s+(kanan|kiri)\s*:\s*[0-5][+-]?(\s*/\s*5)?\s*$'),
    substring(p_objective from '(?i)Borg(?: dyspnea)?\s*:\s*\(?\d{1,2}\)?\s*/\s*10'),
    substring(p_objective from '(?i)SpO2\s*:?\s*\d{2,3}\s*%')), '')
$function$;

-- Diagnosa SOAP terbaru, urut seperti yang dipilih terapis.
create or replace function public.portal_diagnosa(p_patient uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $function$
  select coalesce((
    select jsonb_agg(l order by n) from (
      select x.n, case when x.e ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then (select o.label from operational_options o where o.id = x.e::uuid) else nullif(btrim(x.e), '') end as l
      from jsonb_array_elements_text((
        select d.diagnosis from medical_records mr join daily_recaps d on d.id = mr.daily_recap_id
        where mr.patient_id = p_patient and jsonb_typeof(d.diagnosis) = 'array' and jsonb_array_length(d.diagnosis) > 0
        order by d.recap_date desc, mr.created_at desc limit 1)) with ordinality x(e, n)) q
    where l is not null), '[]'::jsonb)
$function$;
revoke all on function public.portal_ukur(text), public.portal_diagnosa(uuid) from public, anon, authenticated;

do $do$
declare v text := pg_get_functiondef('public.portal_get_home(text)'::regprocedure);
begin
  if position('portal_diagnosa(' in v) > 0 then return; end if;
  if position('''complaint'', v_complaint,' in v) = 0 then raise exception 'portal_get_home berubah: kolom complaint tidak ditemukan'; end if;
  execute replace(v, '''complaint'', v_complaint,', '''complaint'', v_complaint, ''diagnosa'', public.portal_diagnosa(s.patient_id),');
end
$do$;

do $do$
declare v text := pg_get_functiondef('public.portal_get_progress(text)'::regprocedure);
begin
  if position('portal_ukur(' in v) > 0 then return; end if;
  if position('''aktivitas'', aktivitas)' in v) = 0 or position('mr.plan_data -> ''aktivitas'' as aktivitas' in v) = 0 then raise exception 'portal_get_progress berubah: kolom aktivitas tidak ditemukan'; end if;
  v := replace(v, '''aktivitas'', aktivitas)', '''aktivitas'', aktivitas, ''ukur'', ukur, ''utama_after'', utama)');
  execute replace(v, 'mr.plan_data -> ''aktivitas'' as aktivitas', 'mr.plan_data -> ''aktivitas'' as aktivitas, public.portal_ukur(mr.objective) as ukur, st.utama');
end
$do$;

alter table public.patient_portal_feedback add column if not exists ukuran jsonb;
drop function if exists public.portal_submit_feedback(text, integer, text[], text);
create or replace function public.portal_submit_feedback(p_session text, p_vas integer default null, p_tags text[] default '{}', p_message text default null, p_ukuran jsonb default null)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare s record;
begin
  select * into s from public.portal_resolve_session(p_session);
  if p_vas not between 0 and 10 then
    raise exception 'Nilai nyeri harus 0 sampai 10' using errcode = '22023';
  end if;
  if p_ukuran is not null and not public.ukuran_sah(p_ukuran) then
    raise exception 'Isian tidak dikenali' using errcode = '22023';
  end if;
  if p_vas is null and p_ukuran is null and coalesce(cardinality(p_tags), 0) = 0 and nullif(btrim(p_message), '') is null then
    raise exception 'Laporan masih kosong' using errcode = '22023';
  end if;
  if (select count(*) from public.patient_portal_feedback
      where patient_id = s.patient_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Terlalu banyak laporan hari ini' using errcode = 'P0001';
  end if;
  insert into public.patient_portal_feedback (clinic_id, patient_id, vas, tags, message, ukuran)
    values (s.clinic_id, s.patient_id, p_vas::smallint,
            coalesce((select array_agg(left(t, 60)) from unnest(p_tags[1:10]) t), '{}'),
            left(p_message, 2000), p_ukuran);
end
$function$;
revoke all on function public.portal_submit_feedback(text, integer, text[], text, jsonb) from public, authenticated;
grant execute on function public.portal_submit_feedback(text, integer, text[], text, jsonb) to anon, service_role;

do $do$
declare v text := pg_get_functiondef('public.portal_list_feedback(text)'::regprocedure);
begin
  if position('''ukuran''' in v) > 0 then return; end if;
  if position('''vas'', vas,' in v) = 0 then raise exception 'portal_list_feedback berubah'; end if;
  execute replace(v, '''vas'', vas,', '''vas'', vas, ''ukuran'', ukuran,');
end
$do$;
do $do$
declare v text := pg_get_functiondef('public.portal_notify_new_feedback()'::regprocedure);
begin
  if position('ukuran_teks(' in v) > 0 then return; end if;
  if position('concat_ws('' · '', case' in v) = 0 then raise exception 'portal_notify_new_feedback berubah'; end if;
  execute replace(v, 'concat_ws('' · '', case', 'concat_ws('' · '', case when new.ukuran is not null then public.ukuran_teks(new.ukuran) end, case');
end
$do$;
notify pgrst, 'reload schema';
