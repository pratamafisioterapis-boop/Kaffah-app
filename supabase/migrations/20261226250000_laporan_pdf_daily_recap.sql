-- PDF Laporan Terapi dikirim admin dari Daily Recaps (khusus Kaffah), lewat rel clinical_doc_* yang sama dengan resume medis:
--   pasien chat ke nomor Watzap < 23 jam lalu -> PDF langsung;
--   selain itu -> template laporan_terapi_pasien, PDF menyusul begitu pasien menekan "Kirim Laporan";
--   template belum lolos Meta (wa_settings.laporan_template_aktif = false) -> hanya kirim manual lewat tautan.
-- Menyalakan template setelah lolos:
--   update wa_settings set laporan_template_aktif = true where clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a';

alter table public.wa_settings add column if not exists laporan_template_aktif boolean not null default false;

alter table public.clinical_doc_deliveries
  add column if not exists medical_record_id uuid references public.medical_records(id) on delete set null,
  add column if not exists delivery_status text, -- kabar Meta: sent, delivered, read, failed
  add column if not exists delivery_checked_at timestamptz,
  add column if not exists verify_request_id bigint;
create index if not exists idx_cdd_record on public.clinical_doc_deliveries (medical_record_id, created_at desc) where medical_record_id is not null;

alter table public.clinical_doc_deliveries drop constraint clinical_doc_deliveries_doc_type_check,
  add constraint clinical_doc_deliveries_doc_type_check check (doc_type in ('surat_keterangan', 'resume_medis', 'laporan_terapi'));
alter table public.clinical_doc_deliveries drop constraint clinical_doc_deliveries_via_check,
  add constraint clinical_doc_deliveries_via_check check (via in ('file', 'template', 'manual'));
-- terkirim_manual: admin membuka WhatsApp dengan tautan PDF; aplikasi tidak tahu pesannya benar-benar dikirim.
alter table public.clinical_doc_deliveries drop constraint clinical_doc_deliveries_status_check,
  add constraint clinical_doc_deliveries_status_check check (status in ('mengirim', 'menunggu_tombol', 'mengirim_dokumen', 'terkirim', 'terkirim_manual', 'gagal', 'kedaluwarsa'));

create or replace function public.clinical_doc_caption(p_doc_type text) returns text
language sql immutable as $function$
  select case p_doc_type
    when 'resume_medis' then
      E'Berikut *Resume Medis Fisioterapi* Anda.\n\nDokumen ini bersifat rahasia dan hanya untuk Anda.\n\n'
    when 'laporan_terapi' then
      E'Berikut *Laporan Terapi* Anda.\n\nIsinya hasil pemeriksaan, saran, dan latihan di rumah.\n\n'
    else
      E'Berikut *Surat Keterangan Fisioterapi* Anda.\n\n'
  end || E'Terima kasih telah mempercayakan pemulihan di *Kaffah Physiotherapy*.\nSemoga lekas membaik dan sehat selalu.\n\n*Salam Sehat,*\nKaffah Physiotherapy'
$function$;

-- Jendela 24 jam dihitung per nomor: chat ke nomor Bablast atau Instagram tidak membuka jendela nomor Watzap.
create or replace function public.wa_jendela_watzap(p_clinic uuid, p_phone text) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from wa_inbox_conversations c join wa_inbox_messages m on m.conversation_id = c.id
    where c.clinic_id = p_clinic and c.wa_id = wa_norm_phone(p_phone) and m.direction = 'in' and m.channel = 'waba' and m.created_at > now() - interval '23 hours')
$function$;
revoke all on function public.wa_jendela_watzap(uuid, text) from public, anon, authenticated;

create or replace function public.clinical_doc_send(p_doc_type text, p_patient_id uuid, p_phone text, p_file_url text, p_filename text, p_doc_date date default null)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare
  c_kaffah constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a';
  v_clinic uuid := (select get_my_clinic_id());
  v_role text := coalesce((select get_my_role()), '');
  v_key text;
  v_number_key text;
  v_laporan boolean;
  v_phone text := wa_norm_phone(p_phone);
  v_via text;
  v_req bigint;
  v_id uuid;
  v_nick text;
  v_date date := coalesce(p_doc_date, (now() at time zone patient_tz(p_patient_id))::date);
  v_hour int := extract(hour from (now() at time zone patient_tz(p_patient_id)))::int;
