# Laporan aktivitas portal pasien ke grup Telegram

Owner melihat apa yang dilakukan pasien di portal (`/p/<token>`) dari satu grup Telegram. Khusus klinik Kaffah.

## Yang dikirim

| Kejadian | Bentuk | Sumber |
| --- | --- | --- |
| Pesan pasien | satu kabar, seketika, berbunyi | `patient_portal_messages` |
| Keluhan atau laporan kondisi | satu kabar, seketika, berbunyi | `patient_portal_feedback` |
| Buka portal, latihan dimulai, latihan selesai | satu kartu per pasien per hari, ditulis ulang di tempat, tanpa bunyi | `portal_aktivitas`, `patient_exercise_logs` |
| Pasang aplikasi | satu kabar, tanpa bunyi | `portal_aktivitas` |

- Android: `appinstalled`. iPhone tidak mengabari pemasangan, jadi yang terbaca adalah pertama kali dibuka dari ikonnya. Aplikasi yang sudah terpasang sebelum grup tersambung tidak dikabarkan.
- Uninstall tidak bisa dibaca: tidak ada peramban yang mengabarkannya ke situs.
- Dibuka lagi dalam 15 menit tidak dihitung. Kembali ke portal setelah 30 menit dihitung satu kunjungan baru.
- Tidak dicatat: halaman review owner (`/tinjau`), mode coba (`/p/<token>/air`), dan perangkat yang sedang masuk sebagai staf di domain yang sama. Staf yang membuka tautan pasien di domain lain dengan tanggal lahirnya tidak bisa dibedakan dari pasien.
- Isi pesan tanpa nomor RM, tanggal lahir, nomor HP, diagnosa, atau tautan portal.
- Push "Pesan dari" dan "Keluhan baru dari" ke owner beserta salinannya di chat pribadi bot (`portal_notify_staff`) tidak berubah.

## Alur

1. `src/lib/portalCatat.js` memanggil `portal_catat` di belakang layar. Gagal atau macet tidak terasa oleh pasien.
2. Pemicu `trg_portal_kabar` di pesan, keluhan, dan catatan latihan menandai baris di `portal_kabar`. Kesalahannya ditelan, jadi tidak pernah menggagalkan simpanan pasien.
3. Edge Function `portal-laporan` mengambil antrean (`portal_kabar_ambil`), mengirim, lalu menutupnya (`portal_kabar_selesai`). Dibangunkan pemicu untuk pesan dan keluhan; sisanya cron tiap menit, yang diam bila tidak ada yang menunggu.
4. Gagal kirim dicoba lagi 3, 6, 9 menit kemudian dan seterusnya, paling banyak 8 kali.

Selama grup belum tersambung tidak ada yang masuk antrean, jadi kejadian lama tidak pernah menyusul. `portal_aktivitas` dan `portal_kabar` serta fungsinya tertutup untuk pasien dan staf; hanya `portal_catat` yang boleh dipanggil anon, dengan sesi portal yang sah.

## Menayangkan

1. Migrasi `20261226350000_laporan_portal.sql`.
2. Merge ke `main`, lalu deploy `portal-laporan` dan `telegram-webhook` dari `main`.
3. Migrasi `20261226350100_laporan_portal_cron.sql`.
4. Buat grup, tambahkan bot Kaffah, ketik `/grup_portalpasien` di grup itu.

Mematikan: hapus baris `portal_aktivitas` di `telegram_group_routes`.

Uji: `node scripts/test-laporan-portal.mjs`.
