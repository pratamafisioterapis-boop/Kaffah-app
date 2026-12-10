-- Pesan otomatis klinik (template Watzap: pengingat terapi, konfirmasi booking, ulang tahun, paket, reward, dll.)
-- tidak pernah ditulis ke wa_inbox_messages; yang tersimpan hanya di follow_up_queue. RPC ini menyajikannya
-- untuk satu percakapan supaya tampil di thread inbox TANPA menyentuh wa_inbox_messages
-- (wa-ai-reply menganggap pesan keluar setelah pesan pasien sebagai "admin sudah membalas").
CREATE OR REPLACE FUNCTION public.wa_inbox_automated_messages(p_conversation_id uuid, p_limit integer DEFAULT 100)
RETURNS TABLE (
  id            uuid,
  follow_up_type text,
  body          text,
  sent_at       timestamptz,
  wa_message_id text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role   text := (SELECT get_my_role());
  v_clinic uuid;
  v_wa     text;
BEGIN
  IF v_role NOT IN ('owner', 'admin', 'super_admin') THEN
    RAISE EXCEPTION 'Tidak punya akses';
  END IF;
  SELECT c.clinic_id, c.wa_id INTO v_clinic, v_wa
  FROM public.wa_inbox_conversations c WHERE c.id = p_conversation_id;
  IF v_clinic IS NULL THEN RETURN; END IF;
  IF v_role <> 'super_admin' AND v_clinic IS DISTINCT FROM (SELECT get_my_clinic_id()) THEN
    RAISE EXCEPTION 'Tidak punya akses';
  END IF;

  RETURN QUERY
  SELECT q.id, q.follow_up_type, q.message_content, q.sent_at, q.wa_message_id
  FROM public.follow_up_queue q
  WHERE q.clinic_id = v_clinic
    AND q.status IN ('sent', 'completed')
    AND q.sent_at IS NOT NULL
    AND coalesce(q.is_duplicate, false) = false
    AND nullif(btrim(q.message_content), '') IS NOT NULL
    AND public.wa_digits9(coalesce(nullif(q.phone_number, ''), q.guest_phone)) = public.wa_digits9(v_wa)
  ORDER BY q.sent_at DESC
  LIMIT greatest(1, least(coalesce(p_limit, 100), 300));
END;
$$;

REVOKE ALL ON FUNCTION public.wa_inbox_automated_messages(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_inbox_automated_messages(uuid, integer) TO authenticated;
