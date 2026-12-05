-- Tombol Setujui/Tolak di Telegram untuk pengajuan terapis/admin (grup "pengajuan"):
--   lv = izin terapis, sw = tukar shift, su = tukar jadwal Minggu, tp = template SOAP.
-- (Pengajuan pengecualian/override sudah punya tg_decide_override_id.)
--
-- Dua fungsi, HANYA untuk service role (dipanggil send-telegram dan telegram-webhook):
--  * tg_find_pending_request(p_text): cocokkan teks notifikasi owner dengan TEPAT SATU pengajuan yang masih
--    menunggu; bila nol atau lebih dari satu, kembalikan NULL (tanpa tombol; putuskan lewat aplikasi).
--  * tg_decide_request(p_kind, p_id, p_approve): jalankan fungsi review yang sudah ada dengan identitas owner
--    klinik untuk transaksi ini saja (pola sama dengan tg_decide_override_id). Logika bisnis tetap satu sumber.
-- Murni tambahan: tidak mengubah fungsi/tabel yang ada.

CREATE OR REPLACE FUNCTION public.tg_find_pending_request(p_text text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_clinic constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a';
  v_body text;
  m text[];
  v_ids uuid[];
BEGIN
  -- Teks: "🔔 <judul>\n<isi>"; yang dicocokkan adalah isinya.
  v_body := btrim(substring(replace(COALESCE(p_text, ''), E'\r', '') from E'\n(.*)$'));
  IF v_body IS NULL OR v_body = '' THEN RETURN NULL; END IF;

  -- Izin terapis
  m := regexp_match(v_body, '^(.+) mengajukan izin (.+) pada (\d{2}-\d{2}-\d{4})\. Menunggu persetujuan Anda\.');
  IF m IS NOT NULL THEN
    SELECT array_agg(id) INTO v_ids FROM therapist_leave_requests
    WHERE clinic_id = v_clinic AND status = 'pending'
      AND COALESCE(NULLIF(therapist_name, ''), 'Terapis') = m[1]
      AND leave_date = to_date(m[3], 'DD-MM-YYYY')
      AND (m[2] = 'seharian') = NOT COALESCE(is_partial, false);
    IF array_length(v_ids, 1) = 1 THEN
      RETURN jsonb_build_object('kind', 'lv', 'id', v_ids[1]);
    END IF;
    RETURN NULL;
  END IF;

  -- Tukar shift
  m := regexp_match(v_body, '^(.+) mengajukan tukar shift ke (.+) pada (\d{2}-\d{2}-\d{4})\. Menunggu persetujuan Anda\.');
  IF m IS NOT NULL THEN
    SELECT array_agg(id) INTO v_ids FROM therapist_shift_swap_requests
    WHERE clinic_id = v_clinic AND status = 'pending'
      AND COALESCE(NULLIF(therapist_name, ''), 'Terapis') = m[1]
      AND swap_date = to_date(m[3], 'DD-MM-YYYY');
    IF array_length(v_ids, 1) = 1 THEN
      RETURN jsonb_build_object('kind', 'sw', 'id', v_ids[1]);
    END IF;
    RETURN NULL;
  END IF;

  -- Tukar jadwal Minggu (sudah disetujui rekan, menunggu owner)
  m := regexp_match(v_body, '^(.+) tukar jadwal Minggu (\d{2}-\d{2}-\d{4}) dengan (.+) \(sudah disetujui .+\)\. Menunggu persetujuan Anda\.');
  IF m IS NOT NULL THEN
    SELECT array_agg(id) INTO v_ids FROM therapist_sunday_swap_requests
    WHERE clinic_id = v_clinic AND status = 'pending_owner'
      AND COALESCE(NULLIF(therapist_name, ''), 'Terapis') = m[1]
      AND swap_date = to_date(m[2], 'DD-MM-YYYY');
    IF array_length(v_ids, 1) = 1 THEN
      RETURN jsonb_build_object('kind', 'su', 'id', v_ids[1]);
    END IF;
    RETURN NULL;
  END IF;

  -- Template SOAP
  m := regexp_match(v_body, '^(.+) mengajukan perubahan template (Objective|Subjective) untuk (.+)\. Menunggu persetujuan Anda\.');
  IF m IS NOT NULL THEN
    SELECT array_agg(r.id) INTO v_ids FROM soap_template_change_requests r
    LEFT JOIN operational_options o ON o.id = r.diagnosis_id
    WHERE r.clinic_id = v_clinic AND r.status = 'pending'
      AND COALESCE(NULLIF(r.requested_by_name, ''), 'Terapis') = m[1]
      AND r.field = lower(m[2]) || '_template'
      AND COALESCE(o.label, 'diagnosa') = m[3];
    IF array_length(v_ids, 1) = 1 THEN
      RETURN jsonb_build_object('kind', 'tp', 'id', v_ids[1]);
    END IF;
    RETURN NULL;
  END IF;

  RETURN NULL;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.tg_decide_request(p_kind text, p_id uuid, p_approve boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_clinic constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a';
  v_owner uuid;
  v_status text;
  v_desc text;
  v_err text;
  v_note constant text := CASE WHEN p_approve THEN 'Disetujui lewat Telegram' ELSE 'Ditolak lewat Telegram' END;
BEGIN
  IF p_kind = 'lv' THEN
    SELECT status, 'Izin ' || COALESCE(NULLIF(therapist_name, ''), 'Terapis') || ' ' || to_char(leave_date, 'DD-MM-YYYY')
      INTO v_status, v_desc FROM therapist_leave_requests WHERE id = p_id AND clinic_id = v_clinic;
  ELSIF p_kind = 'sw' THEN
    SELECT status, 'Tukar shift ' || COALESCE(NULLIF(therapist_name, ''), 'Terapis') || ' ' || to_char(swap_date, 'DD-MM-YYYY')
      INTO v_status, v_desc FROM therapist_shift_swap_requests WHERE id = p_id AND clinic_id = v_clinic;
  ELSIF p_kind = 'su' THEN
    SELECT status, 'Tukar jadwal Minggu ' || COALESCE(NULLIF(therapist_name, ''), 'Terapis') || ' ' || to_char(swap_date, 'DD-MM-YYYY')
      INTO v_status, v_desc FROM therapist_sunday_swap_requests WHERE id = p_id AND clinic_id = v_clinic;
  ELSIF p_kind = 'tp' THEN
    SELECT status, 'Template SOAP ' || COALESCE(NULLIF(requested_by_name, ''), 'Terapis')
      INTO v_status, v_desc FROM soap_template_change_requests WHERE id = p_id AND clinic_id = v_clinic;
  ELSE
    RETURN '⚠️ Gagal: jenis pengajuan tidak dikenali.';
  END IF;

  IF v_status IS NULL THEN RETURN '⚠️ Gagal: pengajuan tidak ditemukan.'; END IF;
  IF v_status = 'approved' THEN RETURN 'ℹ️ Pengajuan ini sudah disetujui sebelumnya.' || E'\n' || v_desc; END IF;
  IF v_status = 'rejected' THEN RETURN 'ℹ️ Pengajuan ini sudah ditolak sebelumnya.' || E'\n' || v_desc; END IF;
  IF v_status NOT IN ('pending', 'pending_owner') THEN
    RETURN 'ℹ️ Pengajuan ini sudah diproses (status: ' || v_status || ').' || E'\n' || v_desc;
  END IF;

  SELECT u.id INTO v_owner FROM users u
  WHERE u.clinic_id = v_clinic AND u.role = 'owner' AND COALESCE(u.is_active, true)
  ORDER BY u.created_at LIMIT 1;
  IF v_owner IS NULL THEN RETURN '⚠️ Gagal: akun owner tidak ditemukan.'; END IF;

  -- Identitas owner hanya berlaku di transaksi ini (is_local = true).
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

  BEGIN
    IF p_kind = 'lv' THEN PERFORM review_therapist_leave_request(p_id, p_approve, v_note);
    ELSIF p_kind = 'sw' THEN PERFORM review_therapist_shift_swap_request(p_id, p_approve, v_note);
    ELSIF p_kind = 'su' THEN PERFORM review_sunday_swap_request(p_id, p_approve, v_note);
    ELSE PERFORM review_soap_template_request(p_id, p_approve, v_note);
    END IF;
  EXCEPTION WHEN others THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    RETURN '⚠️ Gagal ' || CASE WHEN p_approve THEN 'menyetujui' ELSE 'menolak' END || ': ' || v_err;
  END;

  RETURN CASE WHEN p_approve THEN '✅ Berhasil disetujui' ELSE '❌ Berhasil ditolak' END || E'\n' || v_desc;
END;
$fn$;

REVOKE ALL ON FUNCTION public.tg_find_pending_request(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_decide_request(text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_find_pending_request(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.tg_decide_request(text, uuid, boolean) TO service_role;
