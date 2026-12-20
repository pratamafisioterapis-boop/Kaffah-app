-- Bayar di muka untuk kunjungan reguler 1x (bukan paket).
-- Nominal tetap Rp 200.000 (tarif reguler), tidak ikut diagnosa saat terapi.
-- Tidak membuat package_tracking: recap memakai package_type 'REGULER' seperti kunjungan biasa.
-- DRAFT: belum diuji dan belum diterapkan ke database mana pun.

-- 1. Harga reguler di tipe_paket (baris REGULER yang sudah ada, sebelumnya price null).
UPDATE public.operational_options
SET price = 200000
WHERE clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid
  AND category = 'tipe_paket'
  AND label = 'REGULER'
  AND price IS NULL;

-- 2. soap_first_compute: nominal reguler yang sudah dibayar di muka dikunci.
CREATE OR REPLACE FUNCTION public.soap_first_compute(
  d public.daily_recaps,
  p_prior_amount numeric,
  p_package_label text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  cfg record;
  v_is_hc boolean;
  v_hc_time text;
  v_label text;
  v_type_id uuid;
  v_hc boolean;
  v_followup boolean;
  v_soap_done boolean;
  v_unlock boolean;
  v_needs_soap boolean;
  v_prepay boolean := COALESCE(current_setting('app.prepay', true), '') = 'on';
  -- Kunjungan reguler yang sudah dibayar di muka: nominal dikunci (Rp 200.000).
  v_reg_prepaid boolean := (d.prepaid_at IS NOT NULL AND upper(btrim(COALESCE(d.package_type, ''))) = 'REGULER');
  v_pkg_label text;
  v_pkg_sessions integer;
  v_pkg_price numeric;
  v_is_purchase boolean := false;
  v_is_ru boolean := false;
  v_pkg_hc boolean := false;
  v_is_hc_pkg boolean := false;
  v_base numeric;
  v_surcharge numeric := 0;
  v_total numeric;
  v_err text;
  v_adjust numeric;
  v_neb_mask numeric := 0;
  v_neb_drug numeric := 0;
  v_neb jsonb;
  v_neb_found boolean := false;
  v_neb_base_used boolean := false;
  v_birth date;
  v_age integer;
  v_student_price numeric;
  v_student boolean := false;
  v_reg_base numeric;
  v_student_delta numeric := 0;
  v_has_disc boolean;
BEGIN
  SELECT * INTO cfg FROM soap_first_settings s WHERE s.clinic_id = d.clinic_id;
  IF NOT FOUND OR NOT cfg.enabled OR d.recap_date < cfg.start_date THEN
    RETURN jsonb_build_object('active', false);
  END IF;

  SELECT a.is_homecare, a.homecare_time_type INTO v_is_hc, v_hc_time
  FROM appointments a WHERE a.id = d.appointment_id;

  v_hc := COALESCE(v_is_hc, false);
  v_followup := d.package_tracking_id IS NOT NULL AND COALESCE(p_prior_amount, 0) = 0;
  v_soap_done := d.soap_completed_at IS NOT NULL;
  v_unlock := EXISTS (
    SELECT 1 FROM soap_overrides o
    WHERE o.recap_id = d.id AND o.kind = 'payment_unlock' AND o.status = 'approved'
  );
  -- Bayar di muka: pembayaran terjadi sebelum terapi, jadi SOAP/TTV belum mungkin ada.
  -- Kunjungan reguler yang sudah dibayar juga tidak menunggu SOAP untuk nominalnya.
  v_needs_soap := (NOT v_hc) AND (NOT v_followup) AND (NOT v_prepay) AND (NOT v_reg_prepaid);

  v_label := soap_first_derive_label(d.clinic_id, d.special_type, v_hc, v_hc_time, d.xtratime, d.diagnosis);
  IF v_label IS NOT NULL THEN
    SELECT o.id INTO v_type_id FROM operational_options o
    WHERE o.clinic_id = d.clinic_id AND o.category = 'patient_type' AND o.label = v_label LIMIT 1;
  END IF;

  IF p_package_label IS NOT NULL AND lower(btrim(p_package_label)) NOT IN ('', 'reguler') THEN
    SELECT o.label, o.session_count, o.price, COALESCE(o.is_homecare, false) INTO v_pkg_label, v_pkg_sessions, v_pkg_price, v_pkg_hc
    FROM operational_options o
    WHERE o.clinic_id = d.clinic_id AND o.category = 'tipe_paket' AND lower(o.label) = lower(btrim(p_package_label))
    LIMIT 1;
    IF COALESCE(v_pkg_sessions, 0) > 1 AND d.package_tracking_id IS NULL THEN
      v_is_purchase := true;
      -- Paket RU: boleh untuk diagnosa apa pun, tanpa tambahan 2 keluhan.
      v_is_ru := v_pkg_label ILIKE '% RU';
      -- Paket homecare: harga flat, tanpa syarat jumlah keluhan.
      v_is_hc_pkg := v_pkg_hc;
    END IF;
  END IF;

  IF v_needs_soap AND NOT v_soap_done AND NOT v_unlock THEN
    v_err := 'SOAP belum diisi oleh terapis. Pembayaran terkunci sampai SOAP selesai.';
  ELSIF NOT v_prepay AND NOT v_hc
        AND d.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid
        AND NOT EXISTS (SELECT 1 FROM recap_vital_signs rv WHERE rv.recap_id = d.id) THEN
    v_err := 'TTV (tanda vital) belum diisi. Isi TTV di detail recap sebelum invoice dapat dikirim.';
  ELSIF d.special_type = 'free' THEN
    v_base := 0;
  ELSIF v_reg_prepaid THEN
    v_base := d.amount;
  ELSIF v_is_hc_pkg AND NOT v_hc THEN
    v_err := 'Paket homecare hanya untuk appointment homecare.';
  ELSIF v_is_ru OR v_is_hc_pkg THEN
    IF v_pkg_price IS NULL THEN
      v_err := 'Harga paket "' || v_pkg_label || '" belum diatur owner.';
    ELSE
      v_base := v_pkg_price;
    END IF;
  ELSIF v_label IS NULL THEN
    IF v_hc THEN
      v_err := 'Pilih homecare di dalam atau di luar jam kerja pada appointment terlebih dahulu.';
    ELSE
      v_err := 'Tipe pasien belum dapat ditentukan karena diagnosa belum diisi terapis.';
    END IF;
  ELSIF v_is_purchase THEN
    IF v_label NOT IN ('NORMAL', 'DUA KELUHAN') THEN
      v_err := 'Paket hanya untuk pasien 1 atau 2 keluhan.';
    ELSIF v_pkg_price IS NULL THEN
      v_err := 'Harga paket "' || v_pkg_label || '" belum diatur owner.';
    ELSE
      v_base := v_pkg_price;
      IF v_label = 'DUA KELUHAN' THEN
        v_surcharge := cfg.two_complaint_package_surcharge * v_pkg_sessions;
      END IF;
    END IF;
  ELSE
    SELECT p.price INTO v_base FROM clinic_service_prices p
    WHERE p.clinic_id = d.clinic_id AND p.patient_type_id = v_type_id;

    -- Promo pelajar/anak otomatis: sesi tunggal, usia <= batas, bukan homecare/konsultasi/free.
    v_student_price := CASE v_label
      WHEN 'NORMAL' THEN cfg.student_price_normal
      WHEN 'XTRATIME' THEN cfg.student_price_normal
      WHEN 'DUA KELUHAN' THEN cfg.student_price_two_complaints
      WHEN 'XTRATIME+DUA KELUHAN' THEN cfg.student_price_two_complaints
      WHEN 'RECOVERY' THEN cfg.student_price_recovery
      WHEN 'RECOVERY+TREATMENT' THEN cfg.student_price_recovery_treatment
      ELSE 0
    END;
    -- Promo pelajar tidak digabung dengan diskon/reward lain: bila kasir memilih diskon (ultah, welcome,
    -- referral, manual), harga promo pelajar gugur dan harga normal + diskon pilihan yang dipakai.
    v_has_disc := d.referral_reward_id IS NOT NULL
      OR d.birthday_reward_year IS NOT NULL
      OR COALESCE(d.welcome_reward_used, false)
      OR NULLIF(btrim(COALESCE(d.discount_label, '')), '') IS NOT NULL;
    v_reg_base := v_base;
    IF COALESCE(v_student_price, 0) > 0 AND NOT v_hc AND d.special_type IS NULL AND NOT v_has_disc THEN
      SELECT pt.birth_date INTO v_birth FROM patients pt
      WHERE pt.id = COALESCE(d.actual_patient_id, d.patient_id);
      IF v_birth IS NOT NULL THEN
        v_age := EXTRACT(YEAR FROM age(d.recap_date, v_birth))::integer;
        IF v_age >= 0 AND v_age <= cfg.student_max_age THEN
          v_base := v_student_price;
          v_student := true;
          v_student_delta := COALESCE(v_reg_base, v_student_price) - v_student_price;
        END IF;
      END IF;
    END IF;

    IF v_base IS NULL THEN
      v_err := 'Harga untuk tipe "' || v_label || '" belum diatur owner.';
    END IF;
  END IF;

  -- Penyesuaian nominal yang sudah disetujui owner.
  SELECT NULLIF(o.payload ->> 'amount', '')::numeric INTO v_adjust
  FROM soap_overrides o
  WHERE o.recap_id = d.id AND o.kind = 'amount_adjust' AND o.status = 'approved'
  ORDER BY o.decided_at DESC NULLS LAST LIMIT 1;
  IF v_adjust IS NOT NULL AND v_err IS NULL THEN
    v_base := v_adjust;
    v_surcharge := 0;
  END IF;

  -- Nebulizer: (1) diagnosa tunggal + Plan memuat Nebulizer -> harga dasar nebulizer menggantikan
  -- harga tipe pasien; (2) masker / obat dari klinik yang dicentang terapis ditambahkan.
  -- Tidak berlaku untuk pembelian paket (harga paket flat), homecare, pasien Free, kunjungan reguler
  -- yang sudah dibayar di muka, dan nominal yang sudah disesuaikan owner (nominal itu sudah final).
  IF v_err IS NULL AND v_base IS NOT NULL AND v_adjust IS NULL
     AND d.special_type IS DISTINCT FROM 'free'
     AND NOT v_is_purchase AND NOT v_is_ru AND NOT v_is_hc_pkg AND NOT v_reg_prepaid THEN
    SELECT true, m.plan_data -> 'nebulizer' INTO v_neb_found, v_neb
    FROM medical_records m
    WHERE m.daily_recap_id = d.id
      AND m.plan_data -> 'epa' @> '["Nebulizer"]'::jsonb
    ORDER BY m.created_at DESC
    LIMIT 1;
    v_neb_found := COALESCE(v_neb_found, false);
    IF v_neb_found AND NOT v_hc AND COALESCE(cfg.nebulizer_base_price, 0) > 0
       AND COALESCE(array_length(soap_first_diag_ids(d.diagnosis), 1), 0) = 1 THEN
      v_base := cfg.nebulizer_base_price;
      v_neb_base_used := true;
    END IF;
    IF v_neb IS NOT NULL THEN
      IF (v_neb ->> 'mask') = 'true' THEN v_neb_mask := COALESCE(cfg.nebulizer_mask_price, 0); END IF;
      IF (v_neb ->> 'drug') = 'true' THEN v_neb_drug := COALESCE(cfg.nebulizer_drug_price, 0); END IF;
    END IF;
  END IF;

  IF v_adjust IS NOT NULL OR v_neb_base_used THEN v_student_delta := 0; END IF;

  v_total := CASE WHEN v_base IS NULL THEN NULL ELSE v_base + v_surcharge + v_neb_mask + v_neb_drug END;

  RETURN jsonb_build_object(
    'active', true,
    'error', v_err,
    'soap_done', v_soap_done,
    'followup', v_followup,
    'homecare', v_hc,
    'needs_soap', v_needs_soap,
    'unlocked_by_override', v_unlock,
    'type_label', v_label,
    'type_id', v_type_id,
    'is_purchase', v_is_purchase,
    'package_sessions', v_pkg_sessions,
    'base', v_base,
    'surcharge', v_surcharge,
    'student_promo', v_student,
    'student_age', v_age,
    'nebulizer_base_applied', v_neb_base_used,
    'nebulizer_mask', v_neb_mask,
    'nebulizer_drug', v_neb_drug,
    'total', v_total,
    'regular_total', CASE WHEN v_total IS NULL THEN NULL ELSE v_total + v_student_delta END,
    'package_allowed', (COALESCE(v_label IN ('NORMAL', 'DUA KELUHAN'), false) OR v_is_ru OR v_is_hc_pkg)
  );
END;
$fn$;

-- 3. RPC bayar di muka untuk kunjungan reguler 1x (tanpa package_tracking).
CREATE OR REPLACE FUNCTION public.prepay_regular_visit(
  p_appointment_id uuid,
  p_payment_method text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_role text := get_my_role();
  v_clinic uuid := get_my_clinic_id();
  a appointments;
  v_today date := (now() AT TIME ZONE 'Asia/Makassar')::date;
  v_appt_date date;
  v_price numeric;
  v_pm_label text;
  v_pm_bank uuid;
  v_therapist_name text;
  v_recap_id uuid := gen_random_uuid();
  r daily_recaps;
BEGIN
  IF v_role IS NULL OR v_role NOT IN ('admin', 'clinic_admin', 'owner', 'super_admin') THEN
    RAISE EXCEPTION 'Anda tidak punya izin untuk mencatat pembayaran di muka.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO a FROM appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment tidak ditemukan.';
  END IF;
  IF v_role <> 'super_admin' AND a.clinic_id IS DISTINCT FROM v_clinic THEN
    RAISE EXCEPTION 'Appointment bukan milik klinik Anda.' USING ERRCODE = '42501';
  END IF;

  IF a.status NOT IN ('confirmed', 'rescheduled') THEN
    RAISE EXCEPTION 'Appointment harus berstatus terkonfirmasi.';
  END IF;
  IF a.patient_id IS NULL THEN
    RAISE EXCEPTION 'Pembayaran di muka hanya untuk pasien terdaftar (bukan tamu).';
  END IF;

  v_appt_date := (a.appointment_date AT TIME ZONE 'Asia/Makassar')::date;
  IF v_appt_date <= v_today THEN
    RAISE EXCEPTION 'Appointment ini hari ini atau sudah lewat. Catat pembayaran lewat Daily Recap seperti biasa.';
  END IF;

  IF EXISTS (SELECT 1 FROM daily_recaps WHERE appointment_id = a.id) THEN
    RAISE EXCEPTION 'Appointment ini sudah memiliki recap.';
  END IF;

  -- Harga reguler diambil dari baris REGULER di tipe_paket (tarif 1x, bukan paket).
  SELECT o.price INTO v_price FROM operational_options o
  WHERE o.clinic_id = a.clinic_id AND o.category = 'tipe_paket'
    AND COALESCE(o.is_active, true)
    AND upper(btrim(o.label)) = 'REGULER'
  LIMIT 1;
  IF v_price IS NULL THEN
    RAISE EXCEPTION 'Harga kunjungan reguler belum diatur owner.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM package_tracking pt
    WHERE pt.patient_id = a.patient_id AND pt.status IN ('aktif', 'pending', 'diperpanjang')
  ) THEN
    RAISE EXCEPTION 'Pasien masih memiliki paket aktif / pending.';
  END IF;

  SELECT o.label, o.bank_account_id INTO v_pm_label, v_pm_bank
  FROM operational_options o
  WHERE o.clinic_id = a.clinic_id AND o.category = 'payment_method'
    AND COALESCE(o.is_active, true)
    AND lower(o.label) = lower(btrim(p_payment_method))
    AND lower(o.label) <> 'package'
  LIMIT 1;
  IF v_pm_label IS NULL THEN
    RAISE EXCEPTION 'Metode pembayaran "%" tidak valid.', p_payment_method;
  END IF;

  SELECT name INTO v_therapist_name FROM physiotherapists WHERE id = a.therapist_id;

  PERFORM set_config('app.soap_first_rpc', 'on', true);
  PERFORM set_config('app.prepay', 'on', true);

  INSERT INTO daily_recaps (
    id, appointment_id, patient_id, therapist_id, therapist_name, patient_type,
    recap_date, created_at, updated_at, status, guest_name, guest_phone, clinic_id
  ) VALUES (
    v_recap_id, a.id, a.patient_id, a.therapist_id, v_therapist_name, 'registered',
    v_appt_date, now(), now(), a.status, a.guest_name, a.guest_phone, a.clinic_id
  );

  UPDATE daily_recaps
  SET package_type = 'REGULER',
      payment_method = v_pm_label,
      bank_account_id = v_pm_bank,
      amount = v_price,
      prepaid_at = now(),
      updated_at = now()
  WHERE id = v_recap_id
  RETURNING * INTO r;

  PERFORM set_config('app.prepay', 'off', true);
  PERFORM set_config('app.soap_first_rpc', 'off', true);

  IF r.invoice_created_at IS NULL THEN
    RAISE EXCEPTION 'Pembayaran di muka gagal dicatat (invoice tidak terbentuk).';
  END IF;

  RETURN jsonb_build_object(
    'recap_id', r.id,
    'amount', r.amount,
    'payment_method', r.payment_method,
    'receipt_number', r.receipt_number,
    'paid_at', r.invoice_created_at,
    'therapy_date', r.recap_date
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.prepay_regular_visit(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepay_regular_visit(uuid, text) TO authenticated;
