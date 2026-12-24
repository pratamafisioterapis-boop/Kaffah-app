# Gambar tubuh untuk peta lokasi nyeri

`public/peta-tubuh/*.webp` dan `src/lib/petaTubuh/peta.js` dibuat dari lapisan kulit atlas Z-Anatomy, sumber yang sama dengan `tools/anatomi3d`.
Hanya perlu dibuat ulang bila tampilan tubuh atau pembagian areanya diubah.

```bash
mkdir /tmp/atlas && cd /tmp/atlas && cp <repo>/tools/peta-tubuh/raster.mjs . && npm init -y
npm i --ignore-scripts @authorod/svitylo-3d-anatomy-data@1.2.0 @gltf-transform/core@4 @gltf-transform/extensions@4 meshoptimizer
node raster.mjs node_modules/@authorod/svitylo-3d-anatomy-data/releases/1.2.0 /tmp/kerja
pip install numpy scipy pillow && python3 <repo>/tools/peta-tubuh/warna.py /tmp/kerja <repo>
```

Nama area untuk pasien ada di `NAMA` (`src/lib/petaTubuh/area.js`). Koordinat dalam cm, jadi tanda lama tetap benar setelah gambar dibuat ulang.
Lisensi CC BY-SA 4.0 (`public/peta-tubuh/LISENSI.txt`).
