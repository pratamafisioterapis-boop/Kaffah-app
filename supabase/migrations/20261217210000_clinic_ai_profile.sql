-- Profil AI per klinik (multi-klinik):
--   * nama klinik yang dipakai AI dalam balasan (sebelumnya tertanam di kode sebagai "Kaffah Physiotherapy")
--   * gaya jawaban per klinik (sapaan, nada, panjang, emoji, penutup)
--   * API key WABA Bablast per klinik (sebelumnya satu secret global BABLAST_WABA_API_KEY)
-- Knowledge per klinik sudah ada di wa_ai_settings.knowledge_override (migrasi 20261120150000).

ALTER TABLE public.wa_ai_settings
  ADD COLUMN IF NOT EXISTS clinic_name text,
  ADD COLUMN IF NOT EXISTS ai_style text;

COMMENT ON COLUMN public.wa_ai_settings.clinic_name IS
  'Nama klinik yang dipakai AI dalam balasan (mis. "Kaffah Physiotherapy"). Kosong = "klinik".';
COMMENT ON COLUMN public.wa_ai_settings.ai_style IS
  'Gaya/nada jawaban AI untuk klinik ini (sapaan, panjang jawaban, emoji, penutup). Disisipkan ke prompt sebelum knowledge.';

ALTER TABLE public.wa_settings
  ADD COLUMN IF NOT EXISTS bablast_api_key text;

COMMENT ON COLUMN public.wa_settings.bablast_api_key IS
  'API key WABA Bablast klinik ini. Kosong = tidak ada jalur Bablast (klinik Kaffah masih boleh memakai secret BABLAST_WABA_API_KEY).';

-- Klinik Kaffah: isi nama klinik yang sebelumnya tertanam di kode, supaya perilakunya tidak berubah.
UPDATE public.wa_ai_settings
   SET clinic_name = 'Kaffah Physiotherapy'
 WHERE clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
   AND clinic_name IS NULL;
