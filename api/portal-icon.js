// Ikon aplikasi portal pasien dari logo klinik: /api/portal-icon?t=<token>&s=192|512|180 (m=1: untuk Android,
// yang memotong ikon jadi lingkaran atau kotak bulat, jadi seluruh logo dijaga di dalam lingkaran aman).
// Logo klinik bentuknya bebas, sedangkan ikon harus persegi: tepi kosong dibuang, lalu logo diletakkan di tengah dengan
// warna latarnya sendiri (atau putih). Klinik tanpa logo, atau logo yang gagal dibaca, memakai ikon Clinara.
import sharp from 'sharp';
import { TOKEN, logoTepercaya, merekKlinik } from './_lib/portalKlinik.js';

export const config = { maxDuration: 15 };
const UKURAN = [180, 192, 512], MAKS = 10 * 1024 * 1024, PUTIH = { r: 255, g: 255, b: 255 };

// warna latar logo: sama di keempat sudut, bila tidak dianggap putih
const latar = async (img) => {
  const { data, info } = await sharp(img).resize(64, 64, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const n = info.channels, titik = [[1, 1], [62, 1], [1, 62], [62, 62]].map(([x, y]) => { const i = (y * 64 + x) * n; return [data[i], data[i + 1], data[i + 2]]; });
  const rata = [0, 1, 2].map((c) => Math.round(titik.reduce((a, t) => a + t[c], 0) / 4)), seragam = titik.every((t) => t.every((v, c) => Math.abs(v - rata[c]) < 14));
  if (!seragam) return { warna: PUTIH, seragam };
  return { warna: { r: rata[0], g: rata[1], b: rata[2] }, seragam };
};

export const buatIkon = async (masuk, ukuran, potong = false) => {
  // gambar diputar sesuai kamera; bagian tembus pandang menjadi putih
  const dasar = await sharp(masuk, { limitInputPixels: 50e6 }).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).flatten({ background: PUTIH }).toColourspace('srgb').png().toBuffer();
  const { warna, seragam } = await latar(dasar);
  let isi = dasar;
  if (seragam) isi = await sharp(dasar).trim({ threshold: 18 }).toBuffer().catch(() => dasar);
  const { width: w, height: h } = await sharp(isi).metadata(), persegi = Math.max(w, h) / Math.min(w, h) < 1.12;
  // foto atau logo persegi yang penuh sampai tepi mengisi seluruh ikon
  const aman = .82 * Math.max(w, h) / Math.hypot(w, h);
  const dalam = !seragam && persegi ? ukuran : Math.round(ukuran * (potong ? aman : persegi ? .76 : .84));
  const logo = await sharp(isi).resize(dalam, dalam, { fit: !seragam && persegi ? 'cover' : 'inside' }).toBuffer();
  return sharp({ create: { width: ukuran, height: ukuran, channels: 3, background: warna } }).composite([{ input: logo, gravity: 'centre' }]).png().toBuffer();
};

export default async function handler(req, res) {
  const q = req.query || {}, t = String(q.t || ''), ukuran = UKURAN.includes(Number(q.s)) ? Number(q.s) : 192;
  if (!TOKEN.test(t)) { res.statusCode = 400; res.end('Bad request'); return; }
  try {
    const merek = await merekKlinik(t); if (!logoTepercaya(merek?.logo_url)) throw new Error('tanpa logo');
    const r = await fetch(merek.logo_url, { signal: AbortSignal.timeout(6000) }); if (!r.ok || Number(r.headers.get('content-length') || 0) > MAKS) throw new Error('logo tidak terbaca');
    const isi = new Uint8Array(await r.arrayBuffer()); if (isi.length > MAKS) throw new Error('logo terlalu besar');
    const png = await buatIkon(isi, ukuran, q.m === '1');
    res.statusCode = 200; res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800'); res.end(png);
  } catch {
    res.statusCode = 302; res.setHeader('Location', ukuran === 192 ? '/clinara-icon.png' : '/clinara-icon-app.png'); res.setHeader('Cache-Control', 'no-store'); res.end();
  }
}
