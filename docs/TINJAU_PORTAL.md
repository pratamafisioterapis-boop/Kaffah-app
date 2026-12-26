# Review portal dan PDF pasien lewat grup Telegram

Owner memeriksa tampilan portal pasien dan PDF Laporan Terapi dari grup Telegram, tanpa tanggal lahir pasien. Khusus klinik Kaffah.

## Alur

1. Setiap SOAP langsung mendapat satu kartu di grup begitu disimpan (pemicu `trg_tinjau_soap` membangunkan `portal-tinjau`; cron 2 menit menjadi cadangan). Hanya SOAP sejak grup tersambung dan paling lama 24 jam. Pukul 21.00 sampai 07.00 WITA kartunya masuk tanpa bunyi.
   - SOAP sering disimpan di tengah sesi. Bila hasil setelah terapi menyusul atau SOAP diubah, kartu yang sama diperbarui dan menyebut jamnya, tanpa kartu kedua dan tanpa bunyi (Telegram tidak membunyikan pesan yang diubah).
   - Kartu yang sudah Oke lalu isi SOAP-nya berubah: kartu baru muncul ("SOAP sudah diubah, cek lagi") dan Portal serta PDF di Daily Recaps terkunci sampai Oke lagi (`tinjau_belum_oke`). Hasil setelah terapi tidak membatalkan Oke; kartunya diperbarui dengan keterangan "sebelum perubahan di atas".
   - Pengirimannya terjadi sesudah SOAP tersimpan, dan kesalahannya tidak pernah menggagalkan simpanan terapis.
2. Tombol **Portal** dan **PDF** membuka `/tinjau` di dalam Telegram. Tampilan portal memakai komponen yang sama dengan `/p/<token>`.
3. **Oke** atau **Perlu diperbaiki** ditekan di grup atau di halaman review.
   - *Isi SOAP*: terapisnya mendapat notifikasi di aplikasi beserta catatannya. Kartu baru muncul ("SOAP sudah diubah, cek lagi") setelah isi SOAP berubah. Hasil setelah terapi yang baru pertama kali diisi tidak dihitung sebagai perbaikan.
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
| Tabel dan fungsi database | `supabase/migrations/20261226200000_tinjau_portal.sql`, `20261226230000_tinjau_langsung.sql`, `20261226240000_tinjau_tombol_grup.sql`, `20261226260000_kirim_tunggu_oke.sql`, `20261226270000_oke_ulang.sql` |
| Jadwal cadangan | `supabase/migrations/20261226200100_tinjau_portal_cron.sql` |
| Edge Function | `supabase/functions/portal-tinjau`, bagian murninya `_shared/tinjau.ts` |
| Pesan dan tombol dari Telegram | `supabase/functions/telegram-webhook` meneruskan ke `portal-tinjau` |
| Halaman | `src/pages/portal/tinjau` |

## Menayangkan

1. Migrasi `20261226200000`.
2. Merge ke `main`, lalu deploy `portal-tinjau` dan `telegram-webhook` dari `main`.
3. Migrasi `20261226200100` (cron tiap 2 menit; diam selama grup belum tersambung).
4. Buat grup, tambahkan bot, ketik `/grup_reviewportal` di grup itu.
5. Di BotFather: bot Kaffah, Bot Settings, Configure Mini App, isi `https://kaffahphysio.id/tinjau`. Tombol Portal dan PDF lalu membuka halaman langsung di atas grup, dan kartu 7 hari terakhir ikut diganti tombolnya paling lama 2 menit kemudian. Selama belum diatur, tombolnya membuka chat pribadi bot dulu (Telegram tidak mengizinkan bot memasang tombol halaman di grup tanpa pengaturan ini).

Uji: `node scripts/test-tinjau-portal.mjs`.
