-- Lead WhatsApp yang sudah bertanya tetapi belum membuat appointment (Fase 1: daftar + kirim manual).
--
-- Tidak ada perubahan pada webhook, inbox, maupun AI. Daftar dihitung dari data yang sudah ada:
--   wa_inbox_conversations / wa_inbox_messages (channel 'waba' = Watzap, 'bablast' = Bablast/Kimmy)
--   appointments, daily_recaps (status 'completed' = sesi terapi benar-benar terjadi), waiting_list.
-- Satu percakapan bisa menghubungi KEDUA nomor, jadi lead dihitung per (percakapan, nomor).
--
-- Aturan jeda sentuhan: sentuhan 1 = 3 jam setelah chat bermakna terakhir pasien, sentuhan 2 = 1 hari
-- setelah sentuhan 1, sentuhan 3 = 3 hari setelah sentuhan 2. Setelah 3 sentuhan lead keluar dari daftar.
-- Pasien membalas lagi (pesan bermakna baru) => hitungan sentuhan mulai dari nol.

BEGIN;

CREATE TABLE IF NOT EXISTS public.wa_lead_touches (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.wa_inbox_conversations(id) ON DELETE CASCADE,
  channel         text NOT NULL CHECK (channel IN ('waba', 'bablast')),
  kind            text NOT NULL DEFAULT 'sent' CHECK (kind IN ('sent', 'closed')),
  touch_no        smallint,
  message         text,
  sent_by         uuid,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_lead_touches_conv
  ON public.wa_lead_touches (conversation_id, channel, created_at DESC);

ALTER TABLE public.wa_lead_touches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS wa_lead_touches_select ON public.wa_lead_touches;
CREATE POLICY wa_lead_touches_select ON public.wa_lead_touches FOR SELECT TO authenticated
  USING (
    (SELECT get_my_role()) = 'super_admin'
    OR ((SELECT get_my_role()) IN ('owner', 'admin') AND clinic_id = (SELECT get_my_clinic_id()))
  );

DROP POLICY IF EXISTS wa_lead_touches_insert ON public.wa_lead_touches;
CREATE POLICY wa_lead_touches_insert ON public.wa_lead_touches FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT get_my_role()) IN ('owner', 'admin')
    AND clinic_id = (SELECT get_my_clinic_id())
    AND sent_by = (SELECT auth.uid())
  );

-- 9 digit terakhir nomor (mengabaikan 0/62/+62 dan tanda baca). NULL bila terlalu pendek.
CREATE OR REPLACE FUNCTION public.wa_digits9(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE WHEN length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) >= 9
              THEN right(regexp_replace(p, '\D', '', 'g'), 9) END
$$;

