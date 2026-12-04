-- Lanjutan 20261204160000_clinic_timezone_cron: sisa fungsi database yang masih menulis 'Asia/Makassar' /
-- 'Asia/Jakarta' / label "WITA" (bot Telegram, notifikasi Telegram, email jadwal besok, hapus janji lampau) kini
-- memakai zona waktu klinik (clinics.timezone). Untuk klinik WITA hasilnya identik dengan sebelumnya
-- (kecuali delete_past_appointments: dulu WIB tertanam). Cron berjam UTC untuk laporan malam Telegram & email
-- jadwal besok dipindah ke tick per klinik (clinic_daily_jobs_tick) agar mengikuti zona klinik.
-- Teknik: definisi dibaca (pg_get_functiondef), teks lama diganti, dipasang kembali. Idempoten: bila teks lama
-- sudah tidak ada fungsi dilewati; bila hanya sebagian ditemukan migrasi dibatalkan.

-- Label zona klinik ("WIB"/"WITA"/"WIT") untuk teks pesan, diturunkan dari offset zona.
CREATE OR REPLACE FUNCTION public.clinic_tz_label(p_clinic uuid) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT CASE round(extract(epoch FROM (now() AT TIME ZONE public.clinic_tz(p_clinic)) - (now() AT TIME ZONE 'UTC')) / 3600)::int
           WHEN 7 THEN 'WIB' WHEN 9 THEN 'WIT' ELSE 'WITA' END
$f$;

-- Zona waktu klinik bot Telegram (edge function telegram-webhook memanggilnya lewat service_role).
CREATE OR REPLACE FUNCTION public.tg_clinic_tz() RETURNS text
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, tgreport AS $f$
  SELECT public.clinic_tz(tgreport.clinic_id())
$f$;
REVOKE ALL ON FUNCTION public.tg_clinic_tz() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_clinic_tz() TO service_role;

CREATE OR REPLACE FUNCTION pg_temp.tz_rewrite(p_sig text, p_pairs text[]) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE d text; i int; found int := 0; total int := array_length(p_pairs, 1) / 2;
BEGIN
  d := pg_get_functiondef(p_sig::regprocedure);
  FOR i IN 1..array_length(p_pairs, 1) BY 2 LOOP
    IF position(p_pairs[i] IN d) > 0 THEN found := found + 1; d := replace(d, p_pairs[i], p_pairs[i + 1]); END IF;
  END LOOP;
  IF found = 0 THEN RAISE NOTICE '% : sudah dikonversi, dilewati', p_sig; RETURN; END IF;
  IF found < total THEN RAISE EXCEPTION '% : hanya % dari % penggantian ditemukan; definisi berubah, periksa manual', p_sig, found, total; END IF;
  EXECUTE d;
END $f$;

DO $$
DECLARE
  mk  constant text := $q$'Asia/Makassar'$q$;
  lbl constant text := $q$' WITA'$q$;
  lbl_new constant text := $q$' ' || public.clinic_tz_label(NEW.clinic_id)$q$;
