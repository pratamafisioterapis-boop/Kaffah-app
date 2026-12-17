-- Adaptive knowledge: AI belajar dari balasan admin klinik lewat inbox.
-- Pasangan pesan pasien + balasan admin disimpan per klinik. Dipakai AI hanya bila
-- wa_ai_settings.adaptive_enabled = true, dan hanya balasan dalam adaptive_window_days hari terakhir.

ALTER TABLE public.wa_ai_settings
  ADD COLUMN IF NOT EXISTS adaptive_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS adaptive_window_days integer NOT NULL DEFAULT 30;

ALTER TABLE public.wa_ai_settings
  DROP CONSTRAINT IF EXISTS wa_ai_settings_adaptive_window_check;
ALTER TABLE public.wa_ai_settings
  ADD CONSTRAINT wa_ai_settings_adaptive_window_check CHECK (adaptive_window_days BETWEEN 1 AND 365);

CREATE TABLE IF NOT EXISTS public.wa_ai_learned_replies (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  conversation_id   uuid REFERENCES public.wa_inbox_conversations(id) ON DELETE SET NULL,
  reply_message_id  uuid UNIQUE REFERENCES public.wa_inbox_messages(id) ON DELETE CASCADE,
  channel           text,
  patient_message   text NOT NULL,
  admin_reply       text NOT NULL,
  admin_user_id     uuid,
  active            boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wa_ai_learned_replies_clinic_created
  ON public.wa_ai_learned_replies (clinic_id, active, created_at DESC);

ALTER TABLE public.wa_ai_learned_replies ENABLE ROW LEVEL SECURITY;

-- Owner/admin klinik yang sama boleh melihat, menonaktifkan, dan menghapus contoh belajar.
-- Penulisan dilakukan Edge Function (service role), jadi tidak ada policy INSERT untuk authenticated.
CREATE POLICY wa_ai_learned_replies_staff ON public.wa_ai_learned_replies FOR ALL TO authenticated
  USING (
    (SELECT get_my_role()) = 'super_admin'
    OR ((SELECT get_my_role()) IN ('owner', 'admin') AND clinic_id = (SELECT get_my_clinic_id()))
  )
  WITH CHECK (
    (SELECT get_my_role()) = 'super_admin'
    OR ((SELECT get_my_role()) IN ('owner', 'admin') AND clinic_id = (SELECT get_my_clinic_id()))
  );
