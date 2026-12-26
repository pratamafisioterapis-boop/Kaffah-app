# PDF Laporan Terapi (PDF Pasien, klinik Kaffah)

Susunan: sampul → kondisi, nyeri, dan hasil pemeriksaan → Latihan di rumah → Setelah pulang.
Kunjungan pertama menampilkan penyebab dan target; kunjungan lanjutan menampilkan nilai awal dibanding hari ini dan "Yang sudah membaik".

| Untuk mengubah | Berkas |
|---|---|
| Tata letak dan warna | `src/lib/soapPatientPdf.js` |
| Kunjungan ke berapa, nyeri, hasil dan artinya, pilahan Lakukan / Hindari | `src/lib/laporanTerapi/isi.js` |
| Data yang diambil | staf: `sumberStaf` di `src/components/therapist/SoapPatientPdfButton.jsx`; review owner: `sumberTinjau` di `src/pages/portal/tinjau/data.js` |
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

## Gambar diagnosa

- Gambar tunggal (`gambar.js`) dipakai lebih dulu. Diagnosa yang belum punya memakai gambar "Normal | sakit" (`docs/ILUSTRASI_KASUS.md`), lengkap dengan baris lisensinya.
- Diagnosa umum tanpa bagian tubuh (strain, contusion, myalgia, ...) sengaja tanpa gambar. Bila terapis memilih bagian tubuhnya, gambarnya diambil dari kunci `<diagnosa> <id bagian>`; bagian baru di `bagianDiagnosa.js` wajib punya baris itu.
- Sengaja tanpa gambar juga: diagnosa yang tidak menunjuk satu bagian tubuh (frailty, autoimun) atau sensitif (tumor, luka bakar, amputasi).
- Mengganti gambar: timpa JPEG 760x760 dengan nama yang sama, lalu cocokkan keterangan bagian merahnya.

Uji: `node scripts/test-laporan-terapi.mjs`.
