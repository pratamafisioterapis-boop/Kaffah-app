// Memotret satu kasus Anatomi 3D dalam keadaan normal dan sakit, memotong tepi kosong, lalu mencari tempat angka.
import { buatPenampil } from '@/lib/anatomi3d/mesin';
import { KASUS, padaGrade } from '@/lib/anatomi3d/kasus';
import { ILUSTRASI } from '@/lib/ilustrasiKasus/data';
import { ATUR } from './atur';
import { BARU } from './baru';

const L = 900, T = 680, LEBAR = 800, RASIO = T / L, ALAS = '#F7FAFC';
const $ = (i) => document.getElementById(i);
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
// simpan isi kanvas supaya dapat disalin
const asli = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function ambil(t, o) { return asli.call(this, t, { ...o, preserveDrawingBuffer: true }); };
const v = buatPenampil({ canvas: $('c'), panggung: $('p'), wadahLabel: $('l'), wadahGaris: $('g') });

const kanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const tungguBingkai = async (n) => { const sampai = window.bingkai + n; while (window.bingkai < sampai) await tidur(5); };
async function potret(gambarUlang) {
  await tungguBingkai(90); window.lompat = false; // peralihan selesai (4,5 detik waktu buatan) sebelum digambar
  gambarUlang(); await tungguBingkai(3);
  const k = kanvas($('c').width, $('c').height); k.getContext('2d').drawImage($('c'), 0, 0);
  return { k, titik: [...$('g').querySelectorAll('circle')].map((c) => (c.style.display === 'none' ? null : [+c.getAttribute('cx') / L, +c.getAttribute('cy') / T])) };
}

