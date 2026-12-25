-- Pemilik Nomor HP: hubungan "menantu" dan "mertua". Sebelumnya keluarga ipar terpaksa dicatat "lainnya".
-- phone_owner_relation = hubungan pemilik nomor terhadap pasien: menantu = pemilik nomor menantu pasien,
-- mertua = pemilik nomor mertua pasien.

ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_phone_owner_relation_check;
ALTER TABLE public.patients ADD CONSTRAINT patients_phone_owner_relation_check CHECK (
  phone_owner_relation IS NULL OR phone_owner_relation IN ('sendiri', 'anak', 'menantu', 'suami', 'istri', 'orang_tua', 'mertua', 'saudara', 'cucu', 'lainnya')
);

COMMENT ON COLUMN public.patients.phone_owner_relation IS 'sendiri = admin memastikan nomor milik pasien sendiri. Selain itu hubungan pemilik nomor dengan pasien: anak, menantu, suami, istri, orang_tua, mertua, saudara, cucu, lainnya.';
