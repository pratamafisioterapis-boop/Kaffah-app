// Cedera otot, ligamen, dan patah tulang di lengan. Cara menulis kasus: lihat awal ../kasus.js.
import { MERAH, JINGGA, KUSAM } from './warna';
import { kasusStrain, patah, DERAJAT_LIGAMEN } from './bantu';

const PERGELANGAN = ['scaphoid_bone', 'lunate_bone', 'triquetrum_bone', 'pisiform_bone', 'trapezium_bone', 'trapezoid_bone', 'capitate_bone', 'hamate_bone'];
const JARI = ['first', 'second', 'third', 'fourth', 'fifth'];
const ruasJari = (n) => ['proximal', 'middle', 'distal'].filter((r) => n !== 'first' || r !== 'middle').map((r) => `${r}_phalanx_of_${n}_finger_of_hand`);
const TANGAN = [...PERGELANGAN, ...JARI.flatMap((n) => [`${n}_metacarpal_bone`, ...ruasJari(n)])];
const TULANG_TANGAN = ['radius', 'ulna', ...TANGAN];
const MCP = { second: [-29.5, 76.6, 9.2], third: [-27.4, 76.4, 9.4], fourth: [-25.6, 76.6, 9.4], fifth: [-23.9, 77.6, 9.5] };

