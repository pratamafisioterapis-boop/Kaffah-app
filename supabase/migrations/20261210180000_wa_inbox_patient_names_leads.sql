-- Inbox: nama pasien terdaftar (dicocokkan lewat nomor) + sapaan, penanda pasien baru, dan status lead.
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
  display_name      text,
  is_registered     boolean,
  patient_gender    text,
  lead_status       text,   -- 'followup' (sudah waktunya dihubungi) | 'belum_booking' | null
  lead_segment      text    -- 'lama' | 'baru' | null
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
  ),
  base AS (
    SELECT c.*, s.ch, s.last_at, s.last_in_at,
           coalesce(
             c.patient_id,
             (SELECT p.id FROM public.patients p
               WHERE p.clinic_id = v_clinic
                 AND public.wa_digits9(p.phone) = public.wa_digits9(c.wa_id)
               ORDER BY p.full_name LIMIT 1)
           ) AS pid
    FROM s
    JOIN public.wa_inbox_conversations c ON c.id = s.cid AND c.clinic_id = v_clinic
  ),
  lead AS (
    SELECT l.conversation_id AS cid, l.channel AS ch, l.segment, l.is_due
    FROM public.wa_leads_belum_booking(v_clinic) l
  )
  SELECT b.id, b.ch, b.wa_id, b.contact_name, b.pid,
         pt.full_name,
         b.last_at, lm.direction, left(lm.body, 160), lm.status, b.last_in_at,
         CASE WHEN lm.direction = 'in' THEN b.unread_count ELSE 0 END,
         coalesce(b.ai_handoff, false), coalesce(b.ai_paused, false),
         coalesce(b.last_in_at > now() - interval '24 hours', false),
         b.last_in_at + interval '24 hours',
         b.custom_name,
         coalesce(
           nullif(btrim(b.custom_name), ''),
           CASE WHEN pt.full_name IS NOT NULL THEN
             CASE
               WHEN pt.full_name ~* '^\s*(mas|mbak|mba|bapak|pak|ibu|bu)\s' THEN btrim(pt.full_name)
               WHEN lower(coalesce(pt.gender, '')) IN ('laki-laki', 'male', 'l', 'pria') THEN 'Mas ' || btrim(pt.full_name)
               WHEN lower(coalesce(pt.gender, '')) IN ('perempuan', 'female', 'p', 'wanita') THEN 'Mbak ' || btrim(pt.full_name)
               ELSE btrim(pt.full_name)
             END
           END,
           nullif(btrim(b.contact_name), ''),
           '+' || b.wa_id
         ),
         (pt.id IS NOT NULL),
         pt.gender::text,
         CASE WHEN ld.cid IS NULL THEN NULL WHEN ld.is_due THEN 'followup' ELSE 'belum_booking' END,
         ld.segment
  FROM base b
  LEFT JOIN public.patients pt ON pt.id = b.pid
  LEFT JOIN lead ld ON ld.cid = b.id AND ld.ch = b.ch
  JOIN LATERAL (
    SELECT x.direction, x.body, x.status
    FROM public.wa_inbox_messages x
    WHERE x.conversation_id = b.id AND x.channel = b.ch
    ORDER BY x.created_at DESC LIMIT 1
  ) lm ON true
  ORDER BY b.last_at DESC
  LIMIT greatest(1, least(coalesce(p_limit, 300), 1000));
END;
$$;

REVOKE ALL ON FUNCTION public.wa_inbox_threads(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_inbox_threads(uuid, integer) TO authenticated;
