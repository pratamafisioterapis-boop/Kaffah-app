# Fungsi Edge (Supabase)

Semua fungsi edge yang aktif di produksi (project `dqkejdamagvlhqvxaqej`) kini ada di folder ini. Sebelumnya
sebagian hanya ada di Supabase sehingga tidak bisa dibangun ulang bila project hilang. Salinan ini diambil dari
produksi pada 29 Nov 2026; yang diubah hanya fungsi yang ditandai **(dikunci)**.

> Deploy: `supabase functions deploy <nama> --project-ref dqkejdamagvlhqvxaqej` (tambahkan `--no-verify-jwt`
> untuk fungsi bertanda **tanpa JWT** di bawah). Folder `_shared/` dipakai bersama oleh fungsi `wa-*`.

## Autentikasi per fungsi

**Tanpa JWT (`verify_jwt = false`)** — mengautentikasi sendiri di dalam kode (secret, token, atau JWT manual):

| Fungsi | Cara autentikasi |
|---|---|
| `send-push-notification` | JWT pengguna valid **atau** header `x-internal-secret` (trigger DB) |
| `send-therapist-notifications` | header `x-internal-secret` (cron/trigger DB) |
| `google-sheets-sync` **(dikunci)** | jalur cron: `x-internal-secret`; jalur pengguna: JWT owner/super_admin |
| `wa-watzap-webhook`, `watzap-webhook` | token di URL / header |
| `telegram-webhook`, `send-telegram` | secret Telegram / `x-internal-secret` |
| `wa-ai-reply`, `wa-ai-revision-notify`, `wa-admin-reply-times` | bearer service role atau token cron |
| `register-clinic` | token undangan Clinara |
| `manage-clinic-domain`, `clinara-cs` | JWT pengguna diperiksa di kode |
| `gbp-oauth` | POST `start` memeriksa JWT owner; GET callback memakai `state` sekali pakai (lihat `docs/GBP_REVIEWS.md`) |
| `portal-tinjau` | header `x-internal-secret` (cron, `telegram-webhook`); halaman `/tinjau`: tanda tangan Telegram milik owner, lalu token sesi 30 menit (lihat `docs/TINJAU_PORTAL.md`) |
| `portal-laporan` | header `x-internal-secret` (trigger & cron DB; lihat `docs/LAPORAN_PORTAL.md`) |
| `portal-bot` | header `x-internal-secret` (trigger & cron DB, `telegram-webhook`; lihat `docs/BOT_PORTAL.md`) |
| `gbp-reviews-sync` | header `x-internal-secret` (cron, atau `telegram-webhook` untuk tombol `gr:`) |
| `google-drive-oauth-callback` | `state` sekali pakai |
| `google-contacts-oauth-callback` | `state` sekali pakai (khusus klinik Kaffah) |
| `google-contacts-sync` | token cron / service role (trigger & cron antrean); jalur uji: JWT owner Kaffah |
| `generate-birthday-messages`, `generate-therapy-reminder`, `generate-package-expiry-alerts`, `generate-follow-up-post-therapy`, `cleanup-expired-follow-ups` | **belum ada autentikasi** — dipanggil penjadwal eksternal; lihat catatan di bawah |

**Dengan JWT (`verify_jwt = true`)**: `admin-create-user`, `admin-reset-password`, `impersonate-user`, `portal-exercise-video`,
`exercise-media-kecil` (ditambah kunci sementara dari tabel `media_kecil_kunci`; dipakai `tools/kecilkan-media-latihan.mjs`),
`soap-clinical-advice`, `soap-assessment-advice`, `pemilih-*`, `wa-watzap-send`, `wa-watzap-status`, `wa-cloud`,
`therapist-drive-upload`, `clinic-media-drive-upload`, `google-drive-oauth-start`, `google-contacts-oauth-start`, `upload-exercise-illustration`,
`ingest-journal-document`, `process-booking-whatsapp-now`, `whatsapp-scheduler`.

