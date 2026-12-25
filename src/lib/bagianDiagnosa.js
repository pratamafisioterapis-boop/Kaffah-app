// Diagnosa umum yang tidak menyebut bagian tubuhnya: terapis memilih sendi, area otot, tulang, atau tempat luka dan sisinya di SOAP.
// Tersimpan di medical_records.diagnosis_region: { '<kunci diagnosa>': [{ bagian, sisi }], istilah: { '<kunci diagnosa>': teks } }.
// Latihan dan saran per bagian: baris '<kunci diagnosa> <id bagian>' di diagnosis_exercise_plans dan diagnosis_education.

// nama: untuk pasien; klinis: istilah di SOAP bila berbeda; gerak: baris ukur ROM; tengah: tanpa sisi; umum: memakai baris diagnosanya sendiri.
const SENDI = [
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

// gerakTengah: gerakan tulang belakang, tidak diulang per sisi.
const OTOT = [
  { id: 'leher-pundak', nama: 'leher/pundak', gerakTengah: ['Fleksi servikal', 'Lateral fleksi servikal kanan', 'Lateral fleksi servikal kiri', 'Rotasi servikal kanan', 'Rotasi servikal kiri'] },
  { id: 'bahu', nama: 'bahu', gerak: ['Fleksi bahu', 'Abduksi bahu', 'Eksorotasi bahu', 'Endorotasi bahu'] },
  { id: 'lengan-atas', nama: 'lengan atas', gerak: ['Fleksi siku', 'Ekstensi siku'] },
  { id: 'lengan-bawah', nama: 'lengan bawah', gerak: ['Fleksi pergelangan tangan', 'Ekstensi pergelangan tangan'] },
  { id: 'dada', nama: 'dada', gerak: ['Abduksi bahu', 'Eksorotasi bahu'] },
  { id: 'punggung-atas', nama: 'punggung atas', gerakTengah: ['Ekstensi torakal', 'Rotasi torakal kanan', 'Rotasi torakal kiri'] },
  { id: 'punggung-bawah', nama: 'punggung bawah', gerakTengah: ['Fleksi lumbal', 'Ekstensi lumbal', 'Lateral fleksi lumbal kanan', 'Lateral fleksi lumbal kiri'] },
  { id: 'bokong', nama: 'bokong', gerak: ['Fleksi hip', 'Endorotasi hip'] },
  { id: 'paha-depan', nama: 'paha depan', gerak: ['Fleksi lutut', 'Ekstensi hip'] },
  { id: 'paha-belakang', nama: 'paha belakang', gerak: ['Ekstensi lutut', 'Fleksi hip'] },
  { id: 'paha-dalam', nama: 'paha dalam', gerak: ['Abduksi hip'] },
  { id: 'betis', nama: 'betis', gerak: ['Dorsofleksi pergelangan kaki'] },
  { id: 'telapak-kaki', nama: 'telapak kaki', gerak: ['Dorsofleksi pergelangan kaki', 'Ekstensi jari kaki'] },
];
// Memar juga mengenai sendi dan tulang di bawah kulit, paling sering lutut.
const sendi = (id, otot) => ({ ...SENDI.find((s) => s.id === id), otot });
const MEMAR = [
  sendi('siku', ['lengan atas']),
  sendi('pergelangan-tangan', ['lengan bawah', 'genggam']),
  sendi('lutut', ['paha depan']),
  { id: 'tulang-kering', nama: 'tulang kering', gerak: ['Dorsofleksi pergelangan kaki', 'Plantarfleksi pergelangan kaki'], otot: ['betis'] },
  sendi('pergelangan-kaki', ['betis']),
];
// lain: tempatnya diketik terapis di template; nama diagnosanya tetap umum.
const LAINNYA = { id: 'lainnya', nama: 'lainnya', tengah: true, umum: true, lain: true };
// otot: kelompok otot yang diukur kekuatannya. Tombolnya memakai istilah klinis, PDF pasien memakai `nama`.
const BAHU = ['Fleksi bahu', 'Abduksi bahu', 'Eksorotasi bahu'];
const TANGAN = ['Fleksi pergelangan tangan', 'Ekstensi pergelangan tangan'];
const LENGAN = ['Fleksi siku', 'Ekstensi siku', 'Pronasi siku', 'Supinasi siku', ...TANGAN];
const PANGGUL = ['Fleksi hip', 'Ekstensi hip', 'Abduksi hip'];
const LUTUT = ['Fleksi lutut', 'Ekstensi lutut'];
const ANKLE = ['Dorsofleksi pergelangan kaki', 'Plantarfleksi pergelangan kaki'];
const TULANG = [
  { id: 'klavikula', nama: 'tulang selangka', klinis: 'klavikula', gerak: BAHU, otot: ['bahu'] },
  { id: 'skapula', nama: 'tulang belikat', klinis: 'skapula', gerak: BAHU, otot: ['bahu'] },
  { id: 'humerus', nama: 'tulang lengan atas', klinis: 'humerus', gerak: [...BAHU, 'Fleksi siku', 'Ekstensi siku'], otot: ['bahu', 'lengan atas'] },
  { id: 'radius', nama: 'tulang pengumpil', klinis: 'radius', gerak: LENGAN, otot: ['lengan bawah', 'genggam'] },
  { id: 'ulna', nama: 'tulang hasta', klinis: 'ulna', gerak: LENGAN, otot: ['lengan bawah', 'genggam'] },
  { id: 'radius-distal', nama: 'pergelangan tangan', klinis: 'radius distal', gerak: ['Pronasi siku', 'Supinasi siku', ...TANGAN], otot: ['lengan bawah', 'genggam'] },
  { id: 'karpal', nama: 'tulang pergelangan tangan', klinis: 'karpal', gerak: TANGAN, otot: ['lengan bawah', 'genggam'] },
  { id: 'jari-tangan', nama: 'tulang tangan', klinis: 'metakarpal/jari tangan', gerak: ['Fleksi jari tangan', 'Ekstensi jari tangan', ...TANGAN], otot: ['genggam'] },
  { id: 'iga', nama: 'tulang rusuk', klinis: 'iga', gerakTengah: ['Rotasi torakal kanan', 'Rotasi torakal kiri'] },
  { id: 'vertebra-torakal', nama: 'tulang punggung', klinis: 'vertebra torakal', tengah: true, gerak: ['Ekstensi torakal'] },
  { id: 'vertebra-lumbal', nama: 'tulang pinggang', klinis: 'vertebra lumbal', tengah: true, gerak: ['Ekstensi lumbal'], otot: ['tungkai'] },
  { id: 'pelvis', nama: 'tulang panggul', klinis: 'pelvis', gerak: PANGGUL, otot: ['panggul', 'paha depan'] },
  { id: 'kolum-femur', nama: 'leher tulang paha', klinis: 'kolum femur', gerak: PANGGUL, otot: ['panggul', 'paha depan'] },
  { id: 'femur', nama: 'tulang paha', klinis: 'femur', gerak: [...PANGGUL, ...LUTUT], otot: ['panggul', 'paha depan'] },
  { id: 'patella', nama: 'tempurung lutut', klinis: 'patella', gerak: LUTUT, otot: ['paha depan'] },
  { id: 'tibia-fibula', nama: 'tulang tungkai bawah', klinis: 'tibia/fibula', gerak: [...LUTUT, ...ANKLE], otot: ['paha depan', 'betis'] },
  { id: 'pergelangan-kaki', nama: 'pergelangan kaki', gerak: ANKLE, otot: ['betis'] },
  { id: 'kalkaneus', nama: 'tulang tumit', klinis: 'kalkaneus', gerak: ANKLE, otot: ['betis'] },
  { id: 'metatarsal', nama: 'tulang telapak kaki', klinis: 'metatarsal/jari kaki', gerak: [...ANKLE, 'Fleksi jari kaki', 'Ekstensi jari kaki'], otot: ['betis'] },
  LAINNYA,
];
// Avulsi: tulang terlepas di tempat otot atau ligamen menempel, jadi daftarnya bukan nama tulang utuh.
const AVULSI = [
  { id: 'tuberkulum-humerus', nama: 'tonjolan tulang bahu', klinis: 'tuberkulum humerus', gerak: BAHU, otot: ['bahu'] },
  { id: 'epikondilus-medial', nama: 'tonjolan tulang siku bagian dalam', klinis: 'epikondilus medial humerus', gerak: LENGAN, otot: ['lengan bawah', 'genggam'] },
  { id: 'olekranon', nama: 'ujung tulang siku', klinis: 'olekranon', gerak: ['Fleksi siku', 'Ekstensi siku'], otot: ['lengan atas'] },
  { id: 'jari-tangan', nama: 'tulang jari tangan', klinis: 'jari tangan', gerak: ['Fleksi jari tangan', 'Ekstensi jari tangan'], otot: ['genggam'] },
  { id: 'sias', nama: 'tulang panggul depan atas', klinis: 'SIAS', gerak: PANGGUL, otot: ['panggul', 'paha depan'] },
  { id: 'siai', nama: 'tulang panggul depan bawah', klinis: 'SIAI', gerak: PANGGUL, otot: ['panggul', 'paha depan'] },
  { id: 'iskium', nama: 'tulang duduk', klinis: 'tuberositas iskium', gerak: [...PANGGUL, 'Ekstensi lutut'], otot: ['panggul', 'paha belakang'] },
  { id: 'trokanter-minor', nama: 'tonjolan dalam tulang paha', klinis: 'trokanter minor femur', gerak: PANGGUL, otot: ['panggul'] },
  { id: 'trokanter-mayor', nama: 'tonjolan luar tulang paha', klinis: 'trokanter mayor femur', gerak: PANGGUL, otot: ['panggul'] },
  { id: 'patella', nama: 'tempurung lutut', klinis: 'patella', gerak: LUTUT, otot: ['paha depan'] },
  { id: 'eminensia-tibia', nama: 'tulang di dalam lutut', klinis: 'eminensia tibia', gerak: LUTUT, otot: ['paha depan', 'paha belakang'] },
  { id: 'tuberositas-tibia', nama: 'tonjolan tulang kering', klinis: 'tuberositas tibia', gerak: LUTUT, otot: ['paha depan'] },
  { id: 'maleolus', nama: 'mata kaki', klinis: 'maleolus', gerak: ANKLE, otot: ['betis'] },
  { id: 'kalkaneus', nama: 'tulang tumit', klinis: 'kalkaneus', gerak: ANKLE, otot: ['betis'] },
  { id: 'metatarsal', nama: 'tulang telapak kaki', klinis: 'basis metatarsal', gerak: ANKLE, otot: ['betis'] },
  LAINNYA,
];
// Tempat luka yang dibersihkan (debridement).
const LUKA = [
  sendi('bahu', ['bahu']),
  { id: 'lengan-atas', nama: 'lengan atas', gerak: ['Fleksi bahu', 'Fleksi siku', 'Ekstensi siku'], otot: ['lengan atas'] },
  sendi('siku', ['lengan atas']),
  { id: 'lengan-bawah', nama: 'lengan bawah', gerak: LENGAN, otot: ['lengan bawah', 'genggam'] },
  { id: 'tangan', nama: 'tangan', gerak: [...TANGAN, 'Fleksi jari tangan', 'Ekstensi jari tangan'], otot: ['genggam'] },
  { id: 'punggung-bawah', nama: 'punggung bawah', tengah: true, gerak: ['Fleksi lumbal', 'Ekstensi lumbal'], otot: ['tungkai'] },
  { id: 'tulang-ekor', nama: 'tulang ekor', tengah: true, otot: ['tungkai'] },
  { id: 'bokong', nama: 'bokong', gerak: PANGGUL, otot: ['panggul'] },
  sendi('panggul', ['panggul', 'paha depan']),
  { id: 'paha', nama: 'paha', gerak: ['Fleksi hip', 'Ekstensi hip', ...LUTUT], otot: ['paha depan', 'paha belakang'] },
  sendi('lutut', ['paha depan']),
  { id: 'tungkai-bawah', nama: 'tungkai bawah', gerak: [...LUTUT, ...ANKLE], otot: ['betis'] },
  sendi('pergelangan-kaki', ['betis']),
  { id: 'tumit', nama: 'tumit', gerak: ANKLE, otot: ['betis'] },
  { id: 'kaki-depan', nama: 'telapak/jari kaki', gerak: [...ANKLE, 'Fleksi jari kaki', 'Ekstensi jari kaki'], otot: ['betis'] },
  LAINNYA,
];
const SELURUH = { id: 'seluruh-tubuh', nama: 'seluruh tubuh', tengah: true, umum: true };

const DIAGNOSA = {
  'joint stiffness': { judul: 'Sendi yang kaku', jenis: 'sendi', daftar: SENDI },
  'myofascial pain syndrome': { judul: 'Area otot yang nyeri', jenis: 'otot', daftar: OTOT },
  myalgia: { judul: 'Area otot yang nyeri', jenis: 'otot', daftar: [...OTOT, SELURUH] },
  doms: { judul: 'Area otot yang nyeri', jenis: 'otot', daftar: [...OTOT, SELURUH] },
  strain: { judul: 'Area otot yang cedera', jenis: 'otot', daftar: [...OTOT, LAINNYA] },
  contusion: { judul: 'Area yang memar', jenis: 'otot', daftar: [...OTOT, ...MEMAR, LAINNYA] },
  fracture: { judul: 'Tulang yang patah', jenis: 'tulang', daftar: TULANG },
  // sisiOperasi: sisinya dari Data operasi, tidak ditanyakan dua kali.
  'post op fracture': { judul: 'Tulang yang patah', jenis: 'tulang', daftar: TULANG, sisiOperasi: true },
  'avulsion fracture': { judul: 'Tulang yang terlepas', jenis: 'tulang', daftar: AVULSI },
  'post op debridement': { judul: 'Area yang dibersihkan', jenis: 'luka', daftar: LUKA, sisiOperasi: true },
};

export const TANPA_PENGGANTI = '-';
/** Diagnosa yang digantikan diagnosa lain: tetap terbaca di catatan lama, tidak ditawarkan lagi. */
export const DIAGNOSA_DIGANTI = {
  'post op fracture ulna': 'post op fracture', 'post op fracture femur': 'post op fracture', 'post op fracture humerus': 'post op fracture',
  'fracture radius collest': 'fracture', 'fracture wrist': 'fracture', 'fraktur ulna': 'fracture', 'fracture of neck of femur': 'fracture',
  'fracture patella': 'fracture', 'fracture metatarsal': 'fracture', 'lumbar fracture': 'fracture',
  // Dobel, disetujui pemilik: ICD dan latihannya sama, atau tercakup pilihan sendi.
  'patellar tendinitis': "jumper's knee", bunion: 'hallux valgus', 'tendinitis fibula longus': 'peroneal tendinitis', 'adductor strain': 'groin strain',
  'stiffness ankle': 'joint stiffness', 'stiffness elbow': 'joint stiffness', 'stiffness lumbal': 'joint stiffness',
  // Namanya mencampur dua diagnosa: disembunyikan tanpa pengganti.
  'sprain ligament genu dextra pfps': TANPA_PENGGANTI,
};

export const SISI = [['kanan', 'Kanan'], ['kiri', 'Kiri'], ['keduanya', 'Keduanya']];

export const kunciDiagnosa = (label) => String(label || '').trim().toLowerCase();
/** { judul, jenis, daftar } bila diagnosanya perlu pilihan bagian tubuh, selain itu undefined. */
export const infoBagian = (label) => DIAGNOSA[kunciDiagnosa(label)];
export const namaTombol = (jenis, s) => (jenis === 'tulang' && s.klinis) || s.nama;

const info = (kunci, id) => DIAGNOSA[kunci]?.daftar.find((s) => s.id === id);

/** Bagian yang dipilih untuk satu diagnosa. Baris lama menyimpan id-nya sebagai `sendi`. */
export const bagianDari = (region, label) => {
  const kunci = kunciDiagnosa(label);
  const list = DIAGNOSA[kunci] && region?.[kunci];
  return Array.isArray(list) ? list.map((x) => ({ bagian: x?.bagian || x?.sendi, sisi: x?.sisi || null })).filter((x) => info(kunci, x.bagian)) : [];
};

const SISI_OPERASI = { right: 'kanan', left: 'kiri', bilateral: 'keduanya' };
/** Sisi diagnosa pasca operasi mengikuti Data operasi (postop_episodes.laterality). */
export const denganSisiOperasi = (region, laterality) => {
  if (!region || !laterality) return region;
  return Object.fromEntries(Object.entries(region).map(([kunci, list]) => [kunci, DIAGNOSA[kunci]?.sisiOperasi && Array.isArray(list)
    ? list.map((x) => ({ ...x, sisi: info(kunci, x.bagian)?.tengah ? null : SISI_OPERASI[laterality] || null })) : list]));
};

/** null bila lengkap, 'bagian' atau 'sisi' bila masih ada yang kosong. */
export const bagianKurang = (region, label) => {
  if (!infoBagian(label)) return null;
  const pilihan = bagianDari(region, label);
  if (!pilihan.length) return 'bagian';
  if (infoBagian(label).sisiOperasi) return null;
  return pilihan.every((x) => info(kunciDiagnosa(label), x.bagian).tengah || x.sisi) ? null : 'sisi';
};

const sisiTeks = (sisi) => (sisi === 'keduanya' ? ' kanan dan kiri' : sisi ? ` ${sisi}` : '');
const frasa = (s, sisi, klinis) => `${(klinis && s.klinis) || s.nama}${sisiTeks(sisi)}`;

/**
 * Istilah yang lebih spesifik dari nama diagnosanya, mis. "supraspinatus tear" untuk Rotator cuff syndrome.
 * Tersimpan di diagnosis_region.istilah: { '<kunci diagnosa>': '<istilah>' }; sumbernya `rinci` di namaLainDiagnosa.js.
 */
export const istilahDari = (region, label) => {
  const v = region?.istilah?.[kunciDiagnosa(label)];
  return typeof v === 'string' ? v.trim() : '';
};
/** Isi atau hapus (istilah kosong) istilah satu diagnosa tanpa mengubah pilihan bagian tubuhnya. */
export const pasangIstilah = (region, label, istilah) => {
  const semua = { ...region?.istilah };
  if (istilah) semua[kunciDiagnosa(label)] = istilah;
  else delete semua[kunciDiagnosa(label)];
  const hasil = { ...region, istilah: semua };
  if (!Object.keys(semua).length) delete hasil.istilah;
  return hasil;
};
/** Yang disimpan ke medical_records.diagnosis_region: hanya milik diagnosa yang masih dipilih, null bila kosong. */
export const regionDisimpan = (region, labels) => {
  const milik = (ambil) => Object.fromEntries(labels.map((l) => [kunciDiagnosa(l), ambil(region, l)]).filter(([, v]) => v.length));
  const hasil = milik(bagianDari), istilah = milik(istilahDari);
  if (Object.keys(istilah).length) hasil.istilah = istilah;
  return Object.keys(hasil).length ? hasil : null;
};

/** "Myalgia" -> "Myalgia (betis kanan)", "Rotator cuff syndrome" -> "Rotator cuff syndrome (supraspinatus tear)". */
export const labelDenganBagian = (label, region, { klinis = false, sisi = true } = {}) => {
  const pilihan = bagianDari(region, label).filter((x) => !info(kunciDiagnosa(label), x.bagian).lain);
  const isi = [istilahDari(region, label), ...pilihan.map((x) => frasa(info(kunciDiagnosa(label), x.bagian), sisi && x.sisi, klinis))].filter(Boolean);
  return isi.length ? `${String(label).trim()} (${isi.join(', ')})` : label;
};

/** Diagnosa untuk mencari latihan dan saran: diagnosa umum diganti baris per bagiannya. */
export const labelPencarian = (labels, region) => [...new Set(labels.flatMap((l) => {
  const pilihan = bagianDari(region, l);
  const kunci = kunciDiagnosa(l);
  return pilihan.length ? pilihan.map((x) => (info(kunci, x.bagian).umum ? l : `${kunci} ${x.bagian}`)) : [l];
}))];

const gabung = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} dan ${list[list.length - 1]}`);

/** Titik-titik nama sendi atau otot di template Subjective/Objective diisi bagian yang dipilih. */
export const templateDenganBagian = (template, region, label) => {
  const pilihan = bagianDari(region, label).map((x) => ({ ...x, info: info(kunciDiagnosa(label), x.bagian) }));
  if (!template || !pilihan.some((x) => !x.info.lain)) return template;
  const tulang = infoBagian(label).jenis === 'tulang';
  const lain = pilihan.some((x) => x.info.lain);
  const daftarBagian = () => gabung(pilihan.map((x) => (x.info.lain ? '(.....)' : frasa(x.info, x.sisi, true))));
  const sebut = (kata) => gabung(pilihan.map((x) => `${kata} ${x.info.lain ? '(.....)' : frasa(x.info, x.sisi, true)}`));
  const gerakan = [...new Set(pilihan.flatMap((x) => {
    const sisi = x.info.tengah ? [''] : x.sisi === 'keduanya' ? [' kanan', ' kiri'] : [sisiTeks(x.sisi)];
    return [...(x.info.gerakTengah || []), ...sisi.flatMap((sd) => (x.info.gerak || []).map((g) => `${g}${sd}`))];
  }))];
  const ukur = (jenis, akhir) => gerakan.map((g) => {
    const [, gerak, bagian] = g.match(/^(Lateral fleksi|\S+) (.+)$/);
    return `${gerak}${jenis ? ` ${jenis.toLowerCase()}` : ''} ${bagian}${akhir}`;
  }).join('\n');
  return template
    .replace(/^Gerak (?:(aktif|pasif) )?sendi \(\.{3,}\)(.*)$/gim, (baris, jenis, akhir) => (gerakan.length ? ukur(jenis, akhir) + (lain ? `\n${baris}` : '') : baris))
    .replace(/^Kekuatan otot \(\.{3,}\)(.*)$/gim, (baris, akhir) => [...new Set(pilihan.filter((x) => !x.info.umum).flatMap((x) => x.info.otot || (tulang ? [] : [x.info.nama])))].map((o) => `Kekuatan otot ${o}${akhir}`).concat(lain ? baris : []).join('\n') || baris)
    .replace(/pada \(lokasi\.{3,}\) sisi \(kanan\/kiri\)/i, (asal) => (tulang ? `pada ${daftarBagian()}` : asal))
    .replace(/fraktur pada \(\.{3,}\)/i, (asal) => (tulang ? `fraktur pada ${daftarBagian()}` : asal))
    .replace(/pasca debridement pada \(\.{3,}\) sisi \(kanan\/kiri\)/i, (asal) => (infoBagian(label).jenis === 'luka' ? `pasca debridement pada ${daftarBagian()}` : asal))
    .replace(/memar pada \(\.{3,}\) sisi \(kanan\/kiri\)/i, (asal) => (infoBagian(label).jenis === 'otot' ? `memar pada ${daftarBagian()}` : asal))
    // Sudah menjadi baris per gerakan di atas.
    .replace(/^ROM sendi proksimal dan distal dari fraktur : \(\.{3,}\)\n?/im, (asal) => (tulang && gerakan.length && !lain ? '' : asal))
    .replace(/(?<!Kekuatan )\b(sendi|otot|area) \(\.{3,}\)(?: sisi)?(?: \(kanan\/kiri\))?/gi, (asal, kata) => (!tulang && (kata.toLowerCase() === 'sendi') === (infoBagian(label).jenis === 'sendi') ? sebut(kata) : asal));
};

/** Bagian yang masih disebut di teks SOAP tetapi tidak ada di pilihan (mis. pilihan diganti setelah template diisi). */
export const bagianBeda = (teks, region, labels) => {
  const pilihan = labels.flatMap((l) => bagianDari(region, l).map((x) => ({ ...x, info: info(kunciDiagnosa(l), x.bagian) })));
  if (!pilihan.length) return [];
  // "sendi lutut" tanpa sisi, atau satu sisi saat keduanya dipilih, bukan perbedaan.
  const cocok = new Set(pilihan.flatMap((x) => [null, x.sisi, ...(x.sisi === 'keduanya' ? ['kanan', 'kiri'] : [])].map((sisi) => frasa(x.info, sisi, true).toLowerCase())));
  const jenis = new Set(labels.map((l) => infoBagian(l)?.jenis));
  const memar = labels.some((l) => kunciDiagnosa(l) === 'contusion');
  const daftarJenis = (j) => labels.map(infoBagian).filter((x) => x?.jenis === j).flatMap((x) => x.daftar).filter((s) => !s.lain);
  const cari = (kata, daftar, sisi) => {
    const nama = daftar.map((s) => s.klinis || s.nama).sort((a, b) => b.length - a.length).join('|');
    return [...String(teks || '').matchAll(new RegExp(`\\b(?:${kata}) ((?:${nama})${sisi})\\b`, 'gi'))].map((m) => m[1].toLowerCase());
  };
  return [...new Set([
    ...(jenis.has('sendi') ? cari('sendi|aktif|pasif', SENDI, '(?: kanan dan kiri| kanan| kiri)?') : []),
    // Otot tanpa sisi sering disebut di pemeriksaan biasa, jadi hanya yang menyebut sisi.
    ...(jenis.has('otot') ? cari('otot|area|memar pada', memar ? [...OTOT, ...MEMAR] : OTOT, '(?: kanan dan kiri| kanan| kiri)') : []),
    ...(jenis.has('tulang') ? cari('fraktur pada|fungsi pada', daftarJenis('tulang'), '(?: kanan dan kiri| kanan| kiri)?') : []),
    ...(jenis.has('luka') ? cari('debridement pada', daftarJenis('luka'), '(?: kanan dan kiri| kanan| kiri)?') : []),
  ])].filter((f) => !cocok.has(f));
};
