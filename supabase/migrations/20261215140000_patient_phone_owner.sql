-- Pemilik nomor HP pasien. Satu nomor sering milik anggota keluarga yang mendaftarkan pasien (mis. Ibu Ani dicatat
-- dengan nomor anaknya, Dewi, yang belum pernah terapi). Bila phone_owner_name diisi, nomor di patients.phone BUKAN
-- nomor pasien sendiri: agent WhatsApp menyapa pemilik nomor dan menyebut pasien sebagai orang ketiga.
-- Kosong (NULL) = nomor milik pasien sendiri (perilaku lama).

ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS phone_owner_name text,
  ADD COLUMN IF NOT EXISTS phone_owner_relation text,
  ADD COLUMN IF NOT EXISTS phone_owner_title text;

ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_phone_owner_relation_check;
ALTER TABLE public.patients ADD CONSTRAINT patients_phone_owner_relation_check CHECK (
  phone_owner_relation IS NULL OR phone_owner_relation IN ('anak', 'suami', 'istri', 'orang_tua', 'saudara', 'cucu', 'lainnya')
);
ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_phone_owner_title_check;
ALTER TABLE public.patients ADD CONSTRAINT patients_phone_owner_title_check CHECK (
  phone_owner_title IS NULL OR phone_owner_title IN ('Kak', 'Ibu', 'Bapak')
);

COMMENT ON COLUMN public.patients.phone_owner_name IS 'Nama pemilik nomor HP bila bukan pasien sendiri (keluarga yang mendaftarkan). NULL = nomor pasien sendiri.';
COMMENT ON COLUMN public.patients.phone_owner_relation IS 'Hubungan pemilik nomor dengan pasien: anak, suami, istri, orang_tua, saudara, cucu, lainnya.';
COMMENT ON COLUMN public.patients.phone_owner_title IS 'Sapaan untuk pemilik nomor di WhatsApp: Kak, Ibu, Bapak.';
