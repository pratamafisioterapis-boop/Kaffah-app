// Peta dermatom di gambar tubuh, langkah 1: beri kode dermatom ke tiap titik (separuh badan, x > 0; sisi lain cermin).
//   node dermatom.mjs <repo> <folder kerja>     lalu: python3 dermatom.py <folder kerja> <repo>
// Batasnya digambar sendiri mengikuti titik uji ISNCSCI (lihat UJI). Koordinat cm pada tubuh pria; tubuh wanita dipadankan.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const [REPO, KERJA] = process.argv.slice(2);
const esbuild = createRequire(`${REPO}/package.json`)('esbuild');
await esbuild.build({ entryPoints: [`${REPO}/src/lib/petaTubuh/area.js`], bundle: true, format: 'esm', outfile: `${KERJA}/area.mjs`, logLevel: 'error' });
const { bacaPeta, padankan } = await import(`${KERJA}/area.mjs`);

const antara = (t, v) => { if (v <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (v <= t[i][0]) { const [a, b] = [t[i - 1], t[i]]; return a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0]); } return t[t.length - 1][1]; };
const TEPI = {}; // tepi dalam dan luar lengan / kaki pria per ketinggian, dihaluskan
const tepiPria = (pandang, bagian, y) => {
  const n = `${pandang}${bagian}`;
  if (!TEPI[n]) {
    const p = bacaPeta('pria', pandang), B = [];
    for (let v = 0.5; v < 131; v += 0.5) {
      const j = Math.floor((p.y1 - v) * p.sk), c = antara([[66, 20.7], [85, 20], [95, 18.5], [105, 17], [115, 16.6]], v); let a = null, b = null;
      for (let d = 0.1; d < 36; d += 0.2) if (p.isi[j * p.w + Math.floor((d - p.x0) * p.sk)] && (bagian === 'lengan' ? d > c : d < c)) { a ??= d; b = d; }
      if (a != null) B.push([v, a, b]);
    }
    TEPI[n] = [B.map(([v], i) => { const w = B.slice(Math.max(0, i - 3), i + 4); return [v, w.reduce((s, q) => s + q[1], 0) / w.length]; }), B.map(([v], i) => { const w = B.slice(Math.max(0, i - 3), i + 4); return [v, w.reduce((s, q) => s + q[2], 0) / w.length]; })];
  }
  return [antara(TEPI[n][0], y), antara(TEPI[n][1], y)];
};
const jarak = (x, y, P) => Math.min(...P.slice(1).map(([c, d], i) => { const [a, b] = P[i], k = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(x - a - k * (c - a), y - b - k * (d - b)); }));
// tulang jari sampai pergelangan: jempol C6, telunjuk dan tengah C7, manis dan kelingking C8
const JARI = {
  pria: { C6: [[[33.6, 77.8], [31, 82], [28.6, 86]]], C7: [[[31.9, 71.6], [29.2, 77], [26.8, 86]], [[28.5, 70.8], [27.7, 77], [26.8, 86]]], C8: [[[25.7, 71.8], [26, 77], [25, 86]], [[23, 73.4], [23.8, 78], [25, 86]]] },
  wanita: { C6: [[[35.2, 75.8], [32.5, 81.6], [29.9, 86]]], C7: [[[34.5, 71], [32.2, 76.2], [28.1, 86]], [[31.7, 69.5], [31, 75.5], [28.1, 86]]], C8: [[[29.5, 70], [28.9, 75.5], [26.3, 86]], [[27.3, 72.7], [26.9, 76.5], [26.3, 86]]] },
};
const tangan = (badan, x, y) => Object.entries(JARI[badan]).map(([k, J]) => [Math.min(...J.map((P) => jarak(x, y, P))), k]).sort((a, b) => a[0] - b[0])[0][1];

