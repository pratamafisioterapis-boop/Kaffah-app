-- inbox.clinara.id dipakai aplikasi PWA Inbox Kaffah; cegah klinik mengambil subdomain 'inbox'.
ALTER TABLE public.clinics
  DROP CONSTRAINT IF EXISTS clinics_subdomain_not_reserved_check;
ALTER TABLE public.clinics
  ADD CONSTRAINT clinics_subdomain_not_reserved_check
  CHECK (subdomain IS NULL OR subdomain NOT IN (
    'www', 'app', 'api', 'admin', 'super-admin', 'mail', 'ftp', 'clinara',
    'kaffahphysio', 'staging', 'preview', 'dev', 'localhost', 'assets', 'cdn', 'inbox'
  ));
