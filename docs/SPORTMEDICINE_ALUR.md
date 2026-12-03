# Alur klinik Sport Medicine (pasca operasi)

Berlaku untuk klinik dengan `clinics.postop_enabled = true` ("mode sederhana"). Klinik lain tidak terpengaruh.
Pelengkap `docs/POSTOP_MONITOR.md` (data & protokol); dokumen ini fokus pada **alur kerja harian** dan **UI yang disembunyikan**.

## Prinsip
Klinik ini hanya mengurus **riwayat latihan dan progres pemulihan pasca operasi**. SOAP umum, target/insentif, paket, follow-up, dan keuangan terapis tidak dipakai.
Tiga hal harus mudah: (1) memasukkan appointment, (2) menambah latihan, (3) melihat progres, dari sisi terapis maupun pasien.

## Kondisi sekarang (hasil pengecekan kode)

| Langkah | Sudah ada | Kekurangan |
|---|---|---|
| Appointment | `SimpleSchedule`: jadwal per hari tanpa jam, satu baris = satu `daily_recaps`; tidak memicu WA/Telegram | Tidak terhubung ke episode pasca operasi; dari jadwal, tombol utama masih "Tulis SOAP" |
| Pasien & operasi | `PostopMonitor` (daftar, filter, tanda "belum diukur >3 minggu"), form episode, `PostopEpisodeDetail` | Tidak ada tombol "Jadwalkan kunjungan" dari detail episode |
| Tambah latihan | Hanya lewat **Plan di form SOAP** (`PlanChecklist`): katalog per diagnosa, dosis cepat, program terakhir, paket latihan klinik (`exercise_program_templates`) | Terapis harus membuka form SOAP penuh hanya untuk memberi latihan; latihan tidak terkait fase protokol |
| Progres terapis | Grafik tren + LSI, tabel pengukuran, panel fase (`PostopPhasePanel`) | Tidak ada riwayat latihan yang diberikan per kunjungan, dan tidak ada kepatuhan pasien (`patient_exercise_logs` sudah tercatat dari portal tetapi belum ditampilkan ke terapis) |
| Progres pasien | Portal Clinara: Beranda, Progres, Latihan (centang harian, video/ilustrasi, streak) | Pasien belum melihat fase dan grafik pengukurannya sendiri dengan jelas (perlu dicek di tab Progres) |
| Beranda terapis | Widget target, performa, laporan bulanan, tips, distribusi tipe pasien | Semua itu irrelevan di klinik ini |

## Rancangan alur target

1. **Jadwal** (`/therapist/booking`): pilih hari, tambah pasien. Baris jadwal menampilkan fase + minggu pasca operasi bila pasien punya episode aktif. Tombol utama baris: **Mulai sesi**.
2. **Sesi** (satu layar, menggantikan "Tulis SOAP" sebagai jalur utama):
   - Pengukuran hari ini (nyeri, ROM, kekuatan; pilihan mengikuti regio episode).
   - Latihan: pakai program terakhir / paket klinik / cari katalog, atur dosis.
   - Catatan singkat (opsional) dan konfirmasi fase.
   - Simpan: latihan langsung tampil di Clinara pasien. Dibangun di atas `PlanChecklist` dan `ExerciseProgramBar` yang sudah ada, bukan komponen baru.
3. **Progres terapis** (detail episode): tab ringkas **Ringkasan** (fase, restriksi operator, pengukuran terakhir), **Latihan** (riwayat per kunjungan + kepatuhan 14 hari dari `patient_exercise_logs`), **Pengukuran** (grafik, LSI). Pasien yang tidak latihan atau tidak kontrol diberi tanda di daftar.
4. **Progres pasien** (Clinara): fase sekarang + apa syarat naik fase, grafik pengukuran utama, latihan hari ini.

## Sudah dikerjakan di commit ini (hanya UI, reversibel)
- Sidebar/menu PWA: menyembunyikan menu yang tidak dipakai, daftar tunggal `POSTOP_HIDDEN_PATHS` di `src/lib/navItems.js`, dipasang di `DashboardLayout.jsx`.
  - Terapis: Evaluasi Pasien, Rekam Medis, Template SOAP, Izin, Anatomi 3D, Remunerasi, Dokumen, Review Video/Ilustrasi Latihan, SK Pimpinan.
  - Owner: Presentasi Direksi, Package Recaps, Follow Up Management, Waiting List, Patients Feedback, Stok Barang.
  - Admin: Package Recaps, Follow Up Management, Waiting List, Feedback, Ambil Barang Gudang.
- Beranda terapis (`TherapistDashboardWidget`) di mode ini hanya berisi pasien hari ini dan chat Clinara.
- Hanya menu yang disembunyikan; rute, data, dan form SOAP tetap ada (SOAP masih dibuka dari baris jadwal / "Riwayat & SOAP"). Untuk menampilkan lagi cukup hapus path dari daftar.
- Sengaja **tidak** disembunyikan: Appointments, Database Pasien, Daily Recaps, Riwayat Pasien, Chat Pasien, Pasien Pasca Operasi, Accounting/Modal Awal milik owner (lihat pertanyaan).

## Tahap berikutnya (usulan urutan)
1. Layar **Sesi** + tombol "Mulai sesi" di jadwal dan detail episode; jadwalkan kunjungan dari detail episode. Perlu memastikan SOAP dengan hanya Plan/latihan terisi tidak ditolak trigger di `medical_records` untuk klinik non-Kaffah dan tetap memunculkan program di `portal_program_items`.
2. Tab **Latihan** di detail episode: riwayat per kunjungan + kepatuhan.
3. Fase + grafik di portal pasien; kaitan paket latihan dengan fase protokol.
4. Dashboard lintas pasien (siapa yang perlu perhatian minggu ini).

## Pertanyaan untuk pemilik klinik
- Menu keuangan owner (Accounting, Modal Awal, Rekonsiliasi BSI) disembunyikan juga? Dokumen awal menyebut "tanpa keuangan", tetapi saya biarkan karena menyangkut data uang klinik.
- Apakah terapis masih perlu SOAP lengkap untuk kebutuhan medikolegal, atau cukup pengukuran + latihan + catatan singkat? Ini menentukan apakah tahap 1 membuat SOAP opsional.
- Anatomi 3D dan Dokumen disembunyikan; kalau dipakai untuk edukasi pasien, keluarkan dari daftar.

Tidak menyentuh jalur WhatsApp, jadi `docs/WA_PROVIDERS.md` tidak berubah.
