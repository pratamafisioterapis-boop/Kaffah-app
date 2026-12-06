// Perhitungan sudut dan deret waktu untuk analisis gerak. Semua koordinat dalam piksel (x ke kanan, y ke bawah).

export const LM = {
  nose: 0, earL: 7, earR: 8, shL: 11, shR: 12, elL: 13, elR: 14, wrL: 15, wrR: 16,
  hipL: 23, hipR: 24, knL: 25, knR: 26, anL: 27, anR: 28, heL: 29, heR: 30, toL: 31, toR: 32,
};

const RAD = 180 / Math.PI;

/** Sudut di titik b (derajat, 0-180) antara garis b->a dan b->c. */
export const angleAt = (a, b, c) => {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!n) return NaN;
  return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / n))) * RAD;
};

/** Kemiringan garis a->b terhadap horizontal (derajat). Positif bila b lebih rendah dari a (y bertambah). */
export const tiltDeg = (a, b) => Math.atan2(b.y - a.y, b.x - a.x) * RAD;

/** Sudut garis a->b terhadap vertikal (derajat), bertanda: positif bila b ada di kanan a. */
export const fromVerticalDeg = (a, b) => Math.atan2(b.x - a.x, Math.abs(b.y - a.y) || 1e-6) * RAD;

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export const finite = (arr) => arr.filter((v) => Number.isFinite(v));
export const mean = (arr) => { const a = finite(arr); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN; };
export const median = (arr) => {
  const a = finite(arr).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
export const percentile = (arr, p) => {
  const a = finite(arr).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const i = (a.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return a[lo] + (a[hi] - a[lo]) * (i - lo);
};
export const sd = (arr) => {
  const a = finite(arr);
  if (a.length < 2) return NaN;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
};

/** Isi nilai NaN dengan interpolasi linear (ujung disalin dari tetangga terdekat). */
export const fillGaps = (arr) => {
  const out = arr.slice();
  const n = out.length;
  let last = -1;
  for (let i = 0; i < n; i += 1) {
    if (Number.isFinite(out[i])) {
      if (last >= 0 && i - last > 1) {
        for (let k = last + 1; k < i; k += 1) out[k] = out[last] + ((out[i] - out[last]) * (k - last)) / (i - last);
      } else if (last < 0) {
        for (let k = 0; k < i; k += 1) out[k] = out[i];
      }
      last = i;
    }
  }
  if (last >= 0) for (let k = last + 1; k < n; k += 1) out[k] = out[last];
  return out;
};

/** Rata-rata bergerak (jendela ganjil). */
export const smooth = (arr, win = 5) => {
  const a = fillGaps(arr);
  const h = Math.floor(win / 2);
  return a.map((_, i) => {
    let s = 0, c = 0;
    for (let k = Math.max(0, i - h); k <= Math.min(a.length - 1, i + h); k += 1) { if (Number.isFinite(a[k])) { s += a[k]; c += 1; } }
    return c ? s / c : NaN;
  });
};

/**
 * Puncak lokal. `minGap` dalam satuan indeks; `minProm` ambang selisih terhadap rata-rata lembah di kiri-kanan.
 * Mengembalikan indeks yang diurutkan.
 */
export const findPeaks = (series, minGap, minProm) => {
  const cand = [];
  for (let i = 1; i < series.length - 1; i += 1) {
    if (series[i] > series[i - 1] && series[i] >= series[i + 1]) cand.push(i);
  }
  const keep = [];
  cand.forEach((i) => {
    const w = Math.max(minGap, 3);
    let lMin = series[i], rMin = series[i];
    for (let k = Math.max(0, i - w); k < i; k += 1) lMin = Math.min(lMin, series[k]);
    for (let k = i + 1; k <= Math.min(series.length - 1, i + w); k += 1) rMin = Math.min(rMin, series[k]);
    if (series[i] - Math.max(lMin, rMin) >= minProm) keep.push(i);
  });
  // Pertahankan yang tertinggi bila dua puncak terlalu dekat.
  const out = [];
  keep.forEach((i) => {
    const prev = out[out.length - 1];
    if (prev != null && i - prev < minGap) { if (series[i] > series[prev]) out[out.length - 1] = i; } else out.push(i);
  });
  return out;
};
