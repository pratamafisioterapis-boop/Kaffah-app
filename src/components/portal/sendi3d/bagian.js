// Bagian tubuh yang ditampilkan dalam 3D, dikenali dari diagnosis / nama tindakan yang ditulis terapis.
// Tidak dikenali = null, dan peraga 3D tidak ditampilkan (lebih baik kosong daripada bagian tubuh yang salah).
// [regio, kata kunci, nama, kasus, kasus bila tulang, pandang]. kasus: kunci OTOT, atau id di src/lib/anatomi3d/kasus.js yang dipakai untuk
// sudut pandang dan letak nyeri saja (bentuk sakitnya tidak ditampilkan).
// Keluhan otot memakai OTOT di bawah (ototnya yang tampil); tulang belakang atau sendi hanya bila diagnosisnya menyebut tulang, sendi, diskus, atau saraf.
const ATURAN = [
  ['tungkai', /il+iotibial|\bit ?band|\bitbs?\b/i, 'Paha luar', 'itb'],
  ['tungkai', /gastroc|\bbetis|\bcalf\b|soleus/i, 'Betis', 'betis'],
  ['tungkai', /popliteal|popliteus/i, 'Belakang lutut', 'popliteal'],
  ['tungkai', /tibialis ant|anterior tibialis/i, 'Tungkai bawah', 'tibialisAnterior'],
  ['tungkai', /shin/i, 'Tungkai bawah', 'tulangKering'],
  ['lutut', /lutut|\bknee|genu|\bacl\b|\bpcl\b|\bmcl\b|\blcl\b|menis[ck]|patel|anserin|osgood/i, 'Lutut'],
  ['servikal', /cervic|servi[ck]|\bleher|\bneck|whiplash|torticol+is|tortikol+is|trapezius/i, 'Leher', 'leher', 'whiplash'],
  ['dada', /ser+atus(?! post)/i, 'Dada samping', 'seratus'],
  ['bahu', /deltoid/i, 'Bahu', 'deltoid', 'robek-rotator-cuff'],
  ['bahu', /bicip|(?:bicep|bisep)(?!s? fem)/i, 'Bahu depan', 'biseps', 'tendinopati-biseps'],
  ['bahu', /\bbahu|shoulder|rot+at+or|supraspin|infraspin|impingement|\bac joint/i, 'Bahu', 'bahu', 'robek-rotator-cuff'],
  ['siku', /golfer|medial epi[ck]ond|epi[ck]ond\w* medial/i, 'Siku', 'golfer-elbow'],
  ['siku', /tennis elbow|epi[ck]ond.*(lat)|\bsiku|elbow|epi[ck]ond|cubital|kubital/i, 'Siku', 'tennis-elbow'],
  ['tangan', /tfcc/i, 'Pergelangan tangan', 'tfcc', null, 'cts'],
  ['tangan', /quervain|cmc|ibu jari/i, 'Ibu jari', 'de-quervain', null, 'cts'],
  ['tangan', /\btangan|wrist|carpal|karpal|\bcts\b|trigger finger|\bhand\b/i, 'Tangan', 'cts'],
  ['panggul', /piriformis|glute[ua]|\bbokong/i, 'Bokong', 'bokong'],
  ['panggul', /sacroili|sakroili|\bsi joint/i, 'Panggul', 'sakroiliitis'],
  ['panggul', /\bpanggul|\bhip\b|trochant|trokant|\bavn\b|coxa|koksa/i, 'Panggul', 'oa-panggul'],
  ['paha', /adduct|adduk|groin/i, 'Paha dalam', 'pahaDalam'],
  ['paha', /quadri[cs]|kuadrisep/i, 'Paha depan', 'strain-quadriceps'],
  ['paha', /hamstring|(?:bicep|bisep)s? fem|\bpaha|femur|femoral/i, 'Paha', 'strain-hamstring'],
  ['kaki', /plantar|tumit|\bheel/i, 'Telapak kaki', 'plantar-fasciitis'],
  ['kaki', /achil/i, 'Tendon Achilles', 'achilles'],
  ['kaki', /tibialis post|posterior tibial|\bpttd\b/i, 'Pergelangan kaki dalam', 'pttd'],
  ['kaki', /ankle|pergelangan kaki|\bkaki\b|\bfoot|hallux/i, 'Pergelangan kaki', 'sprain-ankle'],
  ['punggung', /s[ck]olio|thora[ck]|tora[ck]al|punggung atas|upper back|rhomboid|latis+imus|kifosis|kyphosis/i, 'Punggung', 'punggungAtas', 'skoliosis'],
  ['lumbal', /lumb|low(er)? back|\blbp\b|pinggang|(?:\bhnp\b|nucleus pulposus)(?!\s*(?:cerv|servi|leher))|punggung bawah|s[ck]iati|ischi|iskial|spondylolis|spondilolis/i, 'Pinggang', 'pinggang', 'degenerasi-diskus'],
];

