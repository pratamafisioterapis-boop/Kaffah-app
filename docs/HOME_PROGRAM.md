# Home program terapis

Terapis bisa memberi atau mengubah latihan di rumah tanpa sesi hari itu: menu **Home Program**, tombol di Riwayat Pasien, dan tab Exercise di profil pasien (mode sederhana). Hanya tampil bila portal pasien aktif di klinik.

## Program mana yang dilihat pasien
Yang **terakhir diatur** terapis: home program (`patient_home_programs`) atau SOAP (`medical_records.plan_data`). Aturannya satu, di `patient_exercise_plan` (`supabase/migrations/20261224140000_home_program.sql`); jangan membaca SOAP terakhir langsung.
- `medical_records.exercises_at` hanya berubah bila latihan SOAP berubah, jadi memperbaiki teks SOAP lama atau mengisi SOAP yang telat tidak menimpa home program.
- Setiap simpan = baris baru (riwayat). Baris tanpa latihan = program dihentikan. `end_date` lewat = portal kosong.
- Menyalin SOAP mengambil latihan dari home program bila itu yang berlaku (`withHomeProgram`). Tanpa ini, SOAP berikutnya mengembalikan latihan lama.

## Jadwal per latihan
`plan_data.exFreq[kode] = { week: 1..7, days?: [1..7], day: 1..6 }` (1 = Senin). Kode di `src/lib/exerciseFreq.js`, aturan server di `patient_exercise_due`.
- `days` diisi: hanya dijadwalkan pada hari itu. Hanya `week`: pasien bebas memilih hari, sampai jumlahnya tercapai minggu itu (Senin-Minggu).
- `day` (kali sehari) hanya petunjuk; centang tetap satu per latihan per hari.
- Tanpa `exFreq` = setiap hari, sama seperti sebelumnya.
- Latihan yang baru dipilih mendapat jadwal bawaan `plan_exercises.default_freq` lewat `denganJadwal` (kosong = setiap hari 1x). "Pakai program terakhir" dan resep lama tidak diubah.

## Dosis yang diubah saat sesi di klinik
Tombol **Latihan** di beranda terapis. Terapis memilih berlakunya:

| Pilihan | Tersimpan di | Portal | SOAP | PDF |
| --- | --- | --- | --- | --- |
| Klinik saja (bawaan) | `clinic_exercise_doses`, sampai diubah lagi atau dosis rumah diatur lebih baru | tetap | tetap | tetap |
| Klinik dan rumah, SOAP hari ini belum berinvoice | `plan_data` dan teks Plan SOAP itu | ikut | ikut | ikut |
| Klinik dan rumah, SOAP hari ini belum ada, sudah berinvoice, atau milik terapis lain | home program baru | ikut | tetap | tetap |

- SOAP yang disimpan sesudahnya mengalahkan home program hari itu, sama seperti aturan di atas. Form SOAP yang dibuka setelah dosis diubah sudah berisi dosis baru.
- SOAP yang berubah memperbarui kartu review di Telegram; tanda Oke tidak hilang.
