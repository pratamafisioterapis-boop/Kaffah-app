-- Cabut akses klien (anon / authenticated) ke token yang tidak dipakai frontend.
-- Semua pemakai di server memakai service role atau fungsi SECURITY DEFINER, jadi
-- tidak terpengaruh. Tabel dengan RLS tanpa policy sudah tidak mengembalikan baris,
-- tetapi grant-nya tetap dicabut sebagai lapisan tambahan.

BEGIN;

-- Tidak ada pemakai di frontend.
REVOKE ALL ON public.google_contacts_settings FROM anon, authenticated;
REVOKE ALL ON public.wa_ai_cron_secret FROM anon, authenticated;

-- google_drive_settings: refresh_token disembunyikan, kolom lain tetap bisa dibaca owner.
REVOKE SELECT ON public.google_drive_settings FROM anon, authenticated;

DO $$
DECLARE
  c text;
BEGIN
  FOR c IN
    SELECT column_name
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'google_drive_settings'
       AND column_name <> 'refresh_token'
  LOOP
    EXECUTE format('GRANT SELECT (%I) ON public.google_drive_settings TO authenticated', c);
  END LOOP;
END
$$;

COMMIT;