// Tampilan otot. berkas: glb di public/anatomi3d; regio: tempat model memudar; panas: [x, y, z, radius] letak nyeri; sembunyi: struktur yang menutupi; tampil: struktur EKSTRA yang ikut; depan: lapisan tipis yang tidak boleh ditembus otot di bawahnya.
// dua: kanan dan kiri tampil bersama, panas digeser ke sisi yang ditulis terapis; selain itu model kanan dicerminkan.
const OTOT = {
  pinggang: { berkas: 'pinggang', dua: 3.6, regio: { pusat: [0, 104, -1], radius: 19 }, kamera: { pusat: [0, 102, -2], arah: [0, 0.04, -1] }, panas: [0, 101, -3, 8] },
  leher: { berkas: 'punggungatas', dua: 4, regio: { pusat: [0, 147, -1], radius: 18 }, kamera: { pusat: [0, 147, -1], arah: [0, 0.06, -1] }, panas: [0, 147, -2, 7] },
  punggungAtas: { berkas: 'punggungatas', dua: 5, regio: { pusat: [0, 131, -2], radius: 25 }, kamera: { pusat: [0, 131, -2], arah: [0, 0.04, -1] }, panas: [0, 132, -5, 10] },
  bahu: { berkas: 'bahu', regio: { pusat: [-14, 137, 0], radius: 14 }, kamera: { pusat: [-14, 136, 0], arah: [-0.3, 0.35, -1] }, panas: [-16.5, 138.5, 0, 6], sembunyi: /deltoid|bursa|capsule|ligament|nerve/ },
  biseps: { berkas: 'bahu', regio: { pusat: [-16, 135.5, 2], radius: 13.5 }, kamera: { pusat: [-16.5, 135, 2], arah: [-0.3, 0.05, 1] }, panas: [-18, 136, 4.5, 5.5], sembunyi: /deltoid|bursa|capsule|ligament|nerve|clavicle/, tampil: /short_head_of_biceps_brachii/ },
  deltoid: { berkas: 'bahu', regio: { pusat: [-16, 135, 1], radius: 13.5 }, kamera: { pusat: [-16.5, 134.5, 1], arah: [-1, 0.12, 0.45] }, panas: [-20.5, 135.5, 1.5, 6.5], sembunyi: /bursa|capsule|ligament|nerve/ },
  seratus: { berkas: 'dadasamping', regio: { pusat: [-9, 127, 3], radius: 19 }, kamera: { pusat: [-9, 127, 3], arah: [-1, 0.05, 0.25] }, panas: [-13.5, 125, 4, 8] },
  bokong: { berkas: 'panggul', regio: { pusat: [-8, 87.5, 1.5], radius: 15 }, kamera: { pusat: [-7.5, 87.5, 0], arah: [-0.3, 0.12, -1] }, panas: [-7.5, 89, 0, 5.5], sembunyi: /gluteus_maximus|capsule|bursa/ },
  pahaDalam: { berkas: 'paha', regio: { pusat: [-8, 63, 2], radius: 30 }, kamera: { pusat: [-8, 66, 2], arah: [0.35, 0.05, 1] }, panas: [-4.6, 75, 7, 7], sembunyi: /nerve/ },
  itb: { berkas: 'tungkai', regio: { pusat: [-9, 62, 2], radius: 33 }, kamera: { pusat: [-9, 62, 2], arah: [-1, 0.05, 0.2] }, panas: [-12, 47, 2.5, 8], depan: /iliotibial/ },
  betis: { berkas: 'tungkai', regio: { pusat: [-8, 27, 0], radius: 25 }, kamera: { pusat: [-8, 27, 0], arah: [-0.15, 0.05, -1] }, panas: [-8, 32, -4, 8] },
  popliteal: { berkas: 'tungkai', regio: { pusat: [-8, 38, 0], radius: 25 }, kamera: { pusat: [-8, 38, 0], arah: [-0.15, 0.05, -1] }, panas: [-7.8, 43, -3, 6] },
  tulangKering: { berkas: 'tungkai', regio: { pusat: [-8, 24, 1], radius: 25 }, kamera: { pusat: [-8, 24, 1], arah: [1, 0.05, -0.25] }, panas: [-6, 20, 0.5, 7] },
  tibialisAnterior: { berkas: 'tungkai', regio: { pusat: [-8, 24, 1], radius: 25 }, kamera: { pusat: [-8, 24, 1], arah: [-0.35, 0.05, 1] }, panas: [-9, 27, 4, 8] },
};
const STRUKTURAL = /\bhnp\b|pulposus|herni|s[ck]iati|ischi|iskial|spond[iy]l|stenosis|dis[ck]\b|dis[ck] |diskus|bulging|radi[ck]ul|\broot\b|outlet|kompresi|s[ck]olio|kifosis|kyphosis|fra[ck]t|post ?-?op|pas[ck]a operasi|laminect|laminekt|facet|faset|artrit|arthrit|artrosis|arthrosis|frozen|adhesive|capsul|kapsul|labr|slap\b|dislo[ck]|instabil|\bac joint/i;
// Kata bagian tubuh lain beserta satu kata sesudahnya diabaikan: "low back pain, cervical spondylosis" = spondylosis milik leher.
const LAIN = { servikal: /(?:lumb|knee|hip|genu)\w*\s+\w+/gi, lumbal: /(?:cervic|servi[ck]|knee|hip|genu)\w*\s+\w+/gi, punggung: /(?:knee|hip|genu)\w*\s+\w+/gi, bahu: /(?:cervic|servi[ck]|lumb|knee|hip|genu)\w*\s+\w+/gi };

