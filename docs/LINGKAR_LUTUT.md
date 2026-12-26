# Lingkar tungkai pada kasus lutut

Berlaku untuk semua kasus lutut, operasi dan non operasi, di semua klinik. Termasuk patah tempurung lutut dan bentuk lutut X atau O; daftarnya di `kasusLutut`. Aturan murni di `src/lib/lingkarTungkai.js`,
kartu terapis `src/components/therapist/LingkarTungkai.jsx`. Disetujui pemilik klinik 26 Desember 2026.

## SOP mengukur

1. Pasien telentang, lutut lurus sebisanya, otot rileks. Ukur sebelum latihan, posisi sama di setiap kunjungan.
2. Tandai **tengah patella** (titik 0), lalu tiap 5 cm ke atas dan ke bawah sampai 15 cm. Semuanya tujuh titik.
3. Pita mendatar, menempel di kulit tanpa menekan.
4. Ukur kaki sehat dulu, lalu kaki yang dirawat. Baca dua kali, pakai nilai tengahnya.
5. Lewati titik yang luka, dibalut, atau tertutup brace.
6. Ukur ulang tiap 2 minggu, sebaiknya oleh terapis yang sama.

Semua titik opsional. Aplikasi hanya mengingatkan, tidak pernah menahan simpan.

| Titik | Dipakai untuk |
|---|---|
| Tengah patella, 5 cm atas, 5 cm bawah | bengkak sendi |
| 10 dan 15 cm atas | otot paha |
| 10 dan 15 cm bawah | otot betis, waspada DVT |

## Membaca hasil

Yang dinilai selisih kaki dirawat dengan kaki sehat.

- Di bawah 1 cm: seimbang.
- 1 cm atau lebih besar: bengkak. 1 cm atau lebih kecil: otot mengecil.
- Betis lebih besar 3 cm atau lebih: periksa nyeri, hangat, dan merah. Bila curiga DVT, hentikan terapi dan rujuk.
- Berubah bila selisihnya bergeser 1 cm atau lebih. Bila pengukurnya beda orang, batasnya 1,7 cm (hanya di layar terapis).
- Kedua lutut dirawat: tidak ada kaki sehat, jadi hanya disebut naik atau turun.

Dasar batas: selisih yang masih kesalahan ukur sekitar 1,0 cm (penguji sama) dan 1,63 cm (penguji beda) pada pasien ganti lutut
(Jakobsen 2010, doi 10.1002/pri.450). Batas 3 cm mengikuti kriteria Wells untuk DVT.

## Pengingat di sesi lanjutan

- Belum pernah diukur dalam rangkaian ini: "Lingkar lutut belum pernah diukur".
- Terakhir diukur 14 hari lalu atau lebih: "Waktunya ukur ulang".
- Berhenti bila dua pengukuran terakhir (minimal tiga titik) sudah seimbang semua, atau hari ini sudah diisi.
- Kunjungan pertama hanya menawarkan, tanpa pengingat.

## Tempat simpan

Satu titik satu baris di Objective, selalu lewat `tulisLingkar` / `bacaLingkar`:

```
- Lingkar lutut kanan (tengah patella) : 40 cm, kiri 39 cm, tujuan ukur bengkak (sebelumnya 42,5 cm)
- Lingkar paha kiri (10 cm di atas tengah patella, kaki sehat) : 47 cm
```

- Baris "kaki sehat" hanya ada bila kaki yang dirawat belum diisi di titik itu.
- Kaki sehat yang tidak diukur ulang tidak ditulis; penilaian memakai ukuran terakhirnya.
- Fitur yang menimpa Objective memakai `pisahTetap`. `objectiveSalinan` membuang baris ini, supaya ukuran lama tidak terbaca sebagai hari ini.
- Pasca operasi: tengah patella, 10 cm atas, dan 10 cm bawah ikut tersimpan sebagai `swelling_girth`, `thigh_girth`, `calf_girth`
  (`KODE_POSTOP`), jadi tidak ditawarkan lagi di daftar pengukuran.

## Untuk pasien

- `susunLingkar` meringkas tujuh titik menjadi lutut, paha, dan betis. Dipakai portal (`src/pages/portal/air/Lingkar.jsx`),
  PDF (`drawLingkar` di `soapPatientPdf.js`), dan ringkasan pasien terapis.
- Portal menerima baris ini lewat `portal_ukur` (SQL), hanya label dan angkanya. Mengubah bentuk baris berarti mengubah polanya di sana juga.
- PDF hanya menampilkan titik yang diukur di kunjungan itu.
- Kata "DVT" tidak pernah tampil untuk pasien.

## Gambar

`public/peta-tubuh/tungkai.webp` dan `public/laporan-terapi/tungkai-*.jpg` dipotong dari `public/peta-tubuh/pria/depan.webp`
(kotak 185,1110 sampai 361,1460; 10 piksel = 1 cm). Letak garis ukur di `GAMBAR`. Baris lisensi di PDF wajib tetap ada.

Uji: `node scripts/test-lingkar-tungkai.mjs`.
