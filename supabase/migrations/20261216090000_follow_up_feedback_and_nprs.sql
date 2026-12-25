-- =====================================================================
-- 1) Balasan follow-up WA tercatat sebagai progres pasien
-- 2) Penanda diagnosa perlu NPRS + saklar wajib NPRS di SOAP
--
-- Tidak mengirim apa pun ke pasien. Hanya membaca follow_up_queue (follow-up yang dikirim admin dari
-- halaman Follow Up) dan wa_inbox_messages (pesan follow-up yang diketik admin dari HP Watzap, serta
-- balasan pasien dari nomor Watzap MAUPUN Bablast), lalu menyimpannya per pasien.
-- =====================================================================

-- ---------------------------------------------------------------------
-- A. NPRS per diagnosa
-- ---------------------------------------------------------------------
ALTER TABLE public.operational_options
  ADD COLUMN IF NOT EXISTS requires_nprs boolean;
COMMENT ON COLUMN public.operational_options.requires_nprs IS
  'Diagnosa ini wajib NPRS (skala nyeri 0-10) di SOAP. NULL = belum ditentukan (tidak diwajibkan).';

-- Saklar per klinik. Bawaan MATI: aturan wajib baru berlaku setelah owner menyalakannya.
ALTER TABLE public.soap_first_settings
  ADD COLUMN IF NOT EXISTS nprs_required boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.soap_first_settings.nprs_required IS
  'Bila true, SOAP dengan diagnosa requires_nprs tidak bisa disimpan tanpa NPRS (sesi pertama: NPRS di Objective; lanjutan diagnosa sama: NPRS hari ini).';

