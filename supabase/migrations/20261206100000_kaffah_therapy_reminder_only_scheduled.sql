-- Reminder terapi Kaffah hanya dikirim oleh send_therapy_reminder() (cron, jam send_time,
-- template WABA reminder_terapi_konfirmasi dengan tombol Hadir/Reschedule/Cancel).
--
-- Penyebab reminder "salah template": process_booking_whatsapp_auto() dipicu setiap ada
-- booking/reschedule baru (trg_booking_insert_whatsapp, handle_reschedule_whatsapp,
-- trigger_auto_create_booking_followup) dan ikut mengirim SEMUA follow_up_queue pending,
-- termasuk therapy_reminder, lebih awal dari send_time, memakai template lama
-- 'pengingat_terapi' (tanpa tombol) dan tanpa watzap_request_id.
--
-- Perbaikan: lewati therapy_reminder milik Kaffah di fungsi itu. Klinik lain tidak diubah.
-- Idempoten: membaca definisi fungsi yang hidup, menyisipkan satu syarat WHERE.
DO $do$
DECLARE
  d text;
  d2 text;
BEGIN
  d := pg_get_functiondef('public.process_booking_whatsapp_auto()'::regprocedure);
  IF position('kaffah-reminder-skip' IN d) > 0 THEN
    RETURN;
  END IF;
  d2 := replace(
    d,
    'AND phone_number IS NOT NULL',
    E'AND phone_number IS NOT NULL\n          -- kaffah-reminder-skip: reminder terapi Kaffah dikirim cron send_therapy_reminder\n          AND NOT (follow_up_type = ''therapy_reminder'' AND clinic_id = ''bfdc3fd8-a052-4753-a5b7-229930b3237a''::uuid)'
  );
  IF d2 = d THEN
    RAISE EXCEPTION 'pola tidak ditemukan di process_booking_whatsapp_auto';
  END IF;
  EXECUTE d2;
END
$do$;
