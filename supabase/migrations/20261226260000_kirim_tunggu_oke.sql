-- Aturan pemilik (26 Des 2026): Portal dan PDF di Daily Recaps baru bisa dikirim setelah SOAP sesi itu ditandai Oke
-- di grup Telegram Review SOAP (docs/TINJAU_PORTAL.md). Sesi sebelum grupnya tersambung tidak punya kartu, jadi tidak dikunci.

create or replace function public.tinjau_belum_oke(p_record uuid) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(t.status, '') <> 'oke' and (coalesce(t.status, '') = 'perbaiki' or d.recap_date >= '2026-12-26' or m.created_at >= '2026-12-26 09:13:20+08')
  from medical_records m left join portal_tinjauan t on t.medical_record_id = m.id left join daily_recaps d on d.id = m.daily_recap_id
  where m.id = p_record
$function$;
revoke all on function public.tinjau_belum_oke(uuid) from public, anon, authenticated;

drop function public.laporan_pdf_status(uuid[]);
create function public.laporan_pdf_status(p_recap_ids uuid[])
returns table (recap_id uuid, record_id uuid, ditahan text, status text, via text, dikirim_at timestamptz, detail text, jalur text, menunggu_oke boolean)
language sql stable security definer set search_path to 'public' as $function$
  select m.daily_recap_id, m.id,
    case when t.status = 'perbaiki' then coalesce(t.catatan, 'Perlu diperbaiki') end,
    d.status, d.via, coalesce(d.resolved_at, d.created_at), d.detail,
    case when length(wa_norm_phone(p.phone)) < 9 then null when wa_jendela_watzap(m.clinic_id, p.phone) then 'file' when s.laporan_template_aktif then 'template' else 'manual' end,
    tinjau_belum_oke(m.id)
  from medical_records m
  join patients p on p.id = m.patient_id
  left join portal_tinjauan t on t.medical_record_id = m.id
  left join lateral (select laporan_template_aktif from wa_settings where clinic_id = m.clinic_id limit 1) s on true
  left join lateral (select x.* from clinical_doc_deliveries x where x.medical_record_id = m.id and x.doc_type = 'laporan_terapi' order by x.created_at desc limit 1) d on true
  where m.daily_recap_id = any (p_recap_ids)
    and m.clinic_id = (select get_my_clinic_id()) and m.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
    and (select get_my_role()) in ('owner', 'admin', 'clinic_admin', 'super_admin')
$function$;
revoke all on function public.laporan_pdf_status(uuid[]) from public, anon;
grant execute on function public.laporan_pdf_status(uuid[]) to authenticated, service_role;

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
  -- Terapis yang membagikan dari halaman SOAP hanya mencatat yang sudah dikirimnya sendiri.
  if tinjau_belum_oke(m.id) and not (p_manual and get_my_role() = 'therapist') then
    raise exception 'Laporan menunggu Oke Pak Adi di Telegram.';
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
