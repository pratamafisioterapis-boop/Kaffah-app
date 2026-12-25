# Ilustrasi kasus di PDF pasien

Bagian "Penjelasan Kasus Anda" pada PDF Laporan Terapi menampilkan dua gambar bernomor, **Normal** dan **sakit**, lalu arti tiap angka dan "Yang terjadi".
Hanya klinik Kaffah (tombol PDF Pasien, `SoapPatientPdfButton.jsx`).

| Untuk mengubah | Berkas |
|---|---|
| Kalimat pada ilustrasi | `src/lib/ilustrasiKasus/data.js` (`ILUSTRASI`) |
| Diagnosa mana memakai ilustrasi mana | `src/lib/ilustrasiKasus/data.js` (`PETA`) |
| Sudut kamera, bagian yang ditunjuk, efek sakit | `tools/ilustrasi-kasus/atur.js`, lalu buat ulang gambarnya |
| Tata letak di PDF | `illustration` di `src/lib/soapPatientPdf.js` |

`titik.json` dan `public/ilustrasi-kasus/*.jpg` dibuat oleh alat, jangan diubah dengan tangan.

## Aturan

- Diagnosa dicocokkan dengan namanya (huruf kecil). Diagnosa umum ("knee pain", "strain") sengaja tanpa gambar, supaya pasien tidak melihat bagian tubuh yang salah.
- Diagnosa yang bagiannya dipilih di SOAP dicari dengan kunci `<diagnosa> <id bagian>` lebih dulu (mis. `fracture patella`), lalu nama diagnosanya.
- Gambar tampil walau teks penjelasan di database masih draf. Teks draf tetap tidak tampil.
- Satu gambar hanya tampil sekali per laporan. Gambar yang gagal dimuat dilewati; PDF tetap jadi.
- Kalimat memakai bahasa sehari-hari, huruf Latin-1 (font PDF), dan tidak memastikan berat atau sisi keluhan pasien.
- Baris lisensi Z-Anatomy dan BodyParts3D (CC BY-SA 4.0) di bawah gambar wajib dipertahankan.

## Membuat atau mengganti gambar

```bash
node tools/ilustrasi-kasus/buat.mjs              # semua, sekitar 6 menit
node tools/ilustrasi-kasus/buat.mjs oa-lutut cts # tertentu saja
```

Gambar diambil dari kasus menu Anatomi 3D (`src/lib/anatomi3d/kasus`) dengan nama yang sama. Bila perlu berbeda, isi `atur.js`.
Letak angka dicari otomatis. Setelah membuat gambar, lihat hasilnya satu per satu: titik harus jatuh di bagian yang disebut, dan bagian sakit terlihat.

## Kasus khusus PDF

- Gambar yang kasusnya tidak ada di menu Anatomi 3D (pascaoperasi, tendinitis kaki, sprain jari, strain dada/biseps, otot kencang) ditulis di `tools/ilustrasi-kasus/baru.js`, bentuknya sama dengan kasus di `src/lib/anatomi3d/kasus/`.
- Model `lenganatas`, `dadadepan`, `lenganbawah`, `jaritangan`, `jarikaki` hanya dipakai untuk membuat gambar ini. Regio dengan `di` tidak tampil sebagai pilihan di menu.
- `pisah` di `tools/anatomi3d/regio.mjs` memisahkan potongan lepas dari satu struktur atlas (misalnya ligamen satu jari) menjadi nama sendiri.
- Gambar pascaoperasi hanya contoh: teksnya wajib menyebut bahwa letak dan alat pasien bisa berbeda.
