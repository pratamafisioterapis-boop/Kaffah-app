# Alur klinik Sport Medicine (pasca operasi)

Berlaku untuk klinik dengan `clinics.postop_enabled = true` ("mode sederhana"). Klinik lain tidak terpengaruh.
Pelengkap `docs/POSTOP_MONITOR.md` (data & protokol); dokumen ini fokus pada **alur kerja harian** dan **UI yang disembunyikan**.

## Satu role: terapis (keputusan terbaru)
Di klinik sport medicine semua pekerjaan dilakukan satu role, **terapis**. Aturan akses database (`patients`, `daily_recaps`, `postop_*`) hanya memeriksa klinik, bukan role, jadi terapis sudah boleh mengelola semuanya. Menu terapis di klinik ini (`simpleNavItems` di `TherapistDashboard.jsx`): Dashboard, Jadwal Pasien, Pasien Pasca Operasi, Pasien (database pasien: tambah/ubah, kirim Clinara), Chat Pasien, Settings. Owner/admin tidak dipakai untuk kerja harian di klinik ini:
- **Pengalihan otomatis**: owner/admin yang punya profil terapis aktif (`physiotherapists.user_id`) di klinik `postop_enabled` diarahkan ke `/therapist` saat login (`LoginPage.jsx`) dan setiap membuka `/owner/*` atau `/admin/*` (`PostopRoleRedirect` di `App.jsx`). `/therapist` terbuka untuk mereka lewat `TherapistRoute`. Logika: `src/lib/postopTherapist.js`.
- Owner/admin **tanpa** profil terapis tidak dialihkan dan tetap memakai dashboard lamanya (agar tidak terkunci). Super admin yang sedang impersonasi dikecualikan.
- Akibatnya halaman Setup owner (logo, pengaturan klinik) tidak terjangkau dari akun yang dialihkan; itu diatur lewat Super Admin. Pembatalan pengalihan: nonaktifkan profil terapis akun itu atau matikan `postop_enabled`.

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
2. **Sesi** (satu layar, menggantikan "Tulis SOAP" sebagai jalur utama; sudah dibuat, lihat bagian Layar Sesi):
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

## Layar Sesi (sudah dibuat)
- Rute `/therapist/sesi/:recapId`, komponen `src/components/therapist/PostopSession.jsx`. Dibuka dari tombol **Mulai sesi** di Jadwal Pasien dan **Mulai sesi hari ini** di detail episode (membuat baris jadwal hari ini bila belum ada).
- Isi: (1) pengukuran hari ini, langsung ke `postop_measurements` pada tanggal kunjungan; (2) latihan lewat `PlanChecklist` (program terakhir, paket klinik, katalog, dosis cepat); (3) catatan sesi opsional.
- Simpan = satu baris `medical_records` (S dan O kosong, catatan di kolom `assessment`, latihan di `plan_data`) tertaut ke kunjungan. Program latihan Clinara membaca `plan_data.exercises` dari rekam terbaru (`portal_program_items`), jadi latihan langsung tampil ke pasien.
- Trigger penjaga SOAP (`aa_soap_first_mr_guard`) hanya aktif bila klinik punya `soap_first_settings.enabled`; klinik pasca operasi tidak, jadi S/O/A kosong tidak ditolak. Jangan aktifkan SOAP-first di klinik ini.
- Catatan: sesi tersimpan sebagai rekam medis, jadi tampil di Riwayat Pasien dengan S/O kosong.

## Tab Latihan di detail episode (sudah dibuat)
Detail episode kini bertab: Ringkasan (fase, restriksi), **Latihan**, Pengukuran (catat, tren, tabel). Komponen `PostopExerciseTab.jsx` menampilkan program sekarang (rekam terbaru berisi latihan, sama dengan yang dilihat pasien), kepatuhan 14 hari dari `patient_exercise_logs` (dihitung terhadap program sekarang dan hanya sejak program itu diberikan; per latihan dan per hari), serta riwayat latihan per kunjungan sejak operasi. Kepatuhan hanya mencerminkan centang di Clinara.

## Tanda "tidak latihan" di daftar (sudah dibuat)
Kolom **Latihan** di daftar Pasien Pasca Operasi + hitungan di judul. Aktivitas latihan = sesi di klinik (rekam medis berisi latihan, termasuk dari layar Sesi) **atau** centang di Clinara; yang terbaru dipakai. Lebih dari 3 hari (`LAPSE_DAYS` di `src/lib/postop.js`) tanpa keduanya = tanda merah. Pasien yang belum pernah diberi program tampil "Belum diberi" dan tidak ditandai. Di tab Latihan, hari sesi klinik dihitung sebagai semua latihan dikerjakan.
Keterbatasan: latihan di klinik yang tidak dicatat lewat sesi/SOAP (mis. hanya ukur) tidak terhitung.

