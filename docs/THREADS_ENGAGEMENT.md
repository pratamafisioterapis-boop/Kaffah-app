# Threads engagement semi-otomatis: cari keluhan, balas dengan persetujuan Telegram

Tujuan: tiap hari mencari utas publik di Threads yang memuat keluhan yang bisa ditangani fisioterapi,
menyaring yang benar-benar curhat, membuat draf balasan yang membantu, lalu menayangkannya **hanya**
setelah owner menekan **Setujui** di Telegram.

> Repo ini publik. Isi utas, nama akun, dan draf balasan **tidak** disimpan di repo; semuanya hanya ada
> di tabel `threads_engagement_items`.

## Komponen

| Bagian | Berkas | Keterangan |
|---|---|---|
| Tabel | `supabase/migrations/20261219140000_threads_engagement.sql` | `threads_engagement_keywords`, `threads_engagement_items` (unik per `threads_post_id`), `threads_engagement_api_log` (kuota). RLS aktif tanpa policy: hanya service role. Cron `threads-engagement-daily`. |
| Aturan murni | `supabase/functions/_shared/threads_engagement.ts` (+ `_test.ts`) | Filter awal, penilaian AI, sudut draf, validasi draf, teks Telegram, perintah kata kunci. |
| API Threads | `supabase/functions/_shared/threads_api.ts` | Kredensial (`threads_accounts`), keyword search, balasan, cek token, kuota publikasi. |
| Fungsi | `supabase/functions/threads-engagement` | Jalur harian (`run`), status kuota (`status`), tombol `te:`, perintah Telegram. |
| Webhook Telegram | `supabase/functions/telegram-webhook` | Meneruskan tombol `te:` dan perintah `/kata*`, `/threads_*` (hanya dari chat owner). |

## Alur harian (08.00 WITA)

1. **Kedaluwarsakan**: draf yang tidak diputuskan dalam 48 jam menjadi `expired`.
2. **Cari**: `GET https://graph.threads.net/v1.0/keyword_search` untuk tiap kata kunci aktif, dengan
   `search_type=RECENT`, `since` 48 jam terakhir, `limit=25`. Utas yang sudah pernah ditemukan dilewati
   (`threads_post_id` unik, `upsert ... ignoreDuplicates`).
3. **Saring**, sekali per utas:
   - aturan cepat (`preFilter`): terlalu pendek, akun sendiri, dugaan akun klinik (nama akun berisi
     fisio, physio, klinik, rehab, kaffah), tautan atau kata promosi (diskon, promo, lowongan, `wa.me`, ...),
     dan utas lebih tua dari 48 jam;
   - penilaian AI (`CLASSIFY_MODEL`, default `claude-haiku-5-5`) mengembalikan JSON. Utas lolos hanya bila
     `is_complaint` = true dan bukan iklan atau berita. JSON yang tidak terbaca ditolak.
4. **Draf**: `DRAFT_MODEL` (default `claude-sonnet-5-5`), maks 3 percobaan. Tiap draf memakai satu sudut
   yang dipilih acak (tips gerak, posisi, kapan ke fisioterapis, tanda bahaya, pelan-pelan, dan seterusnya).
5. **Telegram**: pesan berisi kata kunci, akun, isi utas, draf, dan tautan. Tombol:
   - ✅ **Setujui & balas**: klaim status `approved`, lalu terbitkan balasan (`reply_to_id` = utas asal).
     Berhasil → `posted`. Gagal → kembali ke `sent` dan pesan galat ditampilkan; tombol yang sama bisa dipakai lagi.
   - 🔁 **Buat ulang**: draf baru, harus berbeda dari draf sebelumnya.
   - ⏭ **Lewati**: status `skipped`.

## Aturan

- **Tidak ada balasan tanpa Setujui.** Tombol hanya diterima dari chat owner (`TELEGRAM_CHAT_ID`).
- **Maks 10 komentar per hari (WITA).** Dicek saat Setujui: komentar tayang hari ini ditambah yang sedang
  diterbitkan. Notifikasi draf ke Telegram juga dibatasi 10 per hari, jadi draf yang tidak diproses tidak
  menumpuk.
- **Kuota pencarian.** Batas Meta: 2.200 query keyword search per pengguna dalam 24 jam, dibagi semua aplikasi.
  Fungsi berhenti di 2.000 query (`KEYWORD_QUERY_BUDGET_24H`) dan setiap percobaan dihitung, termasuk yang gagal.
  Bila Meta membalas batas aplikasi/pengguna (kode 4, 17, 613), pencarian berhenti sampai besok.
