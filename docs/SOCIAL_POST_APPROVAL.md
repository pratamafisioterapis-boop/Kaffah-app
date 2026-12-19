# Posting IG, Threads, Google Business & Facebook Page dengan persetujuan Telegram

- Tabel `social_posts`: satu baris per post (platform, tanggal, jam tayang, caption, balasan utas, lampiran).
- Fungsi `social-post-approval` (verify_jwt off, header `x-internal-secret` = `TELEGRAM_INTERNAL_SECRET`):
  - `tick` (cron `social-post-approval-tick`, tiap 5 menit): jam 07.00 WITA kirim draf hari itu ke chat
    pribadi owner; terbitkan yang sudah disetujui saat `scheduled_at`; draf yang tidak disetujui sampai
    jam tayangnya tiba menjadi `expired`.
  - `status`: cek izin posting Instagram dan token Threads tanpa membuka rahasia.
  - `send` / `simulate_approve`: untuk uji. `simulate_approve` hanya untuk baris `dry_run`.
- `telegram-webhook` meneruskan tombol `sp:`, balasan owner ke pesan draf (foto/video = lampiran,
  teks = ganti isi; utas dipisah baris `---`), serta `/konten` dan `/draf N`.
- Instagram: 1 foto = post foto, beberapa = carousel, 1 video = Reel. Draf IG wajib lampiran sebelum
  tombol Setujui muncul. File dari Telegram disimpan di bucket publik `ig-media/social-posts/`.
- Threads: post utama lalu tiap bagian diposting sebagai balasan ke bagian sebelumnya. Token di tabel
  `threads_accounts` (atau secret `THREADS_ACCESS_TOKEN` + `THREADS_USER_ID`), diperbarui otomatis.
- Tanpa tombol Setujui dari owner tidak ada yang diposting. Baris `dry_run` berhenti sebelum API posting.
- Isi draf konten tidak disimpan di repo (repo publik); dimuat langsung ke tabel.

## Google Business Profile (`platform = 'gbp'`)

- Teks posting di `caption` (maks. 1.500 karakter). Foto opsional di `media`; hanya foto pertama yang dipakai.
  Video tidak didukung untuk kanal ini.
- Diposting sebagai **localPost** (`POST mybusiness.googleapis.com/v4/{akun}/{lokasi}/localPosts`) memakai
  refresh token yang sudah ada di `google_business_settings` (OAuth `gbp-oauth`, scope `business.manage`).
  Akun dan lokasi diambil dari sinkron ulasan; jalankan "Sinkron sekarang" sekali bila `account_name` kosong.
- Logika murni dan validasi: `_shared/social_channels.ts` (+ `_test.ts`). Pemanggilan Google: `_shared/gbp_api.ts`.

## Facebook Page (`platform = 'facebook'`)

- Teks di `caption` (maks. 5.000 karakter). Tanpa foto → `POST /{page-id}/feed`; dengan foto → `POST /{page-id}/photos`
  (`url` + `caption`). Hanya foto pertama yang dipakai; video belum didukung.
- Memakai Page Access Token dari System User portofolio Kaffah physio. Secret: `FB_PAGE_ID`, `FB_PAGE_ACCESS_TOKEN`
  (Graph API `FB_GRAPH` di `_shared/instagram.ts`). Nilai token tidak disimpan di repo.
- Komentar dan DM Messenger **tidak** diposting otomatis: lihat `docs/FACEBOOK_PAGE.md`.

## Setup kanal baru (sekali, oleh owner / developer)

1. Migrasi `20261219150000_social_posts_gbp_facebook.sql` (menambah `gbp` dan `facebook` ke `social_posts.platform`).
2. Deploy `social-post-approval` (verify_jwt false), setelah owner menyetujui deploy di sesi ini.
3. Google Business: tidak ada konsol baru; API localPosts memakai project "Invoice kaffah" yang sama dengan ulasan.
4. Facebook Page: set secret `FB_PAGE_ID` dan `FB_PAGE_ACCESS_TOKEN` (Page token dari System User, izin `pages_manage_posts`).
5. Uji: buat baris `dry_run` untuk tiap kanal, lalu `simulate_approve`. Baris uji tidak memanggil API posting.