## Jadwalkan kunjungan dari detail episode (sudah dibuat)
Tombol **Jadwalkan kunjungan** (`PostopScheduleVisitDialog.jsx`): pilih tanggal (pintasan Besok/+2/+3/+1 minggu) dan terapis (owner/admin memilih; terapis otomatis dirinya). Membuat satu baris `daily_recaps` seperti "Tambah pasien" di Jadwal Pasien, tanpa jam dan tanpa notifikasi; menolak tanggal lampau dan duplikat pasien di tanggal yang sama. Detail episode menampilkan daftar **Kunjungan terjadwal** (bisa dibatalkan). Baris Jadwal Pasien kini menampilkan prosedur, minggu pasca operasi, dan fase episode aktif (label fase dari template, kosong bila fase belum ditetapkan).

## Dashboard lintas pasien (sudah dibuat)
Kartu **Perlu perhatian** (`PostopAttentionBoard.jsx`) di beranda terapis dan di atas daftar Pasien Pasca Operasi. Data dari hook `usePostopOverview` (juga dipakai daftar), aturan di `attentionFlags` (`src/lib/postop.js`). Per episode aktif: merah = tidak latihan lebih dari 3 hari; kuning = belum diberi program latihan, belum ada kunjungan terjadwal, atau lebih dari 21 hari belum diukur (atau belum pernah). Diurutkan dari yang paling mendesak, klik membuka detail episode (`/therapist/pasca-operasi?episode=<id>`). Bila tidak ada yang bermasalah tampil pesan hijau.
Catatan: kartu mencakup seluruh pasien aktif klinik, bukan hanya milik terapis yang login.

## Portal pasien: pemulihan pasca operasi (sudah dibuat, migrasi belum diterapkan)
Tab **Progres** di Clinara menampilkan kartu "Pemulihan pasca operasi" bila pasien punya episode aktif: prosedur dan sisi, minggu sejak operasi, nama fase (yang ditetapkan terapis), batasan dari operator, dan tren pengukuran (maks. 8, nilai terakhir, selisih sejak awal, garis kecil; untuk pengukuran dua sisi tampil sisi operasi dan sisi sehat).
- Fungsi baru `portal_get_postop(p_session)` di `supabase/migrations/20261203100000_portal_postop.sql`, pola sama dengan `portal_get_goals`. **Migrasi ini harus diterapkan ke database**; sebelum itu kartu tidak muncul dan tab Progres tetap normal (error diabaikan). Sudah diuji di Postgres lokal dengan skema tiruan.
- Sengaja tidak ditampilkan ke pasien: kriteria naik fase / ambang template (masih draft, belum diverifikasi), LSI, dan catatan pengukuran.
- Belum dikerjakan: kaitan paket latihan dengan fase protokol.

Tidak ada pengingat WhatsApp ke pasien (diputuskan tidak perlu); pemantauan lewat kartu "Perlu perhatian" saja.

## Rancangan v2 (hasil tanya jawab dengan pemilik) — BELUM DIKERJAKAN
Keputusan pemilik klinik:
- **Pengguna**: terapis saja. Appointment, database pasien, dan catatan sesi semuanya di akun terapis. Tanpa keuangan, payroll, target, paket.
- **Pusat aplikasi**: profil pasien (bukan jadwal, bukan episode).
- **Jenis kasus**: pasca operasi **dan** cedera non-operasi.
- **Perangkat**: HP (PWA) diutamakan, tetap rapi di desktop. Satu layout responsif, nuansa klinis bersih, angka dan grafik jadi fokus.
- **Kehadiran**: tidak ada fitur show-up khusus; satu kunjungan = satu baris jadwal/riwayat.

### Menu terapis
Beranda, Pasien, Jadwal, Chat Pasien (+ Settings). Selebihnya disembunyikan.

### Beranda
Pasien hari ini (tap untuk mulai sesi), kartu "Perlu perhatian", pencarian pasien di atas.

### Profil pasien (pusat)
Kepala: nama, usia, kasus aktif, fase. Tombol utama **Mulai sesi**. Tab: Ringkasan, Sesi, Exercise, Pengukuran, Jadwal.
- **Kasus** menggantikan istilah "episode": satu pasien boleh punya beberapa kasus. Pasca operasi punya tanggal operasi; non-operasi tidak, dipantau dengan **fase + tonggak** yang diatur terapis (kriteria naik fase bisa diubah).

### Sesi (satu layar, semua kolom opsional kecuali tanggal)
1. **Keluhan hari ini (S)**: teks bebas.
2. **Objektif (O)**: opsional; ROM, kekuatan, nyeri, **lingkar otot** hanya diisi bila hari itu diperiksa. Kosong tidak boleh menghalangi simpan.
3. **Plan = exercise saja**: tampil exercise kunjungan sebelumnya dan rencana exercise berikutnya; tanpa tindakan/edukasi/paket.
4. Simpan: exercise langsung tampil di Clinara pasien (seperti sekarang).

