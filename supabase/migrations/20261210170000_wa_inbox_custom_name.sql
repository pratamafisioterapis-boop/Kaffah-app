-- Nama percakapan yang bisa diedit di Inbox. contact_name (nama profil WhatsApp) ditimpa webhook
-- setiap profil berubah, jadi nama buatan staf disimpan di kolom terpisah dan tidak pernah ditimpa.
-- Trigger wa_inbox_conversations_staff_update_guard hanya mengunci klinik/nomor/waktu pesan, sehingga
-- staf (owner/admin) boleh mengubah kolom ini lewat kebijakan UPDATE yang sudah ada.

ALTER TABLE public.wa_inbox_conversations
  ADD COLUMN IF NOT EXISTS custom_name text;

ALTER TABLE public.wa_inbox_conversations
  DROP CONSTRAINT IF EXISTS wa_inbox_conversations_custom_name_len;
ALTER TABLE public.wa_inbox_conversations
  ADD CONSTRAINT wa_inbox_conversations_custom_name_len CHECK (custom_name IS NULL OR length(custom_name) <= 80);

-- Kolom lama dipertahankan (urutan sama); custom_name & display_name ditambahkan di akhir.
DROP FUNCTION IF EXISTS public.wa_inbox_threads(uuid, integer);
CREATE FUNCTION public.wa_inbox_threads(p_clinic_id uuid DEFAULT NULL, p_limit integer DEFAULT 300)
RETURNS TABLE (
  conversation_id   uuid,
  channel           text,
  wa_id             text,
  contact_name      text,
  patient_id        uuid,
  patient_name      text,
  last_at           timestamptz,
  last_direction    text,
  last_preview      text,
  last_status       text,
  last_in_at        timestamptz,
  unread_count      integer,
  ai_handoff        boolean,
  ai_paused         boolean,
  window_open       boolean,
  window_closes_at  timestamptz,
  custom_name       text,
  display_name      text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role   text := (SELECT get_my_role());
  v_clinic uuid;
BEGIN
  IF v_role NOT IN ('owner', 'admin', 'super_admin') THEN
    RAISE EXCEPTION 'Tidak punya akses';
  END IF;
  v_clinic := coalesce(p_clinic_id, (SELECT get_my_clinic_id()));
  IF v_role <> 'super_admin' AND v_clinic IS DISTINCT FROM (SELECT get_my_clinic_id()) THEN
    RAISE EXCEPTION 'Tidak punya akses';
  END IF;

  RETURN QUERY
  WITH s AS (
    SELECT m.conversation_id AS cid, m.channel AS ch,
           max(m.created_at) AS last_at,
           max(m.created_at) FILTER (WHERE m.direction = 'in') AS last_in_at
    FROM public.wa_inbox_messages m
    WHERE m.clinic_id = v_clinic
    GROUP BY m.conversation_id, m.channel
  )
  SELECT c.id, s.ch, c.wa_id, c.contact_name, c.patient_id,
         (SELECT p.full_name FROM public.patients p WHERE p.id = c.patient_id),
         s.last_at, lm.direction, left(lm.body, 160), lm.status, s.last_in_at,
         CASE WHEN lm.direction = 'in' THEN c.unread_count ELSE 0 END,
         coalesce(c.ai_handoff, false), coalesce(c.ai_paused, false),
         coalesce(s.last_in_at > now() - interval '24 hours', false),
         s.last_in_at + interval '24 hours',
         c.custom_name,
         coalesce(
           nullif(btrim(c.custom_name), ''),
           (SELECT p.full_name FROM public.patients p WHERE p.id = c.patient_id),
           nullif(btrim(c.contact_name), ''),
           '+' || c.wa_id
         )
  FROM s
  JOIN public.wa_inbox_conversations c ON c.id = s.cid AND c.clinic_id = v_clinic
  JOIN LATERAL (
    SELECT x.direction, x.body, x.status
    FROM public.wa_inbox_messages x
    WHERE x.conversation_id = s.cid AND x.channel = s.ch
    ORDER BY x.created_at DESC LIMIT 1
  ) lm ON true
  ORDER BY s.last_at DESC
  LIMIT greatest(1, least(coalesce(p_limit, 300), 1000));
END;
$$;

REVOKE ALL ON FUNCTION public.wa_inbox_threads(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_inbox_threads(uuid, integer) TO authenticated;
