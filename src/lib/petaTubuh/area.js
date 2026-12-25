// Peta lokasi nyeri: dari titik yang diketuk ke nama bagian tubuh.
// Titik disimpan dalam cm per tampak (depan / belakang / telapak), jadi tetap benar bila gambarnya dibuat ulang.
import { AREA, PETA } from './peta';
import { BADAN } from './titik';

const buka = {};
export const bacaPeta = (badan, pandang) => {
  const n = `${badan}-${pandang}`;
  if (!buka[n]) {
    const p = PETA[badan][pandang], isi = new Uint8Array(p.w * p.h); let i = 0;
    for (const s of p.isi.split(' ')) { const [n, a] = s.split('.').map((v) => parseInt(v, 36)); isi.fill(a, i, i += n); }
    buka[n] = { ...p, isi };
  }
  return buka[n];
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
  [/^palm_/, 'telapak tangan'], [/^dorsum_of_hand/, 'punggung tangan'], [/(digits_of_hand|^nail_plate_[lr]|^perionyx_[lr])/, (x, y, t, s, asli) => jariTangan(asli)],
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
const TANGAN = {
  pria: [['jempol', 33.6, 77.8, 31, 82], ['telunjuk', 31.9, 71.6, 29.2, 77], ['jari tengah', 28.5, 70.8, 27.7, 77], ['jari manis', 25.7, 71.8, 26, 77], ['kelingking', 23, 73.4, 23.8, 78]],
  wanita: [['jempol', 35.2, 75.8, 32.5, 81.6], ['telunjuk', 34.5, 71, 32.2, 76.2], ['jari tengah', 31.7, 69.5, 31, 75.5], ['jari manis', 29.5, 70, 28.9, 75.5], ['kelingking', 27.3, 72.7, 26.9, 76.5]],
};
const jarak = (x, y, [, a, b, c, d]) => { const k = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(x - a - k * (c - a), y - b - k * (d - b)); };
const jariTangan = ({ badan, x: X, y }, x = Math.abs(X)) => [...TANGAN[badan]].sort((a, b) => jarak(x, y, a) - jarak(x, y, b))[0][0] + ' tangan';
const BATAS_KAKI = { telapak: [9.6, 11.6, 13, 14.1], depan: [9, 10.9, 12.3, 13.6], belakang: [9, 10.9, 12.3, 13.6] };
const jariKaki = (x, pandang) => ['jempol kaki', 'jari kaki ke-2', 'jari kaki ke-3', 'jari kaki ke-4', 'kelingking kaki'][BATAS_KAKI[pandang].filter((b) => x > b).length];

const TUNGKAI = /thigh|knee|popliteal|_leg_|malleol|elbow|cubital|forearm|wrist|radial_foveola|femoral_triangle|ankle/;
const letakSisi = (p, k, baris) => { // letak titik di antara tepi dalam dan luar lengan / tungkai pada ketinggian itu
  const s = AREA[p.isi[baris * p.w + k]].slice(-1), sama = (i) => i >= 0 && i < p.w && AREA[p.isi[baris * p.w + i]].endsWith(`_${s}`) && TUNGKAI.test(AREA[p.isi[baris * p.w + i]]);
  let a = k, b = k; while (sama(a - 1)) a--; while (sama(b + 1)) b++;
  const f = b === a ? 0.5 : (k - a) / (b - a), tengah = p.w / 2, luar = k > tengah ? f : 1 - f;
  return luar < 0.25 ? 'dalam' : luar > 0.75 ? 'luar' : '';
};

// Titik di gambar wanita -> titik yang setara di gambar pria, yang punya nama area: tingginya lewat patokan
// (lutut, pinggang, ketiak, siku, ...), letak mendatarnya lewat perbandingan lebar anggota tubuh di ketinggian itu.
const PATOKAN = {
  badan: [[72, 71], [78, 76], [99, 102], [104.5, 108], [119.5, 121.5], [134, 143], [138, 148], [141.5, 149.5], [147, 155], [151.5, 159.7], [162, 171]],
  kaki: [[0, 0], [10, 11], [33, 32], [44, 45], [75, 72.5]],
  lengan: [[67, 70], [68.7, 70.4], [75, 75], [76.5, 76.3], [85.5, 85], [106, 111], [119.5, 121.5]],
  telapak: [[-6.6, -5.4], [-2, -2], [8.5, 12], [11, 15.2], [14.8, 19.9]],
};
const antara = (t, v) => { let i = 1; while (i < t.length - 1 && v > t[i][0]) i++; const [a, b] = [t[i - 1], t[i]], k = jepit((v - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * k; };
const jepit = (v) => Math.min(1, Math.max(0, v));
const batasLengan = (badan, y) => antara([...BADAN[badan].celah].reverse(), y);
const bagianDi = (badan, pandang, x, y) => (pandang === 'telapak' ? 'telapak' : y < (badan === 'pria' ? 121.5 : 119.5) && Math.abs(x) > batasLengan(badan, y) ? 'lengan' : y < (badan === 'pria' ? 72 : 74) ? 'kaki' : 'badan');
const tepi = (badan, pandang, bagian, s, y) => { // [tepi dalam, tepi luar] bagian itu di sisi s pada ketinggian y
  const p = bacaPeta(badan, pandang);
  for (let geser = 0; geser < 4; geser += 0.2) for (const v of geser ? [y - geser, y + geser] : [y]) {
    const j = Math.floor((p.y1 - v) * p.sk); let a = null, b = null; if (j < 0 || j >= p.h) continue;
    for (let d = 0.1; d < -p.x0; d += 1 / p.sk) if (p.isi[j * p.w + Math.floor((s * d - p.x0) * p.sk)] && bagianDi(badan, pandang, d, v) === bagian) { a ??= d; b = d; }
    if (a != null) return [bagian === 'badan' ? 0 : a, b];
  }
  return [0, 1];
};
export const padankan = (pandang, x, y) => {
  const bagian = bagianDi('wanita', pandang, x, y), s = x < 0 ? -1 : 1, Y = antara(PATOKAN[bagian], y);
  const [a, b] = tepi('wanita', pandang, bagian, s, y), [c, d] = tepi('pria', pandang, bagian, s, Y);
  return [s * (c + (d - c) * jepit((Math.abs(x) - a) / Math.max(0.1, b - a))), Y];
};

/** Bagian tubuh di titik (x, y) cm, atau null bila jauh dari tubuh. x, y yang dikembalikan sudah menempel ke tubuh. */
export const kenali = (badan, pandang, x, y, toleransi = 2.5) => {
  const t = tempel(bacaPeta(badan, pandang), x, y, toleransi); if (!t) return null;
  const pria = badan === 'pria' ? t : tempel(bacaPeta('pria', pandang), ...padankan(pandang, t.x, t.y), 4);
  const nama = namai(pandang, pria, { badan, x: t.x, y: t.y });
  return { x: +t.x.toFixed(1), y: +t.y.toFixed(1), nama };
};
const tempel = (p, x, y, toleransi) => {
  const kx = Math.floor((x - p.x0) * p.sk), ky = Math.floor((p.y1 - y) * p.sk), R = Math.ceil(toleransi * p.sk);
  let k = null, d = Infinity;
  for (let j = Math.max(0, ky - R); j <= Math.min(p.h - 1, ky + R); j++) for (let i = Math.max(0, kx - R); i <= Math.min(p.w - 1, kx + R); i++) {
    const q = (i - kx) ** 2 + (j - ky) ** 2; if (q < d && q <= R * R && p.isi[j * p.w + i]) { d = q; k = [i, j]; }
  }
  if (!k) return null;
  const [i, j] = k; if (d > 0) { x = p.x0 + (i + 0.5) / p.sk; y = p.y1 - (j + 0.5) / p.sk; }
  return { x, y, i, j };
};
const namai = (pandang, { x, y, i, j }, asli) => { // asli: titik di gambar yang diketuk, untuk membedakan jari
  const p = bacaPeta('pria', pandang);
  const area = AREA[p.isi[j * p.w + i]], [, nama, pilihan = {}] = NAMA.find(([re]) => re.test(area)) || [null, 'tubuh'];
  // x pada data = koordinat layar: di tampak belakang, kanan pasien ada di kanan layar
  const kanan = pandang === 'belakang' ? x > 0 : x < 0, letak = TUNGKAI.test(area) ? letakSisi(p, i, j) : '';
  let n = typeof nama === 'function' ? nama(x, y, pandang, letak, asli) : nama;
  if (letak && pilihan.sisi === 'paha') n = `paha ${letak}`;
  const samping = Math.abs(x) <= (pilihan.tengah || 0) ? '' : kanan ? ' kanan' : ' kiri';
  if (!samping && /pinggang$|^punggung|^leher/.test(n)) n += ' bagian tengah';
  const ujung = !letak || n === 'tendon Achilles' ? '' : pilihan.sisi === true ? ` sisi ${letak}` : pilihan.sisi === 'tangan' ? ` sisi ${letak === 'luar' ? 'jempol' : 'kelingking'}` : '';
  return / sisi (dalam|luar)$/.test(n) ? n.replace(' sisi', `${samping} sisi`) : `${n}${samping}${ujung}`;
};