### Tampilan riwayat
Garis waktu exercise per kunjungan (yang sudah diberikan + rencana mendatang), ditambah kepatuhan dari Clinara.

### Perubahan teknis yang diperkirakan
1. Navigasi: ringkas `simpleNavItems`, tambah halaman Pasien sebagai pusat (profil bertab).
2. Data: kasus non-operasi (tanpa tanggal operasi), tambah jenis pengukuran lingkar otot.
3. Sesi: tambah kolom keluhan, ubah Plan menjadi exercise-only.
4. UI: mobile-first, tombol besar, tab profil.
5. Perbarui dokumen ini setiap tahap selesai.

### Tahap 1 (sudah dikerjakan): menu + profil pasien sebagai pusat
- Menu terapis klinik ini: **Beranda, Pasien, Jadwal, Chat Pasien, Settings** (`simpleNavItems`). "Pasien Pasca Operasi" tidak lagi di menu; daftar pemantauan masih ada lewat tombol **Pemantauan pemulihan** di halaman Pasien dan lewat kartu "Perlu perhatian" di Beranda.
- Halaman Pasien: baris bisa diklik → profil pasien `/therapist/patients/:patientId` (`src/components/simple/SimplePatientProfile.jsx`). Kepala berisi nama, no. RM, usia, HP, tombol **Mulai sesi hari ini** (membuat/membuka kunjungan hari ini lalu ke layar Sesi) dan **Link Clinara**. Tab: **Kasus** (daftar episode, klik membuka detail yang sudah ada) dan **Kunjungan** (terjadwal + riwayat, klik membuka sesi).
- Belum: tab Exercise/Pengukuran langsung di profil (masih lewat detail kasus), kasus non-operasi, perubahan layar Sesi (tahap 2–3).

### Tahap 2 (sudah dikerjakan): layar Sesi
`PostopSession.jsx` kini berurutan: **Keluhan hari ini** (disimpan di `medical_records.subjective`), **Pemeriksaan hari ini** (opsional; pengukuran seperti sebelumnya, boleh dilewati), **Exercise pasien** (dengan kartu *Riwayat exercise sebelumnya*: tiga rekam terakhir berisi latihan beserta dosis, nama dari `plan_exercises`), lalu catatan sesi opsional. Simpan diizinkan bila ada salah satu: keluhan, catatan, pemeriksaan, atau exercise. Plan tetap exercise-only (`goalsEnabled=false`, tanpa tindakan/paket). Lingkar otot dan kasus non-operasi menyusul di tahap 3.

### Tahap 3 (sudah dikerjakan di kode; **migrasi belum diterapkan ke database**)
Migrasi `supabase/migrations/20261205100000_sportmedicine_nonop_cases.sql` **harus diterapkan** sebelum fitur ini dipakai.
- **Kasus non-operasi**: kolom baru `postop_episodes.episode_type` (`postop` | `conservative`). Tabel dan kode yang sama dipakai; `surgery_date` berfungsi sebagai **tanggal acuan** (tanggal cedera untuk kasus non-operasi), jadi hitungan minggu, kepatuhan, dan kartu "Perlu perhatian" tetap jalan. Dialog "Kasus pemulihan baru" punya pilihan *Pasca operasi / Cedera non-operasi*; label (tanggal cedera, "sejak cedera", perujuk) menyesuaikan lewat `episodeWords` di `src/lib/postop.js`. Pintasan cedera di `CONSERVATIVE_PROCEDURES`.
- **Template umum** (draft, bukan protokol bersitasi) untuk: cedera ligamen pergelangan kaki, strain hamstring, cedera lutut non-operasi, cedera bahu non-operasi, tendinopati. Tiga fase: akut, pemulihan gerak + penguatan, kembali ke olahraga.
- **Fase + tonggak diatur terapis**: tombol *Atur fase & tonggak* di panel fase (`PostopPhaseEditor.jsx`) mengubah nama fase, minggu, tujuan, kriteria naik fase, dan batasan untuk kasus itu saja (`postop_episodes.custom_phases`, menggantikan template; *Kembalikan ke template* tersedia). Berlaku juga untuk kasus pasca operasi.
- **Lingkar otot**: `thigh_girth` (paha, sudah ada) dan `calf_girth` (betis, baru), dua sisi. Titik ukur sebaiknya konsisten tiap kunjungan; catat titiknya di kolom catatan pengukuran.
- **Portal Clinara**: `portal_get_postop` memakai `custom_phases` bila ada dan mengirim `episode_type`; kartu pasien menyebut "Pemulihan cedera" untuk kasus non-operasi.

