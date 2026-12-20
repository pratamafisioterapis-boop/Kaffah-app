-- Rincian jadwal Admin vs AI per segmen pasien (lama / baru) dan per "closing".
--
-- closing  = pihak yang membuat jadwal (appointments.booking_source: 'ai_whatsapp' | 'admin').
-- murni    = hanya satu pihak yang membalas chat pasien sebelum jadwal dibuat.
-- campuran = pihak lain sudah membalas chat tersebut dulu (AI balas -> admin closing, atau
--            admin balas -> AI closing). Dihitung dari chat 24 jam sebelum jadwal dibuat.
-- lama     = pasien sudah pernah punya sesi terapi selesai (daily_recaps 'completed') sebelum
--            tanggal jadwal ini. Selain itu = baru. Konsisten dengan daftar Lead WA.
--
-- Balasan AI = pesan keluar tanpa sent_by dan tanpa origin (dikirim aplikasi/AI).
-- Balasan admin = sent_by terisi (dari aplikasi) atau origin 'admin_device' (diketik dari HP).
-- Pesan otomatis (follow-up) tidak ditulis ke wa_inbox_messages, jadi tidak ikut terhitung.

BEGIN;

CREATE OR REPLACE FUNCTION public.ai_vs_admin_breakdown(p_clinic_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role   text := (SELECT get_my_role());
  v_clinic uuid;
  v_since  timestamptz;
  v_result jsonb;
BEGIN
  IF v_role NOT IN ('owner', 'admin', 'super_admin') THEN
    RAISE EXCEPTION 'Tidak punya akses';
  END IF;
  v_clinic := coalesce(p_clinic_id, (SELECT get_my_clinic_id()));
  IF v_role <> 'super_admin' AND v_clinic IS DISTINCT FROM (SELECT get_my_clinic_id()) THEN
    RAISE EXCEPTION 'Tidak punya akses';
  END IF;

  SELECT min(a.created_at) INTO v_since
  FROM public.appointments a
  WHERE a.clinic_id = v_clinic AND a.booking_source = 'ai_whatsapp';
  IF v_since IS NULL THEN
    RETURN jsonb_build_object('since', NULL, 'rows', '[]'::jsonb);
  END IF;

  WITH ap AS (
    SELECT a.id, a.clinic_id, a.booking_source, a.created_at, a.appointment_date, a.status,
           a.patient_id, a.guest_phone, a.booker_phone, p.phone AS patient_phone
    FROM public.appointments a
    LEFT JOIN public.patients p ON p.id = a.patient_id
    WHERE a.clinic_id = v_clinic
      AND a.booking_source IN ('admin', 'ai_whatsapp')
      AND a.created_at >= v_since
  ),
  ph AS (
    -- nomor (9 digit terakhir) yang terkait dengan tiap jadwal
    SELECT ap.id AS appt_id, ap.clinic_id, d.d9
    FROM ap
    CROSS JOIN LATERAL (VALUES
      (public.wa_digits9(ap.guest_phone)),
      (public.wa_digits9(ap.booker_phone)),
      (public.wa_digits9(ap.patient_phone))
    ) AS d(d9)
    WHERE d.d9 IS NOT NULL
  ),
  conv AS (
    SELECT ap.id AS appt_id, c.id AS conv_id
    FROM ap
    JOIN public.wa_inbox_conversations c
      ON c.clinic_id = ap.clinic_id AND c.patient_id = ap.patient_id
    UNION
    SELECT ph.appt_id, c.id
    FROM ph
    JOIN public.wa_inbox_conversations c
      ON c.clinic_id = ph.clinic_id AND public.wa_digits9(c.wa_id) = ph.d9
  ),
  flags AS (
    SELECT ap.id AS appt_id,
           bool_or(m.sent_by IS NULL AND m.origin IS NULL) AS ai_replied,
           bool_or(m.sent_by IS NOT NULL OR m.origin = 'admin_device') AS admin_replied
    FROM ap
    JOIN conv ON conv.appt_id = ap.id
    JOIN public.wa_inbox_messages m
      ON m.conversation_id = conv.conv_id
     AND m.direction = 'out'
     AND m.created_at >= ap.created_at - interval '24 hours'
     AND m.created_at <= ap.created_at + interval '10 minutes'
    GROUP BY ap.id
  ),
  lama AS (
    SELECT ap.id AS appt_id
    FROM ap
    WHERE EXISTS (
      SELECT 1 FROM public.daily_recaps r
      WHERE r.clinic_id = ap.clinic_id AND r.status = 'completed'
        AND r.recap_date < (ap.appointment_date AT TIME ZONE 'Asia/Jakarta')::date
        AND ap.patient_id IS NOT NULL
        AND (r.patient_id = ap.patient_id OR r.actual_patient_id = ap.patient_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.daily_recaps r
      JOIN ph ON ph.appt_id = ap.id AND ph.d9 = public.wa_digits9(r.guest_phone)
      WHERE r.clinic_id = ap.clinic_id AND r.status = 'completed'
        AND r.recap_date < (ap.appointment_date AT TIME ZONE 'Asia/Jakarta')::date
    )
  ),
  cls AS (
    SELECT (ap.id IN (SELECT appt_id FROM lama)) AS is_lama,
           ap.booking_source,
           ap.status,
           CASE WHEN ap.booking_source = 'ai_whatsapp'
                THEN CASE WHEN coalesce(f.admin_replied, false) THEN 'campuran' ELSE 'murni' END
                ELSE CASE WHEN coalesce(f.ai_replied, false) THEN 'campuran' ELSE 'murni' END
           END AS kind
    FROM ap
    LEFT JOIN flags f ON f.appt_id = ap.id
  ),
  agg AS (
    SELECT CASE WHEN is_lama THEN 'lama' ELSE 'baru' END AS segment,
           booking_source AS source,
           kind,
           count(*)::int AS n,
           count(*) FILTER (WHERE status IN ('cancelled', 'no-show'))::int AS batal
    FROM cls
    GROUP BY 1, 2, 3
  )
  SELECT jsonb_build_object(
           'since', v_since,
           'rows', coalesce(jsonb_agg(jsonb_build_object(
                     'segment', segment, 'source', source, 'kind', kind, 'n', n, 'batal', batal
                   ) ORDER BY segment, source, kind), '[]'::jsonb))
  INTO v_result
  FROM agg;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_vs_admin_breakdown(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_vs_admin_breakdown(uuid) TO authenticated;

COMMIT;
