-- Follow-up otomatis AI untuk pasien yang sudah diberi jadwal tetapi belum membalas.
-- MATI secara default (followup_enabled = false). Aman dijalankan sebelum fungsi di-deploy.

BEGIN;

ALTER TABLE public.wa_ai_settings
  ADD COLUMN IF NOT EXISTS followup_enabled boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.wa_schedule_followups (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id          uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  conversation_id    uuid NOT NULL REFERENCES public.wa_inbox_conversations(id) ON DELETE CASCADE,
  -- Pesan klinik yang berisi jadwal (pemicu). Satu pesan jadwal = satu siklus follow-up.
  anchor_message_id  uuid NOT NULL REFERENCES public.wa_inbox_messages(id) ON DELETE CASCADE,
  anchor_at          timestamptz NOT NULL,
  -- Jumlah follow-up yang sudah terkirim (0..2).
  step               smallint NOT NULL DEFAULT 0 CHECK (step BETWEEN 0 AND 2),
  status             text NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'done', 'stopped', 'skipped')),
  next_due_at        timestamptz NOT NULL,
  last_sent_at       timestamptz,
  note               text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, anchor_message_id)
);

CREATE INDEX IF NOT EXISTS wa_schedule_followups_due_idx
  ON public.wa_schedule_followups (status, next_due_at);

-- Hanya dibaca/ditulis oleh edge function (service role).
ALTER TABLE public.wa_schedule_followups ENABLE ROW LEVEL SECURITY;

COMMIT;