### Tahap 4 (sudah dikerjakan): Beranda dan profil pasien
- **Beranda**: kolom *Cari pasien* (nama, no. RM, no. HP) di atas; ketuk hasil membuka profil (`PatientQuickSearch.jsx`).
- **Profil pasien**: tab baru **Exercise** (program sekarang, kepatuhan 14 hari, riwayat per kunjungan; komponen `PostopExerciseTab`) dan **Pengukuran** (kartu tren per pengukuran, termasuk lingkar otot; `MeasureTrendCard`). Bila pasien punya lebih dari satu kasus, tombol di atas tab memilih kasusnya (default: kasus aktif pertama). Mencatat pengukuran tetap lewat layar Sesi atau detail kasus.

## Tahap 5 — Tampilan "Satu Tangan" (Opsi C)

Klinik dengan `postop_enabled` otomatis memakai tampilan Biru Laut yang dirancang untuk satu tangan di HP:

- **Tema `laut`** (`src/config/designThemes.js`): Biru Laut #0B6FA4 (dipilih dari 5 opsi; sebelumnya sage hijau), font Plus Jakarta Sans, sudut besar. Dipakai otomatis bila `clinics.design_style` kosong/`default` (tidak ditulis ke DB); pilihan tema eksplisit tetap menang di tema global. `TherapistShell` menambah kelas `tv2-sport` (`therapistTheme.css`) agar palet berlaku di kerangka terapis.
- **Navigasi** (`TherapistShell.jsx`): di HP, bilah bawah melayang berbentuk pil (Beranda, Pasien, Jadwal, Chat + "Lainnya" untuk Settings/Keluar). Di desktop tetap rail ikon.
- **Beranda** (`components/simple/SimpleHome.jsx`): sapaan, cari pasien, kartu hijau "Berikutnya/Sedang berlangsung" dengan tombol Mulai sesi, strip kuning "pasien perlu perhatian" (bisa dibuka), daftar sesi hari ini dengan avatar + Mulai/Lanjut/Selesai.
- **Profil pasien**: hero hijau (nama, kasus, minggu ke-), tombol kuning "Mulai sesi hari ini", tab berbentuk pil.
- **Sesi** (`PostopSession.jsx`): kartu bersudut besar, bilah simpan besar di atas bilah navigasi.
- **Daftar pasien**: baris berisi avatar, bukan tabel.

### Tampilan desktop (≥1024px)
- **Beranda**: dua kolom. Kiri: kartu "Berikutnya" + daftar sesi hari ini; kanan (menempel saat scroll): pasien perlu perhatian, terbuka otomatis.
- **Profil pasien**: hero hijau menempel di kiri (4 kolom), tab dan isinya di kanan (8 kolom).
- **Sesi**: dua kolom (keluhan + pengukuran | exercise + catatan); bilah simpan selebar konten.
- **Daftar pasien**: grid dua kolom.

## Tahap 6 — Detail kasus dan ringkasan PDF
- **Detail kasus** (`PostopEpisodeDetail.jsx`): hero biru (nama, kasus, minggu ke-N, status) dengan tombol "Mulai sesi hari ini", baris aksi sekunder, tab berbentuk pil, kartu bersudut besar.
- **Unduh ringkasan (PDF)** (`src/lib/postopSummaryPdf.js`): dibuat di browser (jspdf), berisi data kasus, fase, restriksi, tabel awal vs terbaru + grafik mini per pengukuran, dan program latihan terakhir. Untuk dokter perujuk.
- Kepatuhan latihan: pasien mencentang latihan di Clinara (`patient_exercise_logs`); terapis melihatnya di tab Latihan (14 hari terakhir). Tidak ada perubahan skema.

### Dialog bergaya Satu Tangan
Dialog Kasus baru, Ubah data kasus, Atur fase & tonggak, Jadwalkan kunjungan, Tambah ke jadwal, dan Pasien baru memakai kelas `dlg-sport` / `dlg-foot` (`therapistTheme.css`): sudut 28px, bidang isian setinggi 44px, tombol footer 48px.

## Tahap 7 — Latihan per fase (riset protokol)

- Migrasi `20261206100000_sportmedicine_phase_exercises.sql`: menambah template ATFL (Broström) dan mengisi `phases[].exercises` (`[{id, dose}]`, id dari `plan_exercises`) untuk ACL, PCL, meniskus, Achilles, hip/labrum, ACL+meniskus, ATFL. Semua tetap `draft` (estimasi institusional, bukan standar baku); sumber ada di `source_refs`.
- Panel fase menampilkan "Latihan fase ini" (ikon video bila ada di `exercise_video_assets`).
- "Atur fase & tonggak" bisa menambah/menghapus latihan dan dosis per fase (disimpan di `postop_episodes.custom_phases`, termasuk `exercises`).
- Layar Sesi: tombol "Muat latihan fase …" menambahkan latihan fase aktual ke rencana (dosis yang sudah terisi tidak ditimpa).

## Tahap 8 — Timer latihan di portal Clinara