export const CEDERA_LENGAN = [
  {
    id: 'slap', regio: 'bahu', nama: 'Robekan labrum SLAP', judul: 'Robekan SLAP', sub: 'Labrum atas dan pangkal biseps', sakit: 'Robekan',
    grade: {
      sistem: 'Snyder', awal: 1, daftar: [
        { kode: 'I', arti: 'Labrum atas berserabut; perlekatan biseps masih utuh.', n: { g: 0, r: 0, s: 0.6, b: 0, nama: 'Labrum berserabut' } },
        { kode: 'II', arti: 'Labrum atas dan pangkal biseps terlepas dari glenoid.', n: { g: 0.55, r: 0, s: 0.9, b: 0.8, nama: 'Labrum terlepas' } },
        { kode: 'III', arti: 'Robekan bucket-handle labrum atas; perlekatan biseps utuh.', n: { g: 0.3, r: 1.2, s: 0.95, b: 0, nama: 'Robekan bucket-handle' } },
        { kode: 'IV', arti: 'Robekan bucket-handle yang masuk ke tendon biseps.', n: { g: 0.5, r: 1.4, s: 1, b: 1, nama: 'Robekan sampai biseps' } },
      ],
    },
    desc: 'Labrum bagian atas, tempat melekat tendon biseps kaput longum, robek dari depan ke belakang.',
    clin: [['Mekanisme', 'Melempar berulang, jatuh dengan tangan terulur, atau tarikan mendadak.'], ['Keluhan', 'Nyeri dalam bahu, bunyi klik atau tersangkut saat lengan di atas kepala.'], ['Tes', "O'Brien, biceps load II, crank test."]],
    lapis: ['tulang', 'diskus', 'otot'], hanya: ['scapula', 'clavicle', 'glenoid_labrum', 'long_head_of_biceps_brachii'], kamera: { pusat: [-15.4, 137.8, 2], arah: [-1, 0.22, 0.5], jarak: 20 },
    efek: (n) => [
      { tipe: 'tonjol', pada: ['glenoid_labrum'], titik: [-14.7, 139.2, 2], arah: [-0.75 * n.g, 0.7 * n.g, 0], radius: 1.4, warna: MERAH, radiusWarna: 1.7, kuat: n.s },
      { tipe: 'robek', pada: ['glenoid_labrum'], titik: [-14.8, 138.7, 2], arah: [0.35, 1, 0], radius: Math.max(0.1, n.r), lebar: n.r ? 0.13 : 0 },
      { tipe: 'tonjol', pada: ['long_head_of_biceps_brachii'], titik: [-14.6, 139.4, 2], arah: [-0.75 * n.g, 0.7 * n.g, 0], radius: 1.4, warna: MERAH, radiusWarna: 2.2, kuat: n.b },
    ],
    label: (n) => [['long_head_of_biceps_brachii', 'Tendon biseps kaput longum', [-18, 139, 4.6]], ['glenoid_labrum', 'Labrum glenoid', [-15.2, 136, 1.4]], ['scapula', 'Akromion', [-17, 141.4, 0.4]], ['scapula', 'Prosesus korakoideus', [-15.4, 138.4, 5]], ['glenoid_labrum', n.nama, [-14.8, 139.2, 2.4], true]],
  },
  kasusStrain({
    id: 'strain-deltoid', regio: 'bahu', nama: 'Strain deltoid', judul: 'Strain Deltoid', sub: 'Deltoid bagian tengah (akromial)',
    desc: 'Serat deltoid tertarik atau robek setelah mengangkat beban atau gerakan bahu berulang.',
    clin: [['Nyeri', 'Sisi luar bahu; bertambah saat mengangkat lengan ke samping.'], ['Bedakan', 'Nyeri di tempat yang sama sering berasal dari rotator cuff atau bursa.'], ['Tes', 'Abduksi dengan tahanan, palpasi, skrining rotator cuff.']],
    lapis: ['tulang', 'otot'], kamera: { pusat: [-18, 134.5, 1.5], arah: [-1, 0.12, 0.3], jarak: 44 },
    pada: ['acromial_part_of_deltoid_muscle'], titik: [-21.2, 134, 1.6], arah: [0.1, 1, 0],
    label: [['acromial_part_of_deltoid_muscle', 'M. deltoid (akromial)', [-20, 138, 1]], ['clavicular_part_of_deltoid_muscle', 'M. deltoid (klavikular)', [-18, 135, 5.4]], ['scapular_spinal_part_of_deltoid_muscle', 'M. deltoid (spinal)', [-18.6, 135, -2]], ['clavicle', 'Klavikula', [-13, 142, 2]]],
  }),
  {
    id: 'fraktur-humerus', regio: 'bahu', nama: 'Fraktur humerus proksimal', judul: 'Fraktur Humerus Proksimal', sub: 'Kolum surgikum', sakit: 'Fraktur',
    desc: 'Tulang lengan atas patah tepat di bawah kepala humerus. Tuberositas mayor, tempat melekat rotator cuff, dapat ikut lepas.',
    clin: [['Mekanisme', 'Jatuh dengan tangan terulur atau langsung ke bahu, sering pada osteoporosis.'], ['Waspada', 'Periksa N. aksilaris (kulit sisi luar bahu) dan nadi.'], ['Fisioterapi', 'Mulai gerak mengikuti arahan dokter; cegah kaku siku, tangan, dan bahu.']],
    lapis: ['tulang'], kamera: { pusat: [-17, 134.6, 2], arah: [-0.55, 0.08, 1], jarak: 40 },
    efek: [
      ...patah(['humerus'], [-18.2, 133.6, 2.7], [0.22, 1, 0.08], { lebar: 0.12, panas: 2.8 }),
      { tipe: 'geser', pada: ['humerus'], arah: [0.85, 0.15, 0.35], dariY: [133.8, 133.4] },
    ],
    label: [['humerus', 'Kaput humerus', [-16, 137.6, 4]], ['humerus', 'Tuberositas mayor', [-19.4, 137, 2.6]], ['scapula', 'Akromion', [-17.2, 141.2, 1]], ['humerus', 'Garis patah', [-18.6, 133.8, 3.8], true], ['humerus', 'Batang humerus', [-20, 127, 3]]],
  },
  kasusStrain({
    id: 'strain-brakioradialis', regio: 'siku', nama: 'Strain brakioradialis', judul: 'Strain Brakioradialis', sub: 'Otot sisi ibu jari lengan bawah',
    desc: 'Serat brakioradialis tertarik karena beban menekuk siku atau menggenggam berulang, misalnya mengangkat, memutar obeng, atau olahraga raket.',
    clin: [['Nyeri', 'Sisi luar depan lengan bawah dekat siku; bertambah saat mengangkat dengan jempol ke atas.'], ['Bedakan', 'Tennis elbow nyeri tepat di epikondilus lateral, bertambah saat ekstensi pergelangan.'], ['Tes', 'Fleksi siku posisi netral dengan tahanan, palpasi otot.']],
    lapis: ['tulang', 'otot'], tampil: ['brachioradialis_muscle'], sembunyi: ['articular_capsule_of_elbow_joint'], kamera: { pusat: [-24, 109, 3], arah: [-1, 0.1, 0.75], jarak: 44 },
    pada: ['brachioradialis_muscle'], titik: [-26.4, 108, 3.6], arah: [0.35, 0.9, -0.2],
    label: [['brachioradialis_muscle', 'M. brakioradialis', [-24.4, 113.6, 2]], ['extensor_carpi_radialis_longus', 'M. ekstensor karpi radialis longus', [-26, 106, 1.6]], ['humerus', 'Epikondilus lateral', [-24.4, 111.8, 0.6]], ['flexor_carpi_radialis', 'M. fleksor karpi radialis', [-22.4, 106, 4]]],
  }),
  {
    id: 'fraktur-ulna', regio: 'siku', nama: 'Fraktur ulna', judul: 'Fraktur Batang Ulna', sub: 'Lengan bawah, sisi kelingking', sakit: 'Fraktur',
    desc: 'Batang ulna patah, umumnya karena benturan langsung saat lengan menangkis atau jatuh.',
    clin: [['Waspada', 'Periksa sendi siku dan kepala radius; patah ulna dapat disertai dislokasi (Monteggia).'], ['Tanda', 'Nyeri dan bengkak setempat; nyeri saat memutar lengan bawah.'], ['Fisioterapi', 'Setelah izin dokter: pulihkan ROM siku, pronasi-supinasi, dan genggaman.']],
    lapis: ['tulang'], jangkau: 15, kamera: { pusat: [-23, 105.6, 2.4], arah: [0.75, 0.05, -1], jarak: 40 },
    efek: [
      ...patah(['ulna'], [-23, 102.2, 1.9], [0.1, 1, -0.2], { lebar: 0.11, panas: 2.4 }),
      { tipe: 'geser', pada: ['ulna'], arah: [0.6, 0.15, -0.5], dariY: [102.4, 102] },
    ],
    label: [['ulna', 'Olekranon', [-21.4, 110.6, -0.2]], ['radius', 'Kaput radius', [-24, 108.8, 1.6]], ['humerus', 'Humerus', [-21, 116, 1]], ['ulna', 'Garis patah', [-22.6, 102.4, 1.2], true], ['ulna', 'Ulna', [-22.6, 105, 0.8]]],
  },
  {
    id: 'fraktur-colles', regio: 'tangan', nama: 'Fraktur radius distal (Colles)', judul: 'Fraktur Colles', sub: 'Radius distal dekat pergelangan', sakit: 'Fraktur',
    desc: 'Ujung radius patah dan miring ke arah punggung tangan, umumnya setelah jatuh dengan telapak tangan menahan badan.',
    clin: [['Tanda', 'Pergelangan bengkak, bentuk seperti garpu (dinner fork).'], ['Waspada', 'Kesemutan jari I-III (N. medianus) atau nyeri hebat tidak wajar: segera rujuk.'], ['Fisioterapi', 'Jaga gerak jari, siku, dan bahu selama gips; lalu ROM dan genggaman.']],
    lapis: ['tulang'], hanya: TULANG_TANGAN, kamera: { pusat: [-26, 86.6, 7], arah: [-1, 0.06, -0.4], jarak: 30 },
    efek: [
      ...patah(['radius'], [-27, 88, 6.3], [0, 1, 0.25], { lebar: 0.1, panas: 2.2 }),
      { tipe: 'putar', pada: ['radius', ...TANGAN], titik: [-27, 88, 6], arah: [1, 0, 0], sudut: 17, dariArah: [0, 1, 0.25, 89.7, 89.45] },
      { tipe: 'geser', pada: ['radius', ...TANGAN], arah: [0, 0.15, -0.5], dariArah: [0, 1, 0.25, 89.7, 89.45] },
    ],
    label: [['radius', 'Radius', [-27, 92, 5]], ['ulna', 'Ulna', [-24, 91, 5]], ['scaphoid_bone', 'Skafoid', [-27.4, 85.4, 7]], ['radius', 'Garis patah', [-27.8, 88, 6.2], true], ['first_metacarpal_bone', 'Metakarpal I', [-30, 81.6, 9.6]]],
  },
  {
    id: 'sprain-pergelangan', regio: 'tangan', nama: 'Sprain pergelangan tangan', judul: 'Sprain Pergelangan Tangan', sub: 'Lig. skafolunatum dan radiokarpal dorsal', sakit: 'Cedera',
    grade: { sistem: 'Derajat sprain', awal: 1, daftar: DERAJAT_LIGAMEN },
    desc: 'Ligamen di antara tulang kecil pergelangan teregang atau robek, biasanya setelah jatuh menumpu tangan.',
    clin: [['Nyeri', 'Punggung pergelangan; bertambah saat menumpu atau menggenggam.'], ['Waspada', 'Nyeri tekan di anatomical snuffbox: singkirkan fraktur skafoid dulu.'], ['Tes', 'Watson (scaphoid shift), palpasi celah skafolunatum, kekuatan genggam.']],
    lapis: ['tulang', 'ligamen'], hanya: [...TULANG_TANGAN, 'scapholunate_interosseous_ligament', 'dorsal_radiocarpal_ligament', 'radial_collateral_ligament_of_wrist_joint', 'ulnar_collateral_ligament_of_wrist_joint'], tampil: ['scapholunate_interosseous_ligament', 'dorsal_radiocarpal_ligament', 'radial_collateral_ligament_of_wrist_joint', 'ulnar_collateral_ligament_of_wrist_joint'],
    kamera: { pusat: [-26.4, 85.4, 7], arah: [-0.12, 0.2, -1], jarak: 21 },
    efek: (n) => [
      { tipe: 'warna', pada: ['dorsal_radiocarpal_ligament', 'scapholunate_interosseous_ligament'], titik: [-26, 85.5, 6.6], radius: 2.2, warna: n.r ? MERAH : JINGGA, kuat: n.s },
      { tipe: 'robek', pada: ['dorsal_radiocarpal_ligament'], titik: [-26, 85.4, 6.5], arah: [1, 0.35, 0], radius: n.r || 0.1, lebar: n.w * 0.7 },
      { tipe: 'geser', pada: ['scaphoid_bone'], arah: [-0.32 * n.g, 0, 0.05 * n.g] },
      { tipe: 'warna', pada: ['scaphoid_bone', 'lunate_bone'], titik: [-25.9, 85.7, 6.8], radius: 1.1, warna: MERAH, kuat: n.s * 0.7 },
    ],
    label: (n) => [['radius', 'Radius', [-27.4, 88.4, 5.8]], ['ulna', 'Ulna', [-24.4, 87.4, 6]], ['scaphoid_bone', 'Skafoid', [-27.4, 85.4, 6.6]], ['lunate_bone', 'Lunatum', [-25, 85.2, 6.4]], ['dorsal_radiocarpal_ligament', 'Lig. radiokarpal dorsal', [-25.2, 85.2, 6.3]], ['dorsal_radiocarpal_ligament', n.nama, [-26.2, 85.6, 6.4], true]],
  },
  {
    id: 'impingement-pergelangan', regio: 'tangan', nama: 'Impingement pergelangan dorsal', judul: 'Impingement Pergelangan Dorsal', sub: 'Kapsul dorsal terjepit saat pergelangan ditekuk ke belakang', sakit: 'Terjepit',
    desc: 'Saat pergelangan ditekuk ke belakang dengan beban, kapsul dan sinovium terjepit di antara radius dan tulang pergelangan.',
    clin: [['Nyeri', 'Punggung pergelangan saat push-up, plank, yoga, atau bangkit bertumpu tangan.'], ['Bedakan', 'Ganglion dorsal, sprain skafolunatum, tendinopati ekstensor.'], ['Tes', 'Ekstensi pergelangan pasif dengan tekanan, palpasi celah radiokarpal dorsal.']],
    lapis: ['tulang', 'ligamen'], hanya: [...TULANG_TANGAN, 'dorsal_radiocarpal_ligament'], tampil: ['dorsal_radiocarpal_ligament'], kamera: { pusat: [-26.6, 84.6, 5.6], arah: [-1, 0.14, -0.3], jarak: 34 },
    efek: [
      { tipe: 'putar', pada: TANGAN, titik: [-26.4, 85.2, 7.1], arah: [1, 0, 0], sudut: 58 },
      { tipe: 'dorong', pada: ['dorsal_radiocarpal_ligament'], titik: [-26, 85.4, 6.4], arah: [0, 0.2, -0.5], radius: 2, warna: MERAH, radiusWarna: 4, kuat: 1 },
      { tipe: 'warna', pada: ['radius'], titik: [-26.6, 86, 5.8], radius: 1.4, warna: MERAH, kuat: 0.85 },
      { tipe: 'warna', pada: ['lunate_bone', 'scaphoid_bone'], titik: [-26, 85.8, 6.4], radius: 1.3, warna: MERAH, kuat: 0.8 },
    ],
    label: [['radius', 'Radius', [-27.2, 90, 5.6]], ['scaphoid_bone', 'Skafoid', [-27.6, 85.2, 7.4]], ['third_metacarpal_bone', 'Metakarpal', [-27, 79.6, 7.6]], ['dorsal_radiocarpal_ligament', 'Kapsul terjepit', [-26.4, 85.6, 6.3], true]],
  },
  {
    id: 'ra-tangan', regio: 'tangan', nama: 'Artritis reumatoid tangan', judul: 'Artritis Reumatoid', sub: 'Sendi pangkal jari (MCP) dan pergelangan', sakit: 'Radang',
    grade: {
      sistem: 'Steinbrocker', awal: 2, daftar: [
        { kode: 'I', arti: 'Awal: belum ada kerusakan pada foto; osteoporosis dapat terlihat.', n: { b: 0.1, a: 0, s: 0.55 } },
        { kode: 'II', arti: 'Sedang: osteoporosis, kerusakan tulang rawan ringan mungkin ada; tanpa deformitas.', n: { b: 0.18, a: 0, s: 0.8 } },
        { kode: 'III', arti: 'Berat: tulang rawan dan tulang rusak, dengan deformitas seperti deviasi ulnar.', n: { b: 0.22, a: 19, s: 0.95 } },
        { kode: 'IV', arti: 'Terminal: seperti III, disertai ankilosis fibrosa atau tulang.', n: { b: 0.26, a: 30, s: 1 } },
      ],
    },
    desc: 'Sistem imun menyerang selaput sendi. Sendi pangkal jari bengkak, lalu rusak, dan jari dapat miring ke arah kelingking.',
    clin: [['Keluhan', 'Sendi kecil kedua tangan nyeri dan bengkak; kaku pagi lebih dari 60 menit.'], ['Tanda', 'Deviasi ulnar, swan neck, atau boutonniere pada tahap lanjut.'], ['Waspada', 'Bengkak sendi menetap lebih dari 6 minggu: rujuk reumatologi.'], ['Tes', 'Squeeze test MCP, kekuatan genggam, DAS28.']],
    lapis: ['tulang'], hanya: TULANG_TANGAN, kamera: { pusat: [-26.8, 79, 9.4], arah: [0, 0.35, -1], jarak: 40 },
    efek: (n) => Object.entries(MCP).flatMap(([j, titik]) => [
      { tipe: 'putar', pada: ruasJari(j), titik, arah: [0, 0, 1], sudut: n.a },
      { tipe: 'bengkak', pada: [`${j}_metacarpal_bone`, ...ruasJari(j)], titik, radius: 0.9, tebal: n.b, warna: MERAH, radiusWarna: 1.7, kuat: n.s },
    ]).concat(
      { tipe: 'warna', pada: ['radius', 'ulna', ...PERGELANGAN], titik: [-26.2, 85.6, 7], radius: 2.2, warna: JINGGA, kuat: n.s * 0.8 },
      { tipe: 'warna', pada: PERGELANGAN, titik: [-26.4, 84, 7.4], radius: 3, warna: KUSAM, kuat: n.a ? 0.6 : 0 },
    ),
    label: (n) => [['third_metacarpal_bone', 'Metakarpal III', [-26.8, 80, 7.6]], ['proximal_phalanx_of_second_finger_of_hand', 'Falang jari telunjuk', [-30, 73.6, 10]], ['radius', 'Radius', [-27.2, 88, 6]], ['second_metacarpal_bone', 'Sendi MCP bengkak', [-29.6, 76.8, 8.6], true], ...(n.a ? [['proximal_phalanx_of_fifth_finger_of_hand', 'Deviasi ulnar', [-23.4, 75, 10], true]] : [])],
  },
];
