# Gambar tubuh untuk peta lokasi nyeri

`public/peta-tubuh/{pria,wanita}/*.webp` dan `src/lib/petaTubuh/peta.js`: tubuh pria dari lapisan kulit atlas Z-Anatomy (sumber `tools/anatomi3d`),
tubuh wanita dari MakeHuman lewat paket `open-anatomy-3d`. Pakaian dan rambut dibuat di `warna.py`.
Hanya perlu dibuat ulang bila tampilan tubuh atau pembagian areanya diubah.

```bash
mkdir /tmp/atlas && cd /tmp/atlas && cp <repo>/tools/peta-tubuh/raster.mjs . && npm init -y
npm i --ignore-scripts @authorod/svitylo-3d-anatomy-data@1.2.0 @gltf-transform/core@4 @gltf-transform/extensions@4 meshoptimizer open-anatomy-3d@0.1.0
node raster.mjs node_modules/@authorod/svitylo-3d-anatomy-data/releases/1.2.0 /tmp/kerja node_modules/open-anatomy-3d/models/anatomy-female.glb
pip install numpy scipy pillow && python3 <repo>/tools/peta-tubuh/warna.py /tmp/kerja <repo>
```

Nama area untuk pasien ada di `NAMA` (`src/lib/petaTubuh/area.js`). Hanya tubuh pria yang punya peta area; titik di gambar wanita
dipadankan ke tubuh pria lewat `PATOKAN` (lutut, pinggang, ketiak, siku). Koordinat dalam cm, jadi tanda lama tetap benar setelah gambar dibuat ulang.
Lisensi CC BY-SA 4.0 (`public/peta-tubuh/LISENSI.txt`).

## Dermatom

`src/lib/petaTubuh/petaDermatom.js` (batas area) dibuat dari aturan di `dermatom.mjs`, digambar sendiri mengikuti titik uji ISNCSCI:

```bash
node tools/peta-tubuh/dermatom.mjs $PWD /tmp/kerja      # semua titik uji harus benar
pip install numpy scipy contourpy && python3 tools/peta-tubuh/dermatom.py /tmp/kerja $PWD
```

Titik uji dan gerak uji tiap akar saraf ada di `src/lib/petaTubuh/dermatom.js`.
