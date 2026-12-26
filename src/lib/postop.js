// Pemantauan pasien pasca operasi ortopedi (lintas regio). Lihat docs/POSTOP_MONITOR.md.
// File ini hanya berisi logika murni (tanpa akses database) supaya mudah diuji.
import { adalahEkstensi, salahEkstensi } from './romEkstensi.js';

export const REGIONS = [
  { key: 'knee', label: 'Lutut' },
  { key: 'hip', label: 'Panggul' },
  { key: 'shoulder', label: 'Bahu' },
  { key: 'ankle_foot', label: 'Pergelangan kaki / kaki' },
  { key: 'spine', label: 'Tulang belakang' },
  { key: 'elbow_hand', label: 'Siku / tangan' },
  { key: 'other', label: 'Lainnya' },
];

// Prosedur umum per regio. Kode 'other' = nama bebas. Daftar ini hanya pintasan input,
// bukan protokol: isi fase dan restriksi tetap dari operator / template klinik.
export const PROCEDURES = {
  knee: [
    { code: 'acl_recon', name: 'Rekonstruksi ACL' },
    { code: 'meniscus_repair', name: 'Repair meniskus' },
    { code: 'acl_meniscus_repair', name: 'Rekonstruksi ACL + repair meniskus' },
    { code: 'meniscectomy', name: 'Meniscectomy parsial' },
    { code: 'pcl_recon', name: 'Rekonstruksi PCL' },
    { code: 'pcl_meniscus_repair', name: 'Rekonstruksi PCL + repair meniskus' },
    { code: 'mpfl_recon', name: 'Rekonstruksi MPFL / stabilisasi patella' },
    { code: 'tka', name: 'Total knee arthroplasty' },
  ],
  hip: [
    { code: 'tha', name: 'Total hip arthroplasty' },
    { code: 'hip_arthroscopy', name: 'Artroskopi panggul' },
    { code: 'hip_fracture_fixation', name: 'Fiksasi fraktur panggul / femur proksimal' },
  ],
  shoulder: [
    { code: 'rcr', name: 'Repair rotator cuff' },
    { code: 'shoulder_stabilization', name: 'Stabilisasi bahu (Bankart / Latarjet)' },
    { code: 'shoulder_arthroplasty', name: 'Artroplasti bahu' },
  ],
  ankle_foot: [
    { code: 'achilles_repair', name: 'Repair tendon Achilles' },
    { code: 'ankle_fracture_orif', name: 'ORIF fraktur pergelangan kaki' },
    { code: 'ankle_ligament', name: 'Repair / rekonstruksi ligamen ATFL (Broström)' },
  ],
  spine: [
    { code: 'lumbar_discectomy', name: 'Diskektomi lumbal' },
    { code: 'lumbar_fusion', name: 'Fusi lumbal' },
    { code: 'laminectomy', name: 'Laminektomi / dekompresi' },
  ],
  elbow_hand: [
    { code: 'elbow_fracture', name: 'Fiksasi fraktur siku' },
    { code: 'tendon_repair_hand', name: 'Repair tendon tangan' },
    { code: 'distal_radius_orif', name: 'ORIF radius distal' },
  ],
  other: [],
};

// Pintasan cedera non-operasi per regio (kasus konservatif). Nama bebas tetap bisa lewat 'other'.
export const CONSERVATIVE_PROCEDURES = {
  knee: [{ code: 'knee_conservative', name: 'Cedera lutut non-operasi (ligamen/meniskus)' }],
  hip: [{ code: 'hamstring_strain', name: 'Strain hamstring / otot paha' }],
  shoulder: [{ code: 'shoulder_conservative', name: 'Cedera bahu non-operasi' }],
  ankle_foot: [{ code: 'ankle_sprain', name: 'Cedera ligamen pergelangan kaki (konservatif)' }],
  spine: [],
  elbow_hand: [],
  other: [{ code: 'tendinopathy', name: 'Tendinopati / overuse' }],
};

// Kode prosedur yang punya template latihan (minimal satu latihan di salah satu fase).
// Dipakai agar pilihan diagnosa pada kasus baru hanya berisi yang bisa langsung diberi program latihan.
export const procedureCodesWithExercises = (templates) => new Set(
  (templates || [])
    .filter((t) => t && t.is_active !== false && Array.isArray(t.phases)
      && t.phases.some((ph) => Array.isArray(ph?.exercises) && ph.exercises.length > 0))
    .map((t) => t.procedure_code),
);
// Prosedur (untuk jenis kasus dan regio) yang punya template latihan.
export const availableProcedures = (type, region, codes) =>
  proceduresFor(type, region).filter((p) => codes.has(p.code));
