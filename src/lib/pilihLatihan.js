// Aturan layar pilih latihan (PilihLatihan.jsx): fase yang dibuka duluan, wilayah otot, dan urutan hasil cari. Fungsi murni.
import { regionOfMuscle } from '../data/muscles.js';
import { bisaFaseNyeri, faseDariNyeri } from './saranSesi.js';

/**
 * Fase yang terbuka duluan. rencana: baris diagnosis_exercise_plans tiap diagnosa; phases: gabungannya (id per fase); nyeri: 0-10 atau null.
 * Hanya mengikuti nyeri bila semua diagnosanya boleh. Fase yang kosong turun ke fase di bawahnya, tidak pernah naik lebih tinggi dari nyerinya.
 */
export const faseAwal = (rencana, phases, nyeri) => {
  const isi = (i) => (phases?.[i]?.length || 0) > 0;
  const pertama = Math.max(0, [0, 1, 2, 3].findIndex(isi));
  const daftar = (rencana || []).filter(Boolean);
  if (typeof nyeri !== 'number' || !daftar.length || !daftar.every(bisaFaseNyeri)) return { fase: pertama, nyeri: false };
  for (let i = faseDariNyeri(nyeri); i >= 0; i -= 1) if (isi(i)) return { fase: i, nyeri: i === faseDariNyeri(nyeri) };
  return { fase: pertama, nyeri: false };
};

/** Wilayah otot yang paling banyak dilatih latihan diagnosanya; '' bila tidak diketahui. */
export const wilayahAwal = (phases, lib) => {
  const n = {};
  [...new Set((phases || []).flat())].forEach((id) => new Set((lib?.[id]?.mp || []).map(regionOfMuscle).filter(Boolean)).forEach((w) => { n[w] = (n[w] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
};

/** Dari beberapa otot yang cocok dengan kata cari, yang sewilayah dengan diagnosanya lebih dulu ("rotator" di bahu = rotator cuff). */
export const ototAwal = (cocok, wilayah) => cocok.find((m) => regionOfMuscle(m) === wilayah) || cocok[0] || '';

/** Fase (0-3) sebuah latihan di rencana diagnosanya; -1 bila di luar rencana. */
export const faseLatihan = (id, phases) => (phases || []).findIndex((ids) => ids.includes(id));

/** Yang ada di rencana diagnosanya tampil dulu menurut fase, sisanya tetap menurut urutan asal. */
export const urutHasil = (ids, phases) => {
  const nilai = (id) => { const f = faseLatihan(id, phases); return f < 0 ? 9 : f; };
  return [...new Set(ids)].map((id, i) => [id, nilai(id), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([id]) => id);
};
