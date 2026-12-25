// Air skala nyeri: warna, kata, dan bentuk gelombang. Dipakai beranda, skala layar penuh, dan timer.
export const KATA = ['Tidak nyeri', 'Sangat ringan', 'Ringan', 'Ringan', 'Sedang', 'Sedang', 'Cukup berat', 'Berat', 'Berat', 'Sangat berat', 'Tak tertahankan'];
const WARNA = [[0, 169, 204, 255], [3.3, 169, 204, 255], [3.55, 216, 226, 236], [3.85, 255, 208, 138], [6.2, 255, 208, 138], [6.9, 255, 165, 152], [10, 255, 146, 132]];
export const warnaAir = (n) => {
  let i = 1; while (i < WARNA.length - 1 && n > WARNA[i][0]) i += 1;
  const a = WARNA[i - 1], c = WARNA[i], t = Math.max(0, Math.min(1, (n - a[0]) / (c[0] - a[0])));
  return `rgb(${[1, 2, 3].map((j) => Math.round(a[j] + (c[j] - a[j]) * t)).join(',')})`;
};
export const tinta = (n) => (n <= 3 ? '#0b2f7a' : n <= 6 ? '#5a3200' : '#6b120a');
export const gelombang = (y, w, bawah, fase, tinggi, t) => {
  const n = Math.max(12, Math.round(w / 18)); let s = '';
  for (let i = 0; i <= n; i += 1) { const x = (i / n) * w; s += `${i ? 'L' : 'M'}${x.toFixed(1)} ${(y + tinggi * Math.sin(x / 64 + t * 1.7 + fase) + tinggi * 0.4 * Math.sin(x / 31 - t * 2.6 + fase)).toFixed(1)}`; }
  return `${s}L${w} ${bawah}L0 ${bawah}Z`;
};
export const tenang = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const getar = (p) => { try { navigator.vibrate?.(p); } catch { /* tidak didukung */ } };

// Permukaan air berpegas. sasaran() mengembalikan tinggi yang dituju (px dari atas); cepat = mengikuti jari.
export const buatAir = ({ lapis1, lapis2, ukuran, sasaran, cepat, warna, saat }) => {
  const A = { y: null, v: 0, a: 6 }; let id = 0, lalu = 0, mati = false;
  const jalan = (now) => {
    if (mati) return; id = requestAnimationFrame(jalan);
    const d = Math.min(0.033, (now - lalu) / 1000 || 0.016); lalu = now;
    const [w, h] = ukuran(), tuju = sasaran(); if (!w || tuju == null) return;
    if (A.y == null) { A.y = tuju; }
    if (tenang()) { A.y = tuju; A.v = 0; A.a = 4; }
    else {
      const ikut = cepat?.(), k = ikut ? 420 : 90, c = ikut ? 36 : 13.5;
      A.v += ((tuju - A.y) * k - A.v * c) * d; A.y += A.v * d;
      const at = Math.max(5, Math.min(26, Math.abs(A.v) * 0.045)); A.a += (at - A.a) * Math.min(1, d * (at > A.a ? 9 : 1.5));
    }
    if (A.y < h + 40) {
      const t = tenang() ? 0 : now / 1000;
      lapis1.setAttribute('d', gelombang(A.y, w, h + 4, 0, A.a, t)); lapis2.setAttribute('d', gelombang(A.y - 7, w, h + 4, 2.2, A.a * 1.25, t));
    }
    const c = warna(A.y); if (c !== A.c) { A.c = c; lapis1.style.fill = c; lapis2.style.fill = c; }
    saat?.(A);
  };
  id = requestAnimationFrame(jalan);
  return { A, henti: () => { mati = true; cancelAnimationFrame(id); } };
};
