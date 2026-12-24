// Pemeriksaan rasa raba per dermatom. Hasilnya satu baris di Objective, dan dibaca lagi dari baris itu
// (tanpa kolom data sendiri), jadi salin SOAP, draf, dan ketikan terapis selalu sejalan.
// uji: { 'L5 kiri': 'menurun', ... }

export const HASIL = [
  { kode: 'normal', label: 'Normal', warna: '#16a34a' },
  { kode: 'menurun', label: 'Menurun', warna: '#f59e0b' },
  { kode: 'hilang', label: 'Hilang', warna: '#dc2626' },
  { kode: 'meningkat', label: 'Meningkat', warna: '#7c3aed' },
];
export const SISI = ['kanan', 'kiri'];

// [kode, titik uji raba, gerak uji otot (hanya akar saraf yang punya)], mengikuti ISNCSCI
export const AKAR = [
  ['V1', 'Dahi'], ['V2', 'Pipi'], ['V3', 'Rahang bawah'],
  ['C2', 'Belakang kepala, 1 cm di samping tonjolan tulang'], ['C3', 'Cekungan di atas tulang selangka'], ['C4', 'Puncak bahu, di atas sendi AC'],
  ['C5', 'Lipat siku sisi luar', 'Menekuk siku'], ['C6', 'Punggung jempol tangan', 'Mengangkat pergelangan tangan'], ['C7', 'Punggung jari tengah', 'Meluruskan siku'], ['C8', 'Punggung kelingking', 'Menekuk ujung jari tengah'],
  ['T1', 'Lipat siku sisi dalam', 'Merenggangkan kelingking'], ['T2', 'Puncak ketiak'], ['T3', 'Sela iga ke-3'], ['T4', 'Sela iga ke-4, setinggi puting'], ['T5', 'Sela iga ke-5'], ['T6', 'Setinggi ujung bawah tulang dada'],
  ['T7', 'Seperempat jarak dari ujung tulang dada ke pusar'], ['T8', 'Setengah jarak dari ujung tulang dada ke pusar'], ['T9', 'Tiga perempat jarak dari ujung tulang dada ke pusar'], ['T10', 'Setinggi pusar'], ['T11', 'Di antara pusar dan lipat paha'], ['T12', 'Tengah lipat paha'],
  ['L1', 'Sedikit di bawah lipat paha'], ['L2', 'Tengah paha depan sisi dalam', 'Menekuk panggul'], ['L3', 'Sisi dalam lutut, di atas sendi', 'Meluruskan lutut'], ['L4', 'Mata kaki dalam', 'Mengangkat pergelangan kaki'], ['L5', 'Punggung kaki, pangkal jari ke-3', 'Mengangkat jempol kaki'],
  ['S1', 'Tumit sisi luar', 'Jinjit'], ['S2', 'Tengah lipat belakang lutut'], ['S3', 'Tulang duduk'], ['S4-5', 'Sekitar anus'],
].map(([kode, titik, gerak]) => ({ kode, titik, gerak }));

const KODE = 'V[1-3]|C[2-8]|T1[0-2]|T[1-9]|L[1-5]|S4-5|S[1-3]', UJI = '(?:kanan|kiri) +(?:normal|menurun|hilang|meningkat)\\b';
const SATU = `(?:${KODE}) +${UJI}(?: *, *${UJI})*`, JUDUL = '(^|\\n)\\*\\*Rasa raba \\(dermatom\\):\\*\\*';
// Hanya bagian yang ditulis dari gambar; kalimat yang diketik terapis di belakangnya tidak ikut diganti.
const BARIS = new RegExp(`${JUDUL}( *(?:${SATU}(?: *; *${SATU})*)?\\.?)`, 'i');
const SEBARIS = new RegExp(`${JUDUL}[^\\n]*`, 'i');

/** "L5 kanan normal, kiri menurun; S1 kiri hilang" */
export const kalimatUji = (uji) => AKAR.map(({ kode }) => {
  const isi = SISI.filter((s) => uji[`${kode} ${s}`]).map((s) => `${s} ${uji[`${kode} ${s}`]}`);
  return isi.length > 0 && `${kode} ${isi.join(', ')}`;
}).filter(Boolean).join('; ');

/** Baca hasil uji dari Objective. Potongan yang tidak dikenali dilewati. */
export const bacaDermatom = (objective) => {
  const m = BARIS.exec(objective || ''), uji = {};
  if (!m) return uji;
  m[2].split(';').forEach((p) => {
    const kode = new RegExp(`^\\s*(${KODE})\\b`, 'i').exec(p)?.[1].toUpperCase();
    if (kode) for (const [, s, h] of p.matchAll(/\b(kanan|kiri)\s+(normal|menurun|hilang|meningkat)\b/gi)) uji[`${kode} ${s.toLowerCase()}`] = h.toLowerCase();
  });
  return uji;
};

/** Pasang, ganti, atau hapus baris rasa raba di Objective. Teks lain tidak disentuh. */
export const tulisDermatom = (objective, uji) => {
  const teks = String(objective || '').replace(/\s+$/, ''), isi = kalimatUji(uji), baris = isi && `**Rasa raba (dermatom):** ${isi}.`;
  if (!baris) return teks.replace(BARIS, (m, awal, _isi, i) => (/^\S| \S/.test(teks.slice(i + m.length, i + m.length + 2)) ? awal : '')).replace(/\n{3,}/g, '\n\n').trim();
  return BARIS.test(teks) ? teks.replace(BARIS, (_, awal) => `${awal}${baris}`) : [teks, baris].filter(Boolean).join('\n');
};

/** Pisahkan baris rasa raba dari Objective: { baris, sisa }. Untuk fitur yang mengganti atau menambah teks Objective. */
export const pisahDermatom = (objective) => {
  const teks = String(objective || ''), baris = (SEBARIS.exec(teks)?.[0] || '').trim();
  return { baris, sisa: baris ? teks.replace(SEBARIS, '').replace(/\n{3,}/g, '\n\n').trim() : teks };
};
