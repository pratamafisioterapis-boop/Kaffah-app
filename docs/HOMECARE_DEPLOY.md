# Home care otomatis: langkah deploy dan daftar uji

Fitur ini belum pernah dijalankan dengan WA atau Telegram sungguhan. Anggap semuanya belum terbukti benar sampai daftar uji di bawah lolos.
Penjelasan alur ada di `docs/WA_AI_ASSISTANT.md` (bagian "Home care").

## 0. Sebelum mulai
- Semua perubahan ada di branch `claude/stoic-hypatia-m6ac56`. Belum ada PR.
- Saklar `wa_ai_settings.homecare_intake_enabled` bawaan MATI. Selama mati, chat home care tetap diserahkan ke admin seperti dulu.
- Ajukan dua template Meta di Watzap (nomor 0812-3333-9435), tunggu disetujui:
  - `homecare_cek_terapis`, parameter bernama: `nama_terapis`, `keluhan`, `alamat`, `jam`.
  - `homecare_konfirmasi_jadwal`, parameter bernama: `hari`, `jam`, `terapis`, `biaya`.
  Nama parameter di template harus persis sama dengan di atas.

## 1. Migrasi database (berurutan)
Terapkan satu per satu ke proyek `dqkejdamagvlhqvxaqej`:
1. `20261220210000_homecare_requests.sql` (tabel permintaan, saklar)
2. `20261220211000_homecare_therapists.sql` (kolom terapis home care + isi awal Prasetyo, Alma, Nur Fadila)
3. `20261220212000_homecare_time_type.sql`
4. `20261220213000_homecare_reject_reason.sql`
5. `20261220214000_homecare_booking.sql`
6. `20261220215000_homecare_returning_patient.sql`

Setelah no. 2, cek hasil isi awal terapis:
```sql
select name, is_active, homecare_eligible, homecare_times, homecare_recommended
from physiotherapists where homecare_eligible order by name;
```
Harus tepat 3 terapis (Prasetyo, Alma, Nur Fadila). Bila ada yang salah atau kurang, perbaiki langsung di tabel.

## 2. Deploy fungsi
Keduanya tanpa JWT (mengautentikasi sendiri):
```
supabase functions deploy wa-ai-reply --no-verify-jwt --project-ref dqkejdamagvlhqvxaqej
supabase functions deploy telegram-webhook --no-verify-jwt --project-ref dqkejdamagvlhqvxaqej
```
Pastikan secret `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_CHAT_ID` sudah ada (sudah dipakai fitur lain).

## 3. Grup Telegram
1. Buat grup baru, tambahkan bot, jadikan admin.
2. Ketik `/grup_homecare` di grup itu (hanya owner). Bot membalas "Grup ini sekarang menerima permintaan home care".

## 4. Uji bertahap (saklar masih MATI)
- [ ] U1. Chat percobaan "bisa home care?" dari nomor lain: AI tetap diam dan chat ditandai handoff (perilaku lama).

## 5. Nyalakan saklar, uji dengan nomor sendiri
```sql
update wa_ai_settings set homecare_intake_enabled = true where clinic_id = '<id klinik Kaffah>';
```
Pakai nomor sendiri sebagai pasien dan satu terapis uji (atau nomor Anda yang didaftarkan sementara sebagai terapis).