begin
  if auth.uid() is null or v_role not in ('owner', 'admin', 'clinic_admin', 'therapist', 'super_admin') then
    raise exception 'Anda tidak berhak mengirim dokumen ini.';
  end if;
  if v_clinic is distinct from c_kaffah then
    raise exception 'Pengiriman dokumen lewat template hanya tersedia untuk Kaffah Physiotherapy.';
  end if;
  if p_doc_type not in ('surat_keterangan', 'resume_medis', 'laporan_terapi') then raise exception 'Jenis dokumen tidak dikenal.'; end if;
  if coalesce(p_file_url, '') = '' then raise exception 'URL file dokumen kosong.'; end if;

  select api_key, number_key, laporan_template_aktif into v_key, v_number_key, v_laporan from wa_settings where clinic_id = v_clinic limit 1;
  if v_key is null then raise exception 'API WhatsApp belum diatur untuk klinik ini.'; end if;
  if length(v_phone) < 9 then raise exception 'Nomor WhatsApp pasien tidak valid.'; end if;

  v_via := case when wa_jendela_watzap(v_clinic, v_phone) then 'file' else 'template' end;
  if v_via = 'template' and p_doc_type = 'laporan_terapi' and not coalesce(v_laporan, false) then
    raise exception 'Pasien belum chat ke klinik dalam 24 jam. Pakai Kirim Manual.';
  end if;

  if v_via = 'file' then
    v_req := net.http_post(
      url := 'https://api.watzap.id/v1/waba_send_file_url',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('api_key', v_key, 'number_key', coalesce(v_number_key, 'ALL'), 'phone_no', v_phone,
        'url', p_file_url, 'filename', p_filename, 'caption', clinical_doc_caption(p_doc_type)),
      timeout_milliseconds := 30000);
  else
    select coalesce(nullif(btrim(nickname), ''), nullif(btrim(full_name), '')) into v_nick from patients where id = p_patient_id;
    v_req := net.http_post(
      url := 'https://api.watzap.id/v1/waba_send_message_template',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('api_key', v_key, 'phone_no', v_phone,
        'template_name', case p_doc_type when 'resume_medis' then 'resume_medis_fisioterapi' when 'laporan_terapi' then 'laporan_terapi_pasien' else 'surat_keterangan_fisioterapi' end,
        'template_language', 'id',
        'parameter', jsonb_build_array(jsonb_build_object(
          'waktu', case when v_hour < 11 then 'pagi' when v_hour < 15 then 'siang' when v_hour < 18 then 'sore' else 'malam' end,
          'nickname', coalesce(v_nick, 'Kak'),
          'tanggal', clinical_doc_tanggal_id(v_date)))),
      timeout_milliseconds := 30000);
  end if;

  insert into clinical_doc_deliveries (clinic_id, patient_id, doc_type, phone, file_url, filename, doc_date, via, request_id, created_by)
  values (v_clinic, p_patient_id, p_doc_type, v_phone, p_file_url, p_filename, v_date, v_via, v_req, auth.uid())
  returning id into v_id;
  return json_build_object('id', v_id, 'via', v_via);
end
$function$;

-- Status PDF tiap recap untuk Daily Recaps. SOAP yang ditandai "Perlu diperbaiki" di grup review menahan pengirimannya.
create or replace function public.laporan_pdf_status(p_recap_ids uuid[])
returns table (recap_id uuid, record_id uuid, ditahan text, status text, via text, dikirim_at timestamptz, detail text, jalur text)
language sql stable security definer set search_path to 'public' as $function$
  select m.daily_recap_id, m.id,
    case when t.status = 'perbaiki' then coalesce(t.catatan, 'Perlu diperbaiki') end,
    d.status, d.via, coalesce(d.resolved_at, d.created_at), d.detail,
    case when length(wa_norm_phone(p.phone)) < 9 then null when wa_jendela_watzap(m.clinic_id, p.phone) then 'file' when s.laporan_template_aktif then 'template' else 'manual' end
  from medical_records m
  join patients p on p.id = m.patient_id
  left join portal_tinjauan t on t.medical_record_id = m.id
  left join lateral (select laporan_template_aktif from wa_settings where clinic_id = m.clinic_id limit 1) s on true
  left join lateral (select x.* from clinical_doc_deliveries x where x.medical_record_id = m.id and x.doc_type = 'laporan_terapi' order by x.created_at desc limit 1) d on true
  where m.daily_recap_id = any (p_recap_ids)
    and m.clinic_id = (select get_my_clinic_id()) and m.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
    and (select get_my_role()) in ('owner', 'admin', 'clinic_admin', 'super_admin')