// Regio yang punya minimal satu prosedur bertemplate untuk jenis kasus itu.
export const availableRegions = (type, codes) =>
  REGIONS.filter((r) => availableProcedures(type, r.key, codes).length > 0);

export const isConservative = (ep) => ep?.episode_type === 'conservative';
export const proceduresFor = (type, region) =>
  ((type === 'conservative' ? CONSERVATIVE_PROCEDURES : PROCEDURES)[region]) || [];
// Kata yang berbeda untuk kasus operasi vs non-operasi.
export const episodeWords = (ep) => (isConservative(ep)
  ? { date: 'Tanggal cedera', since: 'sejak cedera', kind: 'Cedera non-operasi', lead: 'Cedera' }
  : { date: 'Tanggal operasi', since: 'sejak operasi', kind: 'Pasca operasi', lead: 'Operasi' });

// Nama prosedur untuk tampilan ringkas: tanpa keterangan teknis "(kombinasi)".
export const cleanProcedureName = (n) => String(n || '').replace(/\s*\(kombinasi\)/i, '').trim();

export const LATERALITY_OPTIONS = [
  { value: 'left', label: 'Kiri' },
  { value: 'right', label: 'Kanan' },
  { value: 'bilateral', label: 'Kedua sisi' },
  { value: 'midline', label: 'Garis tengah (mis. tulang belakang)' },
];

export const SIDE_LABELS = { operated: 'Sisi operasi', contralateral: 'Sisi sehat', na: '-' };
// Label sisi mengikuti jenis kasus; nilai yang tersimpan ('operated') tidak berubah.
export const sideLabelsFor = (ep) => (ep?.episode_type === 'conservative'
  ? { ...SIDE_LABELS, operated: 'Sisi cedera' } : SIDE_LABELS);

export const EPISODE_STATUS_LABELS = {
  active: 'Aktif',
  discharged: 'Selesai',
  lost_to_followup: 'Tidak kontrol',
};

const MS_DAY = 24 * 60 * 60 * 1000;
const toUtcDay = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

// Jumlah hari dari tanggal operasi sampai `today` (ISO yyyy-mm-dd). Negatif = operasi belum terjadi.
export const daysSince = (surgeryDate, today) => {
  if (!surgeryDate || !today) return null;
  return Math.floor((toUtcDay(today) - toUtcDay(surgeryDate)) / MS_DAY);
};

// Minggu pasca operasi (minggu ke-0 = 7 hari pertama).
export const weeksSince = (surgeryDate, today) => {
  const d = daysSince(surgeryDate, today);
  return d == null ? null : Math.floor(d / 7);
};

// Bulan penuh menurut kalender (tanggal operasi 15 Sep, hari ini 14 Des = 2 bulan).
export const monthsSince = (surgeryDate, today) => {
  if (!surgeryDate || !today) return null;
  const [y1, m1, d1] = String(surgeryDate).slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = String(today).slice(0, 10).split('-').map(Number);
  let m = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) m -= 1;
  return Math.max(0, m);
};

// Lama sejak operasi: hari, minggu, dan bulan. Contoh teks: "12 minggu (2 bulan)", "9 hari", "Operasi 3 hari lagi".
export const formatSinceSurgery = (surgeryDate, today) => {
  const days = daysSince(surgeryDate, today);
  if (days == null) return { days: null, weeks: null, months: null, text: '-' };
  const weeks = Math.floor(days / 7);
  const months = monthsSince(surgeryDate, today);
  let text;
  if (days < 0) text = `Operasi ${-days} hari lagi`;
  else if (days < 14) text = `${days} hari`;
  else text = `${weeks} minggu${months >= 1 ? ` (${months} bulan)` : ''}`;
  return { days, weeks, months, text };
};

export const formatPostopAge = (surgeryDate, today) => formatSinceSurgery(surgeryDate, today).text;

// Limb Symmetry Index (%). Sisi operasi dibanding sisi sehat.
// Metrik "lebih tinggi lebih baik" (kekuatan, jarak hop): operasi / sehat.
// Metrik "lebih rendah lebih baik" (waktu hop, extension deficit): sehat / operasi.
// LSI hanya satu sudut pandang: bila sisi sehat ikut menurun, LSI bisa tampak baik padahal
// fungsinya belum pulih, jadi selalu tampilkan juga nilai absolut.
export const computeLsi = (operated, contralateral, higherIsBetter = true) => {
  const o = Number(operated);
  const c = Number(contralateral);
  if (!Number.isFinite(o) || !Number.isFinite(c)) return null;
  if (higherIsBetter) {
    if (c <= 0) return null;
    return (o / c) * 100;
  }
  if (o <= 0) return null;
  return (c / o) * 100;
};