CREATE OR REPLACE FUNCTION public.wa_leads_belum_booking(p_clinic_id uuid DEFAULT NULL)
RETURNS TABLE (
  conversation_id   uuid,
  channel           text,
  segment           text,        -- 'lama' | 'baru'
  wa_id             text,
  contact_name      text,
  patient_id        uuid,
  patient_name      text,
  last_session_date date,
  last_therapist    text,
  last_in_at        timestamptz, -- chat bermakna terakhir pasien di nomor ini
  last_in_preview   text,
  answered          boolean,     -- sudah ada balasan keluar setelah chat itu
  ai_handoff        boolean,
  touches           integer,     -- sentuhan yang sudah dikirim sejak chat terakhir
  next_touch_no     integer,
  due_at            timestamptz,
  is_due            boolean,
  window_open       boolean,     -- jendela 24 jam WABA masih terbuka di nomor ini
  window_closes_at  timestamptz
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
  WITH agg AS (
    SELECT c.id AS conv_id, c.wa_id, c.contact_name, c.patient_id AS conv_patient_id, c.ai_handoff,
           m.channel,
           max(m.created_at) FILTER (WHERE m.direction = 'in') AS last_any_in,
           max(m.created_at) FILTER (WHERE m.direction = 'in' AND m.is_meaningful) AS last_in,
           max(m.created_at) FILTER (WHERE m.direction = 'out') AS last_out,
           (array_agg(m.body ORDER BY m.created_at DESC)
              FILTER (WHERE m.direction = 'in' AND m.is_meaningful))[1] AS preview
    FROM public.wa_inbox_conversations c
    JOIN (
      SELECT x.*,
             (x.msg_type NOT IN ('reaction', 'sticker', 'button')
              AND length(btrim(coalesce(x.body, ''))) > 2
              AND coalesce(x.body, '') !~* '^\s*(ok|oke|okey|okay|siap|sip|baik|baiklah|terima kasih|makasih|thanks|thx|ya|iya|y|sama-sama)[\s.!,🙏👍😊]*$'
             ) AS is_meaningful
      FROM public.wa_inbox_messages x
      WHERE x.clinic_id = v_clinic AND x.created_at > now() - interval '14 days'
    ) m ON m.conversation_id = c.id
    WHERE c.clinic_id = v_clinic
    GROUP BY c.id, c.wa_id, c.contact_name, c.patient_id, c.ai_handoff, m.channel
  ),
  base AS (
    SELECT a.*,
           ARRAY(
             SELECT p.id FROM public.patients p
             WHERE p.clinic_id = v_clinic AND public.wa_digits9(p.phone) = public.wa_digits9(a.wa_id)
             UNION
             SELECT a.conv_patient_id WHERE a.conv_patient_id IS NOT NULL
           ) AS pids
    FROM agg a
    WHERE a.last_in IS NOT NULL
      AND a.last_in < now() - interval '3 hours'
  ),
  t AS (
    SELECT b.*,
           (SELECT count(*) FROM public.wa_lead_touches wt
             WHERE wt.conversation_id = b.conv_id AND wt.channel = b.channel
               AND wt.kind = 'sent' AND wt.created_at > b.last_in)::int AS n_touch,
           (SELECT max(wt.created_at) FROM public.wa_lead_touches wt
             WHERE wt.conversation_id = b.conv_id AND wt.channel = b.channel
               AND wt.kind = 'sent' AND wt.created_at > b.last_in) AS last_touch,
           EXISTS (SELECT 1 FROM public.wa_lead_touches wt
             WHERE wt.conversation_id = b.conv_id AND wt.channel = b.channel
               AND wt.kind = 'closed' AND wt.created_at > b.last_in) AS closed
    FROM base b
  ),
  f AS (
    SELECT t.*,
      -- appointment aktif sesudah mulai bertanya, atau jadwal yang masih akan datang
      EXISTS (
        SELECT 1 FROM public.appointments ap
        WHERE ap.clinic_id = v_clinic AND ap.status <> 'cancelled'
          AND (ap.patient_id = ANY (t.pids) OR public.wa_digits9(ap.guest_phone) = public.wa_digits9(t.wa_id))
          AND (ap.created_at >= t.last_in - interval '2 days' OR ap.appointment_date > now())
      ) AS booked,
      EXISTS (
        SELECT 1 FROM public.waiting_list wl
        WHERE wl.clinic_id = v_clinic AND wl.status IN ('waiting', 'notified')
          AND public.wa_digits9(wl.phone) = public.wa_digits9(t.wa_id)
      ) AS in_waiting,
      EXISTS (
        SELECT 1 FROM public.wa_ai_settings s, unnest(coalesce(s.ignored_phones, '{}'::text[])) ig
        WHERE s.clinic_id = v_clinic AND public.wa_digits9(ig) = public.wa_digits9(t.wa_id)
      ) AS ignored,
      ls.recap_date AS ls_date,
      ls.therapist_name AS ls_therapist,
      (ls.recap_date IS NOT NULL) AS has_session
    FROM t
    LEFT JOIN LATERAL (
      SELECT r.recap_date, r.therapist_name
      FROM public.daily_recaps r
      WHERE r.clinic_id = v_clinic AND r.status = 'completed'
        AND (r.patient_id = ANY (t.pids) OR r.actual_patient_id = ANY (t.pids)
             OR public.wa_digits9(r.guest_phone) = public.wa_digits9(t.wa_id))
      ORDER BY r.recap_date DESC LIMIT 1
    ) ls ON true
    WHERE t.n_touch < 3 AND NOT t.closed
  )
  SELECT
    f.conv_id,
    f.channel,
    CASE WHEN f.has_session THEN 'lama' ELSE 'baru' END,
    f.wa_id,
    f.contact_name,
    coalesce(f.conv_patient_id, f.pids[1]),
    (SELECT p.full_name FROM public.patients p WHERE p.id = coalesce(f.conv_patient_id, f.pids[1])),
    f.ls_date,
    f.ls_therapist,
    f.last_in,
    left(f.preview, 200),
    (f.last_out IS NOT NULL AND f.last_out > f.last_in),
    coalesce(f.ai_handoff, false),
    f.n_touch,
    f.n_touch + 1,
    CASE f.n_touch
      WHEN 0 THEN f.last_in + interval '3 hours'
      WHEN 1 THEN f.last_touch + interval '1 day'
      ELSE f.last_touch + interval '3 days'
    END,
    now() >= CASE f.n_touch
      WHEN 0 THEN f.last_in + interval '3 hours'
      WHEN 1 THEN f.last_touch + interval '1 day'
      ELSE f.last_touch + interval '3 days'
    END,
    (f.last_any_in > now() - interval '24 hours'),
    f.last_any_in + interval '24 hours'
  FROM f
  WHERE NOT f.booked AND NOT f.in_waiting AND NOT f.ignored
  ORDER BY 17 DESC, 10 DESC;   -- is_due dulu, lalu chat terbaru
END;
$$;

REVOKE ALL ON FUNCTION public.wa_leads_belum_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_leads_belum_booking(uuid) TO authenticated;

COMMIT;
