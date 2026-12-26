-- Oke hanya berlaku untuk isi SOAP yang dicek. Bila isinya berubah sesudah itu, Portal dan PDF di Daily Recaps terkunci lagi dan kartu baru
-- masuk ke grup (docs/TINJAU_PORTAL.md). Hasil setelah terapi tidak membatalkan Oke karena biasanya baru diisi di akhir sesi.

create or replace function public.tinjau_belum_oke(p_record uuid) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select (coalesce(t.status, '') <> 'oke' or t.sidik is distinct from tinjau_sidik(m.id))
    and (coalesce(t.status, '') = 'perbaiki' or d.recap_date >= '2026-12-26' or m.created_at >= '2026-12-26 09:13:20+08')
  from medical_records m left join portal_tinjauan t on t.medical_record_id = m.id left join daily_recaps d on d.id = m.daily_recap_id
  where m.id = p_record
$function$;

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
  -- SOAP yang diminta diperbaiki atau yang sudah Oke berubah: cek ulang. Hasil setelah terapi yang baru pertama kali diisi bukan perbaikan.
  update portal_tinjauan t set status = 'menunggu', revisi = revisi + 1, dikirim_at = null, diambil_at = null, percobaan = 0, tanya_message_id = null
    where t.status = 'perbaiki' and t.jenis = 'soap' and (t.sidik is distinct from tinjau_sidik(t.medical_record_id)
      or (t.sidik_setelah is not null and t.sidik_setelah is distinct from tinjau_sidik_setelah(t.medical_record_id)))
      or t.status = 'oke' and t.sidik is distinct from tinjau_sidik(t.medical_record_id) and tinjau_belum_oke(t.medical_record_id);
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
