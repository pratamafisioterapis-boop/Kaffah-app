-- Lanjutan 20261204150000: sisa fungsi database dan cron yang memakai 'Asia/Makassar' / jam UTC tertanam.
-- Tidak diubah (milik Kaffah): bot Telegram (tgreport, tg_izin_*, notify_*_telegram), email_therapist_tomorrow_schedule,
-- dan semua yang terkait asisten AI WhatsApp.

-- 1) Literal zona -> zona klinik, baris/variabel klinik yang tersedia di fungsinya.
DO $$
DECLARE
  m record;
  r record;
  d text;
BEGIN
  FOR m IN SELECT * FROM (VALUES
    ('revoke_sunday_swap_request',                 'public.clinic_tz(v_req.clinic_id)'),
    ('revoke_therapist_leave_request',             'public.clinic_tz(v_req.clinic_id)'),
    ('trg_aa_referral_reward_validate_on_recap',   'public.clinic_tz(COALESCE(NEW.clinic_id, get_my_clinic_id()))'),
    ('trg_referral_reward_claim_on_recap',         'public.clinic_tz(CASE WHEN TG_OP = ''DELETE'' THEN OLD.clinic_id ELSE NEW.clinic_id END)'),
    ('trg_referral_reward_on_patient_referral',    'public.clinic_tz(NEW.clinic_id)'),
    ('homecare_time_audit',                        'public.clinic_tz(v_clinic)'),
    ('notify_owner_soap_hday_checkpoint',          'public.clinic_tz(v_clinic_id)')
  ) AS t(fn, expr)
  LOOP
    FOR r IN SELECT p.oid FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = m.fn LOOP
      d := pg_get_functiondef(r.oid);
      IF d LIKE '%''Asia/Makassar''%' THEN
        EXECUTE replace(d, '''Asia/Makassar''', m.expr);
      ELSE
        RAISE NOTICE '% : literal zona tidak ditemukan, dilewati', m.fn;
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- soap_first_send_reminders: kondisi "hari ini" per baris rekap (alias d).
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.soap_first_send_reminders()'::regprocedure);
  IF d LIKE '%''Asia/Makassar''%' THEN
    d := replace(d, '(now() AT TIME ZONE ''Asia/Makassar'')::date', 'public.clinic_today(d.clinic_id)');
    EXECUTE d;
  END IF;
END $$;

-- feedback_wa_process_one: jam sapaan dihitung setelah baris antrean (dan kliniknya) diketahui.
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.feedback_wa_process_one(bigint)'::regprocedure);
  IF d LIKE '%v_hour int := extract(hour FROM (now() AT TIME ZONE ''Asia/Makassar''))::int;%' THEN
    d := replace(d, 'v_hour int := extract(hour FROM (now() AT TIME ZONE ''Asia/Makassar''))::int;', 'v_hour int;');
    d := regexp_replace(d, '(FOR UPDATE SKIP LOCKED;)', E'\\1\n  v_hour := extract(hour FROM public.clinic_local(now(), q.clinic_id))::int;');
    EXECUTE d;
  END IF;
END $$;