const lengan = (pandang, x, y) => {
  const [a, b] = tepiPria(pandang, 'lengan', Math.min(y, 121)), f = (x - a) / (b - a);
  if (pandang === 'depan') {
    const c7 = y < 97 ? ((97 - y) / 11) * 0.13 : 0; // garis tengah C7 baru muncul di dekat pergelangan
    if (y < 97 && Math.abs(f - 0.49) < c7) return 'C7';
    if (f > 0.47) return y > 104 + 6 * f ? 'C5' : 'C6';
    return y > 121 ? 'T2' : y > 94 + 4 * f ? 'T1' : 'C8';
  }
  const c7 = antara([[86, 0.15], [100, 0.12], [118, 0.1], [128, 0]], y);
  if (y < 128 && Math.abs(f - 0.5) < c7) return 'C7';
  if (f > 0.5) return y > 104 + 7 * f ? 'C5' : 'C6';
  return y > 121 ? 'T2' : y > 104 + 6 * f ? 'T1' : 'C8';
};
// batas bawah tiap dermatom di badan bagian depan: [kode, tinggi di garis tengah, lengkung ke atas di samping]
const DADA = [['T2', 134.2, 0], ['T3', 130.2, 0], ['T4', 125.8, 0], ['T5', 121.5, 0], ['T6', 117.2, 0], ['T7', 112.9, 0], ['T8', 108.5, 0], ['T9', 104.2, 0.003], ['T10', 99.8, 0.008], ['T11', 95, 0.012]];
const PUNGGUNG = [['T2', 136, 134.2], ['T3', 132.6, 130.2], ['T4', 129, 125.8], ['T5', 125.4, 121.5], ['T6', 121.8, 117.2], ['T7', 118.2, 112.9], ['T8', 114.6, 108.5], ['T9', 111.2, 104.8], ['T10', 108, 101.8], ['T11', 105, 98], ['T12', 102, 93.6], ['L1', 99, 88.5]];
const kepala = (pandang, x, y) => {
  if (pandang === 'belakang') return y > 153 ? 'C2' : y > 148.8 ? 'C3' : 'C4';
  if (x > 7.4 && y > 154 && y < 161.5) return 'C2';
  if (y > 159.8 || (x < 1.2 && y > 157)) return x > 7 && y < 163 ? 'V3' : 'V1';
  if (y > 153.6 + 0.08 * x && x < 5.9) return 'V2';
  if (y > 149 + 0.3 * Math.max(0, x - 2)) return 'V3';
  return y > 147.4 ? 'C2' : y > 144.6 + 0.1 * x ? 'C3' : 'C4';
};
const kode = (pandang, x, y) => { // x >= 0, tubuh pria
  if (pandang === 'telapak') {
    if (x < 6.4 && y > 1.5 && y < 13.4) return 'L4';
    if (y < 1 + 0.08 * (x - 8) ** 2) return 'S1';
    return x > antara([[0, 8.8], [6, 11], [12, 13], [14.4, 13.7], [18, 14.4]], y) ? 'S1' : 'L5';
  }
  const depan = pandang === 'depan', ketiak = y < 121.5 && x > antara([[66, 20.7], [85, 20], [95, 18.5], [105, 17], [115, 16.6]], y);
  if (ketiak) return lengan(pandang, x, y);
  const bahuBawah = depan ? 137.6 + 0.009 * x * x : 140.4;
  if (y > bahuBawah) return kepala(pandang, x, y);
  if (y > 121 && x > antara([[121, 16.6], [131, 16.8], [135, 17.4], [141, 18.2]], y)) return x > antara([[121, 20.4], [128, 20], [133.5, 17.4]], y) ? (!depan && y < 128 ? lengan(pandang, x, y) : 'C5') : 'T2';
  if (depan) {
    for (const [k, t, l] of DADA) if (y > t + l * x * x) return k;
    if (y > 76 + 1.1 * x) return 'T12';
    if (y > 69 + 1.15 * x) return 'L1';
    if (y > 57 + 0.9 * x) return 'L2';
    if (y > 41.5 + 0.8 * x) return 'L3';
    const [a, b] = tepiPria('depan', 'kaki', y), f = (x - a) / (b - a);
    if (y < 9 && x > antara([[0, 13.5], [4, 13.4], [6, 12], [9, 12]], y)) return 'S1';
    return f > antara([[3, -0.1], [6, 0.2], [10, 0.33], [25, 0.52], [36, 0.74], [45, 1.05]], y) ? 'L5' : 'L4';
  }
  if ((x / 2.6) ** 2 + ((y - 78.5) / 3.6) ** 2 < 1) return 'S4-5';
  if ((x / 6.8) ** 2 + ((y - 79) / 6.6) ** 2 < 1) return 'S3';
  for (const [k, t, l] of PUNGGUNG) if (y > t + (l - t) * Math.min(1.2, x / 16)) return k;
  if (y > 44) {
    const [a, b] = tepiPria('belakang', 'kaki', Math.min(y, 68)); if (y < 66 && (x - a) / (b - a) < antara([[44, 0.14], [52, 0.17], [66, 0]], y)) return 'L3'; // tepi dalam paha
    for (const [k, m, d, r] of [['L2', 96, 22, 17.5], ['L3', 93.5, 33.5, 16.5], ['L4', 91, 41, 15], ['L5', 88.5, 33.5, 12], ['S1', 86, 14, 5.7]]) if (y > m - d * (x / r) ** 2) return k;
    return 'S2';
  }
  const [a, b] = tepiPria('belakang', 'kaki', y), f = (x - a) / (b - a);
  if (y > 6 && f < antara([[6, 0], [12, 0.16], [36, 0.18], [44, 0.14]], y)) return y > 41 ? 'L3' : 'L4';
  if (y > 12 && f > antara([[12, 1], [20, 0.84], [36, 0.84], [45, 1.05]], y)) return 'L5';
  return y > 14 && f < antara([[14, 0.12], [28, 0.42], [45, 0.66]], y) ? 'S2' : 'S1';
};
export const dermatomDi = (badan, pandang, x, y) => {
  if (pandang !== 'telapak' && y < 86 && x > 21) return tangan(badan, x, y);
  if (badan === 'pria') return kode(pandang, x, y);
  let [X, Y] = padankan(pandang, x, y);
  if (pandang !== 'telapak' && y > 119.5 && y < 134) { // celah ketiak wanita lebih ke dalam
    const luar = 22, k = Math.min(1, (134 - y) / 6), Q = x < 13.7 ? (x * 16.7) / 13.7 : 16.7 + ((x - 13.7) * (24.6 - 16.7)) / (luar - 13.7); X += (Q - X) * k;
  }
  return kode(pandang, X, Y);
};