// Definisi pengukuran yang relevan untuk satu regio (termasuk yang bersifat umum).
export const measuresForRegion = (defs, region) =>
  (defs || []).filter((d) => {
    const regions = d.regions || [];
    return regions.includes(region) || regions.includes('general') || region === 'other';
  });

export const MEASURE_CATEGORY_LABELS = {
  pain: 'Nyeri',
  rom: 'ROM',
  swelling: 'Bengkak / lingkar',
  strength: 'Kekuatan',
  performance: 'Tes performa',
  prom: 'Kuesioner (PROM)',
  psychological: 'Psikologis',
  laxity: 'Laksitas',
  other: 'Lainnya',
};

export const MEASURE_CATEGORY_ORDER = [
  'pain', 'rom', 'swelling', 'strength', 'performance', 'prom', 'psychological', 'laxity', 'other',
];

export const groupMeasuresByCategory = (defs) => {
  const groups = {};
  (defs || []).forEach((d) => {
    (groups[d.category] = groups[d.category] || []).push(d);
  });
  return MEASURE_CATEGORY_ORDER.filter((c) => groups[c]).map((c) => ({
    category: c,
    label: MEASURE_CATEGORY_LABELS[c] || c,
    items: groups[c],
  }));
};

// Validasi sederhana nilai input terhadap skala definisi (bila ada). Mengembalikan pesan galat atau null.
export const validateMeasureValue = (def, value) => {
  if (value === '' || value == null) return 'Isi nilai';
  if (adalahEkstensi(def)) return salahEkstensi(value) || null;
  const n = Number(value);
  if (!Number.isFinite(n)) return 'Harus angka';
  if (def?.scale_min != null && n < Number(def.scale_min)) return `Minimal ${def.scale_min}`;
  if (def?.scale_max != null && n > Number(def.scale_max)) return `Maksimal ${def.scale_max}`;
  return null;
};

// Ubah daftar hasil ukur (satu episode) menjadi deret per pengukuran & sisi, urut tanggal.
// Hasil: { [measure_code]: { operated: [{date,value}], contralateral: [...], na: [...] } }
export const buildSeries = (measurements) => {
  const out = {};
  (measurements || []).forEach((m) => {
    if (m.value == null) return;
    const bucket = (out[m.measure_code] = out[m.measure_code] || { operated: [], contralateral: [], na: [] });
    (bucket[m.side] || bucket.na).push({ date: m.measured_at, value: Number(m.value) });
  });
  Object.values(out).forEach((b) => {
    ['operated', 'contralateral', 'na'].forEach((k) => b[k].sort((a, c) => a.date.localeCompare(c.date)));
  });
  return out;
};

// Nilai terakhir tiap sisi untuk satu pengukuran + LSI bila bilateral.
export const latestPair = (series, def) => {
  if (!series) return null;
  const last = (arr) => (arr.length ? arr[arr.length - 1] : null);
  const operated = last(series.operated);
  const contra = last(series.contralateral);
  const single = last(series.na);
  // ROM ekstensi bisa 0 atau minus: dibandingkan lewat selisih derajat (romEkstensi.js), bukan persen.
  const lsi = def?.bilateral && !adalahEkstensi(def) && operated && contra
    ? computeLsi(operated.value, contra.value, def.higher_is_better !== false)
    : null;
  return { operated, contra, single, lsi };
};

// Pengingat: episode aktif yang lama tidak diukur.
export const STALE_DAYS = 21;
export const isStale = (lastMeasuredAt, surgeryDate, today) => {
  const ref = lastMeasuredAt || surgeryDate;
  const d = daysSince(ref, today);
  return d != null && d > STALE_DAYS;
};

// Pengingat: pasien yang punya program latihan tetapi tidak berlatih. Aktivitas = sesi latihan di klinik
// (rekam medis berisi latihan) ATAU centang latihan di Clinara; yang terbaru yang dipakai.
// Mengembalikan null bila pasien belum pernah diberi program (tidak ada yang dipantau).
export const LAPSE_DAYS = 3;
export const exerciseLapse = (programGivenOn, lastClinicOn, lastPortalOn, today) => {
  if (!programGivenOn) return null;
  const last = [programGivenOn, lastClinicOn, lastPortalOn].filter(Boolean).sort().pop();
  const days = daysSince(last, today);
  if (days == null) return null;
  return { last, days, lapsed: days > LAPSE_DAYS, source: last === lastPortalOn && last !== lastClinicOn ? 'portal' : 'clinic' };
};

