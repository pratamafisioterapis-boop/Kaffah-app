// Bagian tubuh yang ditampilkan dalam 3D, dikenali dari diagnosis / nama tindakan yang ditulis terapis.
// Tidak dikenali = null, dan peraga 3D tidak ditampilkan (lebih baik kosong daripada bagian tubuh yang salah).
// kasus: id di src/lib/anatomi3d/kasus.js, dipakai untuk sudut pandang dan letak nyeri saja (bentuk sakitnya tidak ditampilkan).
const ATURAN = [
  ['lutut', /lutut|\bknee|genu|\bacl\b|\bpcl\b|\bmcl\b|\blcl\b|menis[ck]|patel|\bitbs?\b|anserin|osgood/i, 'Lutut'],
  ['servikal', /cervic|servi[ck]|\bleher|\bneck|whiplash|torticollis|tortikolis/i, 'Leher', 'whiplash'],
  ['bahu', /\bbahu|shoulder|rotator|supraspin|impingement|bicep|bisep|\bac joint/i, 'Bahu', 'robek-rotator-cuff'],
  ['siku', /tennis elbow|epi[ck]ond.*(lat)|\bsiku|elbow|epi[ck]ond|cubital|kubital/i, 'Siku', 'tennis-elbow'],
  ['tangan', /tfcc/i, 'Pergelangan tangan', 'tfcc', 'cts'],
  ['tangan', /quervain|cmc|ibu jari/i, 'Ibu jari', 'de-quervain', 'cts'],
  ['tangan', /\btangan|wrist|carpal|karpal|\bcts\b|trigger finger|\bhand\b/i, 'Tangan', 'cts'],
  ['panggul', /piriformis/i, 'Bokong', 'piriformis'],
  ['panggul', /sacroili|sakroili|\bsi joint/i, 'Panggul', 'sakroiliitis'],
  ['panggul', /\bpanggul|\bhip\b|trochant|trokant|\bavn\b|coxa|koksa/i, 'Panggul', 'oa-panggul'],
  ['paha', /adduct|adduk|groin/i, 'Paha dalam', 'strain-adduktor'],
  ['paha', /quadri[cs]|kuadrisep/i, 'Paha depan', 'strain-quadriceps'],
  ['paha', /hamstring|\bpaha|femur|femoral/i, 'Paha', 'strain-hamstring'],
  ['kaki', /plantar|tumit|\bheel/i, 'Telapak kaki', 'plantar-fasciitis'],
  ['kaki', /achil/i, 'Tendon Achilles', 'achilles'],
  ['kaki', /shin|tibialis post|\bpttd\b/i, 'Tungkai bawah', 'shin-splint'],
  ['kaki', /ankle|pergelangan kaki|\bkaki\b|\bfoot|hallux/i, 'Pergelangan kaki', 'sprain-ankle'],
  ['punggung', /s[ck]olio|thora[ck]|tora[ck]al|punggung atas|kifosis|kyphosis/i, 'Punggung', 'skoliosis'],
  ['lumbal', /lumb|low(er)? back|\blbp\b|pinggang|\bhnp\b|nucleus pulposus|punggung bawah|s[ck]iati|ischi|iskial|spondylolis|spondilolis/i, 'Pinggang', 'degenerasi-diskus'],
];
// Pinggang tanpa kelainan diskus, tulang, atau saraf (mis. "Low back pain") = otot punggung dari belakang, bukan tulang belakang.
// panas: [x, y, z, radius] letak nyeri; sisi diambil hanya bila ditulis menempel pada kata pinggangnya.
const STRUKTURAL = /\bhnp\b|pulposus|herni|s[ck]iati|ischi|iskial|spond[iy]l|stenosis|dis[ck]|diskus|bulging|radi[ck]ul|fra[ck]tur|post ?-?op|pas[ck]a operasi|laminect|laminekt|facet|faset/i;
const LEHER = /(?:cervic|servi[ck])\w*\s+\w+/gi; // "low back pain, cervical spondylosis": spondylosis milik leher
const SISI = 'kiri|kanan|left|right|sinist\\w*|de[xk]s?tra', PINGGANG = '(?:pinggang|low(?:er)? back(?: pain)?|lbp|punggung bawah|lumb\\w*)';
const SISI_PINGGANG = new RegExp(`${PINGGANG}(?: bawah| bagian| sisi| sebelah)* (${SISI})\\b(?! ?(?:dan|&|/|,|-|maupun) ?(?:${SISI})\\b)|\\b(left|right) ${PINGGANG}`, 'i');
const OTOT_PINGGANG = { id: 'pinggang', kasus: undefined, dua: true, regio: { pusat: [0, 104, -1], radius: 19 }, kamera: { pusat: [0, 102, -2], arah: [0, 0.04, -1] } };
const ototPinggang = (t) => {
  const m = t.match(SISI_PINGGANG), sisi = m && (/kiri|left|sinist/i.test(m[1] || m[2]) ? 1 : -1);
  return { ...OTOT_PINGGANG, panas: sisi ? [sisi * 3.6, 101, -3, 6] : [0, 101, -3, 8] };
};

export const bagianTubuh = (...teks) => {
  for (const t of teks) {
    if (!t) continue;
    // beberapa diagnosis dalam satu teks: yang disebut paling awal
    const cocok = ATURAN.map(([id, re, nama, kasus, pandang]) => ({ id, nama, kasus, pandang, i: String(t).search(re) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i)[0];
    if (cocok?.id === 'lumbal' && !STRUKTURAL.test(String(t).replace(LEHER, ''))) return { ...cocok, ...ototPinggang(String(t)), gerak: null };
    if (cocok) return { ...cocok, gerak: ['lutut', 'panggul'].includes(cocok.id) ? cocok.id : null };
  }
  return null;
};
export const sisiKiri = (postop, ...teks) => (postop?.laterality ? postop.laterality === 'left' : teks.some((t) => /\bkiri\b|\bleft\b|sinist/i.test(t || '')) && !teks.some((t) => /\bkanan\b|\bright\b|dextra|dekstra/i.test(t || '')));
// Pengukuran tekuk (ROM fleksi) milik lutut atau panggul; selain itu tidak digerakkan.
export const ukuranTekuk = (postop, bagian) => (bagian?.gerak ? (postop?.measures || []).find((m) => m.code === 'rom_flex' && m.points?.some((p) => p.op != null)) || null : null);