- **Tipe latihan** (`plan_exercises.exercise_type`): `isometric` (tahan/durasi) menampilkan tombol timer; `isotonic` (repetisi) tidak. Diatur di form latihan (Super Admin dan "Exercise baru" di Plan SOAP). Kolom kosong (versi lama) → ditebak dari teks dosis.
- Tab Latihan → buka latihan → "Mulai timer". Layar penuh bergaya Tabata (label Inggris: Prepare, Work, Rest, Cycles, Sets, Rest between sets, Cool down) dengan video contoh latihan di atas, cincin hitung mundur, total dan sisa total waktu.
- Terisi otomatis dari dosis terapis (`src/lib/exerciseTimer.js`): "10×tahan 5 dtk" = 10 siklus kerja 5 dtk; "3×30 dtk" = 3 siklus; "3×10" = 3 set, waktu kerja ±3 dtk per repetisi; "10 mnt" = satu tahap 10 menit. Dosis tak dikenali memakai bawaan 3×30 dtk. Pasien bisa mengubah semua angka sebelum mulai.
- Suara (WebAudio), getar, dan layar tetap menyala (Wake Lock) bila didukung perangkat. Setelah selesai pasien bisa langsung menandai latihan selesai.

## Tahap 9 — Video latihan milik klinik

- Di rencana latihan sesi (`PlanChecklist`), tiap latihan punya tombol **Video** (atau **Video klinik** bila sudah ada). Dialog `ClinicExerciseVideoDialog`: lihat, unggah, ganti, hapus (MP4/MOV/WebM, maks 100 MB; sampul dibuat otomatis).
- Tabel `clinic_exercise_videos` (satu video per klinik per latihan), berkas di bucket privat `exercise-videos` folder `clinic/<clinic_id>/`. RLS: hanya pengguna klinik itu (owner, admin, clinic_admin, terapis) dan super admin; kebijakan pembatas mencegah klinik lain membaca foldernya.
- Portal: `portal_video_path` mendahulukan video klinik pasien, lalu video bawaan (`exercise_video_assets`); `portal_get_program.has_video` ikut menghitung video klinik. Edge Function `portal-exercise-video` memakai sampul `<video>.poster.jpg` untuk video klinik.
- Video yang sama dipakai di portal (kartu latihan dan timer).

## Tampilan portal pasien ("Air")

- `/p/<token>` memakai `src/pages/portal/air/` (`AirPage.jsx`): beranda skala nyeri, progres dengan anatomi 3D, latihan dan timer, keluhan, chat, jadwal. Tampilan lama (`PatientPortalPage.jsx`) sudah tidak dirutekan.
- Mode coba untuk staf: `/p/<token>/air` membaca data asli tanpa mengirim aksi apa pun; `/p/coba/air` untuk menempel tautan; `/p/demo/air` data contoh.
- Timer portal: `TimerAir.jsx`, `useTimer.js`, bunyi dan getar per tahap di `suara.js`. `ExerciseTimer.jsx` sekarang hanya dipakai latihan di klinik.

## Tahap 10 — Portal Clinara sebagai aplikasi (PWA)

- Manifest per tautan: `api/portal-manifest.js` (`/api/portal-manifest?t=<token>&n=<klinik>&c=<warna>&h=<kode>`). `start_url` = `/p/<token>`, `scope` = `/p/`, sehingga aplikasi terpasang selalu terbuka di portal pasien itu, bukan `/login`. `index.html` memasang manifest ini lebih dulu untuk rute `/p/<token>` dan menyimpan event pemasangan; `AirPage` memperbaruinya (nama klinik, warna, kode serah-terima).
- Sesi pasien tidak kedaluwarsa (`patient_portal_sessions.expires_at` null) dan disimpan di `localStorage` per token, jadi setelah tanggal lahir diisi sekali, menutup dan membuka lagi aplikasi tidak meminta tanggal lahir. `navigator.storage.persist()` diminta agar tidak dibersihkan peramban.
- Kartu "Pasang aplikasi" di Beranda (`InstallApp`): tombol langsung di Android/Chrome, petunjuk Bagikan > Tambah ke Layar Utama di iPhone Safari, arahan membuka Safari/Chrome bila dari dalam WhatsApp/Instagram.
- iPhone: aplikasi layar utama tidak berbagi penyimpanan dengan Safari. Kode serah-terima sekali pakai (`portal_issue_handoff` / `portal_redeem_handoff`, berlaku 3 hari) di `start_url` menukar sesi Safari menjadi sesi aplikasi pada pembukaan pertama, tanpa tanggal lahir.
- Keterbatasan: iOS tidak membuka link dari WhatsApp/Safari ke aplikasi terpasang (tetap di Safari; pasien membuka ikon). Di Android, link `/p/...` bisa dibuka di aplikasi setelah dipasang.

## Tahap 11 — Template klinik per fase & penyempurnaan timer

