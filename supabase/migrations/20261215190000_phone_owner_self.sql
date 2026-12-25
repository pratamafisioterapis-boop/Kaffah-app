-- Pemilik Nomor HP: "Pasien sendiri" bisa dipastikan admin. Sebelumnya kosong (NULL) berarti belum dipastikan sekaligus
-- dianggap milik pasien, sehingga agent WhatsApp tetap bertanya sekali "apakah benar ini dengan ...?" bila nama profil
-- WhatsApp berbeda dari nama pasien. phone_owner_relation = 'sendiri' (phone_owner_name NULL) = nomor ini dipastikan
-- milik pasien sendiri: agent langsung menganggap pengirimnya pasien itu dan tidak bertanya.

ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_phone_owner_relation_check;
ALTER TABLE public.patients ADD CONSTRAINT patients_phone_owner_relation_check CHECK (
  phone_owner_relation IS NULL OR phone_owner_relation IN ('sendiri', 'anak', 'suami', 'istri', 'orang_tua', 'saudara', 'cucu', 'lainnya')
);

COMMENT ON COLUMN public.patients.phone_owner_name IS 'Nama pemilik nomor HP bila bukan pasien sendiri (keluarga yang mendaftarkan). NULL = nomor pasien sendiri (dipastikan bila phone_owner_relation = sendiri).';
COMMENT ON COLUMN public.patients.phone_owner_relation IS 'sendiri = admin memastikan nomor milik pasien sendiri. Selain itu hubungan pemilik nomor dengan pasien: anak, suami, istri, orang_tua, saudara, cucu, lainnya.';
