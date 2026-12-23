// Panggul, paha, lutut, dan kaki. Cara menulis kasus: lihat awal ../kasus.js.
import { MERAH, JINGGA, KUSAM } from './warna';

const STRAIN = [
  { kode: 'I', arti: 'Sedikit serat robek; kekuatan hampir normal.', n: { r: 0, w: 0, s: 0.7, l: 3, nama: 'Robekan serat kecil' } },
  { kode: 'II', arti: 'Robekan sebagian; kekuatan jelas menurun.', n: { r: 2, w: 0.4, s: 0.85, l: 4, nama: 'Robekan sebagian' } },
  { kode: 'III', arti: 'Robekan total; fungsi otot hilang, celah dapat teraba.', n: { r: 12, w: 1.1, s: 0.75, l: 5, nama: 'Robekan total' } },
];
const strain = (n, pada, titik, arah) => [
  { tipe: 'warna', pada, titik, radius: n.l, warna: n.w ? MERAH : JINGGA, kuat: n.s },
  { tipe: 'robek', pada, titik, arah, radius: n.r || 1, lebar: n.w },
  { tipe: 'bengkak', pada, titik, radius: 3, tebal: 0.2 },
];
const TULANG_KAKI = ['talus', 'calcaneus', 'navicular_bone', 'cuboid_bone', 'medial_cuneiform_bone', 'intermediate_cuneiform_bone', 'lateral_cuneiform_bone', ...['first', 'second', 'third', 'fourth', 'fifth'].map((n) => `${n}_metatarsal_bone`)];

