-- Tambah kwitansi/invoice (invoice_wa_sends) dan dokumen klinis (clinical_doc_deliveries) ke pesan otomatis
-- yang tampil di thread inbox, lengkap dengan status centang (delivery_status).
DROP FUNCTION IF EXISTS public.wa_inbox_automated_messages(uuid, integer);
CREATE FUNCTION public.wa_inbox_automated_messages(p_conversation_id uuid, p_limit integer DEFAULT 100)
RETURNS TABLE (
  id              text,
  follow_up_type  text,
  body            text,
  sent_at         timestamptz,
  wa_message_id   text,
  delivery_status text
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
  SELECT * FROM (
    SELECT q.id::text AS id, q.follow_up_type, q.message_content AS body, q.sent_at, q.wa_message_id,
           NULL::text AS delivery_status
    FROM public.follow_up_queue q
    WHERE q.clinic_id = v_clinic
      AND q.status IN ('sent', 'completed')
      AND q.sent_at IS NOT NULL
      AND coalesce(q.is_duplicate, false) = false
      AND nullif(btrim(q.message_content), '') IS NOT NULL
      AND public.wa_digits9(coalesce(nullif(q.phone_number, ''), q.guest_phone)) = public.wa_digits9(v_wa)
    UNION ALL
    SELECT 'inv-' || s.id::text, 'invoice', '📄 Kwitansi terapi (PDF)',
           coalesce(s.resolved_at, s.created_at), s.wamid, s.delivery_status
    FROM public.invoice_wa_sends s
    WHERE s.clinic_id = v_clinic
      AND s.status = 'terkirim'
      AND public.wa_digits9(s.phone) = public.wa_digits9(v_wa)
    UNION ALL
    SELECT 'doc-' || d.id::text, 'clinical_doc',
           '📄 ' || CASE d.doc_type WHEN 'surat_keterangan' THEN 'Surat keterangan' WHEN 'resume_medis' THEN 'Resume medis' ELSE 'Dokumen' END
             || CASE WHEN d.status = 'menunggu_tombol' THEN ' (menunggu pasien menekan tombol)' ELSE '' END,
           coalesce(d.resolved_at, d.created_at), d.wamid, NULL::text
    FROM public.clinical_doc_deliveries d
    WHERE d.clinic_id = v_clinic
      AND d.status IN ('terkirim', 'menunggu_tombol', 'mengirim_dokumen')
      AND public.wa_digits9(d.phone) = public.wa_digits9(v_wa)
  ) u
  ORDER BY u.sent_at DESC
  LIMIT greatest(1, least(coalesce(p_limit, 100), 300));
END;
$$;

REVOKE ALL ON FUNCTION public.wa_inbox_automated_messages(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_inbox_automated_messages(uuid, integer) TO authenticated;