// Tanda "perlu perhatian" per episode aktif untuk dashboard lintas pasien. Urut dari yang paling mendesak.
// ctx: { lastMeasured, activity: {program, clinic, portal}, nextVisit, today }
export const attentionFlags = (episode, ctx) => {
  if (!episode || episode.status !== 'active') return [];
  const { lastMeasured, activity, nextVisit, today } = ctx;
  const flags = [];
  const lapse = activity ? exerciseLapse(activity.program, activity.clinic, activity.portal, today) : null;
  if (lapse?.lapsed) flags.push({ key: 'lapse', level: 2, label: `${lapse.days} hari tidak latihan` });
  if (!activity?.program) flags.push({ key: 'noprogram', level: 1, label: 'Belum diberi program latihan' });
  if (!nextVisit) flags.push({ key: 'novisit', level: 1, label: 'Belum ada kunjungan terjadwal' });
  if (isStale(lastMeasured, episode.surgery_date, today)) {
    const d = daysSince(lastMeasured || episode.surgery_date, today);
    flags.push({ key: 'stale', level: 1, label: lastMeasured ? `${d} hari belum diukur` : 'Belum pernah diukur' });
  }
  return flags;
};

// Fase menurut jadwal (perkiraan). Template tanpa jadwal minggu mengembalikan null.
export const suggestPhaseKey = (phases, week) => {
  if (!Array.isArray(phases) || week == null || week < 0) return null;
  const timed = phases.filter((p) => Array.isArray(p.weeks));
  if (timed.length === 0) return null;
  const hit = timed.find((p) => week >= p.weeks[0] && week < p.weeks[1]);
  if (hit) return hit.key;
  const last = timed[timed.length - 1];
  return week >= last.weeks[1] ? last.key : null;
};

export const formatPhaseWeeks = (weeks) =>
  Array.isArray(weeks) ? `minggu ${weeks[0]}-${weeks[1]}` : 'waktu sesuai operator';