- **Template klinik:** di "Atur fase & tonggak", tombol **Simpan sebagai template klinik** menyimpan fase + latihan sebagai baris `postop_protocol_templates` milik klinik (`clinic_id` = klinik, tetap `draft`). `pickTemplate` (`src/lib/postop.js`) mendahulukan template klinik, lalu template yang tertaut di kasus, lalu bawaan; kasus baru dan kasus lama yang belum disesuaikan ikut memakainya. **Simpan untuk kasus ini** tetap hanya mengubah `custom_phases` kasus itu. **Hapus template klinik** mengembalikan ke bawaan.
- **Tipe per latihan:** pilihan Isotonik / Isometrik (timer) di baris latihan menyimpan `plan_data.exType[kode]` (kosong = tipe perpustakaan). Hanya isometrik yang memakai timer di portal pasien dan latihan di klinik.
- **Timer per latihan:** tombol **Timer** di baris latihan rencana sesi (`ExerciseTimerConfigDialog`) menyimpan `plan_data.exTimer[kode]` (prepare/work/rest/cycles/sets/setRest/cooldown). `portal_get_program` mengirimnya sebagai `timer`; timer portal memakainya, lalu mengikuti dosis bila kosong.
- **Hitung set (isotonik):** `HitungSet.jsx` memandu set dan istirahat 45 detik; dosis dibaca `parseReps` (`exerciseTimer.js`), bagian yang tidak tertulis tidak ditebak. Set yang dikerjakan dan targetnya masuk ke `patient_exercise_logs.sets_done` / `sets_target` lewat `portal_log_exercise`, tampil di baris latihan resep dan tab Latihan.
- **Lama latihan:** timer yang selesai mencatat waktu aktual ke `patient_exercise_logs.duration_seconds` (`portal_log_exercise` dengan `p_duration`); tab Latihan terapis menampilkan rata-rata per latihan.
- **Suara & getar:** dua tombol di layar atur timer, tersimpan di perangkat pasien (`clinara-portal:timer-prefs`).

## Tahap 12 — Analisis gerak (postur, jalan, lari treadmill)

- Menu **Analisis Gerak** (`/therapist/analisis-gerak`, di "Lainnya" pada HP) hanya ada di akun terapis klinik sport medicine. Pilih jenis (Postur / Jalan-lari; jalan atau lari dikenali otomatis) dan arah kamera (depan/samping/belakang), lalu **Rekam** (kamera bawaan HP) atau **Pilih berkas**. Pasien boleh dipilih sebelum atau sesudah analisis; tanpa pasien hasil hanya tampil di layar.
- **Kamera langsung (disarankan):** tombol "Kamera langsung" membuka kamera HP di aplikasi (`LiveCapture.jsx`, `getUserMedia`, butuh `Permissions-Policy: camera=(self)` di `vercel.json`). Bingkai panduan putus-putus (siluet, garis pinggul, garis tapak kaki) tampil sebelum merekam dan berubah hijau bila semua pemeriksaan lolos; tidak ikut masuk ke video. Siluet disesuaikan per pasien (`bodyModel.js`): usia (anak berkepala lebih besar, tubuh lebih kecil), jenis kelamin, serta tinggi dan berat badan (IMT menentukan lebar bahu/panggul). Tinggi dan berat diisi di form pasien atau langsung di halaman Analisis Gerak setelah memilih pasien; disimpan di `patients.height_cm` / `weight_kg` (migrasi `20261206170000_patient_body_size.sql`). Rangka dan sudut lutut tampil real-time; daftar periksa posisi (`liveChecks.js`) menilai: HP tegak lurus (sensor orientasi), seluruh badan terlihat, jarak pas (badan 55–85% tinggi layar), kamera setinggi pinggul, badan di tengah, dan arah tepat samping/depan/belakang. Postur: setelah posisi pas 1,2 dtk, otomatis menahan 2,5 dtk lalu mengambil median pose (atau tombol "Ambil sekarang"). Jalan/lari: hitung mundur 3 dtk, lalu rekam sampai "Selesai" (maks 90 dtk) dengan kadensi dan jenis gerak tampil langsung. Video yang direkam adalah kanvas gabungan (gambar + rangka + HUD) via `MediaRecorder`; bisa diunduh dari layar hasil, tidak diunggah ke server. Ada pembalik kamera depan/belakang.
- Pose dibaca **di perangkat terapis** dengan MediaPipe Pose Landmarker (`@mediapipe/tasks-vision`, model `pose_landmarker_lite` dan WASM dilayani dari `/pose`, di-cache 7 hari lewat `vercel.json`). Video tidak diunggah. CSP memakai `'wasm-unsafe-eval'` untuk WASM. Video diputar dan dibaca per frame; di perangkat lambat kecepatan putar diturunkan otomatis. Maksimal 90 detik pertama.
- Modul: `src/lib/poseAnalysis/` (`poseEngine` pembaca, `geometry` sudut/puncak, `posture`, `gait` jalan+lari, `draw` rangka) dan `src/components/therapist/movement/` (halaman, hasil, grafik).
  - **Postur** (foto atau video diam, median seluruh frame): depan/belakang = kemiringan bahu, panggul, kepala, pergeseran badan, valgus/varus lutut; samping = kepala ke depan, posisi telinga/bahu/panggul terhadap garis tegak, condong badan, posisi lutut.
  - **Jalan/lari** (samping): kadensi, asimetri waktu langkah, condong badan, jarak kaki di depan panggul saat menapak, fleksi lutut (saat menapak dan puncak), ekstensi panggul, gerak naik-turun panggul, pola mendarat, dan perubahan bentuk sepertiga akhir vs awal (kelelahan). (depan/belakang) kadensi, asimetri, gerak miring panggul, goyang badan, valgus lutut dinamis.
  - **Jalan vs lari otomatis** (`detectKind` di `gait.js`): lari = ada fase melayang, yaitu saat titik terendah kedua kaki sama-sama terangkat dari lantai (lantai = persentil tinggi posisi terendah kaki, kamera harus diam); jalan = selalu ada satu kaki di lantai. Di bawah 45 fps cukup 1 frame melayang; di bawah 15 fps jenis ditebak dari kadensi (≥150 = lari). Hasilnya tampil sebagai baris "Jenis gerak terdeteksi" dan menentukan ambang kadensi dll; yang disimpan ke `movement_analyses.kind` adalah `walk` atau `run`.
  - Ambang status (Dalam batas / Perhatian / Perlu dicek) adalah ambang skrining kasar; label "Info" berarti tidak ada ambang, bandingkan antar sesi.
  - **Latihan** (`exercises.js`): squat, sit-to-stand, lunge, step-down, squat satu kaki, hip hinge, heel raise. Repetisi dihitung otomatis dari sinyal sudut/tinggi (ambang adaptif untuk unggahan; ambang tetap + histeresis untuk kamera langsung, yang menampilkan hitungan, fase, dan berhenti otomatis di target repetisi). Per repetisi: kedalaman, waktu turun/naik, valgus, condong badan, asimetri, pelvic drop, dan penurunan kecepatan (proksi kedalaman/waktu naik) antar repetisi. Tersimpan sebagai `kind='exercise'` + kolom `exercise` (migrasi `20261206160000_movement_exercise.sql`).
