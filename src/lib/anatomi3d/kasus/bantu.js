// Potongan yang dipakai beberapa kasus. Cara menulis kasus: lihat awal ../kasus.js.
import { MERAH, JINGGA } from './warna';

export const STRAIN = [
  { kode: 'I', arti: 'Sedikit serat robek; kekuatan hampir normal.', n: { r: 0, w: 0, s: 0.7, l: 3, nama: 'Robekan serat kecil' } },
  { kode: 'II', arti: 'Robekan sebagian; kekuatan jelas menurun.', n: { r: 2, w: 0.4, s: 0.85, l: 4, nama: 'Robekan sebagian' } },
  { kode: 'III', arti: 'Robekan total; fungsi otot hilang, celah dapat teraba.', n: { r: 12, w: 1.1, s: 0.75, l: 5, nama: 'Robekan total' } },
];
export const strain = (n, pada, titik, arah) => [
  { tipe: 'warna', pada, titik, radius: n.l, warna: n.w ? MERAH : JINGGA, kuat: n.s },
  { tipe: 'robek', pada, titik, arah, radius: n.r || 1, lebar: n.w },
  { tipe: 'bengkak', pada, titik, radius: 3, tebal: 0.2 },
];
/** Kasus strain otot dengan grade I-III; `isi` = field kasus lain, titik dan arah = letak robekan dan arah serat. */
export const kasusStrain = ({ pada, titik, arah, label, tambahan = [], ...isi }) => ({
  ...isi, sakit: 'Strain', grade: { sistem: 'Derajat strain', awal: 1, daftar: STRAIN },
  efek: (n) => [...strain(n, pada, titik, arah), ...tambahan],
  label: (n) => [...label, [pada[0], n.nama, titik, true]],
});

/** Garis patah tulang tegak lurus `arah`, tepinya merah. */
export const patah = (pada, titik, arah, { lebar = 0.09, radius = 9, panas = 2.2 } = {}) => [
  { tipe: 'robek', pada, titik, arah, radius, lebar },
  { tipe: 'warna', pada, titik, radius: panas, warna: MERAH, kuat: 0.75 },
];

export const DERAJAT_LIGAMEN = [
  { kode: 'I', arti: 'Serat teregang; sendi stabil.', n: { r: 0, w: 0, s: 0.7, g: 0, nama: 'Ligamen teregang' } },
  { kode: 'II', arti: 'Robekan sebagian; sendi agak longgar.', n: { r: 0.75, w: 0.2, s: 0.8, g: 0.4, nama: 'Robekan sebagian' } },
  { kode: 'III', arti: 'Robekan total; sendi tidak stabil.', n: { r: 5, w: 0.22, s: 0.85, g: 1, nama: 'Robekan total' } },
];