// Template yang berlaku untuk satu kasus: template klinik untuk prosedur itu lebih dulu (supaya perubahan
// klinik ikut berlaku untuk kasus lama yang belum disesuaikan), lalu template yang tertaut di kasus, lalu bawaan.
// Kasus yang dibuat dengan "Lainnya" + nama bebas (mis. "Rekontruksi PCL") tidak punya kode prosedur,
// sehingga protokol, fase, dan latihan fase tidak ditemukan. Kode ditebak dari nama bila cocok.
const NAME_RULES = [
  [/\bacl\b.*(menisk|menisc)|(menisk|menisc).*\bacl\b/i, 'acl_meniscus_repair'],
  [/\bpcl\b.*(menisk|menisc)|(menisk|menisc).*\bpcl\b/i, 'pcl_meniscus_repair'],
  [/\bacl\b/i, 'acl_recon'],
  [/\bpcl\b/i, 'pcl_recon'],
  [/\bmpfl\b/i, 'mpfl_recon'],
  [/meniscectomy|menisektomi/i, 'meniscectomy'],
  [/menisk|menisc/i, 'meniscus_repair'],
  [/achilles|akhiles/i, 'achilles_repair'],
  [/\batfl\b|brostr/i, 'ankle_ligament'],
  [/rotator\s*cuff|\brcr\b/i, 'rcr'],
  [/joint[\s-]replacement\s*\(knee|\btka\b|\btkr\b|knee (arthroplasty|replacement)|ganti sendi lutut/i, 'tka'],
  [/joint[\s-]replacement\s*\(hip|\btha\b|\bthr\b|hip (arthroplasty|replacement)|hemiarthroplast|ganti sendi panggul/i, 'tha'],
  [/bankart|latarjet|stabilisasi bahu/i, 'shoulder_stabilization'],
  [/hip arthroscop|arthroscopy panggul|artroskopi panggul/i, 'hip_arthroscopy'],
  [/fusi lumbal|lumbar fusion|\b[pt]lif\b/i, 'lumbar_fusion'],
  [/dis[ck]ectomy|diskektomi/i, 'lumbar_discectomy'],
  [/laminect|laminekt/i, 'laminectomy'],
  [/(fract|frakt|\borif\b).*(kolum femur|neck of femur|panggul)/i, 'hip_fracture_fixation'],
  [/(fract|frakt|\borif\b).*(pergelangan kaki|ankle|maleolus)/i, 'ankle_fracture_orif'],
  [/(fract|frakt|\borif\b).*radius distal/i, 'distal_radius_orif'],
];
export const effectiveProcedureCode = (episode) => {
  const code = episode?.procedure_code;
  if (code && code !== 'other') return code;
  const name = String(episode?.procedure_name || '');
  const hit = NAME_RULES.find(([re]) => re.test(name));
  return hit ? hit[1] : code || null;
};

// Penentu naik fase, dibaca dari diagnosa (nama kasus sudah memuat bagian tubuh dan istilahnya).
// 'kondisi' = syarat Objective saja; 'waktu' = batas minggu dan syarat; 'izin' = izin dokter dan syarat.
const PENENTU = {
  kondisi: ['meniscectomy', 'tka', 'tha', 'lumbar_discectomy', 'laminectomy'],
  waktu: ['acl_recon', 'meniscus_repair', 'acl_meniscus_repair', 'pcl_recon', 'pcl_meniscus_repair', 'mpfl_recon', 'hip_arthroscopy', 'rcr',
    'shoulder_stabilization', 'achilles_repair', 'ankle_ligament', 'tendon_repair_hand'],
  izin: ['hip_fracture_fixation', 'ankle_fracture_orif', 'elbow_fracture', 'distal_radius_orif', 'lumbar_fusion'],
};
/** null = diagnosanya belum menyebut operasi yang mana (mis. "Post Arthroscopy" saja); jangan ditebak. */
export const penentuFase = (episode) => {
  const code = effectiveProcedureCode(episode);
  const hit = Object.keys(PENENTU).find((k) => PENENTU[k].includes(code));
  if (hit) return hit;
  const name = String(episode?.procedure_name || '');
  if (/fract|frakt|\borif\b/i.test(name)) return 'izin'; // tulang mana pun
  if (/tendon repair|jahit tendon/i.test(name)) return 'waktu'; // tendon mana pun
  return null;
};

// Diagnosa yang tidak menyebut operasinya: terapis mengetuk satu pilihan di bawah Diagnosa (PilihOperasi.jsx).
// Tersimpan sebagai istilah diagnosa (diagnosis_region.istilah), jadi ikut di nama diagnosa, PDF, dan nama kasus.
const PILIHAN_OPERASI = {
  'post op lumbar': ['discectomy', 'laminectomy', 'fusi lumbal'],
  'post arthroscopy': ['meniscectomy', 'jahit meniskus', 'jahit rotator cuff', 'Bankart repair', 'arthroscopy panggul'],
};
export const pilihanOperasi = (label) => PILIHAN_OPERASI[String(label || '').trim().toLowerCase()] || null;
/** Pilihan yang cocok dengan istilah yang tercatat, termasuk yang diketik ("TLIF" = fusi lumbal). */
export const operasiTerpilih = (label, istilah) => {
  if (!istilah) return null;
  const kode = (x) => effectiveProcedureCode({ procedure_name: `${label} (${x})` });
  return pilihanOperasi(label)?.find((x) => kode(x) === kode(istilah)) || null;
};
/**
 * Nama kasus yang sudah ada, diperbarui bila operasinya baru dipilih. null = tidak ada yang berubah.
 * nama: diagnosa beserta istilahnya, mis. "Post op lumbar (fusi lumbal)". Prosedur yang dipilih sendiri di data kasus tidak diganti.
 */
export const namaKasusBaru = (episode, label, nama) => {
  if (!episode || episode.procedure_code !== 'other' || !pilihanOperasi(label) || nama === label) return null;
  const lama = String(episode.procedure_name || '');
  const baru = lama.split(' + ').map((x) => (x.replace(/\s*\(.*$/, '').trim().toLowerCase() === label.trim().toLowerCase() ? nama : x)).join(' + ');
  return baru === lama ? null : baru;
};

export const pickTemplate = (list, episode) => {
  const code = effectiveProcedureCode(episode);
  const tpls = (list || []).filter((t) => t.procedure_code === code || t.procedure_code == null);
  return tpls.find((t) => t.clinic_id && t.clinic_id === episode.clinic_id)
    || tpls.find((t) => t.id === episode.template_id)
    || tpls.find((t) => t.clinic_id == null)
    || null;
};
