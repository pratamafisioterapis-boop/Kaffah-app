# Facebook Page Kaffah: posting, DM Messenger, dan komentar

Status: **kode sudah ada, belum di-deploy.** Migrasi, deploy, dan pengaktifan webhook menunggu persetujuan owner.

## Yang sudah dibangun

| Bagian | Berkas | Perilaku |
|---|---|---|
| Posting Page | `social-post-approval` (`platform = 'facebook'`) | Draf ke Telegram owner, diposting hanya setelah **Setujui**. Teks saja → `/{page}/feed`, dengan foto → `/{page}/photos`. |
| Webhook | `fb-webhook/index.ts` | Verifikasi Meta, tanda tangan `X-Hub-Signature-256`, lalu catat DM dan komentar. |
| Parser & penulisan | `_shared/fb_events.ts` (+ `_test.ts`) | DM masuk/keluar (`channel = 'messenger'`), komentar (`channel = 'facebook_comment'`). |
| Migrasi | `20261219150000_social_posts_gbp_facebook.sql`, `20261219160000_facebook_page_inbox_channels.sql` | Tipe platform `facebook`; channel inbox baru. |

## Aturan yang dijaga

- **Tidak ada posting atau komentar tanpa persetujuan owner.** Komentar dan DM **tidak** dibalas otomatis.
- **Komentar hanya dicatat** di inbox. Membalas komentar berarti balasan publik, jadi harus lewat draf + persetujuan (belum dibangun).
- **DM Messenger belum dibalas AI.** `wa-ai-reply` hanya mengenal channel `waba`, `bablast`, `instagram`. Channel lain
  dinormalisasi menjadi `waba` dan akan membalas lewat WhatsApp, jadi fungsi AI tidak dipanggil untuk kanal ini.
  Menyambungkan AI perlu jalur kirim Messenger di `wa-ai-reply` (sekitar 10 titik cabang `ctx.channel === "instagram"`).
- **Balasan dari dasbor** ditolak untuk percakapan `fb:` (`wa-inbox-send`), supaya tidak terkirim lewat WhatsApp.
- Isi pesan dan komentar pasien tidak disimpan di repo.

## Setup (sekali, oleh owner di konsol Meta)

Semua langkah memakai app Meta dan portofolio **Kaffah physio** yang sudah ada.

1. **Page Access Token untuk Page Kaffah** dari System User (token tidak kedaluwarsa, izin
   `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`, `pages_messaging`, `pages_manage_metadata`).
   Simpan sebagai secret Supabase `FB_PAGE_ACCESS_TOKEN`. Jangan tulis di repo atau chat.
2. Secret `FB_PAGE_ID` = ID numerik Page Kaffah.
3. Secret `FB_WEBHOOK_VERIFY_TOKEN` = string acak panjang (dipilih sendiri, sama dengan yang dimasukkan di konsol).
4. **Webhook di konsol Meta** (app Kaffah physio → Webhooks → objek **Page**):
   - Callback URL: `https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/fb-webhook`
   - Verify token: nilai `FB_WEBHOOK_VERIFY_TOKEN`.
   - Field: `messages`, `messaging_postbacks`, `feed`.
5. **Langganan Page**: `POST /{page-id}/subscribed_apps?subscribed_fields=messages,messaging_postbacks,feed`
   dengan Page Access Token di atas.
6. **Deploy** (setelah owner menyetujui): `fb-webhook` dan `social-post-approval` dengan `verify_jwt = false`.
   Gunakan workflow `deploy-wa-functions` atau `supabase functions deploy <nama> --no-verify-jwt`.
7. **Migrasi**: `20261219150000_social_posts_gbp_facebook.sql` lalu `20261219160000_facebook_page_inbox_channels.sql`.
8. **Uji**: buat baris `social_posts` dengan `platform = 'facebook'` dan `dry_run = true`, lalu tekan Setujui di
   Telegram. Baris uji berhenti sebelum API posting. Kirim satu DM ke Page dan satu komentar dari akun uji untuk
   memastikan muncul di Inbox.

## Batasan Meta yang perlu diingat

- Komentar dan DM hanya bisa diterima selama app dalam mode Live dan izin sudah disetujui (`pages_messaging`
  butuh App Review). Tanpa itu, webhook diam tanpa error.
- Balasan Messenger hanya dalam 24 jam sejak pesan terakhir pengguna.
- Pesan Messenger dari pengguna yang belum pernah berinteraksi dengan Page tidak mengirim nama; kolom nama
  percakapan tetap kosong.

## Belum ada (tahap berikutnya)

- Jalur AI untuk DM Messenger di `wa-ai-reply` dan saklar AI khusus kanal ini.
- Draf balasan komentar yang dikirim ke Telegram untuk disetujui.
- Pemilihan foto lebih dari satu untuk posting Facebook (saat ini hanya foto pertama).