$function$;

-- Kirim atau catat satu laporan. Pasien dan nomornya diambil dari SOAP, bukan dari browser, supaya tidak bisa salah pasien.
create or replace function public.laporan_pdf_kirim(p_record_id uuid, p_file_url text, p_filename text, p_manual boolean default false)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare
  m record; v_akhir record; v json;
begin
  if auth.uid() is null or coalesce((select get_my_role()), '') not in ('owner', 'admin', 'clinic_admin', 'therapist', 'super_admin') then
    raise exception 'Anda tidak berhak mengirim laporan ini.';
  end if;
  select r.id, r.clinic_id, r.patient_id, p.phone, coalesce(d.recap_date, clinic_local(r.created_at, r.clinic_id)::date) as tanggal into m
    from medical_records r join patients p on p.id = r.patient_id left join daily_recaps d on d.id = r.daily_recap_id
    where r.id = p_record_id and r.clinic_id = (select get_my_clinic_id()) and r.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
    for update of r;
  if not found then raise exception 'SOAP tidak ditemukan.'; end if;
  if p_file_url is null or p_file_url !~ '^https://dqkejdamagvlhqvxaqej\.supabase\.co/storage/v1/object/public/invoices/resume-medis/[a-z0-9]+\.pdf$' then
    raise exception 'Berkas laporan tidak dikenal.';
  end if;
  if exists (select 1 from portal_tinjauan where medical_record_id = m.id and status = 'perbaiki') then
    raise exception 'Laporan ditahan: SOAP ditandai perlu diperbaiki.';
  end if;

  if p_manual then
    insert into clinical_doc_deliveries (clinic_id, patient_id, medical_record_id, doc_type, phone, file_url, filename, doc_date, via, status, created_by, resolved_at)
      values (m.clinic_id, m.patient_id, m.id, 'laporan_terapi', coalesce(wa_norm_phone(m.phone), ''), p_file_url, p_filename, m.tanggal, 'manual', 'terkirim_manual', auth.uid(), now());
    return json_build_object('via', 'manual', 'status', 'terkirim_manual');
  end if;

  -- Dua ketukan atau dua admin bersamaan: yang kedua ditolak. Menunggu tombol tidak dikirimi template lagi di hari yang sama.
  select status, created_at into v_akhir from clinical_doc_deliveries where medical_record_id = m.id and doc_type = 'laporan_terapi' order by created_at desc limit 1;
  if v_akhir.status in ('mengirim', 'mengirim_dokumen') then raise exception 'Laporan ini masih dikirim. Tunggu sebentar.'; end if;
  if v_akhir.status = 'menunggu_tombol' and v_akhir.created_at > now() - interval '24 hours' and not wa_jendela_watzap(m.clinic_id, m.phone) then
    raise exception 'Template sudah dikirim, menunggu pasien menekan tombol Kirim Laporan.';
  end if;

  v := clinical_doc_send('laporan_terapi', m.patient_id, m.phone, p_file_url, p_filename, m.tanggal);
  update clinical_doc_deliveries set medical_record_id = m.id where id = (v->>'id')::uuid;
  return v;
end
$function$;

