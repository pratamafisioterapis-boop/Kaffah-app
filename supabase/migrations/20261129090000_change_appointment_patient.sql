-- Ganti pasien pada jadwal (dipakai admin di aplikasi dan AI WhatsApp).
--  * p_new_patient_id : pindahkan jadwal ke pasien terdaftar lain (patient_id berubah, nama ikut dari data pasien)
--  * p_guest_name     : jadikan jadwal tamu dengan nama itu (patient_id dikosongkan)
-- Pengaman: ditolak bila jadwal sudah punya rekap yang berjalan/berbayar, invoice, paket terpakai, transaksi, atau refund.
-- Rekap kosong (hanya dibuat otomatis saat jadwal dikonfirmasi) diperbarui di tempat, TIDAK dihapus
-- (menghapus rekap akan ikut menghapus jadwal lewat trg_delete_appointment_when_recap_deleted).
create or replace function public.change_appointment_patient(
  p_appointment_id uuid,
  p_clinic_id uuid,
  p_new_patient_id uuid default null,
  p_guest_name text default null,
  p_guest_phone text default null,
  p_action_by_name text default null,
  p_action_by_role text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_appt record;
  v_recap record;
  v_name text := nullif(btrim(regexp_replace(coalesce(p_guest_name, ''), '\s+', ' ', 'g')), '');
  v_patient record;
  v_phone text;
  v_has_recap boolean;
begin
  perform set_config('lock_timeout', '5s', true);

  -- Panggilan dari aplikasi (user login) hanya boleh untuk klinik user itu sendiri.
  if auth.uid() is not null and p_clinic_id is distinct from get_my_clinic_id() then
    raise exception 'Tidak berwenang untuk klinik ini';
  end if;

  if (p_new_patient_id is null) = (v_name is null) then
    raise exception 'Isi salah satu: pasien terdaftar atau nama tamu';
  end if;
  if v_name is not null and (char_length(v_name) < 2 or char_length(v_name) > 80) then
    raise exception 'Nama pasien tidak valid';
  end if;

  select id, clinic_id, status, patient_id, guest_name, guest_phone
  into v_appt
  from appointments
  where id = p_appointment_id and clinic_id = p_clinic_id
  for update;
  if not found then
    raise exception 'Jadwal tidak ditemukan';
  end if;
  if v_appt.status in ('cancelled', 'completed', 'no_show', 'rejected') then
    raise exception 'Jadwal sudah % dan pasiennya tidak bisa diganti', v_appt.status;
  end if;

  if p_new_patient_id is not null then
    select id, phone into v_patient from patients where id = p_new_patient_id and clinic_id = p_clinic_id;
    if not found then
      raise exception 'Pasien tidak ditemukan di klinik ini';
    end if;
    if v_appt.patient_id is not distinct from p_new_patient_id then
      return jsonb_build_object('ok', true, 'unchanged', true);
    end if;
  else
    if v_appt.patient_id is null and v_appt.guest_name is not distinct from v_name then
      return jsonb_build_object('ok', true, 'unchanged', true);
    end if;
  end if;

  -- Pengaman 1: invoice / transaksi / refund.
  if exists (select 1 from financial_transactions f where f.appointment_id = p_appointment_id) then
    raise exception 'Jadwal ini sudah punya transaksi keuangan; pasien tidak bisa diganti. Hubungi owner.';
  end if;
  if exists (select 1 from prepay_refunds r where r.appointment_id = p_appointment_id) then
    raise exception 'Jadwal ini punya riwayat refund; pasien tidak bisa diganti. Hubungi owner.';
  end if;

  -- Pengaman 2: rekap yang sudah berjalan / berbayar / berinvoice / bersesi paket.
  select * into v_recap from daily_recaps where appointment_id = p_appointment_id limit 1;
  v_has_recap := found;
  if v_has_recap then
    if v_recap.start_time is not null or v_recap.end_time is not null
       or v_recap.invoice_created_at is not null or v_recap.invoice_url is not null
       or v_recap.prepaid_at is not null or v_recap.soap_completed_at is not null
       or coalesce(v_recap.amount, 0) > 0
       or coalesce(v_recap.is_package_purchase, false)
       or v_recap.referral_reward_id is not null then
      raise exception 'Rekap jadwal ini sudah terisi/berinvoice/berpaket; pasien tidak bisa diganti. Hubungi owner.';
    end if;
  end if;

  v_phone := coalesce(nullif(btrim(coalesce(p_guest_phone, '')), ''), v_appt.guest_phone,
                      case when v_appt.patient_id is not null then (select phone from patients where id = v_appt.patient_id) end);

  -- Rekap kosong ikut dialihkan ke pasien baru; hubungan paket lama dilepas (dihitung ulang untuk pasien baru
  -- oleh trg_appointment_confirmed_to_recap saat jadwal di-update di bawah).
  if v_has_recap then
    update daily_recaps
    set patient_id = p_new_patient_id,
        patient_type = case when p_new_patient_id is not null then 'registered' else 'guest' end,
        guest_name = case when p_new_patient_id is not null then null else v_name end,
        guest_phone = case when p_new_patient_id is not null then guest_phone else v_phone end,
        package_tracking_id = null,
        package_type = null,
        payment_method = null,
        updated_at = now()
    where id = v_recap.id;
    if v_recap.package_tracking_id is not null then
      perform recalculate_package_sessions(v_recap.package_tracking_id, (now() at time zone 'Asia/Makassar')::date);
    end if;
  end if;

  update appointments
  set patient_id = p_new_patient_id,
      guest_name = case when p_new_patient_id is not null then null else v_name end,
      guest_phone = case when p_new_patient_id is not null then guest_phone else v_phone end,
      action_by_name = coalesce(p_action_by_name, action_by_name),
      action_by_role = coalesce(p_action_by_role, action_by_role),
      updated_at = now()
  where id = p_appointment_id and clinic_id = p_clinic_id;

  return jsonb_build_object('ok', true, 'patient_id', p_new_patient_id, 'guest_name', case when p_new_patient_id is null then v_name end);
end;
$$;

revoke all on function public.change_appointment_patient(uuid, uuid, uuid, text, text, text, text) from public, anon;
grant execute on function public.change_appointment_patient(uuid, uuid, uuid, text, text, text, text) to authenticated, service_role;
