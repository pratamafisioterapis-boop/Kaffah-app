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
| OAuth | `supabase/functions/gbp-oauth` | Owner menekan "Hubungkan" → scope `business.manage` → refresh token disimpan per klinik. |
| Sinkron + draf + posting | `supabase/functions/gbp-reviews-sync` | Tarik ulasan, upsert, buat draf, kirim ke Telegram, tombol `gr:` (setujui / buat ulang / lewati). |
| Webhook Telegram | `supabase/functions/telegram-webhook` | Meneruskan tombol `gr:` ke `gbp-reviews-sync` (hanya dari chat owner). |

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

1. **Sinkron** (`action: "sync"`, cron atau manual, header `x-internal-secret`):
   - tarik semua ulasan lalu upsert ke `google_business_reviews` (kolom draf tidak ditimpa);
   - ulasan yang sudah dibalas di Google diberi status `skipped`;
   - buat draf untuk ulasan tanpa balasan (status `none` atau `failed`), maksimal `draft_limit` (default 40) per jalan;
   - kirim ke Telegram owner maksimal 10 draf per jalan, hanya ulasan 30 hari terakhir. `notify: false` melewati ini (dipakai untuk backfill ulasan lama).
2. **Telegram**: pesan berisi bintang, nama penulis, isi ulasan, dan draf. Tombol:
   - ✅ **Setujui & tayangkan**: klaim status ke `approved`, lalu PUT balasan ke Google. Berhasil → `posted`. Gagal → kembali ke `pending` dan pesan galat ditampilkan, tombol yang sama bisa dipakai lagi.
   - 🔁 **Buat ulang**: draf baru (harus berbeda dari draf sebelumnya).
   - ⏭ **Lewati**: status `skipped`.
   - Ulasan 1 sampai 2 bintang diberi label ⚠️ ULASAN RENDAH.
3. Tidak ada balasan yang dikirim ke Google tanpa tombol Setujui.

## Aturan draf

- Bahasa Indonesia, sopan, 2 sampai 4 kalimat, sekitar 120 sampai 700 karakter.
- **Tidak ada tanda seru.** Setelah dibuat, tanda `!` diganti titik (`sanitizeReply`), lalu draf diperiksa lagi.
- Ditolak dan dibuat ulang bila: masih ada `!`, terlalu pendek atau panjang, memuat tautan, sama dengan draf sebelumnya, atau memakai tiga kata pembuka yang sudah ada di 15 draf terakhir. Maksimal 3 percobaan, lalu status `failed`.
- Ulasan anonim disapa "Kak". Tidak memastikan penulis adalah pasien, tidak menyebut data medis.
- Ulasan 1 sampai 2 bintang: permintaan maaf tanpa membela diri, ajakan menghubungi klinik langsung.

## Setup (sekali, oleh owner / developer)

1. **Google Cloud** (project "Invoice kaffah", nomor 812655802644):
   - API sudah aktif (Business Profile Reviews, My Business Account Management, Business Information).
   - Tambahkan redirect URI di OAuth client yang dipakai `GOOGLE_OAUTH_CLIENT_ID`:
     `https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/gbp-oauth`
   - Akun Google yang menjadi Owner/Manager lokasi harus menyetujui scope `business.manage`.
2. **Secrets Supabase** (Edge Functions): `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`,
   `ANTHROPIC_API_KEY` (sudah ada), `TELEGRAM_*` (sudah ada), `GBP_CLINIC_ID` = id klinik
   "Kaffah Physiotherapy" di tabel `clinics`. Opsional `GBP_REPLY_MODEL` (default `claude-sonnet-5-5`).
3. **Migrasi**: `supabase db push` atau apply `20261219130000_google_business_reviews.sql`.
4. **Deploy** (setelah disetujui):
   - `supabase functions deploy gbp-oauth --no-verify-jwt`
   - `supabase functions deploy gbp-reviews-sync --no-verify-jwt`
   - `supabase functions deploy telegram-webhook --no-verify-jwt` (versi yang sudah memuat rute `gr:`)
5. **Hubungkan**: panggil `POST /functions/v1/gbp-oauth` dengan `{"action":"start"}` memakai JWT owner,
   buka `url` yang dikembalikan, login dengan akun Google yang mengelola lokasi.
6. **Backfill** (ulasan lama, tanpa Telegram):
   `POST /functions/v1/gbp-reviews-sync` dengan `{"action":"sync","notify":false,"draft_limit":100}`
   diulang sampai `drafted` = 0. Lalu jalankan sinkron biasa untuk ulasan baru.
7. **Cron** (setelah backfill): `{"action":"sync"}` tiap 30 menit dengan header `x-internal-secret`.

## Yang belum ada

- Pemanggilan sinkron dari antarmuka aplikasi (tombol "Sinkron sekarang" dan status di halaman pengaturan).
  Saat ini hanya lewat HTTP.
- Mengedit draf dari Telegram (balasan teks ke pesan draf). Saat ini hanya buat ulang atau lewati.
- Kebijakan retensi untuk ulasan lama dan audit log tombol.
