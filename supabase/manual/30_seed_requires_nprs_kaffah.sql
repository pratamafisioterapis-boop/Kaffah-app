-- Tandai diagnosa Kaffah yang WAJIB NPRS. JALANKAN HANYA SETELAH Pak Adi menyetujui daftarnya.
-- Butuh migrasi 20261216090000_follow_up_feedback_and_nprs.sql (kolom requires_nprs).
-- Aturan dasar: diagnosa yang template Objective-nya memuat NPRS (atau belum punya template) = wajib.
-- Diagnosa kardiorespirasi, geriatri umum, neuro/vestibular, dll. yang templatenya tanpa NPRS = tidak wajib.
-- Pengecualian (keputusan Pak Adi): lihat dua daftar label di bawah.
-- Setelah ini, aturan baru berlaku bila owner mencentang "Wajibkan NPRS" di Pengaturan SOAP-first.
BEGIN;

UPDATE public.operational_options o
SET requires_nprs = (o.objective_template IS NULL OR o.objective_template ~* 'nprs')
WHERE o.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
  AND o.category = 'diagnosa';

-- Pengecualian: ada NPRS di template tetapi TIDAK diwajibkan.
UPDATE public.operational_options
SET requires_nprs = false
WHERE clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
  AND category = 'diagnosa'
  AND label IN ('Konsultasi');

-- Pengecualian: template tanpa NPRS tetapi DIWAJIBKAN.
UPDATE public.operational_options
SET requires_nprs = true
WHERE clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
  AND category = 'diagnosa'
  AND label IN ('Osteoporosis dengan Fraktur');

-- Cek: jumlah wajib vs tidak.
SELECT requires_nprs, count(*) FROM public.operational_options
WHERE clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' AND category = 'diagnosa'
GROUP BY 1;

COMMIT;
