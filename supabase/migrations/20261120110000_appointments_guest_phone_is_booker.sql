-- Penanda: appointments.guest_phone berisi nomor PEMESAN, bukan nomor pasien.
--
-- Konfirmasi/pengingat booking dikirim ke patients.phone; bila kosong, ke
-- appointments.guest_phone. Saat agent WA mendaftarkan orang lain (anak kecil,
-- orang tua, dst.) yang tidak punya nomor sendiri, guest_phone sengaja diisi
-- nomor pemesan supaya template tetap terkirim. Nomor itu BUKAN identitas
-- pasien: layar admin tidak boleh memakainya untuk mencocokkan pasien, dan
-- tidak disalin ke patients.phone (admin menambahkannya manual bila perlu).
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS guest_phone_is_booker boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.appointments.guest_phone_is_booker IS
  'true = guest_phone adalah nomor pemesan (bukan nomor pasien); jangan dipakai mencocokkan pasien';
