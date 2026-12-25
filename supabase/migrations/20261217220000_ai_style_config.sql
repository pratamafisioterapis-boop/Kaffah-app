-- Format balasan per klinik, diisi owner lewat tab Asisten AI (bentuk JSON, lihat AiStyleEditor.jsx).
-- Diubah menjadi aturan prompt oleh compileStyle() di wa-ai-reply.
ALTER TABLE public.wa_ai_settings
  ADD COLUMN IF NOT EXISTS ai_style_config jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.wa_ai_settings.ai_style_config IS
  'Format balasan klinik: sapaan, nada, maks_baris, emoji, penutup, larangan, templates (salam/jadwal_penuh/tarif/lokasi), contoh[{tanya,jawab}].';
