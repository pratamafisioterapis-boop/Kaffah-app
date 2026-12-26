-- Kartu review masuk ke grup begitu SOAP disimpan (docs/TINJAU_PORTAL.md). Hasil setelah terapi atau perubahan SOAP yang menyusul
-- memperbarui kartu yang sama, bukan kartu kedua.

alter table public.portal_tinjauan
  add column if not exists sidik_setelah text, -- hasil setelah terapi saat ditandai; null = belum diisi waktu itu
  add column if not exists tampil_soap text, -- isi yang terakhir ditulis di kartu; berbeda = kartunya perlu diperbarui
  add column if not exists tampil_setelah text,
  add column if not exists soap_diubah_at timestamptz, -- SOAP diubah setelah kartunya terkirim
  add column if not exists diambil_at timestamptz; -- sedang dikirim, supaya dua panggilan yang bersamaan tidak mengirim dua kartu

-- Isi SOAP saja; hasil setelah terapi punya sidik sendiri karena biasanya baru diisi di akhir sesi.
create or replace function public.tinjau_sidik(p_record uuid) returns text
language sql stable security definer set search_path to 'public' as $function$
  select md5(jsonb_build_array(subjective, objective, assessment, plan, plan_data, education, diagnosis_region)::text) from medical_records where id = p_record
$function$;
create or replace function public.tinjau_sidik_setelah(p_record uuid) returns text
language sql stable security definer set search_path to 'public' as $function$
  select md5(jsonb_build_array(nyeri, utama, sistolik, diastolik, temuan)::text) from soap_setelah_terapi where medical_record_id = p_record
$function$;

update public.portal_tinjauan set tampil_soap = tinjau_sidik(medical_record_id), tampil_setelah = tinjau_sidik_setelah(medical_record_id),
  sidik = case when sidik is not null then tinjau_sidik(medical_record_id) end, sidik_setelah = case when sidik is not null then tinjau_sidik_setelah(medical_record_id) end
  where tampil_soap is null;

