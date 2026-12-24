// Peta lokasi nyeri: dari titik yang diketuk ke nama bagian tubuh.
// Titik disimpan dalam cm per tampak (depan / belakang / telapak), jadi tetap benar bila gambarnya dibuat ulang.
import { AREA, PETA } from './peta';

const buka = {};
const bacaPeta = (pandang) => {
  if (!buka[pandang]) {
    const p = PETA[pandang], isi = new Uint8Array(p.w * p.h); let i = 0;
    for (const s of p.isi.split(' ')) { const [n, a] = s.split('.').map((v) => parseInt(v, 36)); isi.fill(a, i, i += n); }
    buka[pandang] = { ...p, isi };
  }
  return buka[pandang];
};

// [pola nama area atlas, nama untuk pasien, pilihan]; dibaca dari atas, yang pertama cocok dipakai.
// tengah: selebar ini dari garis tengah (cm) tidak disebut kanan/kiri. sisi: sebut sisi dalam/luar bila di tepi.
const NAMA = [
  [/^(eyebrow|orbital)/, 'mata'], [/^(infra_orbital|buccal|zygomatic|nasolabial)/, 'pipi'], [/^parotideo/, 'rahang'],
  [/^nasal/, 'hidung', { tengah: 9 }], [/^(oral|angle_of_mouth|labial|philtrum|tubercle)/, 'mulut', { tengah: 9 }], [/^(mental|mentolabial|submental)/, 'dagu', { tengah: 9 }],
  [/^frontal/, 'dahi', { tengah: 1.5 }], [/^temporal/, 'pelipis'], [/^parietal/, 'kepala atas', { tengah: 1.5 }], [/^occipital/, 'kepala belakang', { tengah: 1.5 }], [/^mastoid/, 'belakang telinga'],
  [/auric|helix|tragus|antitragus|concha|scapha|fossa_antihelica|intertragic|triangular_fossa/, 'telinga'],
  [/^lateral_region_of_neck/, (x) => (Math.abs(x) > 6.5 ? 'pundak' : 'leher samping')],
  [/^posterior_region_of_neck/, (x) => (Math.abs(x) > 6.5 ? 'pundak' : 'leher belakang'), { tengah: 1.2 }],
  [/^(carotid|muscular|submandibular|sternocleido)/, 'leher depan', { tengah: 1.2 }], [/supraclavicular/, 'pundak depan'],
  [/^(infraclavicular|deltopectoral)/, 'dada atas'], [/^presternal/, 'tulang dada', { tengah: 9 }], [/^(pectoral|mammary|inframammary)/, 'dada'], [/^lateral_region_of_thorax/, 'rusuk samping'],
  [/^epigastric/, 'ulu hati', { tengah: 9 }], [/^hypochondriac/, 'perut atas'], [/^umbilic/, 'perut sekitar pusar', { tengah: 1.5 }], [/^lateral_region_of_abdomen/, 'perut samping'], [/^hypogastric/, 'perut bawah', { tengah: 1.5 }],
  [/^inguinal/, 'lipat paha'], [/^femoral_triangle/, (x, y) => (y > 82 ? 'lipat paha' : 'paha depan')], [/^(urogenital|anal)/, 'selangkangan', { tengah: 9 }],
  [/^deltoid/, 'bahu'], [/^scapular/, 'belikat'], [/^interscapular/, 'punggung atas'], [/^(infrascapular|triangle_of)/, 'punggung'],
  [/^vertebral/, (x, y) => (y > 127 ? 'punggung atas' : y > 113 ? 'punggung' : 'pinggang'), { tengah: 1.4 }], [/^lumbar/, 'pinggang'], [/^sacral/, 'bawah pinggang (sakrum)', { tengah: 1.4 }],
  [/^gluteal_fold/, 'lipatan bokong'], [/^gluteal/, 'bokong'], [/^hip/, 'panggul samping'],
  [/^(anterior_region_of_arm|lateral_bicipital|medial_bicipital)/, 'lengan atas depan'], [/^posterior_region_of_arm/, 'lengan atas belakang'],
  [/^cubital/, 'lipat siku'], [/region_of_elbow/, 'siku', { sisi: true }], [/_of_forearm/, 'lengan bawah', { sisi: true }], [/^(anterior_region_of_wrist|posterior_region_of_wrist|radial_foveola)/, 'pergelangan tangan', { sisi: 'tangan' }],
  [/^palm_/, 'telapak tangan'], [/^dorsum_of_hand/, 'punggung tangan'], [/(digits_of_hand|^nail_plate_[lr]|^perionyx_[lr])/, (x, y) => jariTangan(Math.abs(x), y)],
  [/^anterior_region_of_thigh/, 'paha depan', { sisi: 'paha' }], [/^posterior_region_of_thigh/, 'paha belakang', { sisi: 'paha' }],
  [/^anterior_region_of_knee/, 'lutut', { sisi: true }], [/^(posterior_region_of_knee|popliteal)/, 'belakang lutut', { sisi: true }],
  [/^anterior_region_of_leg/, 'tulang kering', { sisi: true }], [/^posterior_region_of_leg/, (x, y) => (y < 20 ? 'tendon Achilles' : 'betis'), { sisi: true }],
  [/^lateral_malleolus/, 'mata kaki luar'], [/^medial_malleolus/, 'mata kaki dalam'], [/retromalleolar/, (x, y, t, s) => (s === 'dalam' ? 'belakang mata kaki dalam' : s === 'luar' ? 'belakang mata kaki luar' : 'tendon Achilles')],
  [/region_of_ankle/, 'pergelangan kaki depan'], [/^heel/, 'tumit'], [/^(dorsum_of_foot|metatarsal)/, 'punggung kaki'],
  [/^hallucial/, 'pangkal jempol kaki'], [/^distal_transverse/, 'telapak kaki depan'], [/^(sole)/, 'telapak kaki tengah'], [/^proximal_transverse/, 'telapak kaki dekat tumit'],
  [/^lateral_(part|border_of_foot)/, 'kaki sisi luar'], [/^medial_(part|border_of_foot)/, 'kaki sisi dalam'],
  [/(digits_of_foot|_foot_[lr]$)/, (x, y, t) => jariKaki(Math.abs(x), t, y)],
];
// garis tengah tiap jari tangan di gambar: [x ujung, y ujung, x pangkal, y pangkal]
const TANGAN = [['jempol', 33.6, 77.8, 31, 82], ['telunjuk', 31.9, 71.6, 29.2, 77], ['jari tengah', 28.5, 70.8, 27.7, 77], ['jari manis', 25.7, 71.8, 26, 77], ['kelingking', 23, 73.4, 23.8, 78]];
const jarak = (x, y, [, a, b, c, d]) => { const k = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(x - a - k * (c - a), y - b - k * (d - b)); };
const jariTangan = (x, y) => [...TANGAN].sort((a, b) => jarak(x, y, a) - jarak(x, y, b))[0][0] + ' tangan';
const BATAS_KAKI = { telapak: [9.6, 11.6, 13, 14.1], depan: [9, 10.9, 12.3, 13.6], belakang: [9, 10.9, 12.3, 13.6] };
const jariKaki = (x, pandang) => ['jempol kaki', 'jari kaki ke-2', 'jari kaki ke-3', 'jari kaki ke-4', 'kelingking kaki'][BATAS_KAKI[pandang].filter((b) => x > b).length];

