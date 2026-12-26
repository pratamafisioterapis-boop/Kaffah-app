# PDF Laporan Terapi (PDF Pasien, klinik Kaffah)

Susunan: sampul → kondisi, nyeri, dan hasil pemeriksaan → Latihan di rumah → Setelah pulang.
Kunjungan pertama menampilkan penyebab dan target; kunjungan lanjutan menampilkan nilai awal dibanding hari ini dan "Yang sudah membaik".

| Untuk mengubah | Berkas |
|---|---|
| Tata letak dan warna | `src/lib/soapPatientPdf.js` |
| Kunjungan ke berapa, nyeri, hasil dan artinya | `src/lib/laporanTerapi/isi.js` |
| Lakukan, Hindari, Kabari kami kalau, Langsung ke dokter atau IGD | `src/lib/laporanTerapi/saran.js` |
| Data yang diambil | staf: `src/lib/laporanTerapi/sumberStaf.js`; review owner: `sumberTinjau` di `src/pages/portal/tinjau/data.js` |
| Penyusunan data menjadi PDF | `src/lib/laporanTerapi/buatPdf.js`, `petakan.js` (dipakai keduanya, supaya PDF-nya sama) |
| Gambar diagnosa dan keterangan bagian merah | `src/lib/ilustrasiKasus/gambar.js`, `public/ilustrasi-diagnosa/` |
| Latar sampul, huruf, logo | `public/laporan-terapi/`, `src/lib/laporanTerapi/logo.js` |

## Aturan

- Tanpa nomor rekam medis.
- Jangan memakai gradasi, transparansi, atau blend mode di PDF: sebagian penampil PDF menggambarnya merah muda. Latar sampul sudah menjadi satu gambar JPEG.
- Hanya menampilkan yang tercatat di SOAP. Pemeriksaan yang tidak diulang hari ini tidak ikut, dan hasil tanpa arti yang pasti dibiarkan kosong.
- Lingkar tungkai kasus lutut punya bagian sendiri (gambar kaki, tabel titik, artinya), hanya bila diukur di kunjungan itu; tidak ikut di tabel hasil. Lihat `docs/LINGKAR_LUTUT.md`.
- Yang tanpa masalah dirangkum dalam satu kalimat "Hasil lain yang normal". Objective yang seluruhnya diketik bebas ditampilkan apa adanya; kalimat bebas (mis. postur) di antara hasil terukur tidak ikut.
- Sudut normal (`GERAK_NORMAL`) hanya untuk lengan dan tungkai.
- Riwayat gagal dimuat: laporan tetap jadi, tanpa menyebut urutan kunjungan.
- Font tertanam hanya berisi huruf Latin-1; teks lewat `clean`.

## Saran setelah pulang (`saran.js`)

Dipakai PDF dan "Panduan di rumah" di portal, jadi isinya sama. Meringkas hanya saat ditampilkan, tanpa AI; teks Edukasi di SOAP tidak diubah.

- Paling banyak 4 Lakukan, 3 Hindari, 4 "Kabari kami kalau". Satu topik tampil sekali; latihan di rumah cukup satu kalimat.
- Tulisan terapis sendiri (kalimat yang tidak ada di template diagnosanya) tampil paling dulu dan tidak dipotong.
- Larangan dari dokter ("sebelum diizinkan", penyangga, luka) paling atas dan tidak dipotong.
- **Tanda darurat (`DARURAT`) tidak pernah dibuang karena batas jumlah**, hanya digabung menjadi satu atau dua kalimat. Menghapus atau memindah tanda perlu persetujuan pemilik klinik.
- Kalimat tanda baru di `education_lists` atau `diagnosis_education.advice` didaftarkan di `TANDA_BAKU`. Yang belum terdaftar tetap tampil apa adanya, dan ujinya gagal.
- Bahasanya tenang: tanpa merah, tanpa istilah medis, tanpa kata yang menakutkan.
- Portal mendapat template diagnosanya dari `portal_get_home` (`edukasi_acuan`).

Uji: `node scripts/test-saran-pasien.mjs`.

## Gambar diagnosa

- Gambar tunggal (`gambar.js`) dipakai lebih dulu. Diagnosa yang belum punya memakai gambar "Normal | sakit" (`docs/ILUSTRASI_KASUS.md`), lengkap dengan baris lisensinya.
- Diagnosa umum tanpa bagian tubuh (strain, contusion, myalgia, ...) sengaja tanpa gambar. Bila terapis memilih bagian tubuhnya, gambarnya diambil dari kunci `<diagnosa> <id bagian>`; bagian baru di `bagianDiagnosa.js` wajib punya baris itu.
- Sengaja tanpa gambar juga: diagnosa yang tidak menunjuk satu bagian tubuh (frailty, autoimun) atau sensitif (tumor, luka bakar, amputasi).
- Mengganti gambar: timpa JPEG 760x760 dengan nama yang sama, lalu cocokkan keterangan bagian merahnya.

## Mengirim dari Daily Recaps

Tombol **PDF** di tiap baris Daily Recaps (admin dan owner) membuka pratinjau, lalu mengirimnya ke pasien.

| Tanda | Arti |
|---|---|
| Abu-abu | SOAP belum ada, sesi belum selesai, atau ukuran utama setelah terapi masih kosong |
| Jam kuning | Siap, belum dikirim |
| Jam pasir | Template terkirim, menunggu pasien menekan "Kirim Laporan" |
| Centang hijau | Terkirim, atau WhatsApp sudah dibuka untuk kirim manual |
| Gembok | Menunggu pemilik menekan Oke di grup Telegram Review SOAP; tombolnya mati |
| PDF ditahan | Ditandai "Perlu diperbaiki" di grup review (`portal_tinjauan`); tombolnya mati sampai ditandai Oke |
| PDF gagal | Ditolak WhatsApp, atau tombolnya tidak ditekan 7 hari |

- Jalurnya dipilih server (`laporan_pdf_kirim`): chat ke nomor Watzap dalam 23 jam = PDF langsung; di luar itu template `laporan_terapi_pasien`; selama `wa_settings.laporan_template_aktif` mati, hanya kirim manual lewat tautan `/r/<kode>`.
- Pasien dan nomornya diambil server dari SOAP. Tidak ada yang terkirim tanpa tombol ditekan admin.
- **Tunggu Oke** (`kunciOke`, di server `tinjau_belum_oke`): Portal dan PDF sesi sejak 26 Des 2026 terkunci sampai SOAP-nya ditandai Oke, juga sebelum SOAP-nya ada. Portal mengikuti sesi di baris itu. Yang sudah dikirim tetap bisa dibuka. Tombol **PDF Pasien** di halaman SOAP terapis mengikuti aturan yang sama (`useKunciPdf`, di server `laporan_pdf_kunci`). Portal di akun terapis dan di daftar pasien sengaja tidak dikunci.
- SOAP yang isinya diubah setelah Oke mengunci Portal dan PDF lagi sampai pemilik menekan Oke di kartu barunya. Menyimpan ulang tanpa perubahan dan hasil setelah terapi tidak mengunci. Dosis latihan di SOAP dan koreksi tanda vital termasuk isi SOAP; home program tidak. Tabel di layar dibaca ulang tiap 30 detik, kiriman PDF ditolak server saat itu juga.
- Aturan tanda: `src/lib/laporanTerapi/statusKirim.js`. Uji: `node scripts/test-kirim-laporan.mjs`.

Uji: `node scripts/test-laporan-terapi.mjs`.