**Email notifikasi booking untuk terapis Kaffah:** `send-push-notification` selalu mengirim email (selain push, walau sudah punya
token push) ke terapis klinik **Kaffah Physiotherapy** untuk notifikasi booking (ada `appointment_id`). Klinik lain tidak dikirimi email.
Pengirim `notifikasi@kaffahphysio.id` (domain terverifikasi di Resend; bisa diganti lewat secret opsional `RESEND_FROM_EMAIL`).

**Hanya internal (service role / `x-internal-secret`) — dikunci:** `send-email`, `send-whatsapp`. Sebelumnya user login mana pun
(termasuk akun pasien) bisa memakainya untuk mengirim email atau WhatsApp atas nama klinik.

## Catatan keamanan yang belum ditutup
- `generate-*` dan `cleanup-expired-follow-ups` publik dan tidak mengautentikasi. Siapa saja yang tahu URL-nya bisa memicu
  pengisian antrean follow-up. Penjadwal eksternal yang memanggilnya belum teridentifikasi; setelah ditemukan, tambahkan
  `x-internal-secret` seperti `google-sheets-sync`.
- `pemilih-ocr-ktp` dan `pemilih-upload-ktp-drive` hanya mewajibkan JWT valid tanpa pengecekan role, jadi akun login mana pun bisa
  memakai kuota Anthropic / folder Drive. Tambahkan pengecekan role relawan/DPC bila diinginkan.
- Fungsi `send-whatsapp` dipanggil `process-booking-whatsapp-now` (provider `wablas` lama). Pemanggil lain di database
  (`send_missing_recap_report`, `process_booking_whatsapp_auto`) mengirim tanpa token sehingga selalu ditolak; fungsi-fungsi itu
  perlu dibersihkan atau diperbaiki.

## Fungsi lama yang dinonaktifkan di produksi (tidak ada di repo)
Dibalas `410 Gone` setelah audit keamanan karena tanpa autentikasi dan tidak dipakai aplikasi: `create-user`,
`verify-therapist-emails`, `upload-to-google-drive`, `whatsapp-inbound`, `send-whatsapp-message`,
`send-follow-up-whatsapp`, `debug-vercel-domains`, `debug-sheets-test`, `debug-drive-test`, `migrate-invoice-files`,
`purge-old-invoice-files`. Hapus lewat dashboard bila sudah tidak diperlukan.

## Secret yang dipakai kode (hanya nama, nilai tidak disimpan di sini)
`ANTHROPIC_API_KEY`, `WA_AI_MODEL`, `WA_AI_FAST_MODEL`, `WA_AI_FAQ_HAIKU`, `WA_AI_BOOKING_FIRST_MODEL`, `WA_AI_BOOKING_ALERT`, `TELEGRAM_BOOKING_ALERT_CHAT_ID`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`,
`TELEGRAM_INTERNAL_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_PROJECT_ID`,
`GOOGLE_CLIENT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `GOOGLE_PEMILIH_PRIVATE_KEY`, `GOOGLE_PEMILIH_CLIENT_EMAIL`,
`GOOGLE_FOLDER_ID_PEMILIH`, `GOOGLE_SHARE_WITH_EMAIL`, `FCM_SERVICE_ACCOUNT`, `VOYAGE_API_KEY`, `RESEND_API_KEY`,
`META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `BABLAST_WABA_API_KEY`, `WATZAP_WEBHOOK_TOKEN`, `VERCEL_API_TOKEN`,
`VERCEL_TEAM_ID`, `VERCEL_PROJECT_ID`, `CS_ROUTINE_URL`, `CS_ROUTINE_TOKEN`, `CS_ROUTINE_ID`, `CS_ROUTINE_BETA`.
`SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` disediakan otomatis oleh Supabase.

Rahasia internal antar-komponen (`x-internal-secret`) ada di tabel `public.internal_secrets` (nama `edge_internal`) dan dikirim
oleh `public.internal_fn_headers()` dari trigger/cron database. Tabel itu ikut ter-backup bersama database.
