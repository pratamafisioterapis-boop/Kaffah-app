-- Notifikasi Telegram "appointment dihapus" (Kaffah) ke grup Booking.
-- Booking baru / reschedule / cancelled sudah masuk Telegram lewat:
--   * salinan push owner (event push_owner)        -> send-telegram mengalihkannya ke grup Booking
--   * aksi owner sendiri (booking_owner_sendiri)   -> tgreport.mirror_owner_booking
-- Yang belum ada: appointment yang DIHAPUS. Trigger ini tingkat-statement (pakai transition table):
--   * <= 5 baris terhapus sekaligus : satu pesan per appointment
--   * > 5 baris sekaligus (mis. pembersihan massal) : satu pesan ringkasan, supaya grup tidak banjir
--   * penghapusan beruntun akibat penghapusan data lain (cascade, pg_trigger_depth > 1) tidak dikirim
-- Kegagalan Telegram tidak boleh menggagalkan penghapusan.
BEGIN;

CREATE OR REPLACE FUNCTION public.notify_booking_deleted_telegram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'tgreport' AS $$
DECLARE
  c constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a';
  n int;
  r public.appointments;
  v_who text;
  v_patient text;
  v_ther text;
  v_first timestamptz;
  v_last timestamptz;
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  BEGIN
    SELECT count(*), min(appointment_date), max(appointment_date)
      INTO n, v_first, v_last FROM old_rows WHERE clinic_id = c;
    IF n = 0 THEN RETURN NULL; END IF;

    SELECT NULLIF(btrim(full_name), '') INTO v_who FROM public.users WHERE id = auth.uid();
    v_who := COALESCE(v_who, 'System');

    IF n <= 5 THEN
      FOR r IN SELECT * FROM old_rows WHERE clinic_id = c ORDER BY appointment_date LOOP
        SELECT p.full_name INTO v_patient FROM public.patients p WHERE p.id = r.patient_id;
        v_patient := COALESCE(v_patient, r.guest_name, 'Pasien');
        SELECT name INTO v_ther FROM public.physiotherapists WHERE id = r.therapist_id;
        PERFORM public.tg_gudang_send('booking_dihapus',
          '🔔 🗑 APPOINTMENT DIHAPUS' || E'\n' ||
          tgreport.id_datetime(r.appointment_date) || E'\n\n' ||
          'Pasien    : ' || v_patient || E'\n' ||
          'Terapis   : ' || COALESCE(v_ther, '-') || public.booking_jenis_suffix(r) || E'\n' ||
          'Status    : ' || COALESCE(r.status, '-') || E'\n\n' ||
          'By ' || v_who);
      END LOOP;
    ELSE
      PERFORM public.tg_gudang_send('booking_dihapus',
        '🔔 🗑 ' || n || ' APPOINTMENT DIHAPUS SEKALIGUS' || E'\n' ||
        tgreport.id_datetime(v_first) || ' s/d ' || tgreport.id_datetime(v_last) || E'\n\n' ||
        'By ' || v_who);
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.notify_booking_deleted_telegram() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_booking_deleted_telegram ON public.appointments;
CREATE TRIGGER trg_booking_deleted_telegram AFTER DELETE ON public.appointments
REFERENCING OLD TABLE AS old_rows
FOR EACH STATEMENT EXECUTE FUNCTION public.notify_booking_deleted_telegram();

COMMIT;