export const TUNGKAI = [
  {
    id: 'piriformis', regio: 'panggul', nama: 'Sindrom piriformis', judul: 'Sindrom Piriformis', sub: 'Iritasi N. iskiadikus di bokong', sakit: 'Spasme',
    desc: 'Otot piriformis tegang dan menebal, lalu menekan N. iskiadikus yang keluar tepat di bawahnya.',
    clin: [['Nyeri', 'Bokong dalam, dapat menjalar ke belakang paha; bertambah saat duduk lama.'], ['Tanda', 'Nyeri tekan di foramen iskiadikus mayus; singkirkan penyebab dari lumbal.'], ['Tes', 'FAIR, Pace, seated piriformis stretch.']],
    lapis: ['tulang', 'otot', 'saraf', 'ligamen'], sembunyi: ['gluteus_maximus_muscle', 'gluteus_medius_muscle', 'gluteus_minimus_muscle'], kamera: { pusat: [-7.5, 87.5, 0], arah: [-0.3, 0.12, -1], jarak: 50 },
    efek: [
      { tipe: 'bengkak', pada: ['piriformis_muscle'], titik: [-7.5, 89, 0], radius: 4.5, tebal: 0.45, warna: MERAH, radiusWarna: 5.5, kuat: 0.7 },
      { tipe: 'warna', pada: ['sciatic_nerve'], titik: [-7, 87, -0.6], radius: 5, warna: MERAH, kuat: 0.9 },
    ],
    label: [['piriformis_muscle', 'M. piriformis', [-9, 88.6, 0]], ['sciatic_nerve', 'N. iskiadikus', [-7.5, 79, -1]], ['femur', 'Trokanter mayor', [-14, 85, 1]], ['sacrum', 'Sakrum', [-3, 91, -3.5]], ['quadratus_femoris_muscle', 'M. kuadratus femoris', [-10, 81, 0]]],
  },
  {
    id: 'oa-panggul', regio: 'panggul', nama: 'Osteoartritis panggul', judul: 'Osteoartritis Panggul', sub: 'Sendi koksofemoral', sakit: 'Osteoartritis',
    grade: {
      sistem: 'Kellgren-Lawrence', awal: 2, daftar: [
        { kode: '1', arti: 'Penyempitan celah sendi meragukan, kemungkinan osteofit.', n: { g: 0.05, o: 0.12, s: 0.35 } },
        { kode: '2', arti: 'Osteofit jelas, kemungkinan penyempitan celah sendi.', n: { g: 0.35, o: 0.3, s: 0.55 } },
        { kode: '3', arti: 'Osteofit sedang, celah sendi jelas menyempit, sklerosis.', n: { g: 0.8, o: 0.5, s: 0.75 } },
        { kode: '4', arti: 'Osteofit besar, celah sendi nyaris hilang, deformitas tulang.', n: { g: 1.3, o: 0.85, s: 0.95 } },
      ],
    },
    desc: 'Kartilago sendi panggul menipis, celah sendi menyempit, dan osteofit tumbuh di tepi kaput femur dan asetabulum.',
    clin: [['Nyeri', 'Lipat paha, dapat menjalar ke paha depan hingga lutut.'], ['Tanda', 'Kaku pagi kurang dari 60 menit; rotasi internal terbatas lebih dulu.'], ['Tes', 'FABER, hip scour, rotasi internal pasif.']],
    lapis: ['tulang', 'diskus'], kamera: { pusat: [-9, 86, 4], arah: [-0.45, 0.05, 1], jarak: 46 },
    efek: (n) => [
      { tipe: 'geser', pada: ['femur'], arah: [0.12 * n.g, 0.22 * n.g, 0] },
      { tipe: 'osteofit', pada: ['femur'], titik: [-9.6, 86, 4.4], radius: 2.6, tebal: n.o, warna: MERAH, radiusWarna: 3, kuat: n.s },
      { tipe: 'osteofit', pada: ['hip_bone'], titik: [-9, 87.5, 5], radius: 3, tebal: n.o * 0.9, warna: MERAH, radiusWarna: 3, kuat: n.s },
      { tipe: 'warna', pada: ['acetabular_labrum'], titik: [-8.5, 86.5, 5], radius: 5, warna: JINGGA, kuat: n.s },
    ],
    label: (n) => [['hip_bone', 'Tulang panggul', [-9, 95, 7]], ['femur', 'Femur', [-12.6, 80, 3]], ['acetabular_labrum', 'Labrum asetabulum', [-9.5, 88, 5]], ['femur', n.o > 0.2 ? 'Osteofit' : 'Osteofit meragukan', [-10.4, 86.4, 5], true]],
  },
  {
    id: 'gtps', regio: 'panggul', nama: 'Bursitis trokanterika', judul: 'Bursitis Trokanterika', sub: 'Greater trochanteric pain syndrome', sakit: 'Radang',
    desc: 'Bursa di atas trokanter mayor meradang, umumnya bersama tendinopati gluteus medius dan minimus.',
    clin: [['Nyeri', 'Sisi luar panggul, bertambah saat berbaring miring, naik tangga, atau berdiri satu kaki.'], ['Tanda', 'Nyeri tekan tepat di trokanter mayor; dapat disertai Trendelenburg.'], ['Tes', 'Single leg stance 30 detik, FADER-R, FABER.']],
    lapis: ['tulang', 'otot', 'bursa'], sembunyi: ['gluteus_maximus_muscle', 'quadratus_femoris_muscle', 'obturator_internus', 'superior_gemellus_muscle', 'inferior_gemellus_muscle'], kamera: { pusat: [-11.5, 87, 2.5], arah: [-1, 0.12, -0.15], jarak: 46 },
    efek: [
      { tipe: 'bengkak', pada: ['trochanteric_bursa_of_gluteus_maximus_muscle', 'subcutaneous_trochanteric_bursa', 'trochanteric_bursa_of_gluteus_medius_muscle'], tebal: 0.3, titik: [-14, 83.6, 2], radiusWarna: 6, warna: MERAH, kuat: 0.9 },
      { tipe: 'warna', pada: ['gluteus_medius_muscle', 'gluteus_minimus_muscle'], titik: [-14.4, 84.8, 2.6], radius: 2.8, warna: MERAH, kuat: 0.8 },
    ],
    label: [['gluteus_medius_muscle', 'M. gluteus medius', [-13, 92, 1]], ['trochanteric_bursa_of_gluteus_maximus_muscle', 'Bursa trokanterika', [-13.6, 83.2, 1]], ['femur', 'Femur', [-13.4, 78, 2]], ['gluteus_medius_muscle', 'Tendinopati gluteus', [-14.7, 85, 2.2], true]],
  },
  {
    id: 'acl', regio: 'lutut', nama: 'Robekan ACL', judul: 'Robekan ACL', sub: 'Ligamen krusiatum anterior', sakit: 'Cedera',
    grade: {
      sistem: 'Derajat sprain', awal: 2, daftar: [
        { kode: 'I', arti: 'Serat teregang tanpa instabilitas.', n: { r: 0, w: 0, g: 0, s: 0.7, nama: 'ACL teregang' } },
        { kode: 'II', arti: 'Robekan sebagian.', n: { r: 0.75, w: 0.2, g: 0.15, s: 0.8, nama: 'Robekan sebagian' } },
        { kode: 'III', arti: 'Robekan total; lutut tidak stabil.', n: { r: 4, w: 0.22, g: 0.35, s: 0, nama: 'Robekan total ACL' } },
      ],
    },
    desc: 'ACL robek, sehingga tibia dapat bergeser ke depan dan lutut tidak stabil saat berputar.',
    clin: [['Mekanisme', 'Umumnya tanpa kontak: mendarat, berhenti mendadak, atau berputar; sering terdengar bunyi "pop".'], ['Tanda', 'Bengkak cepat dalam beberapa jam, lutut terasa goyah.'], ['Tes', 'Lachman, anterior drawer, pivot shift.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['patella', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament'], potong: { pada: ['femur'], sisi: 1, x: -7.75, z: 99, y: [0, 200] },
    redup: ['posterior_cruciate_ligament'],
    kamera: { pusat: [-7.6, 43.6, 2], arah: [0.62, 0.3, 0.85], jarak: 25 },
    efek: (n) => [
      { tipe: 'warna', pada: ['anterior_cruciate_ligament'], titik: [-7.3, 43.6, 1.8], radius: 1.9, warna: n.r ? MERAH : JINGGA, kuat: n.s },
      { tipe: 'robek', pada: ['anterior_cruciate_ligament'], titik: n.r > 1 ? [-7.4, 43.8, 2.4] : [-7.1, 43.9, 2.8], arah: [-0.45, 0.74, -0.5], radius: n.r || 1, lebar: n.w },
      { tipe: 'geser', pada: ['tibia', 'fibula', 'medial_meniscus', 'lateral_meniscus', 'transverse_ligament_of_knee'], arah: [0, 0, n.g] },
      { tipe: 'geser', pada: ['anterior_cruciate_ligament', 'posterior_cruciate_ligament', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament', 'fibular_collateral_ligament'], arah: [0, 0, n.g], dariY: [45.6, 42.4] },
    ],
    label: (n) => [['femur', 'Femur', [-8, 49, 5]], ['tibia', 'Tibia', [-8, 38, 4]], ['anterior_cruciate_ligament', 'ACL', [-6.9, 42.9, 3.1]], ['posterior_cruciate_ligament', 'PCL', [-6.7, 44.6, 1.6]], ['anterior_cruciate_ligament', n.nama, [-7.4, 43.8, 2.4], true], ['medial_meniscus', 'Meniskus medial', [-5, 43, 3]]],
  },
  {
    id: 'meniskus', regio: 'lutut', nama: 'Robekan meniskus', judul: 'Robekan Meniskus', sub: 'Meniskus medial, tanduk posterior', sakit: 'Cedera',
    grade: {
      sistem: 'Grade MRI (Stoller)', awal: 2, daftar: [
        { kode: '1', arti: 'Sinyal berbentuk titik di dalam meniskus, belum mencapai permukaan.', n: { w: 0, r: 0.8, s: 0.6, nama: 'Degenerasi awal' } },
        { kode: '2', arti: 'Sinyal berbentuk garis, belum mencapai permukaan sendi.', n: { w: 0, r: 1.8, s: 0.85, nama: 'Degenerasi linear' } },
        { kode: '3', arti: 'Sinyal mencapai permukaan sendi: robekan sejati.', n: { w: 0.14, r: 1.7, s: 0.8, nama: 'Robekan' } },
      ],
    },
    desc: 'Meniskus medial robek di bagian belakang, area yang paling sering menerima beban jepit saat lutut menekuk dan berputar.',
    clin: [['Nyeri', 'Garis sendi medial, bertambah saat jongkok atau berputar.'], ['Tanda', 'Bengkak bertahap, bunyi klik, atau lutut terkunci.'], ['Tes', 'McMurray, Thessaly, nyeri tekan garis sendi.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['femur', 'patella', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament', 'fibular_collateral_ligament'], kamera: { pusat: [-7.6, 42.6, 1.8], arah: [0.35, 0.95, 0.75], jarak: 27 },
    efek: (n) => [
      { tipe: 'robek', pada: ['medial_meniscus'], titik: [-5, 42.7, 0.4], arah: [0.75, 0, 0.66], radius: 2.4, lebar: n.w },
      { tipe: 'warna', pada: ['medial_meniscus'], titik: [-5, 42.7, 0.4], radius: n.r, warna: n.w ? MERAH : JINGGA, kuat: n.s },
    ],
    label: (n) => [['medial_meniscus', 'Meniskus medial', [-4.6, 43, 2.6]], ['lateral_meniscus', 'Meniskus lateral', [-10.6, 43.2, 2.4]], ['anterior_cruciate_ligament', 'ACL', [-7.3, 43.6, 2.6]], ['posterior_cruciate_ligament', 'PCL', [-7, 43.4, 0.6]], ['tibia', 'Tibia', [-7.5, 40, 5.4]], ['medial_meniscus', n.nama, [-5, 42.9, 0.5], true]],
  },
  {
    id: 'oa-lutut', regio: 'lutut', nama: 'Osteoartritis lutut', judul: 'Osteoartritis Lutut', sub: 'Dominan kompartemen medial', sakit: 'Osteoartritis',
    grade: {
      sistem: 'Kellgren-Lawrence', awal: 2, daftar: [
        { kode: '1', arti: 'Penyempitan celah sendi meragukan, kemungkinan osteofit.', n: { g: 0.06, o: 0.12, s: 0.3 } },
        { kode: '2', arti: 'Osteofit jelas, kemungkinan penyempitan celah sendi.', n: { g: 0.22, o: 0.35, s: 0.45 } },
        { kode: '3', arti: 'Osteofit sedang, celah sendi jelas menyempit, sklerosis.', n: { g: 0.5, o: 0.65, s: 0.6 } },
        { kode: '4', arti: 'Osteofit besar, celah sendi nyaris hilang, deformitas tulang.', n: { g: 0.8, o: 1.1, s: 0.8 } },
      ],
    },
    desc: 'Kartilago menipis, celah sendi medial menyempit, dan osteofit tumbuh di tepi sendi. Meniskus ikut terjepit dan aus.',
    clin: [['Nyeri', 'Saat menumpu, naik turun tangga, atau berdiri dari duduk.'], ['Tanda', 'Kaku pagi kurang dari 30 menit, krepitasi, dapat tampak varus.'], ['Tes', 'Nyeri tekan garis sendi, ROM, 30-second chair stand.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament'], kamera: { pusat: [-7.6, 43.6, 2.5], arah: [0.3, 0.04, 1], jarak: 34 },
    efek: (n) => [
      { tipe: 'dorong', pada: ['femur'], titik: [-5, 44.5, 2.4], arah: [0, -n.g, 0], radius: 5 },
      { tipe: 'osteofit', pada: ['femur'], titik: [-4, 44, 3], radius: 2.6, tebal: n.o, warna: MERAH, radiusWarna: 2.6, kuat: n.s },
      { tipe: 'osteofit', pada: ['tibia'], titik: [-4.2, 41.8, 3], radius: 2.6, tebal: n.o, warna: MERAH, radiusWarna: 2.6, kuat: n.s },
      { tipe: 'warna', pada: ['medial_meniscus'], titik: [-5, 43, 2], radius: 4, warna: JINGGA, kuat: n.s },
    ],
    label: (n) => [['femur', 'Femur', [-8, 49, 5]], ['patella', 'Patela', [-8.4, 44.6, 7]], ['tibia', 'Tibia', [-8, 38, 4]], ['medial_meniscus', n.g > 0.3 ? 'Celah sendi menyempit' : 'Celah sendi medial', [-4.3, 43, 3], n.g > 0.3], ['tibia', n.o > 0.2 ? 'Osteofit' : 'Osteofit meragukan', [-3.8, 41.6, 3.2], true]],
  },
  {
    id: 'tendinopati-patela', regio: 'lutut', nama: 'Tendinopati patela', judul: 'Tendinopati Patela', sub: "Jumper's knee", sakit: 'Tendinopati',
    grade: {
      sistem: 'Kontinum tendon (Cook dan Purdam)', awal: 1, daftar: [
        { kode: 'Reaktif', arti: 'Tendon menebal merata akibat beban mendadak; masih reversibel.', n: { b: 0.7, w: JINGGA, r: 0 } },
        { kode: 'Disrepair', arti: 'Struktur kolagen mulai terganggu.', n: { b: 1, w: MERAH, r: 0 } },
        { kode: 'Degeneratif', arti: 'Struktur rusak menetap, risiko robek meningkat.', n: { b: 1.25, w: MERAH, r: 0.07 } },
      ],
    },
    desc: 'Tendon patela mengalami degenerasi di kutub bawah patela akibat beban lompat dan mendarat berulang.',
    clin: [['Nyeri', 'Kutub bawah patela saat melompat, berlari, atau jongkok.'], ['Tanda', 'Nyeri terlokalisir dan bertambah sesuai beban pada tendon.'], ['Tes', 'Single leg decline squat, nyeri tekan kutub bawah patela.']],
    lapis: ['tulang', 'otot', 'diskus'], sembunyi: ['iliotibial_tract'], kamera: { pusat: [-8, 44, 3], arah: [-0.65, 0.1, 0.85], jarak: 38 },
    efek: (n) => [{ tipe: 'bengkak', pada: ['rectus_femoris_muscle'], titik: [-8.4, 41.6, 6.4], radius: 1.5, tebal: 0.25 * n.b, warna: n.w, radiusWarna: 2, kuat: 0.95 },
      { tipe: 'robek', pada: ['rectus_femoris_muscle'], titik: [-8.4, 41.7, 6.8], arah: [0.15, 1, 0], radius: 0.8, lebar: n.r }],
    label: [['rectus_femoris_muscle', 'Tendon kuadriseps', [-8.6, 48.5, 7]], ['patella', 'Patela', [-9.6, 44.6, 6.6]], ['tibia', 'Tuberositas tibia', [-8.5, 38, 5.4]], ['rectus_femoris_muscle', 'Tendinopati patela', [-8.4, 41.6, 6.7], true]],
  },
  {
    id: 'sprain-ankle', regio: 'kaki', nama: 'Sprain ankle lateral', judul: 'Sprain Ankle Lateral', sub: 'Ligamen talofibular anterior (ATFL)', sakit: 'Cedera',
    grade: {
      sistem: 'Derajat sprain', awal: 1, daftar: [
        { kode: 'I', arti: 'Ligamen teregang; sendi stabil.', n: { r: 0, w: 0, c: 0.25, nama: 'ATFL teregang' } },
        { kode: 'II', arti: 'Robekan sebagian; instabilitas ringan sampai sedang.', n: { r: 0.45, w: 0.16, c: 0.8, nama: 'Robekan sebagian ATFL' } },
        { kode: 'III', arti: 'Robekan total ATFL, umumnya bersama CFL; sendi tidak stabil.', n: { r: 1.8, w: 0.2, c: 0.9, total: true, nama: 'Robekan total ATFL' } },
      ],
    },
    desc: 'ATFL robek saat kaki terpuntir ke dalam (inversi dan plantarfleksi). CFL dapat ikut cedera pada derajat yang lebih berat.',
    clin: [['Nyeri', 'Depan bawah maleolus lateral, disertai bengkak dan memar.'], ['Tanda', 'Gunakan Ottawa ankle rules untuk menentukan perlunya foto.'], ['Tes', 'Anterior drawer ankle, talar tilt.']],
    lapis: ['tulang', 'ligamen'], sembunyi: ['plantar_aponeurosis'], kamera: { pusat: [-9.6, 6, 1.6], arah: [-0.85, 0.25, 0.55], jarak: 32 },
    efek: (n) => [
      { tipe: 'warna', pada: ['anterior_talofibular_ligament'], titik: [-9.7, 6.6, 1.7], radius: 1.4, warna: n.r ? MERAH : JINGGA, kuat: 0.8 },
      { tipe: 'robek', pada: ['anterior_talofibular_ligament'], titik: n.total ? [-9.7, 6.6, 1.7] : [-9.7, 6.95, 1.8], arah: [0.7, 0, 0.7], radius: n.r || 1, lebar: n.w },
      { tipe: 'warna', pada: ['calcaneofibular_ligament'], titik: [-9.8, 6, -0.4], radius: 1.8, warna: n.total ? MERAH : JINGGA, kuat: n.c },
      ...(n.total ? [{ tipe: 'robek', pada: ['calcaneofibular_ligament'], titik: [-9.8, 5.9, -0.4], arah: [0, 0.8, 0.6], radius: 1.8, lebar: 0.18 }] : []),
      { tipe: 'warna', pada: ['fibula', 'talus'], titik: [-9.8, 6.7, 1.6], radius: 1.3, warna: MERAH, kuat: 0.5 },
    ],
    label: (n) => [['fibula', 'Fibula (maleolus lateral)', [-11, 8.5, 0.6]], ['talus', 'Talus', [-8.6, 7.6, 3]], ['anterior_talofibular_ligament', n.nama, [-9.7, 6.7, 1.8], true], ['calcaneofibular_ligament', n.total ? 'Robekan CFL' : 'CFL', [-9.8, 5.8, -0.5]], ['calcaneus', 'Kalkaneus', [-9.4, 3.5, -1]]],
  },
  {
    id: 'plantar-fasciitis', regio: 'kaki', nama: 'Plantar fasciitis', judul: 'Plantar Fasciitis', sub: 'Fasia plantaris di tumit', sakit: 'Fasciitis',
    desc: 'Fasia plantaris mengalami iritasi dan degenerasi di perlekatannya pada tuberositas medial kalkaneus.',
    clin: [['Nyeri', 'Tumit bawah, paling terasa pada langkah pertama di pagi hari.'], ['Tanda', 'Nyeri tekan tuberositas medial kalkaneus; dorsofleksi ankle sering terbatas.'], ['Tes', 'Windlass test.']],
    lapis: ['tulang', 'ligamen'], kamera: { pusat: [-8.6, 4.4, 6.6], arah: [0.75, -0.5, 0.15], jarak: 48, hp: 1.8 },
    efek: [
      { tipe: 'bengkak', pada: ['plantar_aponeurosis'], titik: [-7.8, 1.6, -0.8], radius: 2.4, tebal: 0.2, warna: MERAH, radiusWarna: 4, kuat: 0.95 },
      { tipe: 'warna', pada: ['calcaneus'], titik: [-7.6, 1.8, -1.2], radius: 1.8, warna: MERAH, kuat: 0.75 },
    ],
    label: [['calcaneus', 'Kalkaneus', [-6.8, 4, -2]], ['plantar_aponeurosis', 'Fasia plantaris', [-8.5, 1.8, 6]], ['plantar_aponeurosis', 'Radang di tumit', [-7.6, 1.6, -0.6], true], ['first_metatarsal_bone', 'Metatarsal I', [-6.4, 3.4, 10]], ['navicular_bone', 'Navikular', [-5.6, 6, 5]]],
  },
  {
    id: 'achilles', regio: 'kaki', nama: 'Tendinopati Achilles', judul: 'Tendinopati Achilles', sub: 'Midportion, 2–6 cm di atas insersi', sakit: 'Tendinopati',
    grade: {
      sistem: 'Kontinum tendon (Cook dan Purdam)', awal: 1, daftar: [
        { kode: 'Reaktif', arti: 'Tendon menebal merata akibat beban mendadak; masih reversibel.', n: { b: 0.7, w: JINGGA, r: 0 } },
        { kode: 'Disrepair', arti: 'Struktur kolagen mulai terganggu.', n: { b: 1, w: MERAH, r: 0 } },
        { kode: 'Degeneratif', arti: 'Struktur rusak menetap, risiko robek meningkat.', n: { b: 1.25, w: MERAH, r: 0.07 } },
      ],
    },
    desc: 'Tendon Achilles menebal dan mengalami degenerasi 2–6 cm di atas perlekatannya pada kalkaneus.',
    clin: [['Nyeri', 'Belakang tumit saat mulai bergerak dan setelah aktivitas.'], ['Tanda', 'Penebalan tendon dan kaku pagi hari.'], ['Tes', 'Nyeri tekan midportion, Royal London Hospital test; Thompson untuk menyingkirkan ruptur.']],
    lapis: ['tulang', 'otot', 'bursa'], sembunyi: ['flexor_digitorum_brevis', 'abductor_hallucis', 'abductor_digiti_minimi_of_foot'], kamera: { pusat: [-8, 8.8, 0], arah: [-0.75, 0.12, -0.75], jarak: 48, hp: 1.5 },
    efek: (n) => [{ tipe: 'bengkak', pada: ['calcaneal_tendon'], titik: [-7.6, 9.2, -2.4], radius: 2.6, tebal: 0.32 * n.b, warna: n.w, radiusWarna: 3.4, kuat: 0.95 },
      { tipe: 'robek', pada: ['calcaneal_tendon'], titik: [-7.9, 9.2, -2.6], arah: [0.15, 1, 0], radius: 0.9, lebar: n.r }],
    label: [['calcaneal_tendon', 'Tendon Achilles', [-7.6, 14, -2.6]], ['calcaneus', 'Kalkaneus', [-8, 3.6, -3.4]], ['soleus_muscle', 'M. soleus', [-9.4, 17, -1.5]], ['calcaneal_tendon', 'Penebalan tendon', [-7.8, 9.2, -2.9], true], ['fibula', 'Fibula', [-11, 10, 0]]],
  },
  {
    id: 'sakroiliitis', regio: 'panggul', nama: 'Sakroiliitis', judul: 'Sakroiliitis', sub: 'Sendi sakroiliaka', sakit: 'Radang',
    grade: {
      sistem: 'Kriteria New York (foto)', awal: 1, daftar: [
        { kode: '1', arti: 'Perubahan meragukan.', n: { o: 0, s: 0.4 } },
        { kode: '2', arti: 'Erosi atau sklerosis kecil, lebar celah sendi belum berubah.', n: { o: 0.1, s: 0.7 } },
        { kode: '3', arti: 'Erosi dan sklerosis jelas, celah sendi berubah, atau ankilosis sebagian.', n: { o: 0.28, s: 0.9 } },
        { kode: '4', arti: 'Ankilosis total: sendi menyatu.', n: { o: 0.5, s: 0.75, g: [0.12, 0, 0] } },
      ],
    },
    desc: 'Sendi antara sakrum dan ilium meradang. Pada spondiloartritis, erosi dapat berlanjut sampai sendi menyatu.',
    clin: [['Nyeri', 'Bokong atau pinggang bawah satu sisi; nyeri malam dan kaku pagi lama mengarah ke inflamasi.'], ['Rujuk', 'Curiga spondiloartritis bila mulai di bawah 45 tahun dan membaik dengan gerak.'], ['Tes', 'Distraksi, kompresi, thigh thrust, sacral thrust, Gaenslen (3 positif atau lebih).']],
    lapis: ['tulang', 'ligamen'], tampil: ['interosseous_sacro_iliac_ligament'], sembunyi: ['sacrotuberous_ligament', 'sacrospinous_ligament'], kamera: { pusat: [-4.4, 92.5, 1.5], arah: [-0.12, 0.25, 1], jarak: 38 },
    efek: (n) => [
      { tipe: 'geser', pada: ['hip_bone', 'femur'], arah: n.g || [0, 0, 0] },
      { tipe: 'osteofit', pada: ['sacrum', 'hip_bone'], titik: [-4.6, 94, 2.6], radius: 2.6, tebal: n.o, warna: MERAH, radiusWarna: 3.4, kuat: n.s },
      { tipe: 'osteofit', pada: ['sacrum', 'hip_bone'], titik: [-4, 91.6, 0.8], radius: 2, tebal: n.o, warna: MERAH, radiusWarna: 2.6, kuat: n.s },
    ],
    label: (n) => [['sacrum', 'Sakrum', [-1, 93.5, 2]], ['hip_bone', 'Ilium', [-9, 96, 4]], ['sacrum', n.g ? 'Sendi menyatu' : 'Sendi sakroiliaka', [-4.4, 94, 2.8], true], ['femur', 'Femur', [-12.8, 82, 3]]],
  },
  {
    id: 'avn', regio: 'panggul', nama: 'Nekrosis avaskular kaput femur', judul: 'Nekrosis Avaskular', sub: 'Kaput femur', sakit: 'Nekrosis',
    grade: {
      sistem: 'Ficat-Arlet', awal: 2, daftar: [
        { kode: 'I', arti: 'Foto normal; kelainan terlihat di MRI.', n: { k: 0, r: 1.8, s: 0.5, o: 0 } },
        { kode: 'II', arti: 'Sklerosis dan kista, bentuk kaput masih bulat.', n: { k: 0, r: 2.5, s: 0.85, o: 0 } },
        { kode: 'III', arti: 'Crescent sign dan kolaps subkondral; kaput mendatar.', n: { k: 0.8, r: 2.8, s: 0.95, o: 0.1 } },
        { kode: 'IV', arti: 'Osteoartritis sekunder: celah sendi menyempit, asetabulum ikut rusak.', n: { k: 1.3, r: 3.2, s: 0.95, o: 0.5 } },
      ],
    },
    desc: 'Aliran darah ke kaput femur terganggu sehingga tulang mati, lalu permukaannya dapat ambruk.',
    clin: [['Nyeri', 'Lipat paha, awalnya saat menumpu lalu menetap; rotasi internal terbatas.'], ['Risiko', 'Steroid jangka panjang, alkohol, fraktur kolum femur, penyakit sel sabit.'], ['Rujuk', 'Curigai pada nyeri panggul menetap dengan foto normal; MRI paling peka.']],
    lapis: ['tulang'], redup: ['hip_bone', 'sacrum'], kamera: { pusat: [-9.6, 85.6, 4], arah: [-0.3, 0.2, 1], jarak: 36 },
    efek: (n) => [
      { tipe: 'dorong', pada: ['femur'], titik: [-8.2, 88.6, 5], arah: [-0.25 * n.k, -n.k, -0.1 * n.k], radius: 2, warna: MERAH, titikWarna: [-8.4, 87.7, 6.2], radiusWarna: n.r + 0.3, kuat: n.s },
      { tipe: 'osteofit', pada: ['femur'], titik: [-9.6, 86.4, 5], radius: 2.6, tebal: n.o },
      { tipe: 'osteofit', pada: ['hip_bone'], titik: [-9, 88, 5], radius: 2.6, tebal: n.o * 0.8, warna: MERAH, radiusWarna: 3, kuat: n.o },
    ],
    label: (n) => [['femur', 'Kolum femur', [-11, 84.8, 4.4]], ['femur', 'Trokanter mayor', [-14.2, 85, 2]], ['hip_bone', 'Tulang panggul', [-9, 95, 7]], ['femur', n.k ? 'Kaput femur ambruk' : 'Area nekrosis', [-8.4, 88, 6], true]],
  },
  {
    id: 'strain-hamstring', regio: 'paha', nama: 'Strain hamstring', judul: 'Strain Hamstring', sub: 'Biseps femoris kaput longum', sakit: 'Strain',
    grade: { sistem: 'Derajat strain', awal: 1, daftar: STRAIN },
    desc: 'Serat otot hamstring robek, paling sering pada biseps femoris kaput longum saat berlari cepat atau menendang.',
    clin: [['Nyeri', 'Mendadak di paha belakang saat sprint; dapat terasa seperti ditarik atau dipukul.'], ['Tanda', 'Nyeri tekan setempat, memar, kekuatan fleksi lutut menurun.'], ['Tes', 'Fleksi lutut melawan tahanan (15° dan 90°), active knee extension.']],
    lapis: ['tulang', 'otot'], tampil: ['semitendinosus_muscle'], sembunyi: ['rectus_femoris_muscle', 'vastus_medialis_muscle', 'vastus_lateralis_muscle', 'vastus_intermedius_muscle', 'adductor_longus', 'sciatic_nerve'], kamera: { pusat: [-8, 64, 0], arah: [-0.35, 0.05, -1], jarak: 82, hp: 1.1 },
    efek: (n) => strain(n, ['long_head_of_biceps_femoris'], [-9, 68, -1], [0.2, 1, 0.1]),
    label: (n) => [['long_head_of_biceps_femoris', 'M. biseps femoris', [-10.5, 58, -2]], ['long_head_of_biceps_femoris', n.nama, [-9, 68, -1.6], true], ['semitendinosus_muscle', 'M. semitendinosus', [-5, 60, -2]], ['semimembranosus_muscle', 'M. semimembranosus', [-4.5, 52, -1]], ['hip_bone', 'Tuber iskiadikum', [-5.6, 81, 0]]],
  },
  {
    id: 'strain-quadriceps', regio: 'paha', nama: 'Strain quadriceps', judul: 'Strain Quadriceps', sub: 'Rektus femoris', sakit: 'Strain',
    grade: { sistem: 'Derajat strain', awal: 1, daftar: STRAIN },
    desc: 'Serat rektus femoris robek saat menendang, sprint, atau melompat, karena otot ini melewati sendi panggul dan lutut.',
    clin: [['Nyeri', 'Mendadak di paha depan saat menendang atau berakselerasi.'], ['Tanda', 'Nyeri tekan setempat; celah atau benjolan otot dapat teraba pada derajat III.'], ['Tes', 'Ekstensi lutut melawan tahanan, prone knee bend (Ely).']],
    lapis: ['tulang', 'otot'], sembunyi: ['long_head_of_biceps_femoris', 'short_head_of_biceps_femoris', 'semimembranosus_muscle', 'sciatic_nerve'], kamera: { pusat: [-9, 63, 4], arah: [-0.25, 0.05, 1], jarak: 82, hp: 1.1 },
    efek: (n) => strain(n, ['rectus_femoris_muscle'], [-11.3, 67, 11], [0, 1, 0]),
    label: (n) => [['rectus_femoris_muscle', 'M. rektus femoris', [-10.8, 58, 11]], ['rectus_femoris_muscle', n.nama, [-11.3, 67, 11.4], true], ['vastus_lateralis_muscle', 'M. vastus lateralis', [-15, 60, 6]], ['vastus_medialis_muscle', 'M. vastus medialis', [-6.5, 52, 7]], ['adductor_longus', 'M. adduktor longus', [-5, 73, 8.6]]],
  },
  {
    id: 'strain-adduktor', regio: 'paha', nama: 'Strain adduktor (groin)', judul: 'Strain Adduktor', sub: 'Adduktor longus', sakit: 'Strain',
    grade: { sistem: 'Derajat strain', awal: 1, daftar: STRAIN },
    desc: 'Serat adduktor longus robek di dekat perlekatannya pada pubis, umum pada sepak bola dan olahraga dengan ubah arah cepat.',
    clin: [['Nyeri', 'Lipat paha dan paha dalam saat menendang atau berubah arah.'], ['Tanda', 'Nyeri tekan di origo adduktor longus.'], ['Tes', 'Adductor squeeze (0°, 45°, 90°); bedakan dari hernia dan nyeri panggul.']],
    lapis: ['tulang', 'otot'], tampil: ['gracilis_muscle'], sembunyi: ['rectus_femoris_muscle', 'vastus_medialis_muscle', 'vastus_lateralis_muscle', 'long_head_of_biceps_femoris', 'short_head_of_biceps_femoris', 'semimembranosus_muscle', 'sciatic_nerve'], kamera: { pusat: [-7, 71, 5], arah: [0.12, 0.05, 1], jarak: 62, hp: 1.1 },
    efek: (n) => strain(n, ['adductor_longus'], [-4.2, 77.5, 9], [0.45, 0.85, 0.2]),
    label: (n) => [['adductor_longus', 'M. adduktor longus', [-6.6, 70.5, 8]], ['adductor_longus', n.nama, [-4.2, 77.5, 9.4], true], ['gracilis_muscle', 'M. grasilis', [-2.6, 66, 5]], ['adductor_magnus', 'M. adduktor magnus', [-4, 62, 4]], ['hip_bone', 'Pubis', [-2, 84, 10]]],
  },
  {
    id: 'pcl', regio: 'lutut', nama: 'Cedera PCL', judul: 'Cedera PCL', sub: 'Ligamen krusiatum posterior', sakit: 'Cedera',
    grade: {
      sistem: 'Pergeseran tibia', awal: 1, daftar: [
        { kode: 'I', arti: 'Tibia bergeser ke belakang 1–5 mm.', n: { g: 0.35, r: 0, w: 0, nama: 'PCL teregang' } },
        { kode: 'II', arti: 'Bergeser 6–10 mm; tepi depan tibia sejajar kondilus femur.', n: { g: 0.8, r: 0.75, w: 0.2, nama: 'Robekan sebagian' } },
        { kode: 'III', arti: 'Bergeser lebih dari 10 mm; curigai cedera ligamen lain.', n: { g: 1.25, r: 4, w: 0.24, nama: 'Robekan total PCL' } },
      ],
    },
    desc: 'PCL cedera akibat benturan pada tibia saat lutut menekuk, sehingga tibia bergeser ke belakang.',
    clin: [['Mekanisme', 'Lutut membentur dasbor atau jatuh dengan lutut menekuk.'], ['Tanda', 'Nyeri belakang lutut; tibia tampak turun (posterior sag).'], ['Tes', 'Posterior drawer, posterior sag (Godfrey), quadriceps active.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum'], kamera: { pusat: [-7.6, 43.4, 1], arah: [0.5, 0.15, -0.9], jarak: 30 },
    efek: (n) => [
      { tipe: 'geser', pada: ['tibia', 'fibula', 'medial_meniscus', 'lateral_meniscus', 'transverse_ligament_of_knee'], arah: [0, 0, -n.g] },
      { tipe: 'geser', pada: ['anterior_cruciate_ligament', 'posterior_cruciate_ligament', 'fibular_collateral_ligament'], arah: [0, 0, -n.g], dariY: [45.4, 42] },
      { tipe: 'warna', pada: ['posterior_cruciate_ligament'], titik: [-7.4, 43.6, 0.6], radius: 2, warna: n.w ? MERAH : JINGGA, kuat: 0.8 },
      { tipe: 'robek', pada: ['posterior_cruciate_ligament'], titik: n.r > 1 ? [-7.4, 43.6, 0.8] : [-7.9, 43.4, 0.4], arah: [-0.3, 0.9, 0.35], radius: n.r || 1, lebar: n.w },
    ],
    label: (n) => [['femur', 'Femur', [-8, 48, 0.6]], ['tibia', 'Tibia', [-7.6, 38.6, 1]], ['posterior_cruciate_ligament', n.nama, [-7.4, 43.4, 0.2], true], ['medial_meniscus', 'Meniskus medial', [-5, 42.8, 0]], ['lateral_meniscus', 'Meniskus lateral', [-10, 43.2, 0.4]]],
  },
  {
    id: 'mcl', regio: 'lutut', nama: 'Cedera MCL', judul: 'Cedera MCL', sub: 'Ligamen kolateral medial', sakit: 'Cedera',
    grade: {
      sistem: 'Derajat sprain', awal: 1, daftar: [
        { kode: 'I', arti: 'Nyeri tekan tanpa kelonggaran bermakna pada valgus stress.', n: { r: 0, w: 0, s: 0, nama: 'MCL teregang' } },
        { kode: 'II', arti: 'Robekan sebagian; longgar pada fleksi 30° dengan ujung gerak masih terasa.', n: { r: 1, w: 0.2, s: 1.5, nama: 'Robekan sebagian' } },
        { kode: 'III', arti: 'Robekan total; longgar tanpa ujung gerak yang jelas.', n: { r: 4, w: 0.22, s: 5, nama: 'Robekan total MCL' } },
      ],
    },
    desc: 'MCL teregang atau robek karena lutut terdorong ke dalam (valgus), sering akibat benturan dari sisi luar.',
    clin: [['Nyeri', 'Sisi dalam lutut, sepanjang ligamen.'], ['Tanda', 'Longgar pada ekstensi penuh mengarah ke cedera gabungan (ACL, PCL, kapsul).'], ['Tes', 'Valgus stress pada 0° dan 30°.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['medial_patellar_retinaculum', 'lateral_patellar_retinaculum'], kamera: { pusat: [-6.4, 43, 2.8], arah: [0.9, 0.08, 0.55], jarak: 32 },
    efek: (n) => [
      { tipe: 'putar', pada: ['tibia', 'fibula', 'medial_meniscus', 'lateral_meniscus'], titik: [-10.6, 42.8, 2], arah: [0, 0, 1], sudut: -n.s },
      { tipe: 'putar', pada: ['superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament', 'anterior_cruciate_ligament', 'posterior_cruciate_ligament'], titik: [-10.6, 42.8, 2], arah: [0, 0, 1], sudut: -n.s, dariY: [44.4, 41.8] },
      { tipe: 'warna', pada: ['superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament'], titik: [-3.8, 43.2, 3], radius: 2.4, warna: n.w ? MERAH : JINGGA, kuat: 0.8 },
      { tipe: 'robek', pada: ['superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament'], titik: n.r > 1 ? [-3.8, 43.3, 3] : [-3.7, 43.3, 3.3], arah: [0, 1, 0.15], radius: n.r || 1, lebar: n.w },
    ],
    label: (n) => [['femur', 'Femur', [-5, 47.5, 3]], ['tibia', 'Tibia', [-5.4, 39, 3]], ['superficial_part_of_tibial_collateral_ligament', n.nama, [-3.6, 43.3, 3.2], true], ['patella', 'Patela', [-7.4, 44.6, 7]], ['medial_meniscus', 'Meniskus medial', [-4.4, 42.9, 1.2]]],
  },
  {
    id: 'kondromalasia', regio: 'lutut', nama: 'Kondromalasia patela', judul: 'Kondromalasia Patela', sub: 'Permukaan belakang patela', sakit: 'Kondromalasia',
    grade: {
      sistem: 'Outerbridge', awal: 2, daftar: [
        { kode: 'I', arti: 'Kartilago lunak dan bengkak.', n: { d: 0, r: 1.2, s: 0.45, w: JINGGA } },
        { kode: 'II', arti: 'Retakan dan serabut pada area sampai sekitar 1,3 cm.', n: { d: 0.16, r: 1.2, s: 0.7, w: JINGGA } },
        { kode: 'III', arti: 'Retakan dan serabut pada area lebih dari 1,3 cm.', n: { d: 0.26, r: 1.9, s: 0.85, w: MERAH } },
        { kode: 'IV', arti: 'Kartilago habis sampai tulang terbuka.', n: { d: 0.42, r: 2.2, s: 1, w: MERAH } },
      ],
    },
    desc: 'Kartilago di permukaan belakang patela melunak lalu rusak. Dilihat dari belakang, dengan femur disembunyikan.',
    clin: [['Nyeri', 'Depan lutut saat naik turun tangga, jongkok, atau duduk lama.'], ['Tanda', 'Krepitasi; nyeri patelofemoral dapat terjadi tanpa kerusakan kartilago.'], ['Tes', 'Nyeri saat jongkok, patellar tilt, step-down.']],
    lapis: ['tulang'], sembunyi: ['femur', 'tibia', 'fibula', 'iliotibial_tract', 'rectus_femoris_muscle', 'vastus_medialis_muscle', 'vastus_lateralis_muscle', 'medial_meniscus', 'lateral_meniscus'], kamera: { pusat: [-8.4, 44.3, 5.8], arah: [0.12, 0.12, -1], jarak: 15 },
    efek: (n) => [
      { tipe: 'osteofit', pada: ['patella'], titik: [-8.9, 44.6, 5.2], radius: n.r, tebal: -n.d, warna: n.w, radiusWarna: n.r, kuat: n.s },
    ],
    label: [['patella', 'Faset medial', [-7.2, 44.6, 5.4]], ['patella', 'Faset lateral', [-9.8, 45.2, 5.6]], ['patella', 'Apeks patela', [-8.4, 42.5, 6]], ['patella', 'Kerusakan kartilago', [-8.9, 44.4, 5.1], true]],
  },
  {
    id: 'itbs', regio: 'lutut', nama: 'Sindrom traktus iliotibialis', judul: 'Sindrom ITB', sub: 'Iliotibial band syndrome', sakit: 'Iritasi',
    desc: 'Traktus iliotibialis menekan jaringan di atas epikondilus lateral femur secara berulang, terutama saat lutut menekuk sekitar 30°.',
    clin: [['Nyeri', 'Sisi luar lutut saat berlari jarak jauh, turun bukit, atau bersepeda.'], ['Tanda', 'Nyeri tekan sekitar 2–3 cm di atas garis sendi lateral.'], ['Tes', 'Noble compression, Ober.']],
    lapis: ['tulang', 'otot', 'ligamen'], sembunyi: ['vastus_medialis_muscle', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum'], kamera: { pusat: [-9.6, 44, 3], arah: [-1, 0.06, 0.25], jarak: 36 },
    efek: [
      { tipe: 'bengkak', pada: ['iliotibial_tract'], titik: [-11.7, 45.4, 3], radius: 1.7, tebal: 0.12, warna: MERAH, radiusWarna: 2.4, kuat: 0.95 },
      { tipe: 'warna', pada: ['femur'], titik: [-11.3, 45.2, 1.6], radius: 1.8, warna: MERAH, kuat: 0.8 },
    ],
    label: [['iliotibial_tract', 'Traktus iliotibialis', [-12.1, 49, 4]], ['iliotibial_tract', 'Iritasi ITB', [-11.7, 45.4, 3.2], true], ['femur', 'Epikondilus lateral', [-11.3, 45, 0.6]], ['fibula', 'Kaput fibula', [-11.6, 40, 1]], ['tibia', 'Tuberkulum Gerdy', [-10.2, 41, 4.8]]],
  },
  {
    id: 'osgood-schlatter', regio: 'lutut', nama: 'Osgood-Schlatter', judul: 'Osgood-Schlatter', sub: 'Tuberositas tibia', sakit: 'Apofisitis',
    desc: 'Tarikan berulang tendon patela mengiritasi lempeng tumbuh tuberositas tibia pada remaja yang aktif olahraga.',
    clin: [['Nyeri', 'Tepat di tuberositas tibia saat berlari, melompat, atau berlutut.'], ['Tanda', 'Benjolan yang nyeri tekan; umumnya usia 10–15 tahun.'], ['Catatan', 'Umumnya membaik saat pertumbuhan selesai. Model ini tulang dewasa.']],
    lapis: ['tulang', 'otot'], sembunyi: ['iliotibial_tract'], kamera: { pusat: [-8.4, 41.6, 4], arah: [-0.8, 0.08, 0.7], jarak: 34 },
    efek: [
      { tipe: 'tonjol', pada: ['tibia', 'rectus_femoris_muscle'], titik: [-8.8, 38.4, 5.8], arah: [0, 0, 0.55], radius: 1.4, warna: MERAH, radiusWarna: 2, kuat: 0.95 },
      { tipe: 'osteofit', pada: ['tibia'], titik: [-8.8, 38.4, 5.8], radius: 1.2, tebal: 0.35 },
    ],
    label: [['patella', 'Patela', [-9.6, 44.6, 6.6]], ['rectus_femoris_muscle', 'Tendon patela', [-8.5, 41, 6.6]], ['tibia', 'Tuberositas tibia menonjol', [-8.9, 38.2, 5.8], true], ['tibia', 'Tibia', [-9, 35.5, 4]]],
  },
  {
    id: 'pes-anserinus', regio: 'lutut', nama: 'Bursitis pes anserinus', judul: 'Bursitis Pes Anserinus', sub: 'Sisi medial tibia', sakit: 'Radang',
    desc: 'Bursa di bawah perlekatan tendon sartorius, grasilis, dan semitendinosus meradang, sering bersama osteoartritis lutut.',
    clin: [['Nyeri', 'Sisi dalam tibia, sekitar 4–5 cm di bawah garis sendi; bertambah saat naik tangga.'], ['Tanda', 'Nyeri tekan setempat, kadang bengkak.'], ['Tes', 'Palpasi pes anserinus, fleksi lutut dan rotasi internal melawan tahanan.']],
    lapis: ['tulang', 'otot', 'bursa', 'ligamen'], tampil: ['sartorius_muscle', 'gracilis_muscle', 'semitendinosus_muscle'], redup: ['sartorius_muscle'], sembunyi: ['suprapatellar_bursa', 'deep_infrapatellar_bursa', 'subcutaneous_prepatellar_bursa', 'infrapatellar_fat_pad', 'iliotibial_tract', 'vastus_lateralis_muscle', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum'], kamera: { pusat: [-6.6, 41, 2.8], arah: [1, 0.08, 0.35], jarak: 36 },
    efek: [
      { tipe: 'bengkak', pada: ['anserine_bursa'], tebal: 0.24, titik: [-5.4, 38, 3], radiusWarna: 5, warna: MERAH, kuat: 0.95 },
      { tipe: 'warna', pada: ['gracilis_muscle', 'semitendinosus_muscle', 'sartorius_muscle'], titik: [-5.4, 37.8, 3.4], radius: 2.2, warna: MERAH, kuat: 0.7 },
    ],
    label: [['anserine_bursa', 'Bursa pes anserinus', [-5, 38, 3], true], ['sartorius_muscle', 'M. sartorius', [-3.6, 45, 1]], ['gracilis_muscle', 'Tendon grasilis', [-4, 41, 0.6]], ['semitendinosus_muscle', 'Tendon semitendinosus', [-5, 39, -0.6]], ['superficial_part_of_tibial_collateral_ligament', 'MCL', [-3.6, 43.4, 3]]],
  },
  {
    id: 'ruptur-achilles', regio: 'kaki', nama: 'Ruptur Achilles', judul: 'Ruptur Achilles', sub: 'Tendon Achilles', sakit: 'Ruptur',
    grade: {
      sistem: 'Kuwada', awal: 1, daftar: [
        { kode: 'I', arti: 'Robekan sebagian, kurang dari 50% tebal tendon.', n: { r: 0.75, w: 0.3, x: -8.2, nama: 'Robekan sebagian' } },
        { kode: 'II', arti: 'Robekan total, celah sampai 3 cm.', n: { r: 5, w: 0.9, x: -7.5, nama: 'Celah sampai 3 cm' } },
        { kode: 'III', arti: 'Robekan total, celah 3–6 cm.', n: { r: 8, w: 2.2, x: -7.5, nama: 'Celah 3–6 cm' } },
        { kode: 'IV', arti: 'Robekan total, celah lebih dari 6 cm.', n: { r: 11, w: 3.4, x: -7.5, nama: 'Celah lebih dari 6 cm' } },
      ],
    },
    desc: 'Tendon Achilles putus, umumnya 2–6 cm di atas kalkaneus, saat menolak kuat atau mendarat.',
    clin: [['Keluhan', 'Terasa seperti ditendang di belakang tumit, disertai bunyi "pop".'], ['Tanda', 'Celah teraba; tidak mampu jinjit satu kaki. Rujuk segera.'], ['Tes', 'Thompson (squeeze), Matles.']],
    lapis: ['tulang', 'otot'], sembunyi: ['flexor_digitorum_brevis', 'abductor_hallucis', 'abductor_digiti_minimi_of_foot'], kamera: { pusat: [-8, 9.6, 0], arah: [-0.75, 0.12, -0.75], jarak: 48, hp: 1.5 },
    efek: (n) => [
      { tipe: 'robek', pada: ['calcaneal_tendon'], titik: [n.x, 9.2 + n.w * 0.4, -2.4], arah: [0, 1, 0.05], radius: n.r, lebar: n.w },
      { tipe: 'warna', pada: ['calcaneal_tendon'], titik: [-7.6, 9.2 + n.w * 0.4, -2.4], radius: n.w + 1.6, warna: MERAH, kuat: 0.6 },
    ],
    label: (n) => [['calcaneal_tendon', n.nama, [n.x, 9.2 - n.w * 0.7, -2.9], true], ['calcaneus', 'Kalkaneus', [-8, 3.6, -3.4]], ['soleus_muscle', 'M. soleus', [-9.4, 17, -1.5]], ['fibula', 'Fibula', [-11, 10, 0]]],
  },
  {
    id: 'sindesmosis', regio: 'kaki', nama: 'High ankle sprain', judul: 'High Ankle Sprain', sub: 'Cedera sindesmosis tibiofibular', sakit: 'Cedera',
    grade: {
      sistem: 'Derajat sprain', awal: 1, daftar: [
        { kode: 'I', arti: 'AITFL teregang; sindesmosis stabil.', n: { r: 0, w: 0, g: 0, m: 0, nama: 'AITFL teregang' } },
        { kode: 'II', arti: 'AITFL robek dan membran interosea cedera sebagian; stabilitas meragukan.', n: { r: 2.4, w: 0.12, g: 0.12, m: 0.5, nama: 'Robekan AITFL' } },
        { kode: 'III', arti: 'Seluruh ligamen sindesmosis robek; tibia dan fibula merenggang.', n: { r: 2.4, w: 0.18, g: 0.55, m: 0.95, nama: 'Robekan total' } },
      ],
    },
    desc: 'Ligamen yang mengikat tibia dan fibula di atas pergelangan cedera, umumnya karena kaki terputar keluar.',
    clin: [['Nyeri', 'Di atas pergelangan sisi depan luar, bertambah saat menumpu dan rotasi eksternal.'], ['Tanda', 'Pemulihan lebih lama daripada sprain lateral; curiga instabilitas perlu rujukan.'], ['Tes', 'Squeeze, rotasi eksternal, nyeri tekan AITFL.']],
    lapis: ['tulang', 'ligamen'], tampil: ['posterior_tibiofibular_ligament'], sembunyi: ['plantar_aponeurosis'], kamera: { pusat: [-9.2, 9.6, 1.6], arah: [-0.55, 0.12, 0.9], jarak: 32 },
    efek: (n) => [
      { tipe: 'geser', pada: ['fibula'], arah: [-n.g, 0, -n.g * 0.2] },
      { tipe: 'geser', pada: ['anterior_tibiofibular_ligament', 'interosseous_membrane_of_leg', 'posterior_tibiofibular_ligament', 'anterior_talofibular_ligament', 'calcaneofibular_ligament', 'posterior_talofibular_ligament'], arah: [-n.g, 0, -n.g * 0.2], dariX: [-9.6, -10.4] },
      { tipe: 'warna', pada: ['anterior_tibiofibular_ligament'], titik: [-10.2, 8.9, 2.2], radius: 2, warna: n.w ? MERAH : JINGGA, kuat: 0.8 },
      { tipe: 'robek', pada: ['anterior_tibiofibular_ligament'], titik: [-10.2, 8.9, 2.2], arah: [0.8, 0.6, 0], radius: n.r || 1, lebar: n.w },
      { tipe: 'warna', pada: ['interosseous_membrane_of_leg'], titik: [-9.8, 11.5, 1.6], radius: 4, warna: MERAH, kuat: n.m },
    ],
    label: (n) => [['tibia', 'Tibia', [-7, 12, 3]], ['fibula', 'Fibula', [-11, 12, 0.6]], ['anterior_tibiofibular_ligament', n.nama, [-10.2, 9, 2.4], true], ['interosseous_membrane_of_leg', 'Membran interosea', [-9.6, 13.4, 1.8]], ['anterior_talofibular_ligament', 'ATFL', [-9.7, 6.6, 1.8]], ['talus', 'Talus', [-8.4, 7.6, 3.4]]],
  },
  {
    id: 'shin-splint', regio: 'kaki', nama: 'Shin splint (MTSS)', judul: 'Shin Splint', sub: 'Medial tibial stress syndrome', sakit: 'Stres tulang',
    grade: {
      sistem: 'Fredericson (MRI)', awal: 1, daftar: [
        { kode: '1', arti: 'Edema periosteum saja.', n: { s: 0.4, r: 3, w: JINGGA, f: 0 } },
        { kode: '2', arti: 'Edema periosteum dan sumsum, terlihat pada T2.', n: { s: 0.7, r: 3.6, w: JINGGA, f: 0 } },
        { kode: '3', arti: 'Edema sumsum terlihat pada T1 dan T2.', n: { s: 0.95, r: 4, w: MERAH, f: 0 } },
        { kode: '4', arti: 'Perubahan korteks atau garis fraktur (fraktur stres). Hentikan beban, rujuk.', n: { s: 0.95, r: 4, w: MERAH, f: 0.05 } },
      ],
    },
    desc: 'Beban berulang mengiritasi periosteum dan tulang di tepi dalam tibia, dua pertiga bawah. Tanpa istirahat dapat berlanjut menjadi fraktur stres.',
    clin: [['Nyeri', 'Tepi dalam tibia, menyebar 5 cm atau lebih; muncul saat berlari.'], ['Waspada', 'Nyeri di satu titik, nyeri malam, atau nyeri saat berjalan mengarah ke fraktur stres.'], ['Tes', 'Palpasi tepi medial tibia, hop test.']],
    lapis: ['tulang', 'otot'], tampil: ['tibialis_posterior_muscle', 'flexor_digitorum_longus'], sembunyi: ['calcaneal_tendon', 'medial_head_of_gastrocnemius', 'lateral_head_of_gastrocnemius', 'soleus_muscle', 'fibularis_longus_muscle', 'fibularis_brevis_muscle', 'flexor_digitorum_brevis', 'abductor_hallucis', 'abductor_digiti_minimi_of_foot'], kamera: { pusat: [-7.6, 12.4, 1.6], arah: [1, 0.05, 0.1], jarak: 44, hp: 1.2 },
    efek: (n) => [
      { tipe: 'bengkak', pada: ['tibia'], titik: [-6.8, 15, 2], radius: 3, tebal: 0.08, warna: n.w, radiusWarna: n.r, kuat: n.s },
      { tipe: 'robek', pada: ['tibia'], titik: [-6.6, 14.8, 2], arah: [0.1, 1, 0.15], radius: 1.1, lebar: n.f },
      { tipe: 'warna', pada: ['tibialis_posterior_muscle', 'flexor_digitorum_longus'], titik: [-7.4, 16, 0.8], radius: 3, warna: JINGGA, kuat: 0.4 },
    ],
    label: (n) => [['tibia', 'Tibia', [-6.8, 19.5, 3]], ['tibia', n.f ? 'Garis fraktur stres' : 'Stres tepi medial', [-6.6, 14.8, 2], true], ['tibialis_posterior_muscle', 'M. tibialis posterior', [-6, 9.6, 0]], ['flexor_digitorum_longus', 'M. fleksor digitorum longus', [-7.6, 18, 0.4]], ['talus', 'Talus', [-6, 7, 2]]],
  },
  {
    id: 'pttd', regio: 'kaki', nama: 'Kaki datar (PTTD)', judul: 'Disfungsi Tibialis Posterior', sub: 'Kaki datar dapatan pada dewasa', sakit: 'Kaki datar',
    grade: {
      sistem: 'Johnson-Strom (Myerson)', awal: 1, daftar: [
        { kode: 'I', arti: 'Tendon meradang, lengkung kaki masih normal; masih mampu jinjit satu kaki.', n: { t: 0, s: 0.75, o: 0 } },
        { kode: 'II', arti: 'Lengkung turun tetapi masih fleksibel; tidak mampu jinjit satu kaki.', n: { t: 1.1, s: 0.9, o: 0 } },
        { kode: 'III', arti: 'Deformitas kaku disertai artritis subtalar.', n: { t: 1.7, s: 0.95, o: 0.22 } },
        { kode: 'IV', arti: 'Pergelangan kaki ikut miring ke valgus.', n: { t: 1.9, s: 1, o: 0.3, v: 9 } },
      ],
    },
    desc: 'Tendon tibialis posterior melemah sehingga lengkung dalam kaki turun dan tumit miring keluar.',
    clin: [['Nyeri', 'Belakang bawah maleolus medial, bertambah saat berdiri lama.'], ['Tanda', 'Too many toes sign, tumit valgus, lengkung kaki menurun.'], ['Tes', 'Single heel raise, navicular drop.']],
    lapis: ['tulang', 'otot'], tampil: ['tibialis_posterior_muscle'], sembunyi: ['flexor_digitorum_brevis', 'abductor_hallucis', 'abductor_digiti_minimi_of_foot', 'fibularis_longus_muscle', 'fibularis_brevis_muscle', 'soleus_muscle', 'medial_head_of_gastrocnemius', 'lateral_head_of_gastrocnemius'], kamera: { pusat: [-7.6, 5.6, 4.6], arah: [1, 0.12, 0.05], jarak: 46, hp: 1.7 },
    efek: (n) => [
      { tipe: 'putar', pada: ['tibia', 'fibula'], titik: [-7.6, 7.6, 1.8], arah: [0, 0, 1], sudut: -(n.v || 0) },
      { tipe: 'dorong', pada: TULANG_KAKI, titik: [-6, 5.4, 5], arah: [0.3 * n.t, -n.t, 0], radius: 5.5 },
      { tipe: 'dorong', pada: ['tibialis_posterior_muscle'], titik: [-6, 5.2, 5], arah: [0.3 * n.t, -n.t, 0], radius: 5.5, warna: MERAH, titikWarna: [-5.4, 6.6, 1.6], radiusWarna: 4.4, kuat: n.s },
      { tipe: 'osteofit', pada: ['talus', 'calcaneus', 'navicular_bone'], titik: [-7, 5.6, 2.4], radius: 2, tebal: n.o, warna: MERAH, radiusWarna: 2.2, kuat: n.o ? 0.65 : 0 },
    ],
    label: (n) => [['tibialis_posterior_muscle', 'Tendon tibialis posterior', [-5.2, 7.4, 0.8], true], ['navicular_bone', n.t ? 'Navikular turun' : 'Navikular', [-5.6, 5.8, 5], !!n.t], ['calcaneus', 'Kalkaneus', [-6.8, 3.6, -2]], ['first_metatarsal_bone', 'Metatarsal I', [-6.4, 3.4, 10]], ['tibia', 'Maleolus medial', [-5, 9, 2.4]]],
  },
  {
    id: 'hallux-valgus', regio: 'kaki', nama: 'Hallux valgus (bunion)', judul: 'Hallux Valgus', sub: 'Sendi metatarsofalangeal I', sakit: 'Hallux valgus',
    grade: {
      sistem: 'Sudut hallux valgus (Mann dan Coughlin)', awal: 1, daftar: [
        { kode: 'Ringan', arti: 'Sudut hallux valgus kurang dari 20°.', n: { m: 1, h: 5, o: 0.08 } },
        { kode: 'Sedang', arti: 'Sudut hallux valgus 20–40°.', n: { m: 4, h: 17, o: 0.16 } },
        { kode: 'Berat', arti: 'Sudut hallux valgus lebih dari 40°.', n: { m: 8, h: 28, o: 0.26 } },
      ],
    },
    desc: 'Metatarsal I miring ke dalam dan ibu jari miring ke arah jari kedua, sehingga pangkal ibu jari menonjol (bunion).',
    clin: [['Nyeri', 'Tonjolan di pangkal ibu jari, terutama saat memakai sepatu sempit.'], ['Tanda', 'Ibu jari menekan atau menumpuk pada jari kedua; kapalan di telapak depan.'], ['Tes', 'Foto berdiri untuk mengukur sudut, ROM sendi MTP I.']],
    lapis: ['tulang'], tampil: ['sesamoid_bones_of_foot'], jangkau: 24, kamera: { pusat: [-8.6, 2.6, 11.4], arah: [0.1, 1, 0.3], jarak: 34, hp: 1.35 },
    efek: (n) => [
      { tipe: 'putar', pada: ['first_metatarsal_bone'], titik: [-6.6, 4, 8], arah: [0, 1, 0], sudut: n.m },
      { tipe: 'geser', pada: ['proximal_phalanx_of_first_finger_of_foot', 'distal_phalanx_of_first_finger_of_foot'], arah: [Math.sin(n.m * Math.PI / 180) * 5.3, 0, 0] },
      { tipe: 'putar', pada: ['proximal_phalanx_of_first_finger_of_foot', 'distal_phalanx_of_first_finger_of_foot'], titik: [-7, 2.2, 13.4], arah: [0, 1, 0], sudut: -n.h },
      { tipe: 'osteofit', pada: ['first_metatarsal_bone'], titik: [-6, 2.6, 13], radius: 0.9, tebal: n.o, warna: MERAH, radiusWarna: 1.3, kuat: 0.85 },
    ],
    label: [['first_metatarsal_bone', 'Metatarsal I', [-6.8, 4.6, 10]], ['first_metatarsal_bone', 'Bunion', [-6.1, 2.6, 13], true], ['proximal_phalanx_of_first_finger_of_foot', 'Falang proksimal I', [-7, 2.6, 15.4]], ['second_metatarsal_bone', 'Metatarsal II', [-9, 4.4, 10.6]]],
  },
];