-- 2) Rekap harian & hitung ulang paket prepaid: tanggal "hari ini" per klinik, boleh dibatasi satu klinik.
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.generate_today_daily_recaps()'::regprocedure);
  IF d LIKE '%''Asia/Makassar''%' THEN
    EXECUTE 'DROP FUNCTION public.generate_today_daily_recaps()';
    d := replace(d, 'generate_today_daily_recaps()', 'generate_today_daily_recaps(p_clinic uuid DEFAULT NULL)');
    d := replace(d, 'v_today := (NOW() AT TIME ZONE ''Asia/Makassar'')::date;', 'v_today := public.clinic_today(p_clinic);');
    d := replace(d, 'WHERE d.recap_date > v_today', 'WHERE d.recap_date > public.clinic_today(d.clinic_id)' || E'\n    AND (p_clinic IS NULL OR d.clinic_id = p_clinic)');
    d := replace(d, 'AND (a.appointment_date AT TIME ZONE ''Asia/Makassar'')::date = v_today',
      'AND (a.appointment_date AT TIME ZONE public.clinic_tz(a.clinic_id))::date = public.clinic_today(a.clinic_id)' || E'\n      AND (p_clinic IS NULL OR a.clinic_id = p_clinic)');
    d := replace(d, 'v_recap_date := (rec.appointment_date AT TIME ZONE ''Asia/Makassar'')::date;', 'v_recap_date := (rec.appointment_date AT TIME ZONE public.clinic_tz(rec.clinic_id))::date;');
    EXECUTE d;
  END IF;

  d := pg_get_functiondef('public.recalc_prepaid_package_sessions()'::regprocedure);
  IF d LIKE '%''Asia/Makassar''%' THEN
    EXECUTE 'DROP FUNCTION public.recalc_prepaid_package_sessions()';
    d := replace(d, 'recalc_prepaid_package_sessions()', 'recalc_prepaid_package_sessions(p_clinic uuid DEFAULT NULL)');
    d := replace(d, '(now() AT TIME ZONE ''Asia/Makassar'')::date', 'public.clinic_today(d.clinic_id)');
    d := replace(d, 'WHERE d.prepaid_at IS NOT NULL', 'WHERE d.prepaid_at IS NOT NULL' || E'\n      AND (p_clinic IS NULL OR d.clinic_id = p_clinic)');
    EXECUTE d;
  END IF;
END $$;

-- 3) Pembuat antrean ulang tahun & peringatan paket: boleh dibatasi satu klinik.
DO $$
DECLARE d text; r record;
BEGIN
  d := pg_get_functiondef('public.generate_birthday_greetings()'::regprocedure);
  EXECUTE 'DROP FUNCTION public.generate_birthday_greetings()';
  d := replace(d, 'generate_birthday_greetings()', 'generate_birthday_greetings(p_clinic uuid DEFAULT NULL)');
  d := replace(d, 'AND p.status = ''aktif''', 'AND p.status = ''aktif''' || E'\n    AND (p_clinic IS NULL OR p.clinic_id = p_clinic)');
  EXECUTE d;

  d := pg_get_functiondef('public.generate_smart_package_expiry()'::regprocedure);
  EXECUTE 'DROP FUNCTION public.generate_smart_package_expiry()';
  d := replace(d, 'generate_smart_package_expiry()', 'generate_smart_package_expiry(p_clinic uuid DEFAULT NULL)');
  d := replace(d, 'AND p.status = ''aktif''', 'AND p.status = ''aktif''' || E'\n        AND (p_clinic IS NULL OR p.clinic_id = p_clinic)');
  EXECUTE d;
END $$;

