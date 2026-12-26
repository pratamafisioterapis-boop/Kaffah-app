import { bacaBeban, bacaDosis } from './dosis.js';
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

const dosisDari = (pd, id, lib) => (pd?.exDose?.[id] || '').trim() || lib?.[id]?.d || '';
/** Naik, turun, atau hanya berubah dibanding sesi lalu; null bila sama. */
export const arahDosis = (kini, lama) => {
  if ((kini || '').trim() === (lama || '').trim()) return null;
  const a = bacaDosis(kini), b = bacaDosis(lama), beban = bacaBeban(kini).trim(), dulu = bacaBeban(lama).trim();
  // Beban baru berarti naik walaupun ulangannya dikurangi; ganti beban tidak ditebak arahnya.
  if (beban !== dulu) return dulu ? 'ubah' : 'naik';
  if (!a || !b || a.map((x) => x.jenis).join() !== b.map((x) => x.jenis).join()) return 'ubah';
  const beda = a.map((x, i) => x.nilai - b[i].nilai), naik = beda.some((n) => n > 0), turun = beda.some((n) => n < 0);
  return naik === turun ? 'ubah' : naik ? 'naik' : 'turun';
};

export const BATAS_SAMA = 3;
/** Berapa sesi terakhir berturut-turut latihan ini diberikan dengan resep yang sama. riwayat: plan_data, terbaru dulu. */
export const sesiSama = (id, dasar, riwayat, lib) => {
  let n = 0;
  for (const pd of riwayat || []) {
    if (!pd?.exercises?.[id] || dosisDari(pd, id, lib) !== dosisDari(dasar, id, lib) || !sameFreq(pd.exFreq?.[id], dasar?.exFreq?.[id])) break;
    n += 1;
  }
  return n;
};
