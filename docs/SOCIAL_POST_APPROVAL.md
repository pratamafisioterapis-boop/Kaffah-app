# Posting IG & Threads dengan persetujuan Telegram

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
