-- Pesan otomatis (template pengingat, kwitansi, dokumen) ikut menentukan daftar inbox:
-- (1) percakapan dibuat otomatis saat pesan otomatis terkirim ke nomor yang belum punya percakapan,
-- (2) wa_inbox_threads memakai pesan otomatis untuk urutan & preview (hanya jalur Watzap/waba).

CREATE OR REPLACE FUNCTION public.wa_norm_phone(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN d LIKE '0%' THEN '62' || substr(d, 2)
              WHEN d LIKE '8%' THEN '62' || d
              ELSE d END
  FROM (SELECT regexp_replace(coalesce(p, ''), '\D', '', 'g') AS d) x;
$$;

CREATE OR REPLACE FUNCTION public.wa_ensure_conversation_from_auto()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j jsonb := to_jsonb(NEW);
  ph text;
  ok boolean;
BEGIN
  IF TG_TABLE_NAME = 'follow_up_queue' THEN
    ok := j->>'status' IN ('sent', 'completed') AND j->>'sent_at' IS NOT NULL;
    ph := coalesce(nullif(j->>'phone_number', ''), j->>'guest_phone');
  ELSIF TG_TABLE_NAME = 'invoice_wa_sends' THEN
    ok := j->>'status' = 'terkirim';
    ph := j->>'phone';
  ELSE
    ok := j->>'status' IN ('terkirim', 'menunggu_tombol', 'mengirim_dokumen');
    ph := j->>'phone';
  END IF;
  ph := public.wa_norm_phone(ph);
  IF ok AND length(ph) >= 9 AND (j->>'clinic_id') IS NOT NULL THEN
    INSERT INTO public.wa_inbox_conversations (clinic_id, wa_id)
    VALUES ((j->>'clinic_id')::uuid, ph)
    ON CONFLICT (clinic_id, wa_id) DO NOTHING;
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW; -- jangan pernah menggagalkan pengiriman pesan otomatis
END;
$$;

DROP TRIGGER IF EXISTS wa_auto_conv ON public.follow_up_queue;
CREATE TRIGGER wa_auto_conv AFTER INSERT OR UPDATE OF status ON public.follow_up_queue
  FOR EACH ROW EXECUTE FUNCTION public.wa_ensure_conversation_from_auto();
DROP TRIGGER IF EXISTS wa_auto_conv ON public.invoice_wa_sends;
CREATE TRIGGER wa_auto_conv AFTER INSERT OR UPDATE OF status ON public.invoice_wa_sends
  FOR EACH ROW EXECUTE FUNCTION public.wa_ensure_conversation_from_auto();
DROP TRIGGER IF EXISTS wa_auto_conv ON public.clinical_doc_deliveries;
CREATE TRIGGER wa_auto_conv AFTER INSERT OR UPDATE OF status ON public.clinical_doc_deliveries
  FOR EACH ROW EXECUTE FUNCTION public.wa_ensure_conversation_from_auto();

-- Backfill 30 hari terakhir
INSERT INTO public.wa_inbox_conversations (clinic_id, wa_id)
SELECT DISTINCT q.clinic_id, public.wa_norm_phone(coalesce(nullif(q.phone_number, ''), q.guest_phone))
FROM public.follow_up_queue q
WHERE q.status IN ('sent', 'completed') AND q.sent_at > now() - interval '30 days'
  AND q.clinic_id IS NOT NULL
  AND length(public.wa_norm_phone(coalesce(nullif(q.phone_number, ''), q.guest_phone))) >= 9
ON CONFLICT (clinic_id, wa_id) DO NOTHING;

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
  lead_status       text,
  lead_segment      text,
  staff_role        text,
  staff_name        text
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
  WITH s_msg AS (
    SELECT m.conversation_id AS cid, m.channel AS ch,
           max(m.created_at) AS last_at,
           max(m.created_at) FILTER (WHERE m.direction = 'in') AS last_in_at
    FROM public.wa_inbox_messages m
    WHERE m.clinic_id = v_clinic
    GROUP BY m.conversation_id, m.channel
  ),
  auto_all AS (
    SELECT public.wa_digits9(coalesce(nullif(q.phone_number, ''), q.guest_phone)) AS d9,
           q.sent_at AS at, q.message_content AS body, NULL::text AS st
    FROM public.follow_up_queue q
    WHERE q.clinic_id = v_clinic AND q.status IN ('sent', 'completed') AND q.sent_at > now() - interval '30 days'
      AND coalesce(q.is_duplicate, false) = false AND nullif(btrim(q.message_content), '') IS NOT NULL
    UNION ALL
    SELECT public.wa_digits9(i.phone), coalesce(i.resolved_at, i.created_at), '📄 Kwitansi terapi (PDF)', i.delivery_status
    FROM public.invoice_wa_sends i
    WHERE i.clinic_id = v_clinic AND i.status = 'terkirim' AND coalesce(i.resolved_at, i.created_at) > now() - interval '30 days'
    UNION ALL
    SELECT public.wa_digits9(d.phone), coalesce(d.resolved_at, d.created_at),
           '📄 ' || CASE d.doc_type WHEN 'surat_keterangan' THEN 'Surat keterangan' WHEN 'resume_medis' THEN 'Resume medis' ELSE 'Dokumen' END,
           NULL::text
    FROM public.clinical_doc_deliveries d
    WHERE d.clinic_id = v_clinic AND d.status IN ('terkirim', 'menunggu_tombol', 'mengirim_dokumen')
      AND coalesce(d.resolved_at, d.created_at) > now() - interval '30 days'
  ),
  auto_last AS (
    SELECT a.d9, max(a.at) AS last_at,
           (array_agg(a.body ORDER BY a.at DESC))[1] AS body,
           (array_agg(a.at ORDER BY a.at DESC))[1] AS body_at,
           (array_agg(a.st ORDER BY a.at DESC))[1] AS st
    FROM auto_all a WHERE a.d9 IS NOT NULL GROUP BY a.d9
  ),
  s AS (
    SELECT * FROM s_msg
    UNION ALL
    SELECT c.id, 'waba'::text, al.last_at, NULL::timestamptz
    FROM public.wa_inbox_conversations c
    JOIN auto_last al ON al.d9 = public.wa_digits9(c.wa_id)
    WHERE c.clinic_id = v_clinic
      AND NOT EXISTS (SELECT 1 FROM s_msg x WHERE x.cid = c.id AND x.ch = 'waba')
  ),
  staff AS (
    SELECT public.wa_digits9(sp.phone) AS d9,
           (array_agg(sp.role ORDER BY CASE sp.role WHEN 'terapis' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END))[1] AS role,
           (array_agg(sp.name ORDER BY CASE sp.role WHEN 'terapis' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END))[1] AS name
    FROM public.wa_staff_phones(v_clinic) sp
    GROUP BY 1
  ),
  base AS (
    SELECT c.*, s.ch, s.last_in_at,
           greatest(s.last_at, CASE WHEN s.ch = 'waba' THEN al.last_at END) AS last_at,
           CASE WHEN s.ch = 'waba' THEN al.last_at END AS auto_at,
           CASE WHEN s.ch = 'waba' THEN al.body END AS auto_body,
           CASE WHEN s.ch = 'waba' THEN al.st END AS auto_st,
           coalesce(
             c.patient_id,
             (SELECT p.id FROM public.patients p
               WHERE p.clinic_id = v_clinic
                 AND public.wa_digits9(p.phone) = public.wa_digits9(c.wa_id)
               ORDER BY p.full_name LIMIT 1)
           ) AS pid
    FROM s
    JOIN public.wa_inbox_conversations c ON c.id = s.cid AND c.clinic_id = v_clinic
    LEFT JOIN auto_last al ON al.d9 = public.wa_digits9(c.wa_id)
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
           nullif(btrim(st.name), ''),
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
         CASE WHEN st.role IS NOT NULL OR ld.cid IS NULL THEN NULL WHEN ld.is_due THEN 'followup' ELSE 'belum_booking' END,
         CASE WHEN st.role IS NOT NULL THEN NULL ELSE ld.segment END,
         st.role,
         st.name
  FROM base b
  LEFT JOIN public.patients pt ON pt.id = b.pid
  LEFT JOIN staff st ON st.d9 = public.wa_digits9(b.wa_id)
  LEFT JOIN lead ld ON ld.cid = b.id AND ld.ch = b.ch
  JOIN LATERAL (
    SELECT l.direction, l.body, l.status FROM (
      (SELECT x.direction, x.body, x.status, x.created_at AS ts
       FROM public.wa_inbox_messages x
       WHERE x.conversation_id = b.id AND x.channel = b.ch
       ORDER BY x.created_at DESC LIMIT 1)
      UNION ALL
      (SELECT 'out'::text,
              replace(b.auto_body, '[waktu]', 'Selamat ' ||
                CASE WHEN extract(hour FROM b.auto_at AT TIME ZONE 'Asia/Makassar') < 11 THEN 'Pagi'
                     WHEN extract(hour FROM b.auto_at AT TIME ZONE 'Asia/Makassar') < 15 THEN 'Siang'
                     WHEN extract(hour FROM b.auto_at AT TIME ZONE 'Asia/Makassar') < 18 THEN 'Sore'
                     ELSE 'Malam' END),
              coalesce(b.auto_st, 'sent'),
              b.auto_at
       WHERE b.auto_at IS NOT NULL)
    ) l
    ORDER BY l.ts DESC LIMIT 1
  ) lm ON true
  ORDER BY b.last_at DESC
  LIMIT greatest(1, least(coalesce(p_limit, 300), 1000));
END;
$$;

REVOKE ALL ON FUNCTION public.wa_inbox_threads(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_inbox_threads(uuid, integer) TO authenticated;
