# Ulasan Google Business Profile → Kaffah, dengan persetujuan Telegram

Tujuan: menarik semua ulasan lokasi GBP Kaffah ke Supabase, membuat draf balasan AI yang bervariasi,
dan menayangkannya di Google hanya setelah owner menekan **Setujui** di Telegram.

> Repo ini publik. Isi ulasan, nama penulis, dan draf balasan **tidak** disimpan di repo; semuanya
> hanya ada di tabel `google_business_reviews`.

## Komponen

| Bagian | Berkas | Keterangan |
|---|---|---|
| Tabel | `supabase/migrations/20261219130000_google_business_reviews.sql` | `google_business_settings` (token, akun, lokasi), `google_business_oauth_states`, `google_business_reviews` (ulasan + draf + status). RLS aktif tanpa policy: hanya service role. |
| Aturan murni | `supabase/functions/_shared/gbp_reviews.ts` (+ `_test.ts`) | Bintang → angka, pembersihan tanda seru, validasi draf (panjang, tanpa tautan, tidak duplikat, pembuka tidak diulang), prompt, teks pesan Telegram. |
| OAuth | `supabase/functions/gbp-oauth` | Owner menekan "Hubungkan" → scope `business.manage` → refresh token disimpan per klinik. CORS aktif. |
| Sinkron + draf + posting | `supabase/functions/gbp-reviews-sync` | Tarik ulasan, upsert, buat draf di latar, kirim ke Telegram, tombol `gr:` (setujui / buat ulang / lewati). CORS aktif. |
| Webhook Telegram | `supabase/functions/telegram-webhook` | Meneruskan tombol `gr:` ke `gbp-reviews-sync`. Perintah `/grup_ulasan` mendaftarkan grup persetujuan. |
| Antarmuka | `src/components/owner/GoogleBusinessSettings.jsx`, `src/lib/api.js` | Status koneksi, tombol "Hubungkan", tombol "Sinkron sekarang" (memanggil `gbp-reviews-sync` dengan `notify: true`). |

## API yang dipakai

- **My Business Account Management API**: `GET https://mybusinessaccountmanagement.googleapis.com/v1/accounts`
  untuk mencari `accounts/{id}` yang memiliki lokasi.
- **Business Information API**: `GET https://mybusinessbusinessinformation.googleapis.com/v1/accounts/{id}/locations`
  untuk memastikan `locations/17908154809732714676` ada di akun itu (hasilnya disimpan di `account_name`).
- **Business Profile Reviews API (v4)**:
  - `GET https://mybusiness.googleapis.com/v4/accounts/{a}/locations/{l}/reviews?pageSize=50` (pagination, maks 40 halaman).
  - `PUT https://mybusiness.googleapis.com/v4/{review.name}/reply` untuk menayangkan balasan.

Kuota 300 permintaan per menit. Sinkron memberi jeda 250 ms antarhalaman dan mencoba ulang dengan
backoff bila kena 429 atau 5xx.

## Alur

1. **Sinkron** (`action: "sync"`), dipicu tombol "Sinkron sekarang" (JWT owner) atau manual / cron (header `x-internal-secret`):
   - tarik semua ulasan lalu upsert ke `google_business_reviews` (kolom draf tidak ditimpa);
   - ulasan yang sudah dibalas di Google diberi status `skipped`;
   - kirim draf `pending` yang belum pernah dikirim ke Telegram, maksimal 10 per tekanan, hanya ulasan 30 hari terakhir. Ini dilakukan **sebelum** pembuatan draf baru, supaya tidak terpotong;
   - buat draf untuk ulasan tanpa balasan (status `none` atau `failed`) di latar. Satu jalan berjalan sampai 120 detik; sisanya dikerjakan sinkron berikutnya. Draf yang jadi juga dikirim ke Telegram bila `notify` aktif.
   - Respons sinkron kembali cepat dengan `fetched`, `drafts_queued`, `notified`, `background: true`.
   - `notify: false` melewati semua pengiriman Telegram (dipakai untuk backfill ulasan lama).
2. **Telegram**: pesan berisi bintang, nama penulis, isi ulasan, dan draf. Dikirim ke chat tujuan berikut:
   - grup yang didaftarkan owner dengan perintah `/grup_ulasan` (route `gbp_reviews` di `telegram_group_routes`);
   - bila belum ada grup, ke chat pribadi owner.

   Tombol:
   - ✅ **Setujui & tayangkan**: klaim status ke `approved`, lalu PUT balasan ke Google. Berhasil → `posted`. Gagal → kembali ke `pending` dan pesan galat ditampilkan, tombol yang sama bisa dipakai lagi.
   - 🔁 **Buat ulang**: draf baru (harus berbeda dari draf sebelumnya).
   - ⏭ **Lewati**: status `skipped`.
   - Tombol diterima dari chat tujuan di atas, atau dari chat owner.
   - Ulasan 1 sampai 2 bintang diberi label ⚠️ ULASAN RENDAH.
