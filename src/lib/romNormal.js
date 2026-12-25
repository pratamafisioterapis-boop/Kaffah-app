// Nilai normal ROM orang dewasa (derajat) menurut AAOS, seperti di Norkin & White, Measurement of Joint Motion.
// Hanya keterangan di layar; tidak ikut tertulis di SOAP.

const NORMAL = {
  'fleksi bahu': 180, 'ekstensi bahu': 60, 'abduksi bahu': 180, 'eksorotasi bahu': 90, 'endorotasi bahu': 70,
  'fleksi siku': 150, 'ekstensi siku': 0, 'pronasi lengan bawah': 80, 'supinasi lengan bawah': 80, 'pronasi siku': 80, 'supinasi siku': 80,
  'fleksi pergelangan tangan': 80, 'ekstensi pergelangan tangan': 70, 'deviasi radial': 20, 'deviasi ulnar': 30,
  'fleksi hip': 120, 'ekstensi hip': 30, 'abduksi hip': 45, 'adduksi hip': 30, 'eksorotasi hip': 45, 'endorotasi hip': 45,
  'fleksi lutut': 135, 'ekstensi lutut': 0,
  'dorsofleksi ankle': 20, 'plantarfleksi ankle': 50, inversi: 35, eversi: 15, 'dorsofleksi mtp-1': 70,
};

// Torakal dan lumbal diukur sebagai satu kesatuan (torakolumbal) dalam standar ini.
const SPINE = {
  servikal: { fleksi: 45, ekstensi: 45, 'lateral fleksi': 45, rotasi: 60 },
  torakolumbal: { fleksi: 80, ekstensi: 25, 'lateral fleksi': 35, rotasi: 45 },
};

const GABUNGAN = {
  'pergelangan tangan (fleksi, ekstensi, deviasi radial dan ulnar)': 'fleksi 80°, ekstensi 70°, radial 20°, ulnar 30°',
  'jari tangan (fleksi dan ekstensi)': 'fleksi MCP 90°, PIP 100°, DIP 90°; ekstensi 0°',
  'rom dorsofleksi/plantarfleksi': 'dorsofleksi 20°, plantarfleksi 50°',
  'rom lumbal': 'fleksi 80°, ekstensi 25°, lateral 35°, rotasi 45° (torakolumbal)',
};

const range = (n) => (n ? `0–${n}°` : '0°');
const regionOf = (s) => (/servikal/i.test(s) ? 'servikal' : /torakal|torakolumbal|lumbal/i.test(s) ? 'torakolumbal' : null);

const keyOf = (s) => s.toLowerCase()
  .replace(/\b(?:aktif|pasif|kanan|kiri)\b/g, '')
  .replace(/\bpanggul\b/, 'hip')
  .replace(/\b(?:pergelangan kaki)\b/, 'ankle')
  .replace(/\s+/g, ' ')
  .trim();

/** Bagian tulang belakang yang diperiksa, untuk baris "Rotasi kanan" yang tidak menyebut bagiannya. */
export const spineRegions = (labels) => [...new Set(labels.filter((l) => /^(?:fleksi|ekstensi)\s/i.test(l)).map(regionOf).filter(Boolean))];

/** "Normal 0–135°" untuk satu gerakan, atau '' bila gerakannya tidak dikenal. */
export const romNormal = (label, head = '', regions = []) => {
  // "ROM siku: fleksi (…), ekstensi (…)": sendinya ada di judul baris.
  const joint = head.match(/^ROM\s+([^:]+):\s*(\S+)$/i);
  if (head && !joint) return '';
  const key = keyOf(joint ? `${label || joint[2]} ${joint[1]}` : label);
  if (GABUNGAN[key]) return `Normal ${GABUNGAN[key]}`;
  if (key in NORMAL) return `Normal ${range(NORMAL[key])}`;
  const spine = key.match(/^(lateral fleksi|fleksi|ekstensi|rotasi)(?:\s+(servikal|torakal|lumbal|torakolumbal))?$/);
  if (!spine) return '';
  const own = spine[2] ? [regionOf(spine[2])] : regions;
  if (own.length === 1) return `Normal ${range(SPINE[own[0]][spine[1]])}${own[0] === 'servikal' ? '' : ' (torakolumbal)'}`;
  return own.length ? `Normal ${own.map((r) => `${r} ${range(SPINE[r][spine[1]])}`).join(', ')}` : '';
};