- Tabel `movement_analyses` (RLS per klinik): metrik, deret grafik ringkas, catatan, kualitas, dan satu gambar kecil (JPEG data URL ±280 px). Riwayat tampil di halaman bila pasien dipilih.
- Batasan: satu kamera = dua dimensi; tidak ada skala nyata (tanpa cm atau km/jam); bukan alat diagnosis.

## Tahap 13 — Protokol lutut 4 fase (ACL, meniskus, PCL, kombinasi)

Migrasi `20261207100000_sportmedicine_protokol_lutut.sql` (**sudah diterapkan ke database pada 2026-12-06**, lewat beberapa pernyataan SQL setara; isinya sama dengan file). Sudah diuji di Postgres lokal dengan skema tiruan (tiga kali berturut-turut, hasil sama, tanpa duplikasi).
- **Katalog:** 28 latihan baru `SX01`–`SX28` di `plan_exercises` (global, `clinic_id` null). Kolom `how_to` (cara melakukan, Bahasa Indonesia), `dose`, `progression`, `caution` terbaca pasien di Clinara lewat `portal_get_program`; tidak ada perubahan kode portal. Baris klinik tidak tertimpa (`where clinic_id is null`).
- **Template (semua tetap `draft`):** fase, restriksi, kriteria, dan latihan per fase **diganti** untuk `acl_recon`, `meniscus_repair`, `acl_meniscus_repair`, `pcl_recon`; ditambahkan `meniscectomy` dan `pcl_meniscus_repair`. Semuanya 4 fase (kunci `f1_…`–`f4_…`); Fase 4 memuat sub-fase 4A (lari, plyometrics) dan 4B (cutting, RTS) sebagai teks tujuan dan satu daftar latihan. Catatan lama template dipertahankan di akhir `note`; sumber baru ditambahkan ke `source_refs` tanpa duplikat.
- Waktu per fase (minggu): ACL 0–2/2–6/6–12/12–52; meniskus repair 0–6/6–12/12–17/17–26; meniscectomy 0–2/2–4/4–6/6–12; PCL dan PCL + meniskus 0–6/6–12/12–26/26–52; ACL + meniskus 0–6/6–12/12–22/22–52. Hanya perkiraan: fase aktual ditetapkan terapis berdasarkan kriteria.
- Pembatasan utama: repair meniskus = NWB 4–6 minggu dan ROM 0–90°; PCL = tanpa hamstring aktif sampai fase 3, fleksi lewat prone passive flexion, tibia ditopang; kombinasi memakai yang paling restriktif. Operator selalu menimpa (`surgeon_restrictions`).
- Migrasi berhenti (rollback) bila ada id latihan template yang tidak ada di katalog.
- Kode: `PROCEDURES.knee` dan `NAME_RULES` di `src/lib/postop.js` mendapat `pcl_meniscus_repair` dan aturan nama untuk meniscectomy. Cek kasus lama: pada 6 Des 2026 hanya 4 kasus uji, tanpa `phase_key` atau `custom_phases`, jadi penggantian kunci fase tidak memutus kasus.
- **Ilustrasi:** 36 latihan di protokol ini belum punya video/ilustrasi (28 baru + `GN02`, `GN11`, `HP18`, `KN07`, `KN10`, `KN18`, `KN19`, `VS04`). Sampai gambarnya ada, pasien tetap melihat teks `how_to`. Sumber protokol: dokumen "Protokol Rehabilitasi Sport Medicine: ACL, Meniscus, PCL dan Kombinasi" (disusun bersama pemilik klinik; daftar pustaka di dalamnya, sebagian entri belum dibuka sampai teks lengkap).

