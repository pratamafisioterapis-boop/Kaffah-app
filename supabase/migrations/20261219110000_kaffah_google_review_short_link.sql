-- Link Google Review Kaffah per pasien. HOLD: jangan diterapkan sebelum contoh laporan disetujui Pak.
-- Untuk klinik Kaffah, submit_questionnaire_feedback tidak lagi mengembalikan URL writereview langsung,
-- melainkan link pendek https://kaffahphysio.id/g/<kode>. Edge function google-review-go mencatat
-- klik (kode -> google_review_clicks) lalu meneruskan ke target_url (snapshot URL saat link dibuat).
-- Klinik lain (Praxis) tetap mendapat URL writereview langsung seperti sebelumnya.

CREATE OR REPLACE FUNCTION public.submit_questionnaire_feedback(
  p_token text,
  p_rating smallint,
  p_comment text
)
RETURNS TABLE (success boolean, google_review_url text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.patient_feedback_links%ROWTYPE;
  v_place_id text;
  v_target text;
  v_code text;
  v_url text := NULL;
  v_kaffah constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid;
BEGIN
  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RETURN QUERY SELECT false, NULL::text;
    RETURN;
  END IF;

  SELECT * INTO v_link
  FROM public.patient_feedback_links
  WHERE token = p_token
    AND responded_at IS NULL
    AND clinic_id IN (
      'b25e8c29-6977-4e1b-b500-7629ec3aeb8a'::uuid,  -- Praxis
      v_kaffah                                         -- Kaffah
    )
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::text;
    RETURN;
  END IF;

  INSERT INTO public.patient_feedback_responses (link_id, clinic_id, patient_name, rating, comment)
  VALUES (v_link.id, v_link.clinic_id, v_link.patient_name, p_rating, NULLIF(TRIM(left(p_comment, 4000)), ''));

  UPDATE public.patient_feedback_links SET responded_at = now() WHERE id = v_link.id;

  SELECT google_place_id INTO v_place_id FROM public.clinics WHERE id = v_link.clinic_id;
  IF v_place_id IS NOT NULL AND TRIM(v_place_id) <> '' THEN
    v_target := 'https://search.google.com/local/writereview?placeid=' || v_place_id;

    IF v_link.clinic_id = v_kaffah THEN
      v_code := substr(md5(gen_random_uuid()::text), 1, 10);
      INSERT INTO public.google_review_links (code, clinic_id, feedback_link_id, patient_id, patient_name, target_url)
      VALUES (v_code, v_link.clinic_id, v_link.id, v_link.patient_id, v_link.patient_name, v_target);
      v_url := 'https://kaffahphysio.id/g/' || v_code;
    ELSE
      v_url := v_target;
    END IF;
  END IF;

  RETURN QUERY SELECT true, v_url;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_questionnaire_feedback(text, smallint, text) TO anon, authenticated;