// Sisi pada model dua sisi, hanya bila ditulis menempel pada kata bagiannya ("pinggang kiri"), bukan milik bagian lain ("... lutut kiri").
const SISI = 'kiri|kanan|left|right|sinist\\w*|de[xk]s?tra', NAMA = '(?:pinggang|low(?:er)? back(?: pain)?|lbp|punggung|lumb\\w*|leher|neck(?: pain)?|cervic\\w*|servi[ck]\\w*|trapezius|torticol+is|rhomboid|latis+imus(?: dorsi)?)';
const DUA_SISI = new RegExp(`${NAMA}(?: atas| bawah| bagian| sisi| sebelah)* (${SISI})\\b(?! ?(?:dan|&|/|,|-|maupun) ?(?:${SISI})\\b)|\\b(left|right) ${NAMA}`, 'i');
const panasDi = (o, t) => {
  const m = o.dua && t.match(DUA_SISI); if (!m) return o.panas;
  const [x, y, z, r] = o.panas; return [x + (/kiri|left|sinist/i.test(m[1] || m[2]) ? o.dua : -o.dua), y, z, r * 0.75];
};

// Beberapa diagnosis dalam satu teks: yang disebut paling awal.
const cari = (s) => ATURAN.map(([id, re, nama, kasus, tulang, pandang]) => ({ id, nama, kasus, tulang, pandang, i: s.search(re) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i)[0];
// "nyeri bahu e.c strain deltoid": diagnosis sesudah "e.c" lebih tepat daripada letak keluhannya, asal masih daerah yang berdekatan
// ("nyeri bahu e.c thoracic outlet syndrome" tetap bahu).
const SEBAB = /\be\.?\s?c\b\.?|\b(?:akibat|karena|due to)\b/i;
const KELOMPOK = (id) => (['bahu', 'siku', 'tangan', 'dada'].includes(id) ? 'lengan' : ['tungkai', 'lutut', 'panggul', 'paha', 'kaki', 'lumbal'].includes(id) ? 'bawah' : id);

export const bagianTubuh = (...teks) => {
  for (const t of teks) {
    if (!t) continue;
    const s = String(t), awal = cari(s), sebab = cari(s.split(SEBAB)[1] || ''), cocok = sebab && KELOMPOK(sebab.id) === KELOMPOK(awal.id) ? sebab : awal;
    if (!cocok) continue;
    const { id, nama, kasus, tulang, pandang } = cocok, o = OTOT[kasus];
    if (o && !(tulang && STRUKTURAL.test(LAIN[id] ? s.replace(LAIN[id], '') : s))) return { id: kasus, nama, khusus: { ...o, panas: panasDi(o, s) }, gerak: null };
    return { id, nama, kasus: tulang || kasus, pandang, gerak: ['lutut', 'panggul'].includes(id) ? id : null };
  }
  return null;
};
export const sisiKiri = (postop, ...teks) => (postop?.laterality ? postop.laterality === 'left' : teks.some((t) => /\bkiri\b|\bleft\b|sinist/i.test(t || '')) && !teks.some((t) => /\bkanan\b|\bright\b|dextra|dekstra/i.test(t || '')));
// Pengukuran tekuk (ROM fleksi) milik lutut atau panggul; selain itu tidak digerakkan.
export const ukuranTekuk = (postop, bagian) => (bagian?.gerak ? (postop?.measures || []).find((m) => m.code === 'rom_flex' && m.points?.some((p) => p.op != null)) || null : null);
