import { sameFreq } from './exerciseFreq.js';

// Cek resep sebelum SOAP disimpan: latihan yang baru, atau yang dosis, tipe, atau jadwalnya berubah dari program sebelumnya.
const terpilih = (pd) => Object.keys(pd?.exercises || {}).filter((id) => pd.exercises[id]);
const isi = (pd, id) => ({ dosis: (pd?.exDose?.[id] || '').trim(), freq: pd?.exFreq?.[id] || null, tipe: pd?.exType?.[id] || '' });

/** lama: plan_data program sebelumnya (null = belum pernah ada). */
export const perluDicek = (kini, lama) => terpilih(kini).filter((id) => {
  if (!lama?.exercises?.[id]) return true;
  const a = isi(kini, id), b = isi(lama, id);
  return a.dosis !== b.dosis || !sameFreq(a.freq, b.freq) || (!!b.tipe && a.tipe !== b.tipe);
});

/** Tanda resep yang sudah dicek, supaya tidak ditanyakan dua kali kecuali diubah lagi. */
export const tandaResep = (pd) => JSON.stringify(terpilih(pd).sort().map((id) => [id, isi(pd, id)]));

const POLA = /^(\s*)(\d+)(\s*(?:set\s*)?x\s*(?:tahan\s*)?)(\d+)(.*)$/i;
/** "3 x 10 per sisi" -> { set: 3, isi: 10, label: 'Ulangan' }; null bila bentuknya lain. */
export const bacaDosis = (teks) => {
  const m = POLA.exec(teks || '');
  if (!m) return null;
  return { set: Number(m[2]), isi: Number(m[4]), label: /^\s*(detik|menit)/i.exec(m[5])?.[1].toLowerCase() === 'menit' ? 'Menit' : /^\s*detik/i.test(m[5]) ? 'Detik' : 'Ulangan' };
};
export const ubahDosis = (teks, { set, isi: n }) => String(teks).replace(POLA, (_, a, s, b, i, c) => `${a}${Math.max(1, set ?? s)}${b}${Math.max(1, n ?? i)}${c}`);