const G = [180, 136]; // kisi untuk mengukur isi gambar
function isi(k, kotak = [0, 0, 1, 1]) {
  const g = kanvas(...G), x = g.getContext('2d'), [a, b, w, h] = kotak; x.drawImage(k, a * k.width, b * k.height, w * k.width, h * k.height, 0, 0, ...G);
  const d = x.getImageData(0, 0, ...G).data; return Array.from({ length: G[0] * G[1] }, (_, i) => d[i * 4 + 3] > 40);
}
function kotakIsi(masker, titik, min) {
  let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
  masker.forEach((m, i) => { if (!m) return; const x = (i % G[0]) / G[0], y = Math.floor(i / G[0]) / G[1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  titik.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const w = Math.min(1, Math.max(min, x1 - x0 + 0.06, y1 - y0 + 0.06)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return [Math.min(1 - w, Math.max(0, cx - w / 2)), Math.min(1 - w, Math.max(0, cy - w / 2)), w, w];
}

// Tempat angka: dicari dari titik-titik di sekeliling bingkai; menghindari model, angka lain, dan garis bersilangan. Satuan mm (panel 85 mm).
const W = 85, H = W * RASIO, R = 2.6;
const jarakGaris = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const silang = (a, b, c, d) => { const s = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return s(a, b, c) !== s(a, b, d) && s(c, d, a) !== s(c, d, b); };
function letakAngka(panel) { // panel: [{ masker, titik }]
  const n = panel[0].titik.length, calon = [];
  for (let x = 5; x <= W - 5; x += 2.5) for (let y = 5; y <= H - 5; y += 2.5) {
    let tutup = 0; for (const { masker } of panel) for (let a = 0; a < 12; a++) { const u = x + R * 1.1 * Math.cos(a * 0.5236), w = y + R * 1.1 * Math.sin(a * 0.5236); if (masker[Math.floor(w / H * G[1]) * G[0] + Math.floor(u / W * G[0])]) tutup++; }
    calon.push([x, y, tutup / 24]);
  }
  const P = panel.map(({ titik }) => titik.map((t) => t && [t[0] * W, t[1] * H])), letak = Array(n).fill(null);
  const biaya = (i, c) => {
    let b = c[2] * 34;
    P.forEach((p) => {
      if (!p[i]) return; const d = Math.hypot(c[0] - p[i][0], c[1] - p[i][1]); b += d * 0.55 + (d < 8 ? (8 - d) * 6 : 0) + (d > 34 ? (d - 34) * 1.2 : 0);
      p.forEach((q, j) => { if (j === i || !q) return; const s = jarakGaris(q, c, p[i]); if (s < 2.4) b += (2.4 - s) * 9; if (Math.hypot(c[0] - q[0], c[1] - q[1]) < 4.5) b += 25;
        if (letak[j]) { if (silang(c, p[i], letak[j], q)) b += 45; const m = jarakGaris(letak[j], c, p[i]); if (m < R + 1) b += 40; if (jarakGaris(c, letak[j], q) < R + 1) b += 40; } });
    });
    letak.forEach((l, j) => { if (j !== i && l) { const d = Math.hypot(c[0] - l[0], c[1] - l[1]); if (d < 7.5) b += 90 + (7.5 - d) * 10; } });
    return b;
  };
  const pilih = (i) => { let m = Infinity; const lama = letak[i]; letak[i] = null; let t = lama; for (const c of calon) { const b = biaya(i, c); if (b < m) { m = b; t = c; } } letak[i] = t; };
  for (let k = 0; k < 6; k++) for (let i = 0; i < n; i++) pilih(i);
  return letak.map((c) => [c[0] / W, c[1] / H]);
}

const bulat = (l) => l.map((t) => t && t.map((x) => +x.toFixed(3)));
window.ambil = async (id) => {
  const a = ATUR[id] ?? {}, k0 = BARU[id] ? { id, ...BARU[id] } : KASUS.find((x) => x.id === (a.kasus ?? id)); if (!k0) throw new Error(`kasus tidak ada: ${id}`);
  let k = padaGrade(k0, a.grade ?? k0.grade?.awal ?? 0); k = { ...k, ...a.ubah, kamera: { ...k.kamera, ...a.kamera }, label: a.label ?? k.label }; k.kamera.jarak *= a.dekat ?? 1;
  const label = ILUSTRASI[id][2].map(([i]) => k.label[i]); if (label.some((l) => !l)) throw new Error(`label kurang: ${id}`);
  k.label = label;
  const lapis = Object.fromEntries((a.lapis ?? k.lapis).map((x) => [x, true]));
  window.lompat = true; v.setLapis(lapis); v.setSakit(false); await v.setKasus({ ...k, efek: [], ...a.normal }); v.setLapis(lapis); v.resetPandangan(); const normal = await potret(() => v.setLapis(lapis));
  window.lompat = true; v.setSakit(true); await v.setKasus({ ...k, id: `${k.id}-s` }); v.setLapis(lapis); v.resetPandangan(); const sakit = await potret(() => v.setLapis(lapis));
  const m = [normal, sakit].map((p) => isi(p.k)), kotak = kotakIsi(m[0].map((x, i) => x || m[1][i]), [...normal.titik, ...sakit.titik].filter(Boolean), a.potong ?? 0.6);
  const panel = [normal, sakit].map((p) => {
    const g = kanvas(LEBAR, Math.round(LEBAR * RASIO)), x = g.getContext('2d'); x.fillStyle = ALAS; x.fillRect(0, 0, g.width, g.height); x.imageSmoothingQuality = 'high';
    x.drawImage(p.k, kotak[0] * p.k.width, kotak[1] * p.k.height, kotak[2] * p.k.width, kotak[3] * p.k.height, 0, 0, g.width, g.height);
    return { src: g.toDataURL('image/jpeg', 0.8), masker: isi(p.k, kotak), titik: p.titik.map((t) => t && [(t[0] - kotak[0]) / kotak[2], (t[1] - kotak[1]) / kotak[3]]) };
  });
  for (const [i, t] of Object.entries(a.titik ?? {})) { const [n, s] = Array.isArray(t) ? [t, t] : [t.n, t.s]; if (n !== undefined) panel[0].titik[i] = n; if (s !== undefined) panel[1].titik[i] = s; }
  return { normal: panel[0].src, sakit: panel[1].src, hilang: label.map((l, i) => (panel[1].titik[i] ? null : l[0])).filter(Boolean),
    titik: { n: bulat(panel[0].titik), s: bulat(panel[1].titik), no: bulat(letakAngka(panel)), panas: label.map((l, i) => (l[3] ? i : -1)).filter((i) => i >= 0) } };
};
window.semua = Object.keys(ILUSTRASI).filter((id) => ILUSTRASI[id][2]);
window.siap = true;
