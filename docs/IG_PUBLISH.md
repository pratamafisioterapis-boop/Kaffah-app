# Publikasi Instagram (Feed, Reels, Story)

Status: **kode sudah ada, belum aktif.** Fungsi `ig-publish` belum di-deploy dan belum dijadwalkan,
karena izin `instagram_content_publish` belum disetujui Meta (lihat `docs/IG_APP_REVIEW.md`).

## Alur
1. Konten masuk tabel `ig_publish_queue` dengan status `draft`.
2. Admin klinik menyetujui di dasbor (tab Instagram di Pengaturan WhatsApp, fungsi `ig-publish-admin`) → status `approved`.
3. `ig-publish` (dipanggil terjadwal) mengambil baris `approved` yang sudah waktunya, mengklaimnya
   menjadi `publishing`, lalu: buat container → tunggu `FINISHED` → `media_publish`.
4. Hasil: `published` (dengan `ig_media_id`) atau `failed` (dengan `last_error`).

Hanya status `approved` yang diterbitkan. Tidak ada DM massal, follow, atau like otomatis.

## Jenis media
- **FEED**: gambar (`image_url`) + caption.
- **REELS**: video `.mp4`/`.mov` (`video_url`, `media_type=REELS`) + caption.
- **STORIES**: gambar atau video, tanpa caption (caption diabaikan).

## Saat akan diaktifkan
1. Setelah izin disetujui, pastikan scope di app mencakup izin publikasi. Di alur Instagram Login, nama
   izinnya bisa berbeda (`instagram_business_content_publish`); cek nama persisnya di dasbor Meta.
2. Set secret Supabase `IG_PUBLISH_SECRET` (nilai acak panjang, jangan ditulis di repo).
3. Deploy: workflow `deploy-wa-functions` dengan input `functions=ig-publish`.
4. Jadwalkan dengan pg_cron, mis. tiap menit, memanggil `ig-publish` dengan header `x-publish-secret`.
   Jadwalnya dibuat setelah deploy dan diuji dengan satu konten.

## Batasan Meta (periksa dokumentasi terbaru)
- Reels hingga 15 menit; media harus URL https publik.
- Batas sekitar 100 posting per 24 jam per akun.
- Instagram API tidak punya penjadwalan bawaan; jadwal dijalankan sistem ini.
