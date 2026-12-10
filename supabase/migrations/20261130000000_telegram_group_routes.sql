-- Tujuan grup Telegram per jenis notifikasi. Diisi otomatis lewat perintah /grup_<nama>
-- yang diketik owner di grup (telegram-webhook); dibaca send-telegram. Hanya service role.
BEGIN;

CREATE TABLE IF NOT EXISTS public.telegram_group_routes (
  route      text PRIMARY KEY,
  chat_id    text NOT NULL,
  title      text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.telegram_group_routes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_group_routes FROM PUBLIC, anon, authenticated;

COMMIT;