create or replace function public.tinjau_kartu(p_id uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object('id', t.id, 'kode', t.kode, 'status', t.status, 'jenis', t.jenis, 'catatan', t.catatan, 'revisi', t.revisi,
    'chat_id', t.chat_id, 'message_id', t.message_id, 'percobaan', t.percobaan,
    'nama', p.full_name,
    'terapis', nullif(btrim(split_part(coalesce(nullif(d.therapist_name, ''), f.name, ''), ',', 1)), ''),
    'tanggal', to_char(coalesce(d.recap_date, clinic_local(m.created_at, t.clinic_id)::date), 'YYYY-MM-DD'),
    'jam', to_char(clinic_local(coalesce(a.appointment_date, d.start_time, m.created_at), t.clinic_id), 'HH24.MI'),
    'sesi_ke', (select count(*) from medical_records x where x.patient_id = t.patient_id and x.created_at <= m.created_at),
    'setelah', s.medical_record_id is not null,
    'setelah_at', to_char(clinic_local(s.updated_at, t.clinic_id), 'YYYY-MM-DD HH24.MI'),
    'soap_diubah', to_char(clinic_local(t.soap_diubah_at, t.clinic_id), 'YYYY-MM-DD HH24.MI'),
    'berubah', coalesce(greatest(s.updated_at, t.soap_diubah_at) > t.ditandai_at, false),
    'tautan', exists (select 1 from patient_portal_links l where l.patient_id = t.patient_id and l.status = 'active' and (l.expires_at is null or l.expires_at > now())),
    'ditandai', to_char(clinic_local(t.ditandai_at, t.clinic_id), 'YYYY-MM-DD HH24.MI'))
  from portal_tinjauan t
  join patients p on p.id = t.patient_id
  join medical_records m on m.id = t.medical_record_id
  left join soap_setelah_terapi s on s.medical_record_id = m.id
  left join daily_recaps d on d.id = m.daily_recap_id
  left join appointments a on a.id = d.appointment_id
  left join physiotherapists f on f.id = d.therapist_id
  where t.id = p_id
$function$;

-- Kartu baru yang harus dikirim: setiap SOAP sesudah grupnya disambungkan, dan SOAP yang diminta diperbaiki lalu diubah.
-- Yang diambil ditandai dulu; bila pengirimannya terputus, diambil lagi setelah 3 menit.
create or replace function public.tinjau_antre(p_batas integer default 10) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v_klinik constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a'; v_mulai timestamptz; v jsonb;
begin
  select updated_at into v_mulai from telegram_group_routes where route = 'tinjau_portal';
  if not found then return '[]'::jsonb; end if;
  insert into portal_tinjauan (clinic_id, patient_id, medical_record_id)
    select m.clinic_id, m.patient_id, m.id from medical_records m
    where m.clinic_id = v_klinik and m.patient_id is not null and m.created_at > greatest(v_mulai, now() - interval '24 hours')
    on conflict (medical_record_id) do nothing;
  -- SOAP yang diminta diperbaiki sudah berubah: cek ulang. Hasil setelah terapi yang baru pertama kali diisi bukan perbaikan.
  update portal_tinjauan t set status = 'menunggu', revisi = revisi + 1, dikirim_at = null, diambil_at = null, percobaan = 0, tanya_message_id = null
    where t.status = 'perbaiki' and t.jenis = 'soap' and (t.sidik is distinct from tinjau_sidik(t.medical_record_id)
      or (t.sidik_setelah is not null and t.sidik_setelah is distinct from tinjau_sidik_setelah(t.medical_record_id)));
  with x as (
    select id from portal_tinjauan where dikirim_at is null and percobaan < 5 and (created_at > now() - interval '24 hours' or revisi > 0)
      and (diambil_at is null or diambil_at < now() - interval '3 minutes')
    order by created_at limit least(greatest(p_batas, 1), 20) for update skip locked),
  y as (
    update portal_tinjauan t set diambil_at = now(), tampil_soap = tinjau_sidik(t.medical_record_id), tampil_setelah = tinjau_sidik_setelah(t.medical_record_id), soap_diubah_at = null
    from x where t.id = x.id returning t.id, t.created_at)
  select jsonb_agg(tinjau_kartu(id) order by created_at) into v from y;
  return coalesce(v, '[]'::jsonb);
end
$function$;

-- Kartu yang sudah di grup tetapi isinya berubah sejak terakhir ditulis: hasil setelah terapi diisi, atau SOAP diubah.
create or replace function public.tinjau_perubahan(p_batas integer default 10) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare r record; v jsonb := '[]'::jsonb;
begin
  for r in
    select x.* from (select t.id, t.created_at, t.tampil_soap, t.tampil_setelah, tinjau_sidik(t.medical_record_id) as soap, tinjau_sidik_setelah(t.medical_record_id) as setelah
      from portal_tinjauan t where t.dikirim_at is not null and t.message_id is not null and t.created_at > now() - interval '7 days') x
    where x.soap is distinct from x.tampil_soap or x.setelah is distinct from x.tampil_setelah
    order by x.created_at limit least(greatest(p_batas, 1), 20)
  loop
    if r.soap is distinct from r.tampil_soap then update portal_tinjauan set soap_diubah_at = now() where id = r.id; end if;
    v := v || jsonb_build_array(tinjau_kartu(r.id) || jsonb_build_object('tampil_soap', r.soap, 'tampil_setelah', r.setelah));
  end loop;
  return v;
end
$function$;
create or replace function public.tinjau_diperbarui(p_id uuid, p_soap text, p_setelah text) returns void
language sql security definer set search_path to 'public' as $function$
  update portal_tinjauan set tampil_soap = p_soap, tampil_setelah = p_setelah where id = p_id
$function$;

create or replace function public.tinjau_siapkan(p_patient uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare m record; v_id uuid;
begin
  select id, clinic_id, patient_id into m from medical_records
    where patient_id = p_patient and clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' order by created_at desc limit 1;
  if not found then return null; end if;
  insert into portal_tinjauan (clinic_id, patient_id, medical_record_id, dikirim_at, tampil_soap, tampil_setelah)
    values (m.clinic_id, m.patient_id, m.id, now(), tinjau_sidik(m.id), tinjau_sidik_setelah(m.id))
    on conflict (medical_record_id) do update set dikirim_at = coalesce(portal_tinjauan.dikirim_at, now()), tampil_soap = excluded.tampil_soap, tampil_setelah = excluded.tampil_setelah
    returning id into v_id;
  return tinjau_kartu(v_id);
end
$function$;

create or replace function public.tinjau_tandai(p_id uuid, p_status text, p_jenis text default null, p_catatan text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare t portal_tinjauan; v_user uuid; v_catatan text := nullif(btrim(left(p_catatan, 1000)), '');
begin
  if p_status = 'perbaiki' and (p_jenis is null or v_catatan is null) then raise exception 'Catatan perbaikan wajib diisi' using errcode = 'P0001'; end if;
  update portal_tinjauan set status = p_status, jenis = case when p_status = 'perbaiki' then p_jenis end, catatan = case when p_status = 'perbaiki' then v_catatan end,
      ditandai_at = case when p_status = 'menunggu' then null else now() end, sidik = tinjau_sidik(medical_record_id), sidik_setelah = tinjau_sidik_setelah(medical_record_id), tanya_message_id = null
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

-- Begitu SOAP atau hasil setelah terapi tersimpan, portal-tinjau dibangunkan. pg_net mengirimnya sesudah simpanan selesai,
-- jadi Telegram yang lambat tidak menahan terapis, dan kesalahan apa pun di sini tidak menggagalkan simpanan. Cron 2 menit tetap menjadi cadangan.
create or replace function public.tinjau_bangunkan() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  begin
    if exists (select 1 from telegram_group_routes where route = 'tinjau_portal')
      and (tg_op = 'INSERT' and tg_table_name = 'medical_records'
        or exists (select 1 from portal_tinjauan where medical_record_id = (case when tg_table_name = 'medical_records' then to_jsonb(new)->>'id' else to_jsonb(new)->>'medical_record_id' end)::uuid
          and created_at > now() - interval '7 days')) then
      perform net.http_post(
        url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/portal-tinjau',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1)),
        body := '{"action":"tick"}'::jsonb, timeout_milliseconds := 60000);
    end if;
  exception when others then null;
  end;
  return null;
end
$function$;
create or replace trigger trg_tinjau_soap after insert or update of subjective, objective, assessment, plan, plan_data, education, diagnosis_region
  on public.medical_records for each row when (new.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a') execute function public.tinjau_bangunkan();
create or replace trigger trg_tinjau_setelah after insert or update
  on public.soap_setelah_terapi for each row when (new.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a') execute function public.tinjau_bangunkan();

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'tinjau\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
