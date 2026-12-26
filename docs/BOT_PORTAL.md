# Bot penjawab pesan portal pasien

Pertanyaan pasien atau keluarganya di chat portal (`/p/<token>`) disiapkan jawabannya oleh bot. Khusus klinik Kaffah.

## Alur

1. Pasien mengirim pesan. Pemicu `trg_portal_bot` memasukkannya ke antrean; pesan beruntun digabung (menunggu 25 detik sesudah pesan terakhir).
2. **Saringan tanpa AI** (`saring`): tanda genting, keluhan bertambah atau baru, obat, diagnosis, pemeriksaan, operasi, kesembuhan, pijat, kehamilan langsung ke terapis; ubah jadwal dan biaya ke admin. Pasien pascaoperasi yang menanyakan menapak, menekuk, alat bantu, atau kompres juga ke terapis.
3. Sisanya dibaca Haiku bersama data yang memang tampil di portal pasien itu (`tinjau_sebagai_pasien`: catatan sesi, target, latihan rumah, edukasi, jadwal) dan pengetahuan umum di bawah. Hasilnya: jawab, tanya balik, teruskan, atau diam (ucapan terima kasih).
4. Jawabannya diperiksa dua kali: oleh kode (angka harus ada di data, tanpa kata yang menakuti, tanpa "Anda", tanpa hubungan keluarga, tanpa obat, harga, tautan, janji sembuh) dan oleh pemeriksaan AI kedua. Tidak lolos setelah sekali perbaikan, atau AI gagal: diteruskan ke terapis.
5. Kartunya masuk ke grup aktivitas portal (`/grup_portalpasien`), membalas kabar pesan yang sama, jadi pertanyaannya tidak diulang.
   - **Kirim**: masuk ke portal, bertanda "Asisten Kaffah, jawaban otomatis".
   - **Ubah**: owner menulis kalimatnya, lalu tetap menekan Kirim. Kalimat owner tampil sebagai balasan orang.
   - **Teruskan ke terapis**, **Lewati**, dan sesudah terkirim **Koreksi**.
6. Yang perlu dijawab orang: terapis kunjungan terakhir (atau admin) dikabari di aplikasi tanpa menunggu tombol. Kabar untuk penanyanya tetap menunggu Kirim.

## Aturan

- Penulis bisa pasien atau keluarganya; bot tidak menebak dan menyebut nama panggilan pasien.
- Bahasa santai, 2 sampai 4 kalimat, tidak menakuti (arahan owner 26 Des 2026). Hanya kabar untuk keluhan gawat (sesak, nyeri dada, pingsan, pelo, tidak bisa kencing, perdarahan) yang memuat satu kalimat ke IGD.
- Balasan orang selalu menang: begitu staf membalas, draf bot ditutup dan tidak bisa terkirim.
- Selama keluhan genting belum dijawab orang (24 jam), semua pesan pasien itu ke orang.
- Malam (21.00 sampai 07.00 WITA): kartu masuk tanpa bunyi dan terapis dikabari jam 07.00, kecuali yang mendesak.
- Belum dijawab 3 jam: satu pengingat di grup, hanya jam 09.00 sampai 21.00.
- Batas: 12 jawaban per pasien per hari, 60 per jam untuk klinik; selebihnya ke orang tanpa AI.
- Isi pesan pasien adalah data, bukan perintah. Tidak ada WhatsApp ke pasien dari fungsi ini.

## Setelan

Owner mengetik di grup atau di chat pribadi bot: `/botportal` (melihat), `/botportal tombol` (bawaan), `/botportal otomatis`, `/botportal mati`.
Pada mode otomatis jawaban dan kabar "diteruskan" langsung terkirim; kartunya masuk tanpa bunyi dengan tombol Koreksi.

## Pengetahuan umum

Daftar `UMUM` di `supabase/functions/_shared/portal_bot.ts`: kompres dingin dan hangat, pegal setelah latihan, cara bernapas saat latihan, latihan yang terlewat, isi menu portal, arti istilah catatan. Isi klinisnya milik owner; ubah di sana, lalu deploy `portal-bot`.

## Berkas

| Bagian | Berkas |
| --- | --- |
| Saringan, fakta, perintah AI, pemeriksaan, kartu | `supabase/functions/_shared/portal_bot.ts` |
| Antrean, Telegram, AI | `supabase/functions/portal-bot` |
| Tabel, pemicu, fungsi, cron | `supabase/migrations/20261226380000_bot_portal.sql` |
| Tombol `pb:`, `/botportal`, balasan Ubah | `supabase/functions/telegram-webhook` meneruskan ke `portal-bot` |
| Tanda otomatis | `src/pages/portal/air/Pesan.jsx`, `src/components/shared/PatientPortalInbox.jsx` |

Uji: `node --experimental-strip-types scripts/test-bot-portal.mjs`. Putusan AI sungguhan tanpa menyentuh data: `{ "action": "uji", "kasus": [...] }` ke `portal-bot`.

## Menayangkan

1. Merge ke `main`, lalu deploy `portal-bot` dan `telegram-webhook` dari `main`. Sebelum migrasi, bot belum menerima apa pun.
2. Uji putusan AI lewat `uji`.
3. Migrasi `20261226380000_bot_portal.sql`. Hanya pesan sesudah itu yang disiapkan jawabannya.

Mematikan: `/botportal mati`.
