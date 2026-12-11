# Pratinjau desain portal pasien (Modern Clinical Minimalism)

Rute: **`/p/<token>/design-preview`** (token = tautan portal pasien yang sah). Terpisah dari portal produksi `/p/<token>`
(`PatientPortalPage.jsx` tidak diubah). Tombol "Kembali ke portal" di pojok kiri atas mengarah ke `/p/<token>`.

Kode: `src/pages/portal/design-preview/` — `kx.css` (token + komponen, dibatasi di `.kx`/`.kg`), `kit.jsx` (komponen dasar),
`charts.jsx`, `data.js` (lapisan data), `registry.js` (daftar halaman), `Shell.jsx` (sidebar/rail/bottom-nav),
`screens-*.jsx` (layar), `DesignPreviewPage.jsx` (galeri + penghubung data).

## Audit singkat
- Portal pasien = satu halaman React (`/p/:token`), **tanpa login Supabase**: pasien memasukkan tanggal lahir → `portal_verify`
  → token sesi disimpan di `localStorage` (`clinara-portal:<token>`). Semua data lewat klien anon khusus (`portalClient`) memanggil
  RPC `portal_*` yang memeriksa sesi di server (RLS/izin tetap di sisi RPC). Detail: `src/lib/patientPortal.js`, `supabase/manual/9_portal_pasien_clinara.sql`.
- Pratinjau memakai sesi yang sama: bila belum ada sesi, tampil gerbang tanggal lahir sungguhan (desain baru).
- Tidak ada tabel/kolom/RPC baru. Tidak ada perubahan skema, auth, atau RPC. Satu-satunya perubahan di luar folder baru: dua baris rute di `src/App.jsx`.

## Peta halaman → sumber data (semua hanya BACA)
| # | Halaman | Sumber |
|---|---|---|
| 1 | Login pasien | `portal_get_branding`; `portal_verify` hanya pada gerbang masuk pratinjau. Halaman galeri #1 hanya contoh (tidak memanggil server) |
| 2 | Beranda | `portal_get_home`, `portal_get_goals`, `portal_get_features`, `portal_get_program` |
| 3 | Progres Pemulihan | `portal_get_progress`, `portal_get_goals`, `portal_get_postop` (+`portal_get_phase`) |
| 4 | Grafik Nyeri | `portal_get_progress.entries[].vas` + `portal_list_feedback[].vas` |
| 5 / 6 | ROM / Kekuatan otot | `portal_get_postop.measures[]` (dikelompokkan dari nama/satuan) |
| 7 / 8 | Riwayat sesi / diagnosis | `portal_get_progress.entries` / `.history` |
| 9–13 | Program, detail, video, timer, feedback | `portal_get_program`, Edge `portal-exercise-video`; logika langkah timer = `src/lib/exerciseTimer.js` (sama dengan produksi) |
| 14 / 15 | Keluhan / riwayat | `portal_list_feedback` (kirim: `portal_submit_feedback`) |
| 16 | Chat | `portal_list_messages` (kirim: `portal_send_message`) |
| 17 / 18 | Booking / pilih fisioterapis | `portal_get_booking_options`, `portal_get_booking_slots`, `portal_get_features` |
| 19 | Profil | `portal_get_home`, `portal_get_progress` |
| 20 | Notifikasi | dibentuk dari `portal_get_home` + program (lihat bawah) |
| 21 | Pengaturan | `InstallApp` (PWA) + penghapusan draf lokal |
| 22–25 | Target terapi, Panduan di rumah, Konfirmasi booking, Katalog status | `portal_get_goals`, `portal_get_home.latest_education`, slot booking, — |

Panel "Sumber data" di galeri menampilkan status tiap RPC untuk halaman yang sedang dibuka (ada / kosong / galat).

## Aksi tulis
Default **disimulasikan di memori** (centang latihan, laporan keluhan, chat; booking selalu simulasi). Item simulasi diberi tanda "contoh lokal".
Kotak "Tulis ke data nyata" (dengan konfirmasi) menyalakan `portal_log_exercise`, `portal_submit_feedback`, `portal_send_message`.
Booking **tidak pernah** dibuat sungguhan dari pratinjau (menghindari janji temu + WA ke klinik).

## Data yang tidak ada / tidak dikarang
- **Persentase pemulihan**: hanya rata-rata progres target terapi (`journeyOf`, logika produksi); tanpa target → empty state.
- **ROM / kekuatan**: hanya pasien dengan episode pasca operasi/cedera (`portal_get_postop`); selain itu empty state.
- **Foto keluhan, lampiran chat**: tidak didukung RPC → tombol dinonaktifkan dan diberi penjelasan.
- **Area tubuh**: opsi UI; disimpan sebagai label `Area: …` di larik `tags` yang ada (tanpa kolom baru).
- **Status online terapis**: tidak ada sumber → tidak ditampilkan.
- **Notifikasi**: tidak ada tabel notifikasi/push per pasien → daftar disusun dari data saat ini (pesan belum dibaca, jadwal, latihan tersisa, catatan terapis); tanpa riwayat.
- **Profil**: RPC hanya mengembalikan nama depan; tanggal lahir, telepon, alamat, foto, no. RM sengaja tidak diekspos.
- **Preferensi notifikasi** per pasien: tidak ada penyimpanan → empty state.

## Sistem desain
Warna dari brief (Navy #153653, Blue #2586B8, Sky #8BD5F2, Teal #69C7B5, bg #F5F9FD, dst.), font Plus Jakarta Sans, kartu 18px, tombol 12px,
grid 8px, ikon Lucide. Teks sekunder kecil memakai `#5F6E82` (kontras AA); `#718096` dipertahankan sebagai token `--text-2` untuk ikon/placeholder.
Layout mengikuti lebar bingkai (`data-bp`: sm <640, md <1024, lg <1280, xl): bottom-nav / rail / sidebar + panel konteks.

## Update: tampilan baru menjadi portal produksi

- `/p/:token` kini memakai `src/pages/portal/design-preview/PortalApp.jsx` (tampilan baru, data dan aksi NYATA lewat `portalApi`: centang latihan, laporan keluhan, chat, booking, keluar). Tidak ada simulasi di rute ini.
- Perilaku produksi lama dipertahankan: kode serah-terima PWA (`?h=`), manifest, `rememberPortal`, penyegaran beranda 30 dtk, polling chat, tinggi layar `visualViewport`.
- Portal lama masih tersedia sebagai cadangan di `/p/:token/classic` (`PatientPortalPage.jsx`, tidak diubah).
- `/p/:token/design-preview` dan `/p/demo/design-preview` tetap ada (galeri, mode simulasi, data demo).
