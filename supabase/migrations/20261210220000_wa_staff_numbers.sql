-- Nomor HP terapis dan admin/owner: ditandai di inbox, dikecualikan dari lead, dan diabaikan asisten AI.

-- 1) Daftar nomor staf per klinik (format 62...). Tidak dapat dipanggil langsung oleh klien.
CREATE OR REPLACE FUNCTION public.wa_staff_phones(p_clinic_id uuid)
RETURNS TABLE (phone text, role text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH raw AS (
    SELECT regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') AS d, 'terapis'::text AS role, p.name::text AS name
    FROM public.physiotherapists p
    WHERE p.clinic_id = p_clinic_id AND coalesce(p.is_active, true)
    UNION ALL
    SELECT regexp_replace(coalesce(u.phone, ''), '\D', '', 'g'),
           CASE WHEN u.role = 'owner' THEN 'owner' ELSE 'admin' END,
           u.full_name::text
    FROM public.users u
    WHERE u.clinic_id = p_clinic_id AND coalesce(u.is_active, true)
      AND u.role IN ('owner', 'admin', 'clinic_admin')
  )
  SELECT CASE WHEN d LIKE '0%' THEN '62' || substr(d, 2)
              WHEN d LIKE '8%' THEN '62' || d
              ELSE d END AS phone, role, name
  FROM raw WHERE length(d) >= 9;
$$;
REVOKE ALL ON FUNCTION public.wa_staff_phones(uuid) FROM PUBLIC, anon, authenticated;

-- 2) AI mengabaikan nomor staf: tambahkan ke wa_ai_settings.ignored_phones (daftar manual tetap utuh).
CREATE OR REPLACE FUNCTION public.wa_sync_staff_ignored(p_clinic_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.wa_ai_settings s
  SET ignored_phones = coalesce(s.ignored_phones, '{}'::text[]) || coalesce((
    SELECT array_agg(DISTINCT sp.phone)
    FROM public.wa_staff_phones(p_clinic_id) sp
    WHERE NOT EXISTS (
      SELECT 1 FROM unnest(coalesce(s.ignored_phones, '{}'::text[])) ig
      WHERE public.wa_digits9(ig) = public.wa_digits9(sp.phone)
    )
  ), '{}'::text[])
  WHERE s.clinic_id = p_clinic_id;
END;
$$;
REVOKE ALL ON FUNCTION public.wa_sync_staff_ignored(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.wa_staff_phone_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.clinic_id IS NOT NULL THEN
    PERFORM public.wa_sync_staff_ignored(NEW.clinic_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS wa_staff_phone_sync ON public.physiotherapists;
CREATE TRIGGER wa_staff_phone_sync AFTER INSERT OR UPDATE OF phone, is_active ON public.physiotherapists
  FOR EACH ROW EXECUTE FUNCTION public.wa_staff_phone_trigger();
DROP TRIGGER IF EXISTS wa_staff_phone_sync ON public.users;
CREATE TRIGGER wa_staff_phone_sync AFTER INSERT OR UPDATE OF phone, role, is_active ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.wa_staff_phone_trigger();

SELECT public.wa_sync_staff_ignored(clinic_id) FROM public.wa_ai_settings;

-- 3) Staf bukan lead: wa_leads_belum_booking sudah mengecualikan ignored_phones (disinkronkan di atas).

-- 4) wa_inbox_threads: tambah staff_role / staff_name; staf tidak diberi status lead.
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
  WITH s AS (
    SELECT m.conversation_id AS cid, m.channel AS ch,
           max(m.created_at) AS last_at,
           max(m.created_at) FILTER (WHERE m.direction = 'in') AS last_in_at
    FROM public.wa_inbox_messages m
    WHERE m.clinic_id = v_clinic
    GROUP BY m.conversation_id, m.channel
  ),
  staff AS (
    SELECT public.wa_digits9(sp.phone) AS d9,
           (array_agg(sp.role ORDER BY CASE sp.role WHEN 'terapis' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END))[1] AS role,
           (array_agg(sp.name ORDER BY CASE sp.role WHEN 'terapis' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END))[1] AS name
    FROM public.wa_staff_phones(v_clinic) sp
    GROUP BY 1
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