Saran latihan di Plan SOAP (tabel `diagnosis_exercise_plans`) sekarang punya kolom `phase4` (migrasi `20261207120000_diagnosis_plan_phase4.sql`, sudah diterapkan). Grup fase 4 ("Fase 4 - Kembali ke olahraga") hanya tampil bila diagnosa punya isi fase 4. Diagnosa "Rekonstruksi ACL + repair meniskus" diisi ulang dari template `acl_meniscus_repair` (18, 26, 28, 18 latihan). Diagnosa lain tetap 3 fase. Untuk diagnosa lutut lain (ACL, meniskus, PCL, dan seterusnya) isi fasenya dapat diturunkan dari template yang sama dengan cara serupa.

Form "Kasus pemulihan baru" tidak lagi punya isian bebas untuk diagnosa. Pilihan regio dan diagnosa/prosedur hanya yang punya template latihan aktif (minimal satu latihan di salah satu fase, dibaca dari `postop_protocol_templates`). Saat ini itu enam prosedur lutut. Template baru yang berisi latihan otomatis menambah pilihan; prosedur tanpa template latihan (mis. MPFL, TKA, panggul, bahu) tidak muncul sampai templatenya diisi.

## Daftar Pasien = pemantauan pemulihan

Tombol "Pemantauan pemulihan" dihapus dari halaman Pasien. Kartu pasien yang punya kasus aktif menampilkan baris kasus (nama prosedur, usia pasca operasi) dan tanda perlu perhatian (belum diukur >3 minggu, tidak latihan >3 hari); mengetuk baris itu membuka detail kasus (`/therapist/pasca-operasi?episode=<id>`), mengetuk bagian atas kartu membuka profil pasien. Ada filter "Perlu perhatian" dan pencarian ikut mencari nama kasus. Rute `/therapist/pasca-operasi` tetap ada untuk tautan dari beranda. Rekap hari memakai nama kasus aktif sebagai diagnosa bila SOAP tidak ada.

## Layar Sesi (terapis)
- Form sesi hanya berisi keluhan, pemeriksaan (pengukuran), exercise, dan satu catatan ("Catatan sesi"). Modalitas elektrofisis, manual therapy, dan "Catatan tambahan" disembunyikan (`PlanChecklist` props `showModalities`/`showNotes`).
- Setelah sesi tersimpan, tombol "Mulai sesi hari ini" di detail kasus berubah menjadi "Sesi hari ini tersimpan · Ubah"; sesi tetap bisa diedit dan disimpan ulang ("Simpan perubahan").
- Nama prosedur ditampilkan lewat `cleanProcedureName` (tanpa "(kombinasi)") di portal pasien dan seluruh UI terapis/PDF.

## Barcode Clinara

Dialog "Kirim Clinara ke pasien" (`SendClinaraDialog.jsx`) punya tombol **Tampilkan barcode**: QR dari tautan portal yang sama, dibuat di browser (paket `qrcode`, dimuat saat dibuka). Pasien cukup scan dari layar terapis tanpa dikirim lewat WA; ada tombol Simpan gambar. Barcode hanya tampil bila tautan aktif punya token (sama seperti tombol Salin/WhatsApp).

Kartu **Pasang aplikasi** (`InstallApp`) tampil di layar masuk (sebelum tanggal lahir) dan di Beranda portal. Tombol langsung bila browser memberi sinyal pasang; bila belum, Android dan iPhone menampilkan petunjuk manual. Tidak tampil di aplikasi yang sudah terpasang, di browser dalam-aplikasi (disarankan buka di Chrome/Safari), atau 14 hari setelah ditutup pasien.