**Pasien baru**
- [ ] U2. "Bisa home care?" → AI menjawab bisa, menanyakan nama, hubungan, nama pasien, keluhan, alamat; tidak menyebut harga atau jam.
- [ ] U3. Setelah semua data ada → ringkasan muncul di grup dengan tombol Setuju / Tidak setuju (dan hanya sekali).
- [ ] U4. Tidak setuju → pilih alasan lokasi → pasien menerima draf lokasi; chat ditandai handoff. Ulangi dengan alasan keluhan → draf keluhan (tanpa ajakan ke klinik).
- [ ] U5. Setuju → muncul tombol terapis (hanya 3 terapis) → pilih terapis → tombol jam (⭐ di rekomendasi) → pilih jam → pilih Dalam/Luar jam kerja.
- [ ] U6. Terapis menerima pesan: teks biasa bila jendela 24 jam terbuka, template bila tertutup. Cek keduanya (balas dulu dari nomor terapis untuk membuka jendela, lalu tunggu >24 jam atau pakai nomor yang belum pernah chat).
- [ ] U7. Terapis membalas "bisa besok" → Telegram menampilkan hari dan jam; pasien menerima konfirmasi (teks atau template).
- [ ] U8. Terapis membalas tidak jelas ("nanti ya") → Telegram memberi peringatan; tidak ada pesan ke pasien.
- [ ] U8b. Terapis membalas "tidak bisa" → pesan Telegram baru dengan tombol terapis lain (tanpa terapis yang menolak); memilih terapis lain lanjut ke jam dan tipe waktu seperti biasa.
- [ ] U9. Pasien membalas "ya" → booking home care terbuat di aplikasi (terapis, tanggal, jam benar; `is_homecare` true; `homecare_time_type` sesuai pilihan; sumber `ai_whatsapp`); konfirmasi WA dari sistem terkirim; Telegram melapor.
- [ ] U10. Pasien membalas "bisa jam 3?" atau "mau tanya dulu" → tidak ada booking; admin diberi tahu dan chat diserahkan. Balasan "boleh kak" / "berkenan" → booking dibuat (seperti U9).
- [ ] U11. Pasien membalas "tidak" → stage `cancelled`; admin diberi tahu.

**Pengaman**
- [ ] U12. Tombol ditekan akun selain owner → ditolak.
- [ ] U13. Tombol Setuju ditekan dua kali → "Sudah diproses", tidak ada pesan ganda.
- [ ] U14. Template belum disetujui (matikan sementara atau pakai nama salah) → Telegram memberi peringatan gagal kirim; tidak ada pesan setengah jadi ke pasien.

**Pasien lama**
- [ ] U15. Nomor pasien terdaftar yang pernah home care → label "(pasien lama)", terapis sebelumnya bertanda ⭐ dan info jam home care terakhir tampil.
- [ ] U16. Booking dari U9 untuk pasien lama tertaut ke data pasien (bukan data tamu).
- [ ] U17. Pasien lama (riwayat terakhir home care) menulis "kapan bisa lanjut" tanpa kata home care → masuk alur ini. Pasien lama biasa (riwayat terakhir di klinik) → alur AI biasa, tidak berubah.

## 6. Bila ada masalah
- Matikan saklar: `update wa_ai_settings set homecare_intake_enabled = false where clinic_id = '<id>'`. Chat baru kembali diserahkan ke admin. Permintaan yang sedang berjalan tidak dilanjutkan otomatis.
- Untuk membatalkan kode, deploy ulang versi sebelumnya dari `main` (`wa-ai-reply` dan `telegram-webhook`). Kolom dan tabel baru aman dibiarkan.

## 7. Keterbatasan yang sudah diketahui
- Bila satu terapis punya beberapa permintaan yang sedang menunggu, balasannya dianggap untuk permintaan terbaru.
- Durasi booking home care di kode adalah 60 menit (sudah dikonfirmasi owner).
- Booking pasien baru memakai data tamu (nama dan nomor), belum menciptakan data pasien.
- Pasien lama dicocokkan dari nomor dan nama; bila nama tidak cocok, dianggap pasien baru.
- Biaya Rp300.000 tertulis di pesan; tarif sebenarnya mengikuti tipe waktu yang dipilih di aplikasi.

## Catatan deploy 20 Des 2026

- Migrasi home care sudah dipasang di produksi lewat MCP (nama migrasi: homecare_requests, homecare_therapists,
  homecare_time_type, homecare_reject_reason, homecare_booking, homecare_returning_patient).
- `telegram-webhook` v49 dan `wa-ai-reply` v193 sudah di-deploy. `wa-ai-reply` dipasang dengan entrypoint kecil yang
  mengimpor kode dari raw.githubusercontent.com pada commit yang dikunci (91c4bda, repo publik), supaya isinya sama
  persis dengan repo tanpa disalin ulang. Sebelumnya hash tiap file sudah dicek sama dengan repo.
  Deploy normal berikutnya (CLI/workflow) akan menimpa entrypoint ini seperti biasa.
- Saklar `wa_ai_settings.homecare_intake_enabled` sudah dinyalakan untuk Kaffah. Matikan dengan
  `update wa_ai_settings set homecare_intake_enabled = false where clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a';`
