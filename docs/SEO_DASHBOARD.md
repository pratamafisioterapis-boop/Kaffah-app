# Dasbor SEO kaffahphysio.id (Search Console + GA4)

Status: **kode sudah ada, belum di-deploy dan belum dijadwalkan.** Migrasi, deploy, dan setup konsol menunggu
persetujuan owner.

## Yang dibangun

| Bagian | Berkas |
|---|---|
| Sinkron harian (GSC klik/tayang/CTR/posisi, kata kunci teratas, GA4 sesi/pengguna/tayang) | `supabase/functions/seo-analytics-sync/index.ts` |
| Token service account (JWT RS256) | `supabase/functions/_shared/google_sa.ts` (+ `_test.ts`) |
| Permintaan dan pembacaan data | `supabase/functions/_shared/seo_analytics.ts` (+ `_test.ts`) |
| Tabel + RLS owner + cron 06.30 WITA | `supabase/migrations/20261219170000_seo_analytics.sql` |
| Kartu dasbor di Pengaturan (owner/super_admin) | `src/components/owner/SeoAnalyticsCard.jsx`, dipasang di `SettingsPage.jsx` (tab Google Business) |

## Prinsip

- **Hanya baca** dari Google. Tidak ada perubahan di Search Console atau GA4.
- Tidak ada data pasien. Kata kunci berasal dari Google; sesi dan pengguna dari GA4 dalam bentuk agregat harian.
- Kunci service account adalah kredensial. Hanya disimpan sebagai secret Supabase. Jika bocor, buat kunci baru dan hapus yang lama.
- **Jangan mengaktifkan billing atau free trial** di project "Invoice kaffah" (812655802644). API di bawah gratis tanpa billing.

## Setup (sekali, oleh owner di konsol Google)

1. **Google Cloud, project "Invoice kaffah" (812655802644)**: aktifkan dua API (tanpa billing):
   - Google Search Console API
   - Google Analytics Data API
2. **Service account** (IAM & Admin → Service Accounts → Create), mis. `seo-dashboard`. Tidak perlu role di level
   project. Buat **kunci JSON** dan simpan isinya sebagai secret Supabase `GA_GSC_SERVICE_ACCOUNT_JSON`.
   Catat alamat emailnya (`...@....iam.gserviceaccount.com`).
3. **Search Console**: pilih properti kaffahphysio.id → Settings → Users and permissions → tambahkan email service
   account dengan izin **Restricted** (hanya baca). Nilai `GSC_SITE_URL` = `sc-domain:kaffahphysio.id` bila properti
   domain, atau `https://kaffahphysio.id/` bila properti URL-prefix (sesuai yang dipakai di konsol).
4. **Google Analytics 4**: Admin → Property access management → tambahkan email service account dengan peran
   **Viewer**. `GA4_PROPERTY_ID` = angka ID properti (Admin → Property details), tanpa awalan `properties/`.
5. Secret lain: `TELEGRAM_INTERNAL_SECRET` (sudah ada). Opsional `SEO_CLINIC_ID` (default klinik Kaffah).
6. **Migrasi** `20261219170000_seo_analytics.sql` (membuat tabel, RLS, dan cron `seo-analytics-sync`).
7. **Deploy** `seo-analytics-sync` dengan `verify_jwt = false` setelah owner menyetujui deploy.
8. **Uji manual** sekali: `POST /functions/v1/seo-analytics-sync` dengan header `x-internal-secret`.
   Respons berisi `gsc_days`, `ga4_days`, `queries`, dan `errors` (kosong bila semua berhasil).
   Jika `errors` berisi 403, service account belum ditambahkan di langkah 3 atau 4. Jika 404 untuk GSC, periksa `GSC_SITE_URL`.
9. Buka Pengaturan → tab Google Business → kartu "SEO kaffahphysio.id".

## Catatan

- Data Search Console terlambat sekitar 3 hari. Kartu menampilkan catatan ini.
- Cron berjalan 22.30 UTC = 06.30 WITA. Setiap sinkron menimpa 28 hari terakhir (per tanggal), jadi sinkron yang terlewat tidak merusak data.
- Kata kunci teratas disimpan per tanggal sinkron (`seo_query_snapshots`), hanya snapshot terbaru yang ditampilkan.