-- ---------------------------------------------------------------------
-- B. Tabel progres dari follow-up
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.follow_up_feedback (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id             uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id            uuid REFERENCES public.patients(id) ON DELETE CASCADE,
  phone_digits          text NOT NULL,                 -- 9 digit terakhir nomor tujuan follow-up
  follow_up_queue_id    uuid UNIQUE REFERENCES public.follow_up_queue(id) ON DELETE SET NULL,
  outbound_message_id   uuid UNIQUE REFERENCES public.wa_inbox_messages(id) ON DELETE SET NULL,
  sent_at               timestamptz NOT NULL,
  sent_via              text,                          -- 'halaman_follow_up' | 'hp_watzap' | 'hp_bablast'
  therapist_id          uuid REFERENCES public.physiotherapists(id) ON DELETE SET NULL,
  last_recap_id         uuid REFERENCES public.daily_recaps(id) ON DELETE SET NULL,
  last_visit_date       date,
  diagnosis_labels      text[] NOT NULL DEFAULT '{}',
  shared_phone          boolean NOT NULL DEFAULT false, -- nomor dipakai >1 pasien aktif
  reply_text            text,
  reply_message_ids     uuid[] NOT NULL DEFAULT '{}',
  reply_channels        text[] NOT NULL DEFAULT '{}',   -- 'waba' (Watzap) / 'bablast'
  first_reply_at        timestamptz,
  last_reply_at         timestamptz,
  status                text NOT NULL DEFAULT 'menunggu'
                        CHECK (status IN ('menunggu', 'dibalas', 'dianalisis', 'tidak_dibalas', 'gagal')),
  outcome               text CHECK (outcome IN ('membaik', 'sama', 'memburuk', 'tidak_jelas')),
  pain_score            smallint CHECK (pain_score BETWEEN 0 AND 10),
  wants_schedule        text CHECK (wants_schedule IN ('ya', 'tidak', 'belum_jelas')),
  ai_summary            text,
  ai_model              text,
  ai_error              text,
  ai_attempts           integer NOT NULL DEFAULT 0,
  analyzed_at           timestamptz,
  analyzed_reply_at     timestamptz,                   -- last_reply_at yang sudah dibaca AI
  handled_at            timestamptz,
  handled_by            uuid REFERENCES public.users(id) ON DELETE SET NULL,
  handled_note          text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS follow_up_feedback_clinic_sent_idx ON public.follow_up_feedback (clinic_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS follow_up_feedback_patient_idx ON public.follow_up_feedback (patient_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS follow_up_feedback_phone_idx ON public.follow_up_feedback (clinic_id, phone_digits, sent_at);
CREATE INDEX IF NOT EXISTS follow_up_feedback_pending_ai_idx ON public.follow_up_feedback (status) WHERE status = 'dibalas';

ALTER TABLE public.follow_up_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS follow_up_feedback_select ON public.follow_up_feedback;
CREATE POLICY follow_up_feedback_select ON public.follow_up_feedback
  FOR SELECT TO authenticated
  USING (
    clinic_id = (SELECT get_my_clinic_id())
    OR (SELECT get_my_role()) = 'super_admin'
  );

-- Staf klinik hanya boleh menandai "sudah ditangani" (kolom lain diisi sistem).
DROP POLICY IF EXISTS follow_up_feedback_update ON public.follow_up_feedback;
CREATE POLICY follow_up_feedback_update ON public.follow_up_feedback
  FOR UPDATE TO authenticated
  USING (clinic_id = (SELECT get_my_clinic_id()) AND (SELECT get_my_role()) IN ('owner', 'admin', 'therapist'))
  WITH CHECK (clinic_id = (SELECT get_my_clinic_id()));

REVOKE UPDATE ON public.follow_up_feedback FROM authenticated;
GRANT SELECT ON public.follow_up_feedback TO authenticated;
GRANT UPDATE (handled_at, handled_by, handled_note) ON public.follow_up_feedback TO authenticated;
GRANT ALL ON public.follow_up_feedback TO service_role;

-- ---------------------------------------------------------------------
-- C. Pengumpul: buat episode follow-up + tempelkan balasan pasien
-- ---------------------------------------------------------------------
-- Teks khas follow-up rutin (template "follow_up"). Dipakai mengenali follow-up yang diketik admin
-- langsung dari HP/dashboard Watzap (masuk inbox sebagai origin admin_device).
CREATE OR REPLACE FUNCTION public.follow_up_feedback_is_followup_text(p text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT coalesce(p, '') ~* 'bagaimana kondisi (anda|bapak|ibu|kakak|adik)?[^\n]{0,40}(setelah|pasca)[^\n]{0,30}(sesi|terapi|fisioterapi)'
$$;

CREATE OR REPLACE FUNCTION public.follow_up_feedback_collect(
  p_clinic_id uuid DEFAULT NULL,
  p_lookback  interval DEFAULT interval '14 days'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reply_window constant interval := interval '5 days';   -- balasan dihitung s.d. 5 hari setelah follow-up
  v_merge_window constant interval := interval '12 hours'; -- kirim halaman Follow Up + salinan inbox = satu episode
  v_new_queue int := 0;
  v_new_inbox int := 0;
  v_linked int := 0;
  v_updated int := 0;
BEGIN
  -- 1) Follow-up yang dikirim dari halaman Follow Up (wa.me) -> follow_up_queue.sent_at
  WITH ins AS (
    INSERT INTO follow_up_feedback (clinic_id, patient_id, phone_digits, follow_up_queue_id, sent_at, sent_via)
    SELECT q.clinic_id, q.patient_id, wa_digits9(q.phone_number), q.id, q.sent_at, 'halaman_follow_up'
    FROM follow_up_queue q
    WHERE q.follow_up_type = 'follow_up'
      AND q.sent_at IS NOT NULL
      AND q.sent_at > now() - p_lookback
      AND q.status IN ('sent', 'completed')
      AND wa_digits9(q.phone_number) IS NOT NULL
      AND (p_clinic_id IS NULL OR q.clinic_id = p_clinic_id)
      AND NOT EXISTS (SELECT 1 FROM follow_up_feedback f WHERE f.follow_up_queue_id = q.id)
    RETURNING 1
  )
  SELECT count(*) INTO v_new_queue FROM ins;

  -- 2) Follow-up yang terlihat di inbox (diketik admin dari HP / dashboard).
  --    Bila sudah ada episode untuk nomor yang sama dalam 12 jam, cukup tautkan pesannya.
  WITH msgs AS (
    SELECT m.id, m.clinic_id, m.created_at, m.channel, wa_digits9(c.wa_id) AS d9, c.patient_id AS conv_patient
    FROM wa_inbox_messages m
    JOIN wa_inbox_conversations c ON c.id = m.conversation_id
    WHERE m.direction = 'out'
      AND m.created_at > now() - p_lookback
      AND (p_clinic_id IS NULL OR m.clinic_id = p_clinic_id)
      AND follow_up_feedback_is_followup_text(m.body)
      AND wa_digits9(c.wa_id) IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM follow_up_feedback f WHERE f.outbound_message_id = m.id)
  ),
  linked AS (
    UPDATE follow_up_feedback f
    SET outbound_message_id = x.id, updated_at = now()
    FROM (
      SELECT DISTINCT ON (f2.id) f2.id AS fid, m.id
      FROM msgs m
      JOIN follow_up_feedback f2
        ON f2.clinic_id = m.clinic_id AND f2.phone_digits = m.d9
       AND f2.outbound_message_id IS NULL
       AND abs(extract(epoch FROM (f2.sent_at - m.created_at))) < extract(epoch FROM v_merge_window)
      ORDER BY f2.id, abs(extract(epoch FROM (f2.sent_at - m.created_at)))
    ) x
    WHERE f.id = x.fid
    RETURNING x.id
  ),
  ins AS (
    INSERT INTO follow_up_feedback (clinic_id, patient_id, phone_digits, outbound_message_id, sent_at, sent_via)
    SELECT m.clinic_id,
           coalesce(m.conv_patient, (
             -- nomor dipakai beberapa pasien: ambil pasien yang terakhir datang terapi
             SELECT p.id FROM patients p
             LEFT JOIN LATERAL (
               SELECT max(r.recap_date) AS last_date FROM daily_recaps r WHERE r.patient_id = p.id
             ) lr ON true
             WHERE p.clinic_id = m.clinic_id AND p.status = 'aktif' AND wa_digits9(p.phone) = m.d9
             ORDER BY lr.last_date DESC NULLS LAST LIMIT 1)),
           m.d9, m.id, m.created_at,
           CASE WHEN m.channel = 'bablast' THEN 'hp_bablast' ELSE 'hp_watzap' END
    FROM msgs m
    WHERE m.id NOT IN (SELECT id FROM linked)
      AND NOT EXISTS (
        SELECT 1 FROM follow_up_feedback f
        WHERE f.clinic_id = m.clinic_id AND f.phone_digits = m.d9
          AND abs(extract(epoch FROM (f.sent_at - m.created_at))) < extract(epoch FROM v_merge_window))
    RETURNING 1
  )
  SELECT (SELECT count(*) FROM linked), (SELECT count(*) FROM ins) INTO v_linked, v_new_inbox;

  -- 3) Lengkapi konteks (terapis & kunjungan terakhir sebelum follow-up, diagnosa, nomor bersama)
  --    lalu tempelkan balasan pasien dari kedua nomor klinik.
  WITH target AS (
    SELECT f.* FROM follow_up_feedback f
    WHERE f.sent_at > now() - p_lookback
      AND (p_clinic_id IS NULL OR f.clinic_id = p_clinic_id)
      AND f.status IN ('menunggu', 'dibalas', 'dianalisis', 'gagal')
  ),
  ctx AS (
    SELECT t.id,
           lr.id AS recap_id, lr.recap_date, lr.therapist_id,
           coalesce((
             SELECT array_agg(o.label ORDER BY o.label)
             FROM operational_options o
             WHERE o.id = ANY (lr.diagnosis)
           ), '{}') AS dx,
           (SELECT count(*) FROM patients p
             WHERE p.clinic_id = t.clinic_id AND p.status = 'aktif' AND wa_digits9(p.phone) = t.phone_digits) > 1 AS shared
    FROM target t
    LEFT JOIN LATERAL (
      SELECT r.id, r.recap_date, r.therapist_id,
             CASE WHEN jsonb_typeof(r.diagnosis) = 'array'
                  THEN ARRAY(SELECT x::uuid FROM jsonb_array_elements_text(r.diagnosis) x
                             WHERE x ~ '^[0-9a-f-]{36}$')
                  ELSE '{}'::uuid[] END AS diagnosis
      FROM daily_recaps r
      WHERE r.patient_id = t.patient_id
        AND r.recap_date <= (t.sent_at AT TIME ZONE 'Asia/Makassar')::date
        AND coalesce(r.status, 'completed') <> 'cancelled'
      ORDER BY r.recap_date DESC, r.created_at DESC
      LIMIT 1
    ) lr ON true
  ),
  nxt AS (  -- follow-up berikutnya ke nomor yang sama memotong jendela balasan
    SELECT t.id, (
      SELECT min(f2.sent_at) FROM follow_up_feedback f2
      WHERE f2.clinic_id = t.clinic_id AND f2.phone_digits = t.phone_digits AND f2.sent_at > t.sent_at + interval '12 hours'
    ) AS next_sent
    FROM target t
  ),
  rep AS (
    SELECT t.id,
           array_agg(m.id ORDER BY m.created_at) AS ids,
           array_agg(DISTINCT m.channel) AS chans,
           min(m.created_at) AS first_at,
           max(m.created_at) AS last_at,
           left(string_agg(
             to_char(m.created_at AT TIME ZONE 'Asia/Makassar', 'DD/MM HH24:MI') || ' : ' || m.body,
             E'\n' ORDER BY m.created_at), 4000) AS txt
    FROM target t
    JOIN nxt n ON n.id = t.id
    JOIN wa_inbox_conversations c
      ON c.clinic_id = t.clinic_id AND wa_digits9(c.wa_id) = t.phone_digits
    JOIN wa_inbox_messages m
      ON m.conversation_id = c.id
     AND m.direction = 'in'
     AND m.msg_type = 'text'
     AND coalesce(btrim(m.body), '') <> ''
     AND m.created_at > t.sent_at
     AND m.created_at < least(t.sent_at + v_reply_window, coalesce(n.next_sent, 'infinity'::timestamptz))
    GROUP BY t.id
  ),
  upd AS (
    UPDATE follow_up_feedback f
    SET last_recap_id     = coalesce(c.recap_id, f.last_recap_id),
        last_visit_date   = coalesce(c.recap_date, f.last_visit_date),
        therapist_id      = coalesce(c.therapist_id, f.therapist_id),
        diagnosis_labels  = CASE WHEN coalesce(array_length(c.dx, 1), 0) > 0 THEN c.dx ELSE f.diagnosis_labels END,
        shared_phone      = coalesce(c.shared, false),
        reply_message_ids = coalesce(r.ids, '{}'),
        reply_channels    = coalesce(r.chans, '{}'),
        reply_text        = r.txt,
        first_reply_at    = r.first_at,
        last_reply_at     = r.last_at,
        status = CASE
          WHEN r.id IS NULL AND now() > f.sent_at + v_reply_window THEN 'tidak_dibalas'
          WHEN r.id IS NULL THEN 'menunggu'
          WHEN f.status = 'dianalisis' AND f.analyzed_reply_at IS NOT DISTINCT FROM r.last_at THEN 'dianalisis'
          WHEN f.status = 'gagal' AND f.analyzed_reply_at IS NOT DISTINCT FROM r.last_at THEN 'gagal'
          ELSE 'dibalas' END,
        updated_at = now()
    FROM ctx c
    LEFT JOIN rep r ON r.id = c.id
    WHERE f.id = c.id
      AND (f.reply_message_ids IS DISTINCT FROM coalesce(r.ids, '{}')
           OR f.last_recap_id IS DISTINCT FROM coalesce(c.recap_id, f.last_recap_id)
           OR f.shared_phone IS DISTINCT FROM coalesce(c.shared, false)
           OR (r.id IS NULL AND f.status = 'menunggu' AND now() > f.sent_at + v_reply_window))
    RETURNING 1
  )
  SELECT count(*) INTO v_updated FROM upd;

  RETURN jsonb_build_object(
    'baru_dari_halaman_follow_up', v_new_queue,
    'baru_dari_inbox', v_new_inbox,
    'ditautkan', v_linked,
    'diperbarui', v_updated
  );
END;
$$;

REVOKE ALL ON FUNCTION public.follow_up_feedback_collect(uuid, interval) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.follow_up_feedback_collect(uuid, interval) TO service_role;

-- ---------------------------------------------------------------------
-- D. Bacaan untuk UI (RLS tabel tetap berlaku: SECURITY INVOKER)
-- ---------------------------------------------------------------------
-- "Masih sakit" = AI menilai sama/memburuk, atau skala nyeri yang disebut pasien >= 4.
CREATE OR REPLACE FUNCTION public.follow_up_feedback_list(
  p_days       integer DEFAULT 30,
  p_patient_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid, patient_id uuid, patient_name text, patient_rm text, phone_digits text,
  sent_at timestamptz, sent_via text, therapist_id uuid, therapist_name text,
  last_visit_date date, diagnosis_labels text[], shared_phone boolean,
  status text, outcome text, pain_score smallint, wants_schedule text, ai_summary text,
  reply_text text, reply_channels text[], first_reply_at timestamptz,
  next_appointment_date date, booked_after_follow_up boolean,
  still_in_pain boolean, needs_attention boolean,
  handled_at timestamptz, handled_note text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT f.id, f.patient_id, p.full_name, p.medical_record_number::text, f.phone_digits,
         f.sent_at, f.sent_via, f.therapist_id, ph.name,
         f.last_visit_date, f.diagnosis_labels, f.shared_phone,
         f.status, f.outcome, f.pain_score, f.wants_schedule, f.ai_summary,
         f.reply_text, f.reply_channels, f.first_reply_at,
         na.next_date,
         ba.booked,
         (f.outcome IN ('sama', 'memburuk') OR coalesce(f.pain_score, 0) >= 4) AS still_in_pain,
         (f.status = 'dianalisis'
           AND (f.outcome IN ('sama', 'memburuk') OR coalesce(f.pain_score, 0) >= 4)
           AND NOT ba.booked
           AND f.handled_at IS NULL) AS needs_attention,
         f.handled_at, f.handled_note
  FROM follow_up_feedback f
  LEFT JOIN patients p ON p.id = f.patient_id
  LEFT JOIN physiotherapists ph ON ph.id = f.therapist_id
  LEFT JOIN LATERAL (
    SELECT min((a.appointment_date AT TIME ZONE 'Asia/Makassar')::date) AS next_date FROM appointments a
    WHERE a.patient_id = f.patient_id
      AND (a.appointment_date AT TIME ZONE 'Asia/Makassar')::date >= (now() AT TIME ZONE 'Asia/Makassar')::date
      AND coalesce(a.status::text, '') <> 'cancelled'
  ) na ON true
  LEFT JOIN LATERAL (
    SELECT EXISTS (
      SELECT 1 FROM appointments a
      WHERE a.patient_id = f.patient_id
        AND a.appointment_date >= f.sent_at
        AND coalesce(a.status::text, '') <> 'cancelled'
    ) OR EXISTS (
      SELECT 1 FROM daily_recaps r
      WHERE r.patient_id = f.patient_id
        AND r.recap_date >= (f.sent_at AT TIME ZONE 'Asia/Makassar')::date
    ) AS booked
  ) ba ON true
  WHERE f.sent_at > now() - make_interval(days => greatest(coalesce(p_days, 30), 1))
    AND (p_patient_id IS NULL OR f.patient_id = p_patient_id)
  ORDER BY f.sent_at DESC
  LIMIT 500
$$;

GRANT EXECUTE ON FUNCTION public.follow_up_feedback_list(integer, uuid) TO authenticated;

-- ---------------------------------------------------------------------
-- E. Jadwal: kumpulkan tiap 30 menit 07.00-22.59 WITA, lalu AI membaca balasan baru.
-- ---------------------------------------------------------------------
DO $$
BEGIN
  PERFORM cron.unschedule('follow-up-feedback') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'follow-up-feedback');
END $$;

SELECT cron.schedule('follow-up-feedback', '5,35 23,0-14 * * *', $cron$
  SELECT public.follow_up_feedback_collect();
  SELECT net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/follow-up-feedback-analyze',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (SELECT token FROM public.wa_ai_cron_secret LIMIT 1)),
    body := '{}'::jsonb
  );
$cron$);
