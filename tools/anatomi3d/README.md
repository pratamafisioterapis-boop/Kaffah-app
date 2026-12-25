# Model Anatomi 3D

Berkas `public/anatomi3d/*.glb` dipotong dari atlas Z-Anatomy, lewat paket npm `@authorod/svitylo-3d-anatomy-data` versi 1.2.0.
Hanya perlu dibuat ulang bila ada struktur atau regio baru di `regio.mjs`.

```bash
mkdir /tmp/atlas && cd /tmp/atlas && cp <repo>/tools/anatomi3d/*.mjs . && npm init -y
npm i --ignore-scripts @authorod/svitylo-3d-anatomy-data@1.2.0 @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
node bangun.mjs node_modules/@authorod/svitylo-3d-anatomy-data/releases/1.2.0 <repo>/public/anatomi3d
# satu bagian saja: tambahkan namanya di akhir, mis. "tungkai" (kaki utuh) "pinggang", "punggungatas", "dadasamping" (otot), untuk portal pasien
```

Di `regio.mjs`, `gabung` menyatukan beberapa struktur atlas menjadi satu nama (dipakai `otak`). Regio kasus didaftarkan di `REGIO` (`kasus.js`);
`di` menaruh kasusnya di tombol regio lain, mis. `otak` di tombol Kepala.

Menambah kasus: `src/lib/anatomi3d/kasus/*.js` (penjelasan efek dan grade ada di awal `../kasus.js`). Grade hanya untuk diagnosis yang punya sistem baku. Nama dan warna struktur: `struktur.js`.
Struktur baru harus ada di `regio.mjs` **dan** `struktur.js` (juga di `EKSTRA` bila hanya untuk kasus tertentu).

Keterbatasan: satu tubuh pria dewasa, sisi kanan. Kondisi sakit adalah perubahan bentuk ilustratif pada model asli, bukan hasil pindaian pasien.

Lisensi: berkas glb tetap CC BY-SA 4.0 (lihat `public/anatomi3d/LISENSI.txt`); atribusi di halaman Anatomi 3D wajib dipertahankan.