const TUNGKAI = /thigh|knee|popliteal|_leg_|malleol|elbow|cubital|forearm|wrist|radial_foveola|femoral_triangle|ankle/;
const letakSisi = (p, k, baris) => { // letak titik di antara tepi dalam dan luar lengan / tungkai pada ketinggian itu
  const s = AREA[p.isi[baris * p.w + k]].slice(-1), sama = (i) => i >= 0 && i < p.w && AREA[p.isi[baris * p.w + i]].endsWith(`_${s}`) && TUNGKAI.test(AREA[p.isi[baris * p.w + i]]);
  let a = k, b = k; while (sama(a - 1)) a--; while (sama(b + 1)) b++;
  const f = b === a ? 0.5 : (k - a) / (b - a), tengah = p.w / 2, luar = k > tengah ? f : 1 - f;
  return luar < 0.25 ? 'dalam' : luar > 0.75 ? 'luar' : '';
};

/** Bagian tubuh di titik (x, y) cm, atau null bila jauh dari tubuh. x, y yang dikembalikan sudah menempel ke tubuh. */
export const kenali = (pandang, x, y, toleransi = 2.5) => {
  const p = bacaPeta(pandang), kx = Math.floor((x - p.x0) * p.sk), ky = Math.floor((p.y1 - y) * p.sk), R = Math.ceil(toleransi * p.sk);
  let k = null, d = Infinity;
  for (let j = Math.max(0, ky - R); j <= Math.min(p.h - 1, ky + R); j++) for (let i = Math.max(0, kx - R); i <= Math.min(p.w - 1, kx + R); i++) {
    const q = (i - kx) ** 2 + (j - ky) ** 2; if (q < d && q <= R * R && p.isi[j * p.w + i]) { d = q; k = [i, j]; }
  }
  if (!k) return null;
  const [i, j] = k; if (d > 0) { x = p.x0 + (i + 0.5) / p.sk; y = p.y1 - (j + 0.5) / p.sk; }
  const area = AREA[p.isi[j * p.w + i]], [, nama, pilihan = {}] = NAMA.find(([re]) => re.test(area)) || [null, 'tubuh'];
  // x pada data = koordinat layar: di tampak belakang, kanan pasien ada di kanan layar
  const kanan = pandang === 'belakang' ? x > 0 : x < 0, letak = TUNGKAI.test(area) ? letakSisi(p, i, j) : '';
  let n = typeof nama === 'function' ? nama(x, y, pandang, letak) : nama;
  if (letak && pilihan.sisi === 'paha') n = `paha ${letak}`;
  const samping = Math.abs(x) <= (pilihan.tengah || 0) ? '' : kanan ? ' kanan' : ' kiri';
  if (!samping && /pinggang$|^punggung|^leher/.test(n)) n += ' bagian tengah';
  const tepi = !letak || n === 'tendon Achilles' ? '' : pilihan.sisi === true ? ` sisi ${letak}` : pilihan.sisi === 'tangan' ? ` sisi ${letak === 'luar' ? 'jempol' : 'kelingking'}` : '';
  return { x: +x.toFixed(1), y: +y.toFixed(1), nama: / sisi (dalam|luar)$/.test(n) ? n.replace(' sisi', `${samping} sisi`) : `${n}${samping}${tepi}` };
};