// titik uji ISNCSCI di gambar: [kode, tampak, pria x y, wanita x y]
const UJI = [['C2', 'belakang', 3, 158, 3, 150], ['C3', 'depan', 6, 146, 3, 137.5], ['C4', 'depan', 17, 142, 14, 134.2], ['C5', 'depan', 25, 113, 22, 108.6], ['C6', 'belakang', 32.4, 80, 33.6, 79], ['C7', 'belakang', 28.2, 75, 31.3, 74], ['C8', 'belakang', 23.4, 76, 27.1, 75], ['T1', 'depan', 19, 112, 17.6, 107],
  ['T2', 'depan', 17.4, 128, 14.6, 124], ['T3', 'depan', 9, 132, 8, 126.5], ['T4', 'depan', 11, 128, 10, 124], ['T6', 'depan', 0.8, 119.5, 0.8, 118], ['T10', 'depan', 1, 102, 1, 99], ['T12', 'depan', 7, 88, 7, 87], ['L1', 'depan', 8, 81, 8, 81], ['L2', 'depan', 7, 67, 8, 68], ['L3', 'depan', 3.6, 48, 7.4, 46.5], ['L4', 'depan', 5.3, 8, 11.6, 8], ['L5', 'depan', 9.5, 6, 13.5, 5], ['S1', 'belakang', 9.5, 3, 15, 3], ['S2', 'belakang', 7, 46, 11, 44], ['S3', 'belakang', 5.5, 77, 5.5, 78], ['S4-5', 'belakang', 0.8, 78, 0.8, 79.5]];
let salah = 0;
for (const [k, v, ...q] of UJI) ['pria', 'wanita'].forEach((s, i) => { const h = dermatomDi(s, v, q[i * 2], q[i * 2 + 1]); if (h !== k) { salah++; console.log('titik uji meleset', s, k, v, q.slice(i * 2, i * 2 + 2), '->', h); } });
console.log(`titik uji: ${UJI.length * 2 - salah} dari ${UJI.length * 2} benar`);

const hasil = {};
for (const s of ['pria', 'wanita']) for (const v of ['depan', 'belakang', 'telapak']) {
  const p = bacaPeta(s, v), sk = 5, w = Math.round(-p.x0 * sk), h = Math.round((p.h / p.sk) * sk), D = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = (i + 0.5) / sk, y = p.y1 - (j + 0.5) / sk; D.push(p.isi[Math.floor((p.y1 - y) * p.sk) * p.w + Math.floor((x - p.x0) * p.sk)] ? dermatomDi(s, v, x, y) : ''); }
  hasil[`${s}-${v}`] = { w, h, sk, y1: p.y1, D };
}
writeFileSync(`${KERJA}/dermatom.json`, JSON.stringify(hasil));