-- Meta bisa menolak setelah Watzap menerima. Kabarnya ditanyakan ke Watzap, sama seperti kwitansi (invoice_wa_verify_run).
-- PDF yang menyusul setelah tombol tidak dicek: wamid yang tersimpan milik templatenya.
create or replace function public.clinical_doc_verify_run() returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare s record; r record; d jsonb; e jsonb; v_key text; v_st text; n integer := 0;
begin
  for s in select id, verify_request_id, delivery_checked_at from clinical_doc_deliveries where verify_request_id is not null order by created_at limit 50 loop
    begin
      select status_code, content into r from net._http_response where id = s.verify_request_id;
      if not found then
        if s.delivery_checked_at < now() - interval '5 minutes' then update clinical_doc_deliveries set verify_request_id = null where id = s.id; end if;
        continue;
      end if;
      d := null; v_st := null;
      begin d := r.content::jsonb->'data'; v_st := d->>'status'; exception when others then null; end;
      if r.status_code = 200 and v_st = 'failed' then
        e := jsonb_path_query_first(coalesce(d->'status_history', '[]'::jsonb), '$[*] ? (@.status == "failed")')->'raw'->'errors'->0;
        update clinical_doc_deliveries set delivery_status = 'failed', verify_request_id = null,
            status = case when status in ('terkirim', 'menunggu_tombol') then 'gagal' else status end, resolved_at = coalesce(resolved_at, now()),
            detail = left('Ditolak WhatsApp: ' || btrim(coalesce(e->>'code', '') || ' ' || coalesce(e->'error_data'->>'details', e->>'title', e->>'message', d->>'error', 'Gagal terkirim')), 300)
          where id = s.id;
        n := n + 1;
      else
        update clinical_doc_deliveries set verify_request_id = null,
          delivery_status = case when r.status_code = 200 and v_st in ('sent', 'delivered', 'read') then v_st else delivery_status end where id = s.id;
      end if;
    exception when others then
      raise warning 'clinical_doc_verify_run (baca) %: %', s.id, sqlerrm;
      update clinical_doc_deliveries set verify_request_id = null where id = s.id;
    end;
  end loop;

  for s in select id, clinic_id, wamid from clinical_doc_deliveries
    where wamid is not null and verify_request_id is null and (status = 'menunggu_tombol' or status = 'terkirim' and via = 'file')
      and coalesce(delivery_status, '') not in ('delivered', 'read', 'failed')
      and created_at between now() - interval '30 minutes' and now() - interval '15 seconds'
      and (delivery_checked_at is null or delivery_checked_at < now() - interval '50 seconds')
    order by created_at limit 10
  loop
    select api_key into v_key from wa_settings where clinic_id = s.clinic_id limit 1;
    continue when v_key is null;
    update clinical_doc_deliveries set delivery_checked_at = now(), verify_request_id = net.http_post(
        url := 'https://api.watzap.id/v1/messages', headers := jsonb_build_object('Content-Type', 'application/json'),
        body := jsonb_build_object('api_key', v_key, 'action', 'status', 'message_id', s.wamid), timeout_milliseconds := 20000)
      where id = s.id;
  end loop;
  return n;
end
$function$;

-- Nama dokumennya di Inbox WhatsApp. Fungsinya diubah di tempat supaya perubahan lain di dalamnya tidak tertimpa.
do $do$
declare f regprocedure; v text; c_lama constant text := $$WHEN 'resume_medis' THEN 'Resume medis'$$;
begin
  foreach f in array array['public.wa_inbox_automated_messages(uuid, integer)', 'public.wa_inbox_threads(uuid, integer)']::regprocedure[] loop
    v := pg_get_functiondef(f);
    if v like '%Laporan terapi%' then continue; end if;
    if position(c_lama in v) = 0 then raise exception 'Label dokumen tidak ditemukan di %', f; end if;
    execute replace(v, c_lama, c_lama || $$ WHEN 'laporan_terapi' THEN 'Laporan terapi'$$);
  end loop;
end $do$;

revoke all on function public.clinical_doc_send(text, uuid, text, text, text, date), public.laporan_pdf_status(uuid[]), public.laporan_pdf_kirim(uuid, text, text, boolean) from public, anon;
grant execute on function public.clinical_doc_send(text, uuid, text, text, text, date), public.laporan_pdf_status(uuid[]), public.laporan_pdf_kirim(uuid, text, text, boolean) to authenticated, service_role;
revoke all on function public.clinical_doc_verify_run() from public, anon, authenticated;

select cron.schedule('clinical-doc-verify', '* * * * *', 'select public.clinical_doc_verify_run()');
