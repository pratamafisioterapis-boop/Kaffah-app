// Ikon persegi portal pasien dari logo klinik. Aturannya sama dengan buatIkon di api/portal-icon.js (Vercel, sharp):
// tepi kosong dibuang, logo di tengah dengan warna latarnya sendiri atau putih; potong = ikon Android yang dipotong bulat.
// Jimp diberikan pemanggil: "npm:jimp" di Supabase, paket biasa saat diuji.
const PUTIH = [255, 255, 255], MAKS_PIKSEL = 16e6;

// Ukuran gambar dibaca dari kepala file sebelum didekode, supaya gambar raksasa tidak menghabiskan memori.
export const ukuranGambar = (b) => {
  if (b[0] === 0x89 && b[1] === 0x50) { const v = new DataView(b.buffer, b.byteOffset); return [v.getUint32(16), v.getUint32(20)]; }
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i += 1; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
    i += m === 0xff ? 1 : (m >= 0xd0 && m <= 0xd9) || m === 1 ? 2 : 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
};

export const buatIkon = async (Jimp, masuk, ukuran, potong = false) => {
  const asli = ukuranGambar(masuk);
  if (!asli || asli[0] * asli[1] > MAKS_PIKSEL) throw new Error('logo tidak didukung');
  const img = await Jimp.read(masuk.buffer.slice(masuk.byteOffset, masuk.byteOffset + masuk.byteLength));
  if (Math.max(img.bitmap.width, img.bitmap.height) > 1024) img.scaleToFit({ w: 1024, h: 1024 });
  const { data, width: W, height: H } = img.bitmap;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    if (a < 1) { for (let c = 0; c < 3; c += 1) data[i + c] = Math.round(data[i + c] * a + 255 * (1 - a)); data[i + 3] = 255; }
  }
  const px = (x, y) => { const i = (Math.min(H - 1, y) * W + Math.min(W - 1, x)) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const dx = Math.floor(W / 64), dy = Math.floor(H / 64);
  const titik = [[dx, dy], [W - 1 - dx, dy], [dx, H - 1 - dy], [W - 1 - dx, H - 1 - dy]].map(([x, y]) => px(x, y));
  const rata = [0, 1, 2].map((c) => Math.round(titik.reduce((a, t) => a + t[c], 0) / 4));
  const seragam = titik.every((t) => t.every((v, c) => Math.abs(v - rata[c]) < 14)), warna = seragam ? rata : PUTIH;
  if (seragam) {
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      if (Math.abs(data[i] - rata[0]) > 18 || Math.abs(data[i + 1] - rata[1]) > 18 || Math.abs(data[i + 2] - rata[2]) > 18) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 >= x0 && y1 >= y0) img.crop({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  const { width: w, height: h } = img.bitmap, persegi = Math.max(w, h) / Math.min(w, h) < 1.12, penuh = !seragam && persegi;
  const aman = .82 * Math.max(w, h) / Math.hypot(w, h), dalam = penuh ? ukuran : Math.round(ukuran * (potong ? aman : persegi ? .76 : .84));
  if (penuh) img.cover({ w: ukuran, h: ukuran }); else img.scaleToFit({ w: dalam, h: dalam });
  const hasil = new Jimp({ width: ukuran, height: ukuran, color: ((warna[0] << 24) | (warna[1] << 16) | (warna[2] << 8) | 255) >>> 0 });
  hasil.composite(img, Math.round((ukuran - img.bitmap.width) / 2), Math.round((ukuran - img.bitmap.height) / 2));
  return hasil.getBuffer('image/png');
};