3. Tidak ada balasan yang dikirim ke Google tanpa tombol Setujui.

## Aturan draf

- Bahasa Indonesia, sopan, 2 sampai 4 kalimat, sekitar 120 sampai 700 karakter.
- Ulasan tanpa teks atau sangat pendek (di bawah 40 karakter) cukup 1 sampai 2 kalimat; batas minimumnya 60 karakter.
- **Tidak ada tanda seru.** Setelah dibuat, tanda `!` diganti titik (`sanitizeReply`), lalu draf diperiksa lagi.
- Ditolak dan dibuat ulang bila: masih ada `!`, terlalu pendek atau panjang, memuat tautan, sama dengan draf sebelumnya, atau memakai tiga kata pembuka yang sudah ada di 15 draf terakhir. Maksimal 3 percobaan, lalu status `failed` (alasan tersimpan di `draft_error`).
- Ulasan anonim disapa "Kak". Tidak memastikan penulis adalah pasien, tidak menyebut data medis.
- Ulasan 1 sampai 2 bintang: permintaan maaf tanpa membela diri, ajakan menghubungi klinik langsung.

## Setup (sekali, oleh owner / developer)

1. **Google Cloud** (project "Invoice kaffah", nomor 812655802644):
   - API sudah aktif (Business Profile Reviews, My Business Account Management, Business Information).
   - Tambahkan redirect URI di OAuth client yang dipakai `GOOGLE_OAUTH_CLIENT_ID`:
     `https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/gbp-oauth`
   - Akun Google yang menjadi Owner/Manager lokasi harus menyetujui scope `business.manage`.
2. **Secrets Supabase** (Edge Functions): `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`,
   `ANTHROPIC_API_KEY` (sudah ada), `TELEGRAM_*` (sudah ada). Opsional `GBP_REPLY_MODEL` (hanya model Haiku yang dipakai; selain itu diabaikan).
   `GBP_CLINIC_ID` tidak wajib: sinkron dari antarmuka memakai klinik dari profil owner.
3. **Migrasi**: `supabase db push` atau apply `20261219130000_google_business_reviews.sql`.
4. **Deploy** (setelah disetujui), semua dengan `verify_jwt` false karena memeriksa autentikasinya sendiri:
   - `gbp-oauth`
   - `gbp-reviews-sync`
   - `telegram-webhook` (versi yang memuat rute `gr:` dan perintah `/grup_ulasan`)
5. **Hubungkan**: dari halaman Pengaturan → Google Business Profile, tekan "Hubungkan". Atau panggil
   `POST /functions/v1/gbp-oauth` dengan `{"action":"start"}` memakai JWT owner, lalu buka `url` yang dikembalikan
   dan login dengan akun Google yang mengelola lokasi.
6. **Grup persetujuan** (opsional, disarankan): tambahkan bot ke grup Telegram (jadikan admin), lalu ketik
   `/grup_ulasan` di grup itu dari akun owner. Tanpa langkah ini, draf dikirim ke chat pribadi owner.
7. **Backfill** (ulasan lama, tanpa Telegram):
   `POST /functions/v1/gbp-reviews-sync` dengan `{"action":"sync","notify":false}`, diulang sampai tidak ada lagi
   `drafts_queued`. Pembuatan draf berjalan di latar dan bisa membutuhkan beberapa kali pemanggilan.
8. **Cron** (setelah backfill): job pg_cron `gbp-reviews-sync`, jalan tiap 30 menit (`*/30 * * * *`).
   - Memanggil `gbp-reviews-sync` dengan `{"action":"sync","notify":true}` dan header `x-internal-secret`.
   - Secret diambil dari vault: `telegram_internal_secret` (sama dengan `social-post-approval-tick`). Nilainya tidak ditulis di repo.
   - Satu panggilan per klinik: cron membaca `google_business_settings` dan mengirim `clinic_id` masing-masing klinik yang `enabled` dan punya `refresh_token`. Token dan data setiap klinik hanya dibaca dengan `clinic_id` miliknya sendiri. ID klinik tidak ditulis di repo.
   - Job dipasang lewat SQL di database (`cron.schedule`), bukan lewat migrasi. Untuk memeriksanya: `select * from cron.job where jobname = 'gbp-reviews-sync';`.
   - Untuk memastikan jalan: `select status_code, content from net._http_response order by created desc limit 5;`. Respons sukses berbentuk `{"ok":true,"fetched":...}`.

## Yang belum ada

- Mengedit draf dari Telegram (balasan teks ke pesan draf). Saat ini hanya buat ulang atau lewati.
- Kebijakan retensi untuk ulasan lama dan audit log tombol.
- Batas pengiriman 10 draf per tekanan berarti draf lama yang menumpuk perlu beberapa kali sinkron.
