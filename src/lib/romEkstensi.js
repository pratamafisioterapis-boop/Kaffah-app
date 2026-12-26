// ROM ekstensi (kode rom_ext): satu angka bertanda. Positif = masih kurang lurus, 0 = lurus, minus = hiperekstensi.
// Terapis memilih arahnya lewat tombol (IsianEkstensi.jsx), dan di mana pun ditampilkan angkanya ditulis dengan kata.
// Isian layar berupa teks: '' kosong, '0' lurus, '+5' kurang lurus, '-5' hiperekstensi; '+' atau '-' = derajatnya belum diisi.
// Uji: node scripts/test-rom-ekstensi.mjs
export const adalahEkstensi = (def) => (def?.code ?? def) === 'rom_ext';

export const ARAH_EKSTENSI = [{ key: 'kurang', label: 'Kurang lurus', tanda: '+' }, { key: 'lurus', label: 'Lurus' }, { key: 'hiper', label: 'Hiperekstensi', tanda: '-' }];
const MAKS = { kurang: 200, hiper: 40 };

const angka = (v) => (v === '' || v == null ? NaN : Number(String(v).replace(',', '.')));
const bulat = (n) => Math.round(n * 100) / 100;
const tulis = (n) => String(bulat(Math.abs(n))).replace('.', ',');

/** Isian (teks atau angka tersimpan) menjadi { arah, derajat }. arah null = belum dipilih. */
export const bacaIsian = (v) => {
  const t = String(v ?? '').trim();
  if (!t) return { arah: null, derajat: '' };
  if (/^[+-]/.test(t)) return { arah: t[0] === '-' ? 'hiper' : 'kurang', derajat: t.slice(1) };
  return angka(t) === 0 ? { arah: 'lurus', derajat: '' } : { arah: 'kurang', derajat: t };
};
export const susunIsian = (arah, derajat = '') => (!arah ? '' : arah === 'lurus' ? '0' : `${ARAH_EKSTENSI.find((a) => a.key === arah).tanda}${String(derajat).replace(',', '.').replace(/[^\d.]/g, '')}`);

/** Pesan bila isiannya belum lengkap atau di luar batas, atau ''. */
export const salahEkstensi = (v) => {
  const { arah, derajat } = bacaIsian(v);
  if (!arah || arah === 'lurus') return '';
  const n = angka(derajat);
  if (!Number.isFinite(n)) return 'Isi derajatnya';
  return n > MAKS[arah] ? `${arah === 'hiper' ? 'Hiperekstensi' : 'Kurang lurus'} paling besar ${MAKS[arah]} derajat` : '';
};

/** 5 -> "kurang lurus 5 derajat", 0 -> "lurus", -5 -> "hiperekstensi 5 derajat". */
export const kataEkstensi = (n, satuan = ' derajat') => {
  if (n == null || !Number.isFinite(Number(n))) return '-';
  const x = Number(n);
  return x === 0 ? 'lurus' : `${x > 0 ? 'kurang lurus' : 'hiperekstensi'} ${tulis(x)}${satuan}`;
};

export const selisihEkstensi = (o, c) => bulat(Math.abs(o - c));

/**
 * Perubahan dari nilai lalu: { diff, better } atau null. Membaik = makin dekat ke sisi sehat.
 * Tanpa sisi sehat, hiperekstensi tidak dinilai; hanya kurang lurus yang berkurang atau bertambah.
 */
export const ubahEkstensi = (kini, lalu, sehat) => {
  const k = angka(kini), l = angka(lalu), s = angka(sehat);
  if (!Number.isFinite(k) || !Number.isFinite(l)) return null;
  const diff = bulat(k - l);
  if (!diff) return { diff: 0, better: null };
  if (!Number.isFinite(s)) return { diff, better: k < 0 || l < 0 ? null : diff < 0 };
  const jarak = bulat(Math.abs(k - s) - Math.abs(l - s));
  return { diff, better: jarak ? jarak < 0 : null };
};
/** "Ekstensi bertambah 5 derajat": angka yang mengecil berarti sendinya makin lurus. */
export const kataUbah = (diff, satuan = ' derajat') => (diff ? `Ekstensi ${diff < 0 ? 'bertambah' : 'berkurang'} ${tulis(diff)}${satuan}` : 'Tetap');
