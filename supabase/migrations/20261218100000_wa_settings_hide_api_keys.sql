-- Kunci API WhatsApp tidak boleh terbaca oleh klien (role anon / authenticated).
--
-- Sebelumnya authenticated memegang SELECT tabel penuh, sehingga api_key Watzap dan
-- bablast_api_key ikut terkirim ke browser setiap kali halaman Pengaturan WA, kalender
-- booking, atau pengiriman follow-up dibuka. Setelah migrasi ini:
--   * klien hanya bisa membaca kolom non-rahasia dari wa_settings;
--   * klien tetap bisa MENULIS kedua kolom kunci (simpan/ganti kunci dari UI);
--   * status kunci dibaca lewat RPC wa_settings_status() (boolean + 4 karakter terakhir);
--   * fungsi SQL SECURITY DEFINER, edge function (service role), dan cron tidak terpengaruh.

BEGIN;

-- 1) Cabut SELECT tabel untuk klien, lalu beri SELECT per kolom selain kolom rahasia.
REVOKE SELECT ON public.wa_settings FROM anon, authenticated;

DO $$
DECLARE
  c text;
BEGIN
  FOR c IN
    SELECT column_name
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'wa_settings'
       AND column_name NOT IN ('api_key', 'bablast_api_key')
  LOOP
    EXECUTE format('GRANT SELECT (%I) ON public.wa_settings TO authenticated', c);
  END LOOP;
END
$$;

-- 2) Status kunci untuk UI. Hanya baris klinik pemanggil (RLS tetap berlaku lewat helper).
--    Potongan 4 karakter terakhir hanya untuk owner / super_admin.
CREATE OR REPLACE FUNCTION public.wa_settings_status()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', w.id,
    'clinic_id', w.clinic_id,
    'enabled', w.enabled,
    'api_provider', w.api_provider,
    'number_key', w.number_key,
    'phone_number', w.phone_number,
    'inbox_enabled', w.inbox_enabled,
    'has_api_key', coalesce(btrim(w.api_key), '') <> '',
    'has_bablast_key', coalesce(btrim(w.bablast_api_key), '') <> '',
    'api_key_hint', CASE
      WHEN get_my_role() IN ('owner', 'super_admin') AND coalesce(btrim(w.api_key), '') <> ''
        THEN '••••' || right(btrim(w.api_key), 4)
      ELSE NULL
    END
  )
  FROM public.wa_settings w
  WHERE w.clinic_id = get_my_clinic_id()
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.wa_settings_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_settings_status() TO authenticated;

COMMIT;
