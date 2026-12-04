-- Lanjutan 20261204140000: fungsi database yang menulis 'Asia/Makassar' langsung kini memakai zona waktu
-- klinik (clinics.timezone) lewat clinic_tz(). Untuk klinik WITA hasilnya identik dengan sebelumnya.
-- Fungsi tidak ditulis ulang manual: definisi yang ada dibaca (pg_get_functiondef), literal zona diganti,
-- lalu dipasang kembali. Fungsi yang literalnya tidak ditemukan dilewati.

-- Pembantu: zona waktu klinik dari id terapis / pasien / appointment / rekap / paket.
CREATE OR REPLACE FUNCTION public.therapist_tz(p_therapist uuid) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT public.clinic_tz((SELECT clinic_id FROM public.physiotherapists WHERE id = p_therapist))
$f$;
CREATE OR REPLACE FUNCTION public.patient_tz(p_patient uuid) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT public.clinic_tz((SELECT clinic_id FROM public.patients WHERE id = p_patient))
$f$;
CREATE OR REPLACE FUNCTION public.appointment_tz(p_appointment uuid) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT public.clinic_tz((SELECT clinic_id FROM public.appointments WHERE id = p_appointment))
$f$;
CREATE OR REPLACE FUNCTION public.recap_tz(p_recap uuid) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT public.clinic_tz((SELECT clinic_id FROM public.daily_recaps WHERE id = p_recap))
$f$;
CREATE OR REPLACE FUNCTION public.package_tz(p_package uuid) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT public.patient_tz((SELECT patient_id FROM public.package_tracking WHERE id = p_package))
$f$;

-- Versi publik untuk halaman booking tanpa login: hanya mengembalikan zona waktu klinik.
CREATE OR REPLACE FUNCTION public.public_clinic_timezone(p_clinic uuid) RETURNS text
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT public.clinic_tz(p_clinic)
$f$;
GRANT EXECUTE ON FUNCTION public.public_clinic_timezone(uuid) TO anon, authenticated;

-- Pesan konfirmasi booking: cabang Praxis -> zona klinik (zona sesi untuk klinik lain = Makassar, sama dengan clinic_tz bawaan).
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.trg_booking_insert_whatsapp()'::regprocedure);
  IF d LIKE '%AT TIME ZONE ''Asia/Jakarta''%' THEN
    d := regexp_replace(d,
      'IF v_clinic_id = c_praxis\s+THEN\s+v_local := NEW\.appointment_date AT TIME ZONE ''Asia/Jakarta'';\s+ELSE\s+v_local := NEW\.appointment_date AT TIME ZONE current_setting\(''TIMEZONE''\);\s+END IF;',
      'v_local := public.clinic_local(NEW.appointment_date, v_clinic_id);');
    EXECUTE d;
  ELSE
    RAISE NOTICE 'trg_booking_insert_whatsapp: cabang Jakarta tidak ditemukan, dilewati';
  END IF;
END $$;

DO $$
DECLARE
  m record;
  r record;
  d text;
BEGIN
  FOR m IN SELECT * FROM (VALUES
    ('booking_jenis_suffix',                      'public.clinic_tz(p.clinic_id)'),
    ('change_appointment_patient',                'public.clinic_tz(p_clinic_id)'),
    ('check_slot_availability',                   'public.therapist_tz(p_therapist_id)'),
    ('clinical_doc_send',                         'public.patient_tz(p_patient_id)'),
    ('create_appointment_safe',                   'public.clinic_tz(p_clinic_id)'),
    ('get_available_slots_with_status_by_date',   'public.clinic_tz(p_clinic_id)'),
    ('get_soap_deadline_notice',                  'public.therapist_tz(p_therapist_id)'),
    ('get_therapist_overdue_daily_soap_count',    'public.therapist_tz(p_therapist_id)'),
    ('hold_reminder_for_appointment',             'public.clinic_tz(p_clinic_id)'),
    ('homecare_shift_check',                      'public.therapist_tz(p_therapist_id)'),
    ('lookup_referral_reward',                    'public.patient_tz(p_patient_id)'),
    ('notify_booking_created',                    'public.clinic_tz(NEW.clinic_id)'),
    ('notify_booking_cancelled',                  'public.clinic_tz(NEW.clinic_id)'),
    ('notify_booking_rescheduled',                'public.clinic_tz(NEW.clinic_id)'),
    ('praxis_renew_package',                      'public.patient_tz(p_patient_id)'),
    ('prepay_package',                            'public.appointment_tz(p_appointment_id)'),
    ('recalculate_package_sessions',              'public.package_tz(p_package_id)'),
    ('record_reminder_text_reply',                'public.clinic_tz(p_clinic_id)'),
    ('refund_recap_overpayment',                  'public.recap_tz(p_recap_id)'),
    ('reschedule_appointment_safe',               'public.clinic_tz(p_clinic_id)'),
    ('set_recap_paid_date',                       'public.recap_tz(p_recap_id)'),
    ('shift_swap_booking_conflicts',              'public.therapist_tz(p_therapist_id)'),
    ('trg_appointment_confirmed_to_recap',        'public.clinic_tz(NEW.clinic_id)'),
    ('trg_appointment_insert_to_recap',           'public.clinic_tz(NEW.clinic_id)'),
    ('trg_appointment_update_recap',              'public.clinic_tz(NEW.clinic_id)'),
    ('trg_zzz_set_revenue_date',                  'public.clinic_tz(NEW.clinic_id)')
  ) AS t(fn, expr)
  LOOP
    FOR r IN
      SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = m.fn
    LOOP
      d := pg_get_functiondef(r.oid);
      IF d LIKE '%''Asia/Makassar''%' THEN
        EXECUTE replace(d, '''Asia/Makassar''', m.expr);
      ELSE
        RAISE NOTICE '% : literal zona tidak ditemukan, dilewati', m.fn;
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- Pembanding "jadwal sudah lewat": appointment_date (timestamptz) vs NOW() tidak butuh zona sama sekali.
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.trg_booking_insert_whatsapp()'::regprocedure);
  d := replace(d, 'NEW.appointment_date < (NOW() AT TIME ZONE ''Asia/Makassar'')', 'NEW.appointment_date < NOW()');
  EXECUTE d;
END $$;
