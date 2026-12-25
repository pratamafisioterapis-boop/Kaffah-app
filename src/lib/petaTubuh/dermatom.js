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

// Gangguan motorik yang mungkin muncul bila akar saraf itu terganggu: [gerak yang bisa melemah, refleks yang bisa menurun].
// Hanya pengingat di layar untuk diuji; tidak pernah ditulis ke SOAP. V1 dan V2 murni sensorik.
const MOTORIK = {
  V3: ['Mengunyah dan mengatupkan rahang'],
  C2: ['Menundukkan kepala'], C3: ['Memiringkan kepala, napas dalam (diafragma)'], C4: ['Mengangkat bahu, napas dalam (diafragma)'],
  C5: ['Mengangkat lengan ke samping, menekuk siku', 'biceps'], C6: ['Mengangkat pergelangan tangan, menekuk siku', 'brachioradialis'],
  C7: ['Meluruskan siku, menekuk pergelangan tangan, meluruskan jari', 'triceps'], C8: ['Menekuk jari, menggenggam'], T1: ['Merenggangkan jari, gerak halus tangan'],
  ...Object.fromEntries(['T2', 'T3', 'T4', 'T5', 'T6'].map((k) => [k, ['Otot sela iga: napas dalam dan batuk']])),
  ...Object.fromEntries(['T7', 'T8', 'T9', 'T10', 'T11', 'T12'].map((k) => [k, ['Otot perut: bangun dari tidur, menahan batang tubuh']])),
  L1: ['Menekuk panggul'], L2: ['Menekuk panggul, merapatkan paha'], L3: ['Meluruskan lutut, naik tangga', 'patella'],
  L4: ['Mengangkat pergelangan kaki, meluruskan lutut', 'patella'], L5: ['Mengangkat jempol kaki, berjalan dengan tumit, menahan panggul saat berdiri satu kaki'],
  S1: ['Jinjit, memutar telapak kaki ke luar, meluruskan panggul', 'Achilles'], S2: ['Menekuk lutut, menekuk jari kaki'],
  S3: ['Otot dasar panggul: menahan BAK dan BAB'], 'S4-5': ['Otot dasar panggul: menahan BAK dan BAB'],
};
/** { lemah, refleks, rujuk } atau null bila akar itu tidak punya otot. rujuk: area pelana, bisa tanda cauda equina. */
export const motorikDari = (kode) => (MOTORIK[kode] ? { lemah: MOTORIK[kode][0], refleks: MOTORIK[kode][1] || '', rujuk: /^S[34]/.test(kode) } : null);

const terganggu = (h) => !!h && h !== 'normal';
/** Akar yang rasa rabanya terganggu dan punya otot: [{ kode, sisi: ['kanan'], lemah, refleks, rujuk }]. */
export const motorikUji = (uji) => AKAR.map(({ kode }) => ({ kode, sisi: SISI.filter((s) => terganggu(uji[`${kode} ${s}`])), ...motorikDari(kode) }))
  .filter((m) => m.sisi.length > 0 && m.lemah);

/**
 * Rasa raba yang masih terganggu di pemeriksaan terakhirnya selama diagnosa ini: [{ nama: 'L5 kanan', kode, sisi, hasil, tanggal, usang }].
 * records: SOAP satu rangkaian, terbaru dulu. usang = tidak diperiksa lagi di sesi terakhir.
 */
export const rabaLalu = (records) => {
  const akhir = {};
  (records || []).forEach((r, i) => Object.entries(bacaDermatom(r.objective)).forEach(([nama, hasil]) => { if (!akhir[nama]) akhir[nama] = { hasil, tanggal: r.created_at, usang: i > 0 }; }));
  return AKAR.flatMap(({ kode }) => SISI.map((sisi) => ({ nama: `${kode} ${sisi}`, kode, sisi, ...akhir[`${kode} ${sisi}`] }))).filter((x) => terganggu(x.hasil));
};

/** Perubahan rasa raba dari sesi lalu: { arah, teks } atau null bila tidak bisa dibandingkan (menjadi atau dari meningkat). */
export const nilaiRaba = (kini, lalu) => {
  if (!kini || !lalu) return null;
  if (kini === lalu) return { arah: 'tetap', teks: 'Tetap' };
  if (kini === 'normal') return { arah: 'baik', teks: 'Membaik' };
  if (lalu === 'normal') return { arah: 'buruk', teks: 'Memburuk' };
  const urut = ['menurun', 'hilang'], a = urut.indexOf(kini), b = urut.indexOf(lalu);
  return a < 0 || b < 0 ? { arah: 'netral', teks: 'Berubah' } : a < b ? { arah: 'baik', teks: 'Membaik' } : { arah: 'buruk', teks: 'Memburuk' };
};
