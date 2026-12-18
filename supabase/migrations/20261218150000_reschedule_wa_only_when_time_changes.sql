-- WA reschedule ke pasien hanya dikirim bila hari dan/atau jam jadwal berubah.
-- Bila yang berubah hanya terapis (hari & jam sama), pasien tidak dikirimi
-- template reschedule. Notifikasi in-app ke terapis, owner, dan admin tetap
-- lewat trigger notify_booking_rescheduled (tidak diubah).
--
-- Potongan teks diganti persis di definisi live supaya bagian lain fungsi
-- handle_reschedule_whatsapp() tidak tersentuh.
DO $mig$
DECLARE
    v_def text;
    v_old text := $o$IF NEW.status <> 'cancelled' AND OLD.status <> 'cancelled' THEN$o$;
    v_new text := $n$IF NEW.status <> 'cancelled' AND OLD.status <> 'cancelled'
       -- hanya bila hari/jam berubah; pindah terapis saja tidak dikirim ke pasien
       AND date_trunc('minute', NEW.appointment_date) IS DISTINCT FROM date_trunc('minute', OLD.appointment_date) THEN$n$;
    v_count int;
BEGIN
    SELECT pg_get_functiondef('public.handle_reschedule_whatsapp()'::regprocedure) INTO v_def;

    IF position('IS DISTINCT FROM date_trunc(''minute'', OLD.appointment_date)' IN v_def) > 0 THEN
        RAISE NOTICE 'handle_reschedule_whatsapp sudah diperbarui, dilewati';
        RETURN;
    END IF;

    v_count := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'handle_reschedule_whatsapp: potongan target ditemukan % kali (harus 1)', v_count;
    END IF;

    EXECUTE replace(v_def, v_old, v_new);
END
$mig$;
