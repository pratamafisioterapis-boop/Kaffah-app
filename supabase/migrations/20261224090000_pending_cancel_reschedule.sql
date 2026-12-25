-- Pasien tidak bisa hadir tanpa jadwal pengganti (kasus Reyna, 24 Des 2026).
-- Jadwal dibatalkan sementara: status 'cancelled' dan cancelled_for_reschedule_at diisi (tanda kasus ini).
-- Bila pasien kemudian memilih hari dan jam baru, JADWAL YANG SAMA dipindah lewat reschedule_appointment_safe
-- (status 'rescheduled'), sehingga template reschedule terkirim dan riwayatnya tercatat sebagai reschedule.
-- Tidak ada appointment yang dihapus. Pembatalan tetap menghapus rekap harian yang belum dibayar (perilaku
-- trigger trg_appointment_update_recap, sudah disetujui owner).
-- Jadwal yang sudah ada kwitansi, pembayaran, prabayar, atau invoice tidak dibatalkan otomatis (diserahkan ke admin).

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS cancelled_for_reschedule_at timestamptz NULL;

-- Pembatalan sementara untuk kasus di atas. Dipanggil agen WA (service role).
CREATE OR REPLACE FUNCTION public.cancel_appointment_pending_reschedule(
  p_appointment_id uuid,
  p_clinic_id uuid,
  p_action_by_name text DEFAULT NULL,
  p_action_by_role text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_appt record;
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);

  SELECT id, status, is_homecare INTO v_appt
  FROM appointments
  WHERE id = p_appointment_id AND clinic_id = p_clinic_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jadwal tidak ditemukan';
  END IF;
  IF v_appt.status IN ('cancelled', 'completed', 'no_show', 'rejected') THEN
    RAISE EXCEPTION 'Jadwal sudah % dan tidak bisa dibatalkan sementara', v_appt.status;
  END IF;
  IF coalesce(v_appt.is_homecare, false) THEN
    RAISE EXCEPTION 'Jadwal home care tidak dibatalkan lewat jalur ini';
  END IF;

  -- Rekap yang sudah ada kwitansi, pembayaran, prabayar, atau invoice: jangan dibatalkan otomatis.
  IF EXISTS (
    SELECT 1 FROM daily_recaps d
    WHERE d.appointment_id = p_appointment_id
      AND (d.receipt_number IS NOT NULL OR d.payment_method IS NOT NULL
           OR d.prepaid_at IS NOT NULL OR d.invoice_created_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Jadwal sudah ada pembayaran atau kwitansi; serahkan ke admin';
  END IF;

  UPDATE appointments
  SET status = 'cancelled',
      cancelled_for_reschedule_at = now(),
      action_by_name = p_action_by_name,
      action_by_role = p_action_by_role,
      updated_at = now()
  WHERE id = p_appointment_id AND clinic_id = p_clinic_id;

  RETURN p_appointment_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.cancel_appointment_pending_reschedule(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_appointment_pending_reschedule(uuid, uuid, text, text) TO service_role;

-- Pindah jadwal: salinan definisi produksi, ditambah satu jalur untuk jadwal yang dibatalkan sementara.
CREATE OR REPLACE FUNCTION public.reschedule_appointment_safe(p_appointment_id uuid, p_clinic_id uuid, p_therapist_id uuid, p_start timestamp with time zone, p_duration_minutes integer DEFAULT NULL::integer, p_action_by_name text DEFAULT NULL::text, p_action_by_role text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_appt record;
  v_duration integer;
  v_therapist_clinic uuid;
BEGIN
  -- Jangan menggantung bila kunci dipegang transaksi lain terlalu lama.
  PERFORM set_config('lock_timeout', '5s', true);

  SELECT clinic_id INTO v_therapist_clinic FROM physiotherapists WHERE id = p_therapist_id;
  IF v_therapist_clinic IS NULL OR v_therapist_clinic IS DISTINCT FROM p_clinic_id THEN
    RAISE EXCEPTION 'Terapis tidak ditemukan di klinik ini';
  END IF;

  -- Kunci per (terapis, tanggal WITA tujuan); sama dengan yang dipakai create_appointment_safe.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(p_therapist_id::text || '|' || to_char(p_start AT TIME ZONE public.clinic_tz(p_clinic_id), 'YYYY-MM-DD'), 0)
  );

  SELECT id, clinic_id, status, is_homecare, duration_minutes, cancelled_for_reschedule_at
  INTO v_appt
  FROM appointments
  WHERE id = p_appointment_id AND clinic_id = p_clinic_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jadwal tidak ditemukan';
  END IF;
  -- Jadwal yang dibatalkan sementara (kasus pasien tidak bisa hadir) boleh dipindah; pembatalan biasa tidak.
  IF v_appt.status IN ('completed', 'no_show', 'rejected')
     OR (v_appt.status = 'cancelled' AND v_appt.cancelled_for_reschedule_at IS NULL) THEN
    RAISE EXCEPTION 'Jadwal sudah % dan tidak bisa dipindah', v_appt.status;
  END IF;
  IF coalesce(v_appt.is_homecare, false) THEN
    RAISE EXCEPTION 'Jadwal home care tidak dipindah lewat jalur ini';
  END IF;
  IF p_start < now() - interval '15 minutes' THEN
    RAISE EXCEPTION 'Tanggal baru tidak boleh di masa lalu';
  END IF;

  v_duration := coalesce(p_duration_minutes, v_appt.duration_minutes, 60);
  IF v_duration < 15 OR v_duration > 240 THEN
    RAISE EXCEPTION 'Durasi tidak valid';
  END IF;

  -- Jadwal ini sendiri dikecualikan agar geser jam di hari yang sama tidak dianggap bentrok dengan dirinya.
  IF NOT check_slot_availability(p_therapist_id, p_start, v_duration, p_appointment_id) THEN
    RAISE EXCEPTION 'Slot sudah di-booking atau bentrok';
  END IF;

  -- Dari status cancelled, trigger WA reschedule dilewati kecuali ditandai di sini (lihat handle_reschedule_whatsapp).
  IF v_appt.status = 'cancelled' THEN
    PERFORM set_config('app.reschedule_from_pending', 'on', true);
  END IF;

  -- Sama dengan reschedule di aplikasi: status 'rescheduled'; rekap harian dan konfirmasi WA lewat trigger.
  UPDATE appointments
  SET appointment_date = p_start,
      therapist_id = p_therapist_id,
      duration_minutes = v_duration,
      status = 'rescheduled',
      cancelled_for_reschedule_at = NULL,
      action_by_name = p_action_by_name,
      action_by_role = p_action_by_role,
      updated_at = now()
  WHERE id = p_appointment_id AND clinic_id = p_clinic_id;

  RETURN p_appointment_id;
END;
$function$;

-- Trigger WA reschedule: sama seperti sebelumnya, ditambah satu kasus: perubahan dari jadwal yang dibatalkan
-- sementara (ditandai app.reschedule_from_pending) tetap mengirim template reschedule ke pasien.
DO $mig$
DECLARE
  src text;
  pola constant text := 'IF NEW.status <> ''cancelled'' AND OLD.status <> ''cancelled''';
BEGIN
  SELECT prosrc INTO src FROM pg_proc
  WHERE pronamespace = 'public'::regnamespace AND proname = 'handle_reschedule_whatsapp';
  IF src IS NULL OR position(pola IN src) = 0 THEN
    RAISE EXCEPTION 'handle_reschedule_whatsapp berbeda dari yang diharapkan; periksa dulu sebelum migrasi';
  END IF;
  src := replace(src, pola,
    'IF NEW.status <> ''cancelled'' AND (OLD.status <> ''cancelled'' OR current_setting(''app.reschedule_from_pending'', true) = ''on'')');
  EXECUTE 'CREATE OR REPLACE FUNCTION public.handle_reschedule_whatsapp() RETURNS trigger LANGUAGE plpgsql AS ' || quote_literal(src);
END
$mig$;
