// Diagnosa "Joint stiffness" tidak menyebut sendinya, jadi terapis memilih sendi dan sisinya di SOAP.
// Tersimpan di medical_records.diagnosis_region: { 'joint stiffness': [{ sendi, sisi }] }.
// Latihan dan saran per sendi: baris 'joint stiffness <id>' di diagnosis_exercise_plans dan diagnosis_education.

export const KUNCI_KAKU = 'joint stiffness';

// nama: untuk pasien; klinis: istilah di SOAP bila berbeda; gerak: baris ukur ROM; tengah: sendi tanpa sisi.
export const SENDI = [
  { id: 'leher', nama: 'leher', tengah: true, gerak: ['Fleksi servikal', 'Ekstensi servikal', 'Lateral fleksi servikal kanan', 'Lateral fleksi servikal kiri', 'Rotasi servikal kanan', 'Rotasi servikal kiri'] },
  { id: 'bahu', nama: 'bahu', gerak: ['Fleksi bahu', 'Abduksi bahu', 'Eksorotasi bahu', 'Endorotasi bahu'] },
  { id: 'siku', nama: 'siku', gerak: ['Fleksi siku', 'Ekstensi siku', 'Pronasi siku', 'Supinasi siku'] },
  { id: 'pergelangan-tangan', nama: 'pergelangan tangan', gerak: ['Fleksi pergelangan tangan', 'Ekstensi pergelangan tangan'] },
  { id: 'jari-tangan', nama: 'jari tangan', gerak: ['Fleksi jari tangan', 'Ekstensi jari tangan'] },
  { id: 'punggung-atas', nama: 'punggung atas', tengah: true, gerak: ['Ekstensi torakal', 'Rotasi torakal kanan', 'Rotasi torakal kiri'] },
  { id: 'pinggang', nama: 'pinggang', tengah: true, gerak: ['Fleksi lumbal', 'Ekstensi lumbal', 'Lateral fleksi lumbal kanan', 'Lateral fleksi lumbal kiri'] },
  { id: 'panggul', nama: 'panggul', klinis: 'hip', gerak: ['Fleksi hip', 'Ekstensi hip', 'Abduksi hip', 'Endorotasi hip'] },
  { id: 'lutut', nama: 'lutut', gerak: ['Fleksi lutut', 'Ekstensi lutut'] },
  { id: 'pergelangan-kaki', nama: 'pergelangan kaki', gerak: ['Dorsofleksi pergelangan kaki', 'Plantarfleksi pergelangan kaki'] },
  { id: 'jari-kaki', nama: 'jari kaki', gerak: ['Fleksi jari kaki', 'Ekstensi jari kaki'] },
];

export const SISI = [['kanan', 'Kanan'], ['kiri', 'Kiri'], ['keduanya', 'Keduanya']];

const kunci = (label) => String(label || '').trim().toLowerCase();
const infoSendi = (id) => SENDI.find((s) => s.id === id);

export const isKaku = (label) => kunci(label) === KUNCI_KAKU;

/** Sendi yang dipilih, dari isi kolom diagnosis_region. */
export const sendiDari = (region) => {
  const list = region?.[KUNCI_KAKU];
  return Array.isArray(list) ? list.filter((x) => infoSendi(x?.sendi)) : [];
};

export const sendiLengkap = (pilihan) => pilihan.length > 0 && pilihan.every((x) => infoSendi(x.sendi).tengah || x.sisi);

const sisiTeks = (sisi) => (sisi === 'keduanya' ? ' kanan dan kiri' : sisi ? ` ${sisi}` : '');
const frasa = (x, klinis) => {
  const s = infoSendi(x.sendi);
  return `${(klinis && s.klinis) || s.nama}${sisiTeks(x.sisi)}`;
};

/** "Joint stiffness" -> "Joint stiffness (bahu kanan)". Diagnosa lain tidak berubah. */
export const labelDenganSendi = (label, pilihan, { klinis = false } = {}) => (
  isKaku(label) && pilihan.length ? `${label} (${pilihan.map((x) => frasa(x, klinis)).join(', ')})` : label
);

/** Diagnosa untuk mencari latihan dan saran: "Joint stiffness" diganti baris per sendinya. */
export const labelPencarian = (labels, pilihan) => labels.flatMap((l) => (
  isKaku(l) && pilihan.length ? pilihan.map((x) => `${KUNCI_KAKU} ${x.sendi}`) : [l]
));

const gabung = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} dan ${list[list.length - 1]}`);

/** Titik-titik nama sendi di template Subjective/Objective "Joint stiffness" diisi sendi yang dipilih. */
export const templateDenganSendi = (template, pilihan) => {
  if (!template || !pilihan.length) return template;
  const sebut = gabung(pilihan.map((x) => `sendi ${frasa(x, true)}`));
  const ukur = (jenis, akhir) => pilihan.flatMap((x) => {
    const sisi = x.sisi === 'keduanya' ? [' kanan', ' kiri'] : [sisiTeks(x.sisi)];
    return sisi.flatMap((sd) => infoSendi(x.sendi).gerak.map((g) => {
      const [, gerakan, bagian] = g.match(/^(Lateral fleksi|\S+) (.+)$/);
      return `${gerakan} ${jenis} ${bagian}${sd}${akhir}`;
    }));
  }).join('\n');
  return template
    .replace(/^Gerak (aktif|pasif) sendi \(\.{3,}\)(.*)$/gim, (_, jenis, akhir) => ukur(jenis.toLowerCase(), akhir))
    .replace(/sendi \(\.{3,}\)(?: sisi)?(?: \(kanan\/kiri\))?/gi, sebut);
};

/** Sendi yang masih disebut di teks SOAP tetapi tidak ada di pilihan (mis. pilihan diganti setelah template diisi). */
export const sendiBeda = (teks, pilihan) => {
  const nama = SENDI.map((s) => s.klinis || s.nama).sort((a, b) => b.length - a.length).join('|');
  const re = new RegExp(`\\b(?:sendi|aktif|pasif) ((?:${nama})(?: kanan dan kiri| kanan| kiri)?)\\b`, 'gi');
  // "sendi lutut" tanpa sisi, atau satu sisi saat keduanya dipilih, bukan perbedaan.
  const cocok = new Set(pilihan.flatMap((x) => [{ sendi: x.sendi }, x, ...(x.sisi === 'keduanya' ? [{ ...x, sisi: 'kanan' }, { ...x, sisi: 'kiri' }] : [])]).map((x) => frasa(x, true)));
  return [...new Set([...String(teks || '').matchAll(re)].map((m) => m[1].toLowerCase()))].filter((f) => !cocok.has(f));
};