- **Balasan tidak memakai tanda seru, tautan, nomor telepon, atau kata jualan** (kami, booking, diskon,
  promo, harga, paket, kunjungi). Panjang 40 sampai 450 karakter, batas Threads 500.
- Draf tidak mengulang tiga kata pembuka yang sudah dipakai di 15 draf terakhir (aturan dari `gbp_reviews.ts`).

## Kata kunci

Awal: `nyeri pinggang`, `sakit pinggang`, `saraf kejepit`, `frozen shoulder`, `cedera lutut`, `nyeri leher`,
`nyeri bahu`, `sakit punggung`, `keseleo`. "Balikpapan" tidak dimasukkan sendiri karena itu nama tempat,
bukan keluhan, dan hasilnya akan banyak iklan atau akun lain. Gunakan kombinasi bila perlu.

Diatur owner di Telegram (chat pribadi):

- `/kata`: daftar kata kunci.
- `/kata_tambah <kata>`: tambah atau aktifkan kembali.
- `/kata_hapus <kata>`: nonaktifkan (baris tidak dihapus).
- `/threads_kuota`: kuota pencarian 24 jam, komentar dan draf hari ini, status token, dan kuota publikasi.
- `/threads_cari`: jalankan pencarian sekarang, tanpa menunggu jadwal.

## Masukkan manual ke antrean (komen tertentu)

Untuk komen yang tidak lewat pencarian kata kunci (mis. komen di post klinik sendiri), fungsi
`threads-engagement` menerima `{ "action": "enqueue", "threads_post_id", "text", "author"?, "permalink"?, "draft"? }`
dengan header `x-internal-secret`. Baris dibuat dengan kata kunci `manual`, lalu draf (dari `draft` bila lolos
aturan, atau dibuat AI) dikirim ke Telegram dengan tombol yang sama. **Tetap tidak tayang tanpa Setujui.**
Utas yang sudah ada di antrean ditolak (tidak diproses ulang). Batas harian tetap berlaku saat Setujui.

Bila ID komen tidak diketahui, pakai `{ "action": "find_enqueue", "author", "snippet", "draft"? }`. Fungsi mencari
balasan dari `author` yang memuat `snippet` pada 10 unggahan terbaru klinik (lewat Threads API), lalu memasukkannya
ke antrean. Hanya berhasil bila tepat satu komen cocok; bila tidak, balasannya memuat daftar kandidat.

## Setup (sekali, oleh owner / developer)

1. **Izin Meta**: app Kaffah Threads harus punya `threads_keyword_search` dan `threads_manage_replies`
   (sudah ada). Token tetap di `threads_accounts`, atau secret `THREADS_ACCESS_TOKEN` + `THREADS_USER_ID`.
2. **Secrets Supabase** (Edge Functions): `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_INTERNAL_SECRET`,
   `ANTHROPIC_API_KEY` (sudah ada). Opsional: `THREADS_ENGAGEMENT_MODEL`, `THREADS_ENGAGEMENT_CLASSIFY_MODEL`.
3. **Migrasi**: `supabase db push` atau apply `20261219140000_threads_engagement.sql`. Cron dijadwalkan
   di migrasi (memakai secret `telegram_internal_secret` di Vault, seperti `social-post-approval-tick`).
4. **Deploy** (setelah disetujui owner):
   - `supabase functions deploy threads-engagement --no-verify-jwt`
   - `supabase functions deploy telegram-webhook --no-verify-jwt` (versi yang memuat rute `te:` dan `/kata`)
5. **Uji**: di Telegram ketik `/threads_kuota`, lalu `/threads_cari`. Draf yang muncul bisa ditekan
   Lewati bila tidak sesuai.

## Yang belum ada

- Halaman aplikasi untuk mengatur kata kunci dan melihat kuota (saat ini lewat Telegram).
- Pembatasan per akun yang sudah pernah dibalas (dedup saat ini per utas, bukan per penulis).
- Kebijakan retensi untuk utas lama dan audit log tombol.
- Nama fungsi `threads-engagement` dan kolom `fields` pada keyword search perlu dicek ulang dengan
  dokumentasi Meta saat deploy pertama, karena dokumentasi yang ditemukan tidak sepenuhnya seragam.