-- Kirim ucapan ulang tahun hari ini (sebelumnya SQL langsung di cron), boleh dibatasi satu klinik.
CREATE OR REPLACE FUNCTION public.send_birthday_greetings(p_clinic uuid DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
  PERFORM send_follow_up_whatsapp(q.id)
  FROM follow_up_queue q
  WHERE q.follow_up_type = 'birthday_greeting'
    AND q.status = 'pending'
    AND q.scheduled_date = CURRENT_DATE
    AND (p_clinic IS NULL OR q.clinic_id = p_clinic);
END;
$function$;

-- 4) Jadwal harian per klinik (jam dinding zona klinik). Menggantikan cron berjam UTC tertanam.
CREATE TABLE IF NOT EXISTS public.clinic_job_schedule (
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  job_key   text NOT NULL,
  run_time  text NOT NULL CHECK (run_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  PRIMARY KEY (clinic_id, job_key)
);
ALTER TABLE public.clinic_job_schedule ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS clinic_job_schedule_owner ON public.clinic_job_schedule;
CREATE POLICY clinic_job_schedule_owner ON public.clinic_job_schedule
  FOR ALL TO authenticated
  USING (clinic_id = public.get_my_clinic_id() AND public.get_my_role() IN ('owner', 'super_admin'))
  WITH CHECK (clinic_id = public.get_my_clinic_id() AND public.get_my_role() IN ('owner', 'super_admin'));

COMMENT ON TABLE public.clinic_job_schedule IS
  'Jam harian job otomatis per klinik (HH:MM, zona waktu klinik). Tanpa baris = jam bawaan di clinic_daily_jobs_tick().';

-- Jam bawaan = jam WITA yang selama ini berlaku (cron UTC lama), kini dibaca di zona klinik.
CREATE OR REPLACE FUNCTION public.clinic_job_time(p_clinic uuid, p_job text)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE(
    (SELECT s.run_time FROM public.clinic_job_schedule s WHERE s.clinic_id = p_clinic AND s.job_key = p_job),
    CASE p_job
      WHEN 'recalc_prepaid'     THEN '00:05'
      WHEN 'daily_recaps'       THEN '00:10'
      WHEN 'package_expiry'     THEN '05:00'
      WHEN 'birthday_generate'  THEN '07:55'
      WHEN 'birthday_send'      THEN '09:00'
    END)
$function$;

CREATE OR REPLACE FUNCTION public.clinic_daily_jobs_tick()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  c record;
  v_now text;
BEGIN
  FOR c IN SELECT id FROM public.clinics LOOP
    v_now := public.clinic_now_hhmm(c.id);
    BEGIN
      IF v_now = public.clinic_job_time(c.id, 'recalc_prepaid')    THEN PERFORM public.recalc_prepaid_package_sessions(c.id); END IF;
      IF v_now = public.clinic_job_time(c.id, 'daily_recaps')      THEN PERFORM public.generate_today_daily_recaps(c.id); END IF;
      IF v_now = public.clinic_job_time(c.id, 'package_expiry')    THEN PERFORM public.generate_smart_package_expiry(c.id); END IF;
      IF v_now = public.clinic_job_time(c.id, 'birthday_generate') THEN PERFORM public.generate_birthday_greetings(c.id); END IF;
      IF v_now = public.clinic_job_time(c.id, 'birthday_send')     THEN PERFORM public.send_birthday_greetings(c.id); END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING '[clinic_daily_jobs_tick] klinik % gagal: %', c.id, SQLERRM; -- satu klinik gagal tidak menghentikan klinik lain
    END;
  END LOOP;
END;
$function$;

-- 5) Ganti cron berjam UTC dengan satu tick tiap menit.
DO $$
DECLARE j text;
BEGIN
  FOREACH j IN ARRAY ARRAY['generate_daily_recaps_midnight', 'recalc-prepaid-package-sessions',
                            'generate-birthday-0755-wita', 'send_birthday_greeting', 'generate-package-expiry']
  LOOP
    PERFORM cron.unschedule(j) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = j);
  END LOOP;
  PERFORM cron.schedule('clinic-daily-jobs-tick', '* * * * *', 'SELECT public.clinic_daily_jobs_tick()');
END $$;

-- 6) Hak akses: fungsi yang dibuat ulang memakai izin bawaan; pulihkan pembatasan recalc (service_role saja)
-- dan batasi fungsi baru (hanya cron / service_role, bukan anon & user login).
REVOKE ALL ON FUNCTION public.recalc_prepaid_package_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recalc_prepaid_package_sessions(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.clinic_daily_jobs_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clinic_daily_jobs_tick() TO service_role;
REVOKE ALL ON FUNCTION public.send_birthday_greetings(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_birthday_greetings(uuid) TO service_role;

-- 7) Batas waktu insentif SOAP (hari berikutnya 00:00) mengikuti zona klinik pemanggil.
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.get_recap_incentive_flags(uuid[])'::regprocedure);
  IF d LIKE '%''Asia/Makassar''%' THEN
    EXECUTE replace(d, '''Asia/Makassar''', 'public.clinic_tz(get_my_clinic_id())');
  END IF;
END $$;
