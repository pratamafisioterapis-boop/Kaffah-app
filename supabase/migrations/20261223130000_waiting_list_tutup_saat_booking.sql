-- Waiting list: begitu ada booking baru dari pasien/nomor yang sama, entri yang masih aktif
-- (waiting/notified) otomatis menjadi 'booked' sehingga hilang dari daftar menunggu.
-- Berlaku untuk semua jalur booking karena dipasang di tabel appointments.
-- Kegagalan di sini tidak boleh menggagalkan booking.

CREATE OR REPLACE FUNCTION public.waiting_list_close_on_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status IS NOT DISTINCT FROM 'cancelled' THEN RETURN NEW; END IF;
  BEGIN
    UPDATE public.waiting_list w
    SET status = 'booked', updated_at = now()
    WHERE w.clinic_id = NEW.clinic_id
      AND w.status IN ('waiting', 'notified')
      AND w.created_at <= NEW.created_at
      AND (
        w.patient_id = NEW.patient_id
        OR public.wa_digits9(w.phone) IN (
          public.wa_digits9(NEW.guest_phone),
          public.wa_digits9(NEW.booker_phone),
          (SELECT public.wa_digits9(p.phone) FROM public.patients p WHERE p.id = NEW.patient_id)
        )
      );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'waiting_list_close_on_booking: %', SQLERRM;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.waiting_list_close_on_booking() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_waiting_list_close_on_booking ON public.appointments;
CREATE TRIGGER trg_waiting_list_close_on_booking AFTER INSERT ON public.appointments
FOR EACH ROW EXECUTE FUNCTION public.waiting_list_close_on_booking();

-- Rapikan entri lama yang pasiennya sudah booking (tidak dibatalkan) setelah masuk daftar.
UPDATE public.waiting_list w
SET status = 'booked', updated_at = now()
WHERE w.status IN ('waiting', 'notified')
  AND EXISTS (
    SELECT 1 FROM public.appointments a
    LEFT JOIN public.patients p ON p.id = a.patient_id
    WHERE a.clinic_id = w.clinic_id
      AND a.status IS DISTINCT FROM 'cancelled'
      AND a.created_at >= w.created_at
      AND (a.patient_id = w.patient_id
        OR public.wa_digits9(w.phone) IN (
          public.wa_digits9(a.guest_phone), public.wa_digits9(a.booker_phone), public.wa_digits9(p.phone)))
  );