BEGIN
  -- Bot Telegram & laporan malam: satu klinik (tgreport.clinic_id()).
  PERFORM pg_temp.tz_rewrite('public.tg_izin_apply(date,text[])',   ARRAY[mk, 'public.clinic_tz(tgreport.clinic_id())']);
  PERFORM pg_temp.tz_rewrite('public.tg_izin_dates()',              ARRAY[mk, 'public.clinic_tz(tgreport.clinic_id())']);
  PERFORM pg_temp.tz_rewrite('public.tg_izin_list()',               ARRAY[mk, 'public.clinic_tz(tgreport.clinic_id())']);
  PERFORM pg_temp.tz_rewrite('public.tg_izin_slots(date)',          ARRAY[mk, 'public.clinic_tz(tgreport.clinic_id())']);
  PERFORM pg_temp.tz_rewrite('tgreport.build_nightly_report(date)', ARRAY[mk, 'public.clinic_tz(tgreport.clinic_id())']);
  PERFORM pg_temp.tz_rewrite('tgreport.free_slots_text(date)',      ARRAY[mk, 'public.clinic_tz(tgreport.clinic_id())']);
  PERFORM pg_temp.tz_rewrite('tgreport.id_datetime(timestamp with time zone)', ARRAY[mk, 'public.clinic_tz(tgreport.clinic_id())']);

  -- Trigger notifikasi Telegram: jam & label mengikuti klinik baris.
  PERFORM pg_temp.tz_rewrite('public.notify_cash_handover_telegram()', ARRAY[mk, 'public.clinic_tz(NEW.clinic_id)', lbl, lbl_new]);
  PERFORM pg_temp.tz_rewrite('public.notify_cash_petty_telegram()',    ARRAY[mk, 'public.clinic_tz(NEW.clinic_id)', lbl, lbl_new]);
  PERFORM pg_temp.tz_rewrite('public.notify_gudang_ambil_telegram()',  ARRAY[mk, 'public.clinic_tz(NEW.clinic_id)', lbl, lbl_new]);
  PERFORM pg_temp.tz_rewrite('public.notify_gudang_stok_telegram()',   ARRAY[mk, 'public.clinic_tz(NEW.clinic_id)', lbl, lbl_new]);
  PERFORM pg_temp.tz_rewrite('public.notify_waiting_list_telegram()',  ARRAY[mk, 'public.clinic_tz(NEW.clinic_id)']);

  -- Email jadwal besok terapis (satu klinik: v_kaffah).
  PERFORM pg_temp.tz_rewrite('public.email_therapist_tomorrow_schedule(boolean)', ARRAY[mk, 'public.clinic_tz(v_kaffah)']);

  -- Komentar yang menyebut zona.
  PERFORM pg_temp.tz_rewrite('public.reschedule_appointment_safe(uuid,uuid,uuid,timestamp with time zone,integer,text,text)',
    ARRAY['tanggal WITA tujuan', 'tanggal zona klinik tujuan']);
  PERFORM pg_temp.tz_rewrite('public.set_recap_paid_date(uuid,date)', ARRAY['jam 12:00 WITA agar', 'jam 12:00 zona klinik agar']);

  -- Hapus janji lampau: "hari ini" per klinik (dulu WIB tertanam).
  PERFORM pg_temp.tz_rewrite('public.delete_past_appointments()', ARRAY[
    $q$-- Define "Today" in Jakarta timezone to ensure we only delete true past records$q$,
      $q$-- "Hari ini" dihitung per klinik (clinics.timezone) agar hanya data yang benar-benar lampau yang dihapus$q$,
    $q$-- 'Asia/Jakarta' corresponds to UTC+7$q$, $q$-- (zona waktu tiap klinik dibaca lewat public.clinic_tz)$q$,
    $q$today_jakarta := timezone('Asia/Jakarta', NOW())::date;$q$, 'NULL;',
    $q$-- We convert appointment_date (stored as UTC usually) to Jakarta time before comparing$q$,
      $q$-- appointment_date (timestamptz) dikonversi ke waktu dinding klinik sebelum dibandingkan$q$,
    $q$timezone('Asia/Jakarta', appointment_date) < today_jakarta$q$,
      $q$timezone(public.clinic_tz(clinic_id), appointment_date)::date < public.clinic_today(clinic_id)$q$,
    $q$today_jakarta TIMESTAMP;$q$, '']);
END $$;

-- Laporan malam Telegram & email jadwal besok: ikut tick per klinik (jam dinding zona klinik, bisa diubah lewat
-- clinic_job_schedule), bukan cron UTC. Jam bawaan = jam yang berlaku selama ini (WITA): laporan Senin-Jumat 21:00,
-- Sabtu-Minggu 17:30, email jadwal besok 21:30. Hanya klinik bot Telegram (tgreport.clinic_id()) yang menjalankannya.
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.clinic_job_time(uuid,text)'::regprocedure);
  IF d NOT LIKE '%telegram_report_weekday%' THEN
    d := regexp_replace(d, '(WHEN ''birthday_send''\s+THEN ''09:00'')',
      E'\\1\n      WHEN ''telegram_report_weekday'' THEN ''21:00''\n      WHEN ''telegram_report_weekend'' THEN ''17:30''\n      WHEN ''email_jadwal_besok'' THEN ''21:30''');
    IF d NOT LIKE '%telegram_report_weekday%' THEN RAISE EXCEPTION 'clinic_job_time: pola tidak ditemukan, periksa manual'; END IF;
    EXECUTE d;
  END IF;

  d := pg_get_functiondef('public.clinic_daily_jobs_tick()'::regprocedure);
  IF d NOT LIKE '%telegram_report_weekday%' THEN
    IF position('    EXCEPTION WHEN OTHERS THEN' IN d) = 0 THEN RAISE EXCEPTION 'clinic_daily_jobs_tick: pola tidak ditemukan, periksa manual'; END IF;
    d := replace(d, '    EXCEPTION WHEN OTHERS THEN', $q$      IF c.id = tgreport.clinic_id() THEN
        IF extract(dow FROM public.clinic_local(now(), c.id)) BETWEEN 1 AND 5
           AND v_now = public.clinic_job_time(c.id, 'telegram_report_weekday') THEN PERFORM tgreport.send_nightly_report(); END IF;
        IF extract(dow FROM public.clinic_local(now(), c.id)) IN (0, 6)
           AND v_now = public.clinic_job_time(c.id, 'telegram_report_weekend') THEN PERFORM tgreport.send_nightly_report(); END IF;
        IF v_now = public.clinic_job_time(c.id, 'email_jadwal_besok') THEN PERFORM public.email_therapist_tomorrow_schedule(); END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN$q$);
    EXECUTE d;
  END IF;

  PERFORM cron.unschedule(j) FROM unnest(ARRAY['telegram-laporan-malam-senin-jumat', 'telegram-laporan-malam-sabtu-minggu',
    'email-jadwal-besok-terapis-kaffah']) j WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = j);
END $$;
