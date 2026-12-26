# Review portal dan PDF pasien lewat grup Telegram

Owner memeriksa tampilan portal pasien dan PDF Laporan Terapi dari grup Telegram, tanpa tanggal lahir pasien. Khusus klinik Kaffah.

## Alur

1. Setiap SOAP mendapat satu kartu di grup setelah hasil setelah terapi terisi (jeda 2 menit), atau 2 jam setelah SOAP dibuat bila belum terisi. Hanya SOAP sejak grup tersambung dan paling lama 24 jam. Pukul 21.00 sampai 07.00 WITA tidak ada kartu.
2. Tombol **Portal** dan **PDF** membuka `/tinjau` di dalam Telegram. Tampilan portal memakai komponen yang sama dengan `/p/<token>`.
3. **Oke** atau **Perlu diperbaiki** ditekan di grup atau di halaman review.
   - *Isi SOAP*: terapisnya mendapat notifikasi di aplikasi beserta catatannya. Kartunya muncul lagi ("SOAP sudah diubah, cek lagi") setelah isi SOAP berubah.
   - *Tampilan*: masuk daftar `/perbaikan`.
4. Perintah di grup: `/pasien <nama atau RM>`, `/perbaikan`, `/tutup` (menutup semua halaman review yang masih terbuka).

## Keamanan

- Yang membuka halaman diperiksa dari tanda masuk Telegram Mini App (`initData`, ditandatangani dengan token bot): hanya akun `TELEGRAM_CHAT_ID`, paling lama 5 menit, sekali pakai. Tautannya sendiri hanya membuka bot, jadi diteruskan ke orang lain tidak berguna dan pratinjau tautan tidak menghabiskan apa pun.
- Sesi 30 menit untuk satu SOAP. Token portal asli dan tanggal lahir tidak pernah dikirim ke peramban atau Telegram.
- Data dibaca `tinjau_sebagai_pasien`: tautan dan sesi sementara dibuat di dalam subtransaksi, `portal_get_*` dipanggil, lalu semuanya digulung balik. Tidak ada kunjungan portal, laporan, latihan, chat, atau jadwal yang tercatat. Login pasien tidak berubah.
- Tabel `portal_tinjauan` dan `portal_tinjau_sesi` serta fungsi `tinjau_*` hanya untuk service_role. Pintunya hanya Edge Function `portal-tinjau`.

## Batas

- Dibuka dari aplikasi Telegram di HP atau komputer, bukan Telegram Web.
- PDF disusun dari SOAP saat ini, bukan berkas yang sudah pernah dikirim ke pasien.
- Baris "Pasang aplikasi" di portal tidak ditampilkan.

## Berkas

| Bagian | Berkas |
| --- | --- |
| Tabel dan fungsi database | `supabase/migrations/20261226200000_tinjau_portal.sql` |
| Jadwal pengiriman kartu | `supabase/migrations/20261226200100_tinjau_portal_cron.sql` |
| Edge Function | `supabase/functions/portal-tinjau`, bagian murninya `_shared/tinjau.ts` |
| Pesan dan tombol dari Telegram | `supabase/functions/telegram-webhook` meneruskan ke `portal-tinjau` |
| Halaman | `src/pages/portal/tinjau` |

## Menayangkan

1. Migrasi `20261226200000`.
2. Merge ke `main`, lalu deploy `portal-tinjau` dan `telegram-webhook` dari `main`.
3. Migrasi `20261226200100` (cron tiap 2 menit; diam selama grup belum tersambung).
4. Buat grup, tambahkan bot, ketik `/grup_reviewportal` di grup itu.
5. Opsional: di BotFather, Bot Settings, Configure Mini App, isi `https://kaffahphysio.id/tinjau`. Tanpa ini tombol grup membuka chat pribadi bot dulu.

Uji: `node scripts/test-tinjau-portal.mjs`.
