-- Asal pesan keluar yang dicatat dari webhook (diketik admin di HP/dashboard Bablast, bukan dikirim aplikasi/AI).
ALTER TABLE public.wa_inbox_messages ADD COLUMN IF NOT EXISTS origin text;
ALTER TABLE public.wa_inbox_messages DROP CONSTRAINT IF EXISTS wa_inbox_messages_origin_check;
ALTER TABLE public.wa_inbox_messages ADD CONSTRAINT wa_inbox_messages_origin_check CHECK (origin IS NULL OR origin IN ('admin_device'));

-- Isi ulang pesan lama: kiriman AI/aplikasi dicatat saat dikirim (mikrodetik), sedangkan yang dari webhook
-- memakai cap waktu detik penuh dari Bablast.
UPDATE public.wa_inbox_messages
SET origin = 'admin_device'
WHERE direction = 'out' AND channel = 'bablast' AND sent_by IS NULL AND origin IS NULL
  AND created_at = date_trunc('second', created_at);
