// Kasus yang hanya dipakai untuk gambar PDF (tidak ada di menu Anatomi 3D). Cara menulis kasus: lihat awal src/lib/anatomi3d/kasus.js.
import { MERAH, JINGGA } from '@/lib/anatomi3d/kasus/warna';
import { STRAIN, strain, patah } from '@/lib/anatomi3d/kasus/bantu';

const JARI = ['first', 'second', 'third', 'fourth', 'fifth'];
const ruas = (n, di) => ['proximal', 'middle', 'distal'].map((r) => `${r}_phalanx_of_${n}_finger_of_${di}`);
const PERGELANGAN = ['scaphoid_bone', 'lunate_bone', 'triquetrum_bone', 'pisiform_bone', 'trapezium_bone', 'trapezoid_bone', 'capitate_bone', 'hamate_bone'];
const KAKI = ['talus', 'calcaneus', 'navicular_bone', 'cuboid_bone', 'medial_cuneiform_bone', 'intermediate_cuneiform_bone', 'lateral_cuneiform_bone', ...JARI.map((n) => `${n}_metatarsal_bone`), ...JARI.flatMap((n) => ruas(n, 'foot'))];
const robekan = (pada, titik, arah, radius = 2) => strain({ ...STRAIN[1].n, r: radius }, [pada], titik, arah);

/**
 * Pelat dan sekrup pada batang tulang. Sumbu tulang: titik `a` [x, y, z] dan kemiringan `s` [dx, dz] tiap 1 cm ke atas;
 * `d` [x, z] = arah sisi tempat pelat menempel, `r` = jari-jari tulang, `y` = ujung bawah dan atas pelat; yang terlihat dari sekrup hanya kepalanya.
 */
const pelat = ({ tulang, a, s, d, r, lebar, y, sekrup, kepala, besar }) => {
  const m = Math.hypot(...d), [dx, dz] = d.map((v) => v / m), bidang = (nx, nz, c) => { const t = nx * s[0] + nz * s[1]; return [nx, -t, nz, c + nx * a[0] + nz * a[2] - t * a[1]]; };
  const di = (h, jauh) => [a[0] + s[0] * (h - a[1]) + dx * jauh, h, a[2] + s[1] * (h - a[1]) + dz * jauh];
  return [
    { tipe: 'tanam', id: 'implan_pelat', bentuk: 'cangkang', dari: tulang, bidang: [bidang(dx, dz, r * 0.15), bidang(-dz, dx, -lebar), bidang(dz, -dx, -lebar), [0, 1, 0, y[0]], [0, -1, 0, -y[1]]], tebal: 0.24 },
    ...sekrup.map((h, i) => ({ tipe: 'tanam', id: `implan_sekrup_${i + 1}`, bentuk: 'bola', titik: di(h, r + (kepala ?? 0.3)), arah: [dx, 0, dz], ukuran: [0.3, 0.16, 0.3].map((v) => v * (besar ?? 1)) })),
  ];
};

const DELTOID = ['acromial_part_of_deltoid_muscle', 'clavicular_part_of_deltoid_muscle', 'scapular_spinal_part_of_deltoid_muscle'];
const HAMSTRING = ['long_head_of_biceps_femoris', 'semitendinosus_muscle', 'semimembranosus_muscle'];
const BETIS = ['medial_head_of_gastrocnemius', 'lateral_head_of_gastrocnemius', 'soleus_muscle'];
const kencang = (pada, titik, radius) => pada.flatMap((o) => [{ tipe: 'bengkak', pada: [o], titik, radius, tebal: 0.12, warna: MERAH, radiusWarna: radius * 1.3, kuat: 0.85 }]);

