-- WaAuto (wa_settings.enabled) sekarang hanya mengatur template booking.
--
-- Permintaan owner Kaffah (16 Des 2026):
--   * WaAuto mati  -> template booking appointment (dan reschedule) TIDAK dikirim
--     dan tidak menunggu (bukan pending yang nanti terkirim terlambat).
--   * Kwitansi dan follow up lain yang diatur otomatis tetap terkirim walau
--     WaAuto mati. Yang manual tetap manual.
--
-- Sebelumnya:
--   * process_booking_whatsapp_auto() membiarkan antrean booking tetap 'pending'
--     saat WaAuto mati, lalu antrean itu ikut terkirim saat booking berikutnya
--     masuk atau saat cron pagi, padahal jadwalnya bisa sudah lewat.
--   * Pengingat terapi (send_therapy_reminder), semua jalur kwitansi
--     (invoice_wa_*), laporan harian owner (send_daily_report_whatsapp) dan
--     antrean WA booking ke terapis (send_booking_appointment_therapist_queue,
--     sejak Okt 2026 tidak diisi lagi; notifikasi booking terapis lewat push)
--     ikut berhenti karena mensyaratkan wa_settings.enabled.
--
-- Sekarang syarat jalur non-booking adalah API key WatZap terisi, bukan saklar
-- WaAuto. Klinik lain belum punya API key, jadi tidak ada pengiriman baru untuk
-- mereka.
--
-- Perubahan dilakukan dengan mengganti satu potongan teks persis pada definisi
-- fungsi yang sedang aktif. Bila potongan tidak ditemukan tepat sekali, migrasi
-- gagal dan tidak ada yang berubah.

DO $mig$
DECLARE
  r      record;
  v_def  text;
  v_new  text;
  v_old  text;
  v_rep  text;
  v_cnt  int;
BEGIN
  FOR r IN
    SELECT p.oid, p.oid::regprocedure AS sig,
           CASE
             WHEN p.proname = 'process_booking_whatsapp_auto' THEN 'booking'
             WHEN p.proname IN ('send_therapy_reminder',
                                'send_booking_appointment_therapist_queue') THEN 'reminder'
             WHEN p.proname = 'send_daily_report_whatsapp'    THEN 'daily'
             ELSE 'invoice'
           END AS kind
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.proname IN (
        'process_booking_whatsapp_auto',
        'send_therapy_reminder',
        'send_booking_appointment_therapist_queue',
        'send_daily_report_whatsapp',
        'invoice_wa_send',
        'invoice_wa_send_file',
        'invoice_wa_start_check',
        'invoice_wa_refresh_pending'
      )
  LOOP
    v_def := pg_get_functiondef(r.oid);

    IF r.kind = 'booking' THEN
      -- Saat WaAuto mati: tandai antrean booking/reschedule sebagai dilewati.
      v_old := E'    -- Kirim manual dari Follow Up Management (wa.me); jangan dikirim otomatis.\n    CONTINUE;';
      v_rep := E'    -- WaAuto mati: template booking dilewati, tidak ditahan sebagai pending.\n'
            || E'    UPDATE follow_up_queue\n'
            || E'    SET status = ''cancelled'',\n'
            || E'        failed_reason = ''Dilewati: WaAuto mati saat booking''\n'
            || E'    WHERE id = rec.id;\n'
            || E'    CONTINUE;';
    ELSIF r.kind = 'reminder' THEN
      v_old := 'AND ws.enabled = true';
      v_rep := 'AND COALESCE(ws.api_key, '''') <> ''''';
    ELSIF r.kind = 'daily' THEN
      v_old := 'WHERE ws.enabled = true';
      v_rep := 'WHERE COALESCE(ws.api_key, '''') <> ''''';
    ELSE
      v_old := ' AND s.enabled LIMIT 1';
      v_rep := ' AND COALESCE(s.api_key, '''') <> '''' LIMIT 1';
    END IF;

    v_cnt := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
    IF v_cnt <> 1 THEN
      RAISE EXCEPTION 'waauto migration: % memuat potongan target % kali (harus 1)', r.sig, v_cnt;
    END IF;

    v_new := replace(v_def, v_old, v_rep);
    EXECUTE v_new;
    RAISE NOTICE 'waauto migration: % diperbarui', r.sig;
  END LOOP;
END
$mig$;