export const BARU = {
  'femur-pascaoperasi': {
    regio: 'paha', lapis: ['tulang', 'implan'], hanya: ['femur', 'hip_bone', 'tibia', 'fibula', 'patella'], kamera: { pusat: [-9.6, 60, 4], arah: [-0.8, 0.05, 1], jarak: 64 },
    efek: [...patah(['femur'], [-10, 63, 5], [0.35, 1, 0.1], { lebar: 0.05, panas: 2 }), ...pelat({ tulang: 'femur', a: [-9.85, 63, 5.1], s: [-0.096, -0.02], d: [-1, 0.35], r: 1.15, lebar: 0.62, y: [54.5, 71.5], sekrup: [55.8, 58.2, 60.6, 65.4, 67.8, 70.2], kepala: 0.42, besar: 1.7 })],
    label: [['femur', '', [-10.6, 74, 6]], ['patella', '', [-9.4, 45, 7.4]], ['femur', '', [-9.1, 62.7, 6.4], true], ['implan_pelat', '', [-11.8, 69, 5.6], true], ['implan_sekrup_1', '', [-10.9, 55.8, 5.9], true]],
  },
  'humerus-pascaoperasi': {
    regio: 'lenganatas', lapis: ['tulang', 'implan'], hanya: ['humerus', 'scapula', 'clavicle', 'radius', 'ulna'], kamera: { pusat: [-18.8, 126.5, 2], arah: [-0.7, 0.05, 1], jarak: 50 },
    efek: [...patah(['humerus'], [-20.1, 126, 2], [0.4, 1, 0.1], { lebar: 0.04, panas: 1.6 }), ...pelat({ tulang: 'humerus', a: [-20.1, 126, 2], s: [0.15, 0.14], d: [-0.6, 0.8], r: 1, lebar: 0.5, y: [119.6, 132.4], sekrup: [120.6, 122.5, 124.4, 127.6, 129.5, 131.4], kepala: 0.42, besar: 1.4 })],
    label: [['humerus', '', [-19, 135.4, 3.8]], ['scapula', '', [-12, 131, -1.9]], ['humerus', '', [-19.3, 125.7, 2.7], true], ['implan_pelat', '', [-20.1, 130.5, 3.7], true], ['implan_sekrup_1', '', [-21.6, 120.6, 2.4], true]],
  },
  'ulna-pascaoperasi': {
    regio: 'lenganbawah', lapis: ['tulang', 'implan'], hanya: ['humerus', 'radius', 'ulna', ...PERGELANGAN], kamera: { pusat: [-23.6, 101, 3], arah: [0.75, 0.05, -1], jarak: 40 },
    efek: [...patah(['ulna'], [-23.2, 101.2, 2.4], [0.1, 1, -0.2], { lebar: 0.04, panas: 1.4 }), ...pelat({ tulang: 'ulna', a: [-23.1, 102, 2.2], s: [0.13, -0.29], d: [0.6, -0.8], r: 0.62, lebar: 0.33, y: [96.8, 105.8], sekrup: [97.7, 99, 100.2, 102.4, 103.7, 105], kepala: 0.34, besar: 1.05 })],
    label: [['ulna', '', [-21.4, 110.6, -0.2]], ['radius', '', [-26, 96, 4]], ['ulna', '', [-22.8, 101.2, 1.8], true], ['implan_pelat', '', [-22.45, 103.05, 1.2], true], ['implan_sekrup_1', '', [-23.4, 97.6, 3], true]],
  },
  'lumbal-pascaoperasi': {
    regio: 'lumbal', lapis: ['tulang', 'diskus', 'saraf'], hanya: ['vertebra_l2', 'vertebra_l3', 'vertebra_l4', 'vertebra_l5', 'sacrum', 'intervertebral_disc_l2_l3', 'intervertebral_disc_l3_l4', 'intervertebral_disc_l4_l5', 'intervertebral_disc_l5_s1', 'cauda_equina'],
    kamera: { pusat: [0, 101, 2], arah: [-1, 0.18, -0.62], jarak: 36 },
    efek: [{ tipe: 'warna', pada: ['vertebra_l4', 'vertebra_l5'], titik: [0, 99.6, -0.4], radius: 3, warna: JINGGA, kuat: 0.95 }, { tipe: 'warna', pada: ['intervertebral_disc_l4_l5'], titik: [-1, 99.8, 3], radius: 3, warna: JINGGA, kuat: 0.9 }],
    label: [['vertebra_l3', '', [-2.4, 104.6, 4]], ['intervertebral_disc_l3_l4', '', [-2.4, 103, 4.6]], ['cauda_equina', '', [-2.6, 101.6, 2.4]], ['vertebra_l4', '', [-1, 101.1, -1], true]],
  },
  'tendinitis-kaki': {
    regio: 'betis', lapis: ['tulang', 'otot'], hanya: ['tibia', 'fibula', ...KAKI, 'tibialis_anterior_muscle', 'fibularis_longus_muscle', 'calcaneal_tendon', 'soleus_muscle'], kamera: { pusat: [-9, 9, 3], arah: [-1, 0.16, 0.35], jarak: 48 },
    efek: [
      { tipe: 'bengkak', pada: ['calcaneal_tendon'], titik: [-7.8, 9, -2.4], radius: 2.4, tebal: 0.18, warna: MERAH, radiusWarna: 3.6, kuat: 0.95 },
      { tipe: 'bengkak', pada: ['fibularis_longus_muscle'], titik: [-10, 6.4, -0.6], radius: 2.2, tebal: 0.16, warna: MERAH, radiusWarna: 3.4, kuat: 0.95 },
      { tipe: 'bengkak', pada: ['tibialis_anterior_muscle'], titik: [-7, 8.6, 3.6], radius: 2.4, tebal: 0.16, warna: MERAH, radiusWarna: 3.8, kuat: 0.95 },
    ],
    label: [['fibula', '', [-10.6, 7.6, 1]], ['calcaneus', '', [-9.4, 3.5, -2]], ['calcaneal_tendon', '', [-8.2, 9.4, -2.6]], ['fibularis_longus_muscle', '', [-10.1, 5.4, 0.2]], ['tibialis_anterior_muscle', '', [-7.4, 9.4, 4]]],
  },
  'sprain-jari-kaki': {
    regio: 'jarikaki', lapis: ['tulang', 'ligamen'], sembunyi: ['articular_capsules_of_metatarsophalangeal_joints', 'ligamen_plantar_ibu_jari_kaki'], kamera: { pusat: [-10, 1.8, 15], arah: [0, 1, 0.32], jarak: 21 },
    efek: [
      { tipe: 'putar', pada: ['middle_phalanx_of_second_finger_of_foot', 'distal_phalanx_of_second_finger_of_foot', 'ligamen_ruas_ujung_jari_kaki'], titik: [-10.3, 1.65, 16.4], arah: [0, 1, 0], sudut: -16 },
      { tipe: 'bengkak', pada: ['collateral_interphalangeal_ligaments_of_foot'], titik: [-9.5, 1.7, 16.5], radius: 0.6, tebal: 0.07, warna: MERAH, radiusWarna: 0.8, kuat: 1 },
      { tipe: 'warna', pada: ['proximal_phalanx_of_second_finger_of_foot', 'middle_phalanx_of_second_finger_of_foot'], titik: [-9.6, 1.8, 16.4], radius: 0.8, warna: MERAH, kuat: 0.85 },
    ],
    label: [['first_metatarsal_bone', '', [-7.2, 3, 12.6]], ['proximal_phalanx_of_second_finger_of_foot', '', [-9.6, 2.2, 15]], ['middle_phalanx_of_second_finger_of_foot', '', [-10.1, 1.8, 17]], ['collateral_interphalangeal_ligaments_of_foot', '', [-9.5, 1.7, 16.5], true]],
  },
  'turf-toe': {
    regio: 'jarikaki', lapis: ['tulang', 'ligamen'], tampil: ['sesamoid_bones_of_foot'], sembunyi: ['articular_capsules_of_metatarsophalangeal_joints', 'collateral_metatarsophalangeal_ligaments', 'collateral_interphalangeal_ligaments_of_foot', 'ligamen_ruas_ujung_jari_kaki', ...JARI.slice(1).flatMap((n) => [`${n}_metatarsal_bone`, ...ruas(n, 'foot')])],
    kamera: { pusat: [-7.2, 3, 12.6], arah: [1, -0.12, 0.12], jarak: 20 },
    efek: [
      { tipe: 'putar', pada: ruas('first', 'foot'), titik: [-7.1, 2.6, 12.9], arah: [1, 0, 0], sudut: -42 },
      { tipe: 'bengkak', pada: ['ligamen_plantar_ibu_jari_kaki'], titik: [-7.3, 1.6, 12.9], radius: 1.2, tebal: 0.08, warna: MERAH, radiusWarna: 1.8, kuat: 1 },
      { tipe: 'putar', pada: ['ligamen_plantar_ibu_jari_kaki'], titik: [-7.1, 2.6, 12.9], arah: [1, 0, 0], sudut: -30, dariArah: [0, 0, 1, 12.6, 13.6] },
      { tipe: 'warna', pada: ['first_metatarsal_bone', 'proximal_phalanx_of_first_finger_of_foot'], titik: [-7.2, 1.8, 13.2], radius: 1, warna: MERAH, kuat: 0.8 },
    ],
    label: [['first_metatarsal_bone', '', [-6.8, 3.6, 10.4]], ['proximal_phalanx_of_first_finger_of_foot', '', [-7.2, 2.4, 15]], ['sesamoid_bones_of_foot', '', [-6.8, 1.2, 12.4]], ['ligamen_plantar_ibu_jari_kaki', '', [-7.1, 1.5, 13.2], true]],
  },
  'saraf-aksilaris': {
    regio: 'lenganatas', lapis: ['tulang', 'otot', 'saraf'], hanya: ['humerus', 'scapula', 'clavicle', 'axillary_nerve', ...DELTOID], redup: ['clavicular_part_of_deltoid_muscle'], kamera: { pusat: [-15.6, 134.6, 2], arah: [-0.32, 0.02, 1], jarak: 38 },
    efek: [
      { tipe: 'bengkak', pada: ['axillary_nerve'], titik: [-15, 136, 2.6], radius: 3, tebal: 0.1, warna: MERAH, radiusWarna: 8, kuat: 1 },
      ...DELTOID.map((o) => ({ tipe: 'warna', pada: [o], titik: [-19, 134, 2], radius: 22, warna: '#c9bdb0', kuat: 0.9 })),
    ],
    label: [['humerus', '', [-19.2, 128.4, 3.4]], ['clavicle', '', [-10, 141.4, 5]], ['acromial_part_of_deltoid_muscle', '', [-22, 133, 3]], ['axillary_nerve', '', [-14.6, 136.4, 2.8], true]],
  },
  'strain-pergelangan': {
    regio: 'lenganbawah', lapis: ['tulang', 'otot'], sembunyi: ['extensor_retinaculum_of_wrist'], kamera: { pusat: [-26, 92, 4.6], arah: [-0.55, 0.16, -1], jarak: 44 },
    efek: [{ tipe: 'bengkak', pada: ['extensor_carpi_radialis_brevis', 'extensor_carpi_radialis_longus', 'extensor_digitorum'], titik: [-27, 91.6, 4.4], radius: 3.2, tebal: 0.14, warna: MERAH, radiusWarna: 5, kuat: 1 }],
    label: [['extensor_carpi_radialis_brevis', '', [-26.9, 100, 2.2]], ['extensor_digitorum', '', [-25.4, 100, 0.4]], ['radius', '', [-28.4, 87.6, 6]], ['ulna', '', [-24, 90, 5.4]], ['extensor_digitorum', '', [-25.9, 92, 3.2], true]],
  },
  'sprain-jari-tangan': {
    regio: 'jaritangan', lapis: ['tulang', 'ligamen'], kamera: { pusat: [-28, 75.4, 10.6], arah: [0, -0.5, -1], jarak: 25 },
    efek: [
      { tipe: 'putar', pada: ['middle_phalanx_of_third_finger_of_hand', 'distal_phalanx_of_third_finger_of_hand', 'ligamen_ruas_ujung_jari_tengah'], titik: [-28.1, 73.3, 11.4], arah: [0, -0.6, -0.8], sudut: 15 },
      { tipe: 'bengkak', pada: ['collateral_interphalangeal_ligaments_of_hand'], titik: [-27.5, 73.1, 11.5], radius: 0.6, tebal: 0.08, warna: MERAH, radiusWarna: 0.8, kuat: 1 },
      { tipe: 'warna', pada: ['proximal_phalanx_of_third_finger_of_hand', 'middle_phalanx_of_third_finger_of_hand'], titik: [-27.6, 73.1, 11.3], radius: 0.8, warna: MERAH, kuat: 0.85 },
    ],
    label: [['third_metacarpal_bone', '', [-27.1, 79, 8]], ['proximal_phalanx_of_third_finger_of_hand', '', [-28, 75.4, 9.8]], ['middle_phalanx_of_third_finger_of_hand', '', [-28.3, 72.2, 11.8]], ['collateral_interphalangeal_ligaments_of_hand', '', [-27.5, 73.1, 11.4], true]],
  },
  'sprain-ibu-jari': {
    regio: 'jaritangan', lapis: ['tulang', 'ligamen'], kamera: { pusat: [-30, 80, 10], arah: [-0.35, 0.3, -1], jarak: 22 },
    efek: [
      { tipe: 'putar', pada: [...ruas('first', 'hand'), 'ligamen_ruas_ibu_jari'], titik: [-31.6, 81.4, 10.2], arah: [0.35, -0.3, 1], sudut: -16 },
      { tipe: 'bengkak', pada: ['collateral_metacarpophalangeal_ligaments'], titik: [-31, 80.8, 9.8], radius: 0.7, tebal: 0.08, warna: MERAH, radiusWarna: 1, kuat: 1 },
      { tipe: 'warna', pada: ['first_metacarpal_bone', 'proximal_phalanx_of_first_finger_of_hand'], titik: [-31.1, 81, 9.8], radius: 0.9, warna: MERAH, kuat: 0.85 },
    ],
    label: [['first_metacarpal_bone', '', [-30, 83, 9]], ['proximal_phalanx_of_first_finger_of_hand', '', [-32, 80, 10.8]], ['second_metacarpal_bone', '', [-28.6, 80.6, 8]], ['collateral_metacarpophalangeal_ligaments', '', [-31, 80.8, 9.7], true]],
  },
  'strain-pektoralis': {
    regio: 'dadadepan', lapis: ['tulang', 'otot', 'ligamen'], sembunyi: ['pectoralis_minor_muscle'], kamera: { pusat: [-10, 131.4, 9], arah: [-0.42, 0.05, 1], jarak: 54 },
    efek: robekan('sternocostal_head_of_pectoralis_major_muscle', [-14, 131.8, 11.6], [0.8, -0.35, 0.5], 1.8),
    label: [['clavicular_head_of_pectoralis_major_muscle', '', [-9, 138.6, 9.4]], ['sternocostal_head_of_pectoralis_major_muscle', '', [-6, 129, 16.6]], ['humerus', '', [-19.4, 126, 3]], ['sternocostal_head_of_pectoralis_major_muscle', '', [-14, 131.8, 11.8], true]],
  },
  'strain-biseps': {
    regio: 'lenganatas', lapis: ['tulang', 'otot'], sembunyi: [...DELTOID, 'teres_minor_muscle', 'teres_major_muscle', 'coracobrachialis_muscle'], kamera: { pusat: [-20, 121, 3], arah: [-0.25, 0.05, 1], jarak: 66 },
    efek: robekan('biseps_luar', [-21.6, 121.4, 5.4], [0.15, 1, 0], 1.6),
    label: [['biseps_luar', '', [-20.4, 127.4, 5.4]], ['biseps_dalam', '', [-17.6, 128, 5.4]], ['radius', '', [-24.4, 105.6, 3.6]], ['humerus', '', [-19.2, 136.6, 3.6]], ['biseps_luar', '', [-21.6, 121.4, 5.8], true]],
  },
  'hamstring-kencang': {
    regio: 'paha', lapis: ['tulang', 'otot'], tampil: ['semitendinosus_muscle'], hanya: ['hip_bone', 'femur', 'tibia', 'fibula', ...HAMSTRING], kamera: { pusat: [-8, 60, 1], arah: [-0.12, 0.05, -1], jarak: 88 },
    efek: kencang(HAMSTRING, [-7.6, 62, -1], 15),
    label: [['hip_bone', '', [-5.4, 81, 0.6]], ['femur', '', [-13, 80, 3]], ['long_head_of_biceps_femoris', '', [-10, 60, -2.2]], ['semitendinosus_muscle', '', [-5.4, 60, -2.2]], ['tibia', '', [-7.6, 40.5, 0]]],
  },
  'betis-kencang': {
    regio: 'betis', lapis: ['tulang', 'otot'], hanya: ['femur', 'tibia', 'fibula', ...KAKI, ...BETIS, 'calcaneal_tendon'], kamera: { pusat: [-8, 23, 0], arah: [-0.45, 0.05, -1], jarak: 104 },
    efek: kencang(BETIS, [-8, 34, -3], 11),
    label: [['medial_head_of_gastrocnemius', '', [-5.6, 34, -4]], ['lateral_head_of_gastrocnemius', '', [-11, 34, -4]], ['soleus_muscle', '', [-11.6, 20, -1.6]], ['calcaneal_tendon', '', [-7.6, 10, -2.6]], ['calcaneus', '', [-8, 3.6, -3.6]]],
  },
};
BARU['atfl-pascaoperasi'] = {
  regio: 'kaki', lapis: ['tulang', 'ligamen', 'implan'], sembunyi: ['plantar_aponeurosis'], kamera: { pusat: [-9.6, 6, 1.6], arah: [-0.85, 0.25, 0.55], jarak: 22 },
  efek: [
    { tipe: 'warna', pada: ['anterior_talofibular_ligament'], titik: [-9.6, 6.7, 1.8], radius: 1, warna: JINGGA, kuat: 0.9 },
    // dua benang menyilang di atas ligamen, simpulnya di tulang
    ...[[[-10.45, 7.1, 1.35], [-9.8, 6.95, 2.2], [-9, 6.35, 2.55]], [[-10.45, 6.35, 1.35], [-9.8, 6.7, 2.2], [-9, 7.1, 2.55]]].flatMap((jalur, i) => [
      { tipe: 'tanam', id: `jahitan_ligamen_${i * 3 + 1}`, bentuk: 'tabung', jalur, tebal: 0.075 },
      { tipe: 'tanam', id: `jahitan_ligamen_${i * 3 + 2}`, bentuk: 'bola', titik: jalur[0], ukuran: [0.15, 0.15, 0.15] },
      { tipe: 'tanam', id: `jahitan_ligamen_${i * 3 + 3}`, bentuk: 'bola', titik: jalur[2], ukuran: [0.15, 0.15, 0.15] },
    ]),
  ],
  label: [['fibula', '', [-10.8, 8.8, 0.8]], ['talus', '', [-8.8, 7.6, 3.2]], ['calcaneus', '', [-9.4, 3.5, -1]], ['jahitan_ligamen_1', '', [-9.8, 6.9, 2.25], true]],
};
