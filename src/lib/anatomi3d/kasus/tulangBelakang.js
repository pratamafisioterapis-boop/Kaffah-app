// Lumbal, servikal, dan punggung. Cara menulis kasus: lihat awal ../kasus.js.
import { MERAH, JINGGA, KUSAM } from './warna';

const lepas = (titik, arah, servikal) => titik.map((v, i) => v + arah[i] * (servikal ? 1.25 : 1.1) - (i === 1 ? (servikal ? 0.45 : 0.95) : 0));
const hnp = ({ ruas, atas, bawah, akar, disk, titik, arah, dorong, saraf, titikSaraf, potong, kamera, desc, clin, servikal }) => ({
  id: `hnp-${disk}`, regio: servikal ? 'servikal' : 'lumbal', nama: `HNP ${ruas}`, judul: servikal ? 'HNP Servikal' : 'HNP Lumbal', sub: `Hernia nukleus pulposus · ${ruas}`,
  sakit: 'HNP', mini: [atas, bawah], banding: true, desc, clin, lapis: ['tulang', 'diskus', 'saraf'], kamera, potong,
  grade: {
    sistem: 'Tipe herniasi', awal: 2, daftar: [
      { kode: 'Bulging', arti: 'Tepi diskus menonjol merata dan lebar; belum tergolong herniasi.', n: { m: 0.28, lebar: 1.8, saraf: 0, warna: JINGGA, nama: 'Diskus menonjol merata' } },
      { kode: 'Protrusi', arti: 'Tonjolan setempat dengan dasar lebih lebar daripada ujungnya.', n: { m: 0.62, lebar: 1.2, saraf: 0.45, warna: MERAH, nama: 'Protrusi' } },
      { kode: 'Ekstrusi', arti: 'Inti diskus keluar; ujung tonjolan lebih lebar daripada dasarnya.', n: { m: 1, lebar: 1, saraf: 1, warna: MERAH, nama: 'Ekstrusi' } },
      { kode: 'Sekuestrasi', arti: 'Fragmen diskus lepas dari induknya dan dapat berpindah di kanal.', n: { m: 0.5, lebar: 0.95, saraf: 1, warna: MERAH, nama: 'Sisa tonjolan', lepas: true } },
    ],
  },
  efek: (n) => [
    { tipe: 'tonjol', pada: [`intervertebral_disc_${disk}`], titik, arah: arah.map((v) => v * n.m), radius: (servikal ? 0.6 : 1.15) * n.lebar, warna: n.warna, titikWarna: titik.map((v, i) => v + arah[i] * 0.2), radiusWarna: (servikal ? 0.75 : 1.5) * n.lebar, kuat: n.saraf ? 1 : 0.7 },
    { tipe: 'dorong', pada: saraf, titik: titikSaraf, arah: dorong.map((v) => v * n.saraf), radius: servikal ? 0.8 : 1.3, warna: MERAH, radiusWarna: servikal ? 0.8 : 1.3, kuat: 0.75 * n.saraf },
    ...(n.lepas ? [{ tipe: 'fragmen', pada: [], asal: titik, titik: lepas(titik, arah, servikal), ukuran: servikal ? [0.2, 0.3, 0.2] : [0.42, 0.6, 0.38], warna: MERAH }] : []),
  ],
  label: (n) => [
    [`vertebra_${atas.toLowerCase()}`, `Vertebra ${atas}`, [-3, kamera.pusat[1] + (servikal ? 0.9 : 2.2), 4]],
    [bawah === 'S1' ? 'sacrum' : `vertebra_${bawah.toLowerCase()}`, bawah === 'S1' ? 'Sakrum (S1)' : `Vertebra ${bawah}`, [-3, kamera.pusat[1] - (servikal ? 1.1 : 2.4), 4]],
    [`intervertebral_disc_${disk}`, `Diskus ${ruas}`, [-3, kamera.pusat[1], servikal ? 4.6 : 5.5]],
    [`intervertebral_disc_${disk}`, n.nama, titik.map((v, i) => v + arah[i] * 0.3), true],
    ...(n.lepas ? [['fragmen_diskus', 'Fragmen lepas', lepas(titik, arah, servikal), true]] : []),
    [saraf[0], `Akar saraf ${akar}`, titikSaraf],
  ],
});

const IGA = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const IGA_DAN_DADA = ['', '_kiri'].flatMap((s) => [...IGA.map((n) => `${n}_rib${s}`), ...IGA.slice(0, 10).map((n) => `costal_cartilage_of_${n}_rib${s}`), `hip_bone${s}`]).concat('body_of_sternum', 'manubrium_of_sternum');
const T = IGA.map((_, i) => i + 1);
const ATAS_L1 = ['vertebra_c7', ...T.map((n) => `vertebra_t${n}`), ...T.map((n) => `intervertebral_disc_t${n}_${n < 12 ? `t${n + 1}` : 'l1'}`)];
const SUDUT_BAJI = (hilang) => Math.atan((hilang * 3.1) / 3.7) * 180 / Math.PI; // tinggi depan korpus L1 berkurang `hilang` bagian

export const TULANG_BELAKANG = [
  hnp({
    ruas: 'L4–L5', atas: 'L4', bawah: 'L5', akar: 'L5', disk: 'l4_l5', titik: [-1.2, 99.5, 3.2], arah: [-0.25, 0, -0.95], dorong: [-0.15, 0, -0.45], saraf: ['cauda_equina'], titikSaraf: [-1.2, 99.2, 2.2], potong: { pada: ['vertebra_l4', 'vertebra_l5'], x: -0.8, z: 2.9, y: [90, 120] },
    kamera: { pusat: [0, 99.8, 2.6], arah: [-0.86, 0.2, -0.5], jarak: 30 },
    desc: 'Inti diskus (nukleus pulposus) menonjol lewat robekan cincin diskus (anulus fibrosus) dan dapat menekan akar saraf L5.',
    clin: [['Nyeri', 'Menjalar dari bokong ke sisi luar tungkai hingga punggung kaki (iskialgia).'], ['Sensorik', 'Kesemutan atau baal di punggung kaki dan ibu jari.'], ['Motorik', 'Kelemahan dorsofleksi pergelangan kaki dan ekstensi ibu jari (EHL).'], ['Tes', 'Straight leg raise, slump test.']],
  }),
  hnp({
    ruas: 'L5–S1', atas: 'L5', bawah: 'S1', akar: 'S1', disk: 'l5_s1', titik: [-1.2, 96.7, 2.1], arah: [-0.2, 0.15, -0.95], dorong: [-0.15, 0, -0.45], saraf: ['cauda_equina'], titikSaraf: [-1.2, 96.6, 1.0], potong: { pada: ['vertebra_l5', 'vertebra_l4', 'sacrum'], x: -0.8, z: 2.3, y: [95.8, 120] },
    kamera: { pusat: [0, 96.8, 1.8], arah: [-0.86, 0.2, -0.5], jarak: 31 },
    desc: 'Inti diskus menonjol lewat robekan cincin diskus pada segmen L5–S1 dan dapat menekan akar saraf S1.',
    clin: [['Nyeri', 'Menjalar dari bokong ke belakang paha, betis, hingga tumit.'], ['Sensorik', 'Kesemutan atau baal di sisi luar kaki dan telapak kaki.'], ['Motorik', 'Kelemahan plantarfleksi (jinjit); refleks Achilles dapat menurun.'], ['Tes', 'Straight leg raise, slump test.']],
  }),
  {
    id: 'spondilolistesis', regio: 'lumbal', nama: 'Spondilolistesis L5–S1', judul: 'Spondilolistesis', sub: 'Pergeseran vertebra · L5–S1', sakit: 'Bergeser', mini: ['L5', 'S1'],
    grade: {
      sistem: 'Meyerding', awal: 1, daftar: [
        { kode: 'I', arti: 'Pergeseran sampai 25% panjang permukaan atas S1.', n: { geser: [0, -0.15, 0.75] } },
        { kode: 'II', arti: 'Pergeseran 26–50%.', n: { geser: [0, -0.35, 1.5] } },
        { kode: 'III', arti: 'Pergeseran 51–75%.', n: { geser: [0, -0.8, 2.5] } },
        { kode: 'IV', arti: 'Pergeseran 76–100%.', n: { geser: [0, -1.5, 3.5] } },
        { kode: 'V', arti: 'Spondiloptosis: L5 lepas ke depan dan turun dari S1.', n: { geser: [0, -3, 4.6] } },
      ],
    },
    desc: 'Vertebra L5 bergeser ke depan terhadap sakrum. Diskus L5–S1 ikut tertarik dan akar saraf L5 dapat teregang atau terjepit di foramen.',
    clin: [['Nyeri', 'Pinggang bawah, bertambah saat ekstensi atau berdiri lama; dapat menjalar ke tungkai.'], ['Tanda', 'Step-off teraba pada prosesus spinosus; hamstring sering tegang.'], ['Tes', 'Stork test (nyeri ekstensi satu tungkai), foto lateral untuk derajat Meyerding.']],
    lapis: ['tulang', 'diskus', 'saraf'], kamera: { pusat: [0, 98.6, 2.2], arah: [-1, 0.08, 0.12], jarak: 38 },
    efek: (n) => [
      { tipe: 'geser', pada: ['vertebra_l5', 'vertebra_l4', 'vertebra_l3', 'vertebra_l2', 'intervertebral_disc_l4_l5', 'intervertebral_disc_l3_l4', 'intervertebral_disc_l2_l3', 'nucleus_pulposus_l4_l5', 'nucleus_pulposus_l3_l4', 'nucleus_pulposus_l2_l3'], arah: n.geser },
      { tipe: 'geser', pada: ['intervertebral_disc_l5_s1', 'nucleus_pulposus_l5_s1', 'cauda_equina', 'anterior_longitudinal_ligament', 'posterior_longitudinal_ligament', 'ligamenta_flava', 'supraspinous_ligament', 'interspinous_ligaments'], arah: n.geser, dariY: [95.2, 97.6] },
      { tipe: 'warna', pada: ['intervertebral_disc_l5_s1'], titik: [0, 96.2, 3.8], radius: 4.5, warna: MERAH, kuat: 0.7 },
      { tipe: 'warna', pada: ['cauda_equina'], titik: [-1.6, 96.8, 1.8], radius: 1.6, warna: MERAH, kuat: 0.8 },
    ],
    label: [['vertebra_l4', 'Vertebra L4', [-3, 101.6, 5]], ['vertebra_l5', 'Vertebra L5', [-3, 98.4, 5]], ['sacrum', 'Sakrum (S1)', [-3.5, 94.5, 2.5]], ['intervertebral_disc_l5_s1', 'Diskus L5–S1 tergeser', [-2.4, 96, 4.8], true]],
  },
  {
    id: 'stenosis-lumbal', regio: 'lumbal', nama: 'Stenosis lumbal', judul: 'Stenosis Lumbal', sub: 'Penyempitan kanal spinal · L4–L5', sakit: 'Stenosis', mini: ['L4', 'L5'],
    grade: {
      sistem: 'Schizas (MRI)', awal: 2, daftar: [
        { kode: 'A', arti: 'Cairan serebrospinal masih jelas terlihat di dalam kantong dura.', n: { f: 0.12, d: 0.12, s: 0.15 } },
        { kode: 'B', arti: 'Akar saraf memenuhi kantong dura, sebagian cairan masih terlihat.', n: { f: 0.25, d: 0.32, s: 0.45 } },
        { kode: 'C', arti: 'Akar saraf tidak dapat dibedakan dan cairan hilang; lemak epidural belakang masih ada.', n: { f: 0.4, d: 0.6, s: 0.8 } },
        { kode: 'D', arti: 'Seperti C, dan lemak epidural belakang ikut hilang.', n: { f: 0.55, d: 0.8, s: 1 } },
      ],
    },
    desc: 'Kanal spinal menyempit karena penebalan ligamentum flavum dan penonjolan diskus, sehingga saraf kauda ekuina terjepit dari depan dan belakang.',
    clin: [['Nyeri', 'Klaudikasio neurogenik: tungkai nyeri, berat, atau kesemutan saat berjalan atau berdiri.'], ['Tanda', 'Membaik saat duduk atau membungkuk (shopping cart sign).'], ['Tes', 'Bedakan dari klaudikasio vaskular dengan nadi perifer dan tes sepeda.']],
    lapis: ['tulang', 'diskus', 'ligamen', 'saraf'], sembunyi: ['anterior_longitudinal_ligament', 'supraspinous_ligament', 'interspinous_ligaments', 'posterior_longitudinal_ligament'], potong: { pada: ['vertebra_l4', 'vertebra_l5'], x: -0.8, z: 2.9, y: [90, 120] }, kamera: { pusat: [0, 99.8, 1.8], arah: [-0.86, 0.2, -0.5], jarak: 30 },
    efek: (n) => [
      { tipe: 'bengkak', pada: ['ligamenta_flava'], titik: [0, 99.6, 0.3], radius: 2.4, tebal: n.f, warna: JINGGA, kuat: 0.9 },
      { tipe: 'tonjol', pada: ['intervertebral_disc_l4_l5'], titik: [0, 99.5, 3.1], arah: [0, 0, -n.d], radius: 1.8, warna: MERAH, kuat: 0.9 },
      { tipe: 'warna', pada: ['cauda_equina'], titik: [0, 99.5, 1.8], radius: 1.8, warna: MERAH, kuat: n.s },
    ],
    label: [['vertebra_l4', 'Vertebra L4', [-3, 102, 4]], ['vertebra_l5', 'Vertebra L5', [-3, 97.6, 4]], ['cauda_equina', 'Kauda ekuina', [-0.5, 99.5, 1.8]], ['ligamenta_flava', 'Lig. flavum menebal', [-0.8, 99.7, 0.3], true], ['intervertebral_disc_l4_l5', 'Diskus menonjol', [-1, 99.5, 3.1], true]],
  },
  hnp({
    servikal: true, ruas: 'C5–C6', atas: 'C5', bawah: 'C6', akar: 'C6', disk: 'c5_c6', titik: [-0.9, 147.0, 3.7], arah: [-0.38, 0, -0.42], dorong: [-0.15, 0, -0.15], saraf: ['roots_of_brachial_plexus', 'spinal_ganglion', 'anterior_root_of_spinal_nerve', 'posterior_root_of_spinal_nerve'], titikSaraf: [-1.7, 147, 3.1], potong: { pada: ['vertebra_c5', 'vertebra_c6'], x: -0.75, z: 3.7, y: [140, 160] },
    kamera: { pusat: [-0.3, 147.0, 2.8], arah: [-0.9, 0.2, -0.42], jarak: 23 },
    desc: 'Inti diskus pada segmen C5–C6 menonjol dan dapat menekan akar saraf C6 di foramen.',
    clin: [['Nyeri', 'Leher menjalar ke bahu, sisi lateral lengan, hingga ibu jari dan telunjuk.'], ['Sensorik', 'Kesemutan atau baal di ibu jari dan telunjuk.'], ['Motorik', 'Kelemahan fleksi siku dan ekstensi pergelangan tangan; refleks biseps dapat menurun.'], ['Tes', 'Spurling, distraksi servikal, ULTT 1.']],
  }),
  hnp({
    servikal: true, ruas: 'C6–C7', atas: 'C6', bawah: 'C7', akar: 'C7', disk: 'c6_c7', titik: [-0.9, 145.6, 3.2], arah: [-0.38, 0, -0.42], dorong: [-0.15, 0, -0.15], saraf: ['roots_of_brachial_plexus', 'spinal_ganglion', 'anterior_root_of_spinal_nerve', 'posterior_root_of_spinal_nerve'], titikSaraf: [-1.7, 145.6, 2.6], potong: { pada: ['vertebra_c6', 'vertebra_c7'], x: -0.75, z: 3.2, y: [140, 160] },
    kamera: { pusat: [-0.3, 145.6, 2.4], arah: [-0.9, 0.2, -0.42], jarak: 23 },
    desc: 'Inti diskus pada segmen C6–C7 menonjol dan dapat menekan akar saraf C7 di foramen.',
    clin: [['Nyeri', 'Leher menjalar ke belakang lengan hingga jari tengah.'], ['Sensorik', 'Kesemutan atau baal di jari tengah.'], ['Motorik', 'Kelemahan ekstensi siku dan fleksi pergelangan tangan; refleks triseps dapat menurun.'], ['Tes', 'Spurling, distraksi servikal, ULTT 1.']],
  }),
  hnp({
    ruas: 'L3–L4', atas: 'L3', bawah: 'L4', akar: 'L4', disk: 'l3_l4', titik: [-1.2, 102.9, 3.8], arah: [-0.25, 0, -0.95], dorong: [-0.15, 0, -0.45], saraf: ['cauda_equina'], titikSaraf: [-1.2, 102.6, 2.8], potong: { pada: ['vertebra_l3', 'vertebra_l4'], x: -0.8, z: 3.4, y: [90, 120] },
    kamera: { pusat: [0, 102.8, 3], arah: [-0.86, 0.2, -0.5], jarak: 30 },
    desc: 'Inti diskus menonjol lewat robekan cincin diskus pada segmen L3–L4 dan dapat menekan akar saraf L4.',
    clin: [['Nyeri', 'Paha depan, dapat menjalar ke sisi dalam tungkai bawah.'], ['Sensorik', 'Kesemutan atau baal di sisi medial tungkai bawah.'], ['Motorik', 'Kelemahan ekstensi lutut; refleks patela dapat menurun.'], ['Tes', 'Femoral nerve stretch test (prone knee bend).']],
  }),
  {
    id: 'degenerasi-diskus', regio: 'lumbal', nama: 'Degenerasi diskus L4–L5', judul: 'Degenerasi Diskus', sub: 'Potongan tengah · L4–L5', sakit: 'Degenerasi', mini: ['L4', 'L5'],
    grade: {
      sistem: 'Pfirrmann (MRI)', awal: 3, daftar: [
        { kode: 'I', arti: 'Diskus normal: inti cerah homogen, tinggi normal.', n: { t: 0, s: 0, b: 0 } },
        { kode: 'II', arti: 'Inti tidak homogen, batas inti dan anulus masih jelas, tinggi normal.', n: { t: 0, s: 0.55, b: 0 } },
        { kode: 'III', arti: 'Inti abu-abu, batas inti dan anulus kabur, tinggi normal atau sedikit turun.', n: { t: 0.2, s: 0.75, b: 0.1 } },
        { kode: 'IV', arti: 'Inti abu-abu sampai hitam, batas hilang, tinggi menurun.', n: { t: 0.5, s: 0.85, b: 0.22 } },
        { kode: 'V', arti: 'Inti hitam, ruang diskus kolaps.', n: { t: 0.85, s: 1, b: 0.35 } },
      ],
    },
    desc: 'Inti diskus kehilangan air sehingga diskus menipis dan mudah menonjol. Beban berpindah ke sendi faset dan tepi vertebra.',
    clin: [['Nyeri', 'Pinggang bawah, bertambah saat duduk lama, membungkuk, atau mengangkat.'], ['Catatan', 'Sering ditemukan tanpa keluhan; cocokkan dengan pemeriksaan klinis.'], ['Tes', 'Gerakan berulang (repeated movement), penilaian gerak lumbal.']],
    lapis: ['tulang', 'diskus', 'saraf'], kamera: { pusat: [0, 99.9, 3.4], arah: [-1, 0.1, 0.14], jarak: 30 },
    potong: { pada: ['vertebra_l2', 'vertebra_l3', 'vertebra_l4', 'vertebra_l5', 'sacrum', 'intervertebral_disc_l2_l3', 'intervertebral_disc_l3_l4', 'intervertebral_disc_l4_l5', 'intervertebral_disc_l5_s1'], x: -0.12, z: 99, y: [80, 125] },
    efek: (n) => [
      { tipe: 'geser', pada: ['vertebra_l4', 'vertebra_l3', 'vertebra_l2', 'intervertebral_disc_l3_l4', 'intervertebral_disc_l2_l3', 'nucleus_pulposus_l3_l4', 'nucleus_pulposus_l2_l3'], arah: [0, -n.t, 0] },
      { tipe: 'geser', pada: ['intervertebral_disc_l4_l5', 'nucleus_pulposus_l4_l5', 'cauda_equina'], arah: [0, -n.t, 0], dariY: [98.9, 100.6] },
      { tipe: 'tonjol', pada: ['intervertebral_disc_l4_l5'], titik: [0, 99.4, 3.1], arah: [0, 0, -n.b], radius: 1.4 },
      { tipe: 'tonjol', pada: ['intervertebral_disc_l4_l5'], titik: [0, 100.2, 6.8], arah: [0, 0, n.b], radius: 1.6 },
      { tipe: 'warna', pada: ['nucleus_pulposus_l4_l5'], titik: [0, 99.8, 4.9], radius: 9, warna: KUSAM, kuat: n.s },
      { tipe: 'warna', pada: ['intervertebral_disc_l4_l5'], titik: [0, 99.8, 4.9], radius: 9, warna: KUSAM, kuat: n.s * 0.8 },
    ],
    label: [['vertebra_l4', 'Vertebra L4', [-0.1, 101.8, 6.6]], ['vertebra_l5', 'Vertebra L5', [-0.1, 97.6, 6]], ['intervertebral_disc_l3_l4', 'Diskus L3–L4 (pembanding)', [-0.1, 103.4, 7]], ['nucleus_pulposus_l4_l5', 'Inti diskus L4–L5', [-0.5, 99.9, 4.9]], ['cauda_equina', 'Kauda ekuina', [-0.4, 101.5, 2.8]]],
  },
  {
    id: 'stenosis-servikal', regio: 'servikal', nama: 'Stenosis servikal', judul: 'Stenosis Servikal', sub: 'Penekanan medula spinalis · C5–C6', sakit: 'Stenosis', mini: ['C5', 'C6'],
    grade: {
      sistem: 'Kang (MRI)', awal: 1, daftar: [
        { kode: '1', arti: 'Ruang cairan di sekitar medula hilang lebih dari 50%, bentuk medula masih normal.', n: { d: 0.25, f: 0.12, m: 0, s: 0.2 } },
        { kode: '2', arti: 'Medula tertekan dan berubah bentuk, sinyalnya masih normal.', n: { d: 0.55, f: 0.22, m: 0.28, s: 0.55 } },
        { kode: '3', arti: 'Medula tertekan disertai perubahan sinyal (mielopati).', n: { d: 0.8, f: 0.3, m: 0.5, s: 1 } },
      ],
    },
    desc: 'Kanal servikal menyempit oleh penonjolan diskus dari depan dan penebalan ligamentum flavum dari belakang, sehingga medula spinalis dapat tertekan.',
    clin: [['Keluhan', 'Tangan kikuk, langkah tidak stabil, kesemutan di beberapa anggota gerak.'], ['Tanda', 'Hiperrefleksia dan gangguan jalan; tanda mielopati perlu rujukan segera.'], ['Tes', 'Hoffmann, Babinski, klonus, tandem gait.']],
    lapis: ['tulang', 'diskus', 'ligamen', 'saraf'], sembunyi: ['nuchal_ligament', 'interspinous_ligaments', 'anterior_longitudinal_ligament', 'posterior_longitudinal_ligament', 'roots_of_brachial_plexus', 'superior_trunk_of_brachial_plexus', 'middle_trunk_of_brachial_plexus', 'inferior_trunk_of_brachial_plexus', 'spinal_ganglion', 'anterior_root_of_spinal_nerve', 'posterior_root_of_spinal_nerve'],
    potong: { pada: ['vertebra_c3', 'vertebra_c4', 'vertebra_c5', 'vertebra_c6', 'vertebra_c7', 'vertebra_t1', 'intervertebral_disc_c3_c4', 'intervertebral_disc_c4_c5', 'intervertebral_disc_c5_c6', 'intervertebral_disc_c6_c7', 'intervertebral_disc_c7_t1'], x: -0.1, z: 99, y: [130, 160] },
    kamera: { pusat: [0, 147.2, 2.6], arah: [-1, 0.1, 0.05], jarak: 21 },
    efek: (n) => [
      { tipe: 'tonjol', pada: ['intervertebral_disc_c5_c6'], titik: [0, 147, 3.6], arah: [0, 0, -n.d], radius: 0.7, warna: MERAH, radiusWarna: 0.9, kuat: 0.95 },
      { tipe: 'bengkak', pada: ['ligamenta_flava'], titik: [0, 147, 1.6], radius: 1.1, tebal: n.f, warna: JINGGA, radiusWarna: 1.3, kuat: 0.9 },
      { tipe: 'dorong', pada: ['white_matter_of_spinal_cord_2'], titik: [0, 147, 3.3], arah: [0, 0, -n.m], radius: 0.95, warna: MERAH, radiusWarna: 1.3, kuat: n.s },
    ],
    label: [['vertebra_c5', 'Vertebra C5', [-0.1, 148.3, 4.8]], ['vertebra_c6', 'Vertebra C6', [-0.1, 146, 4.6]], ['white_matter_of_spinal_cord_2', 'Medula spinalis', [-0.6, 149, 2.9]], ['ligamenta_flava', 'Lig. flavum', [-0.4, 147, 1.6]], ['intervertebral_disc_c5_c6', 'Diskus menonjol', [-0.3, 147, 3.6], true]],
  },
  {
    id: 'whiplash', regio: 'servikal', nama: 'Whiplash (WAD)', judul: 'Whiplash', sub: 'Whiplash-associated disorders', sakit: 'Cedera', mini: ['C5', 'C6'],
    grade: {
      sistem: 'Quebec Task Force', awal: 1, daftar: [
        { kode: 'I', arti: 'Nyeri, kaku, atau nyeri tekan leher tanpa tanda fisik.', n: { o: 0.4, l: 0.2, s: 0, g: 0 } },
        { kode: 'II', arti: 'Keluhan leher disertai tanda muskuloskeletal: ROM menurun, nyeri tekan setempat.', n: { o: 0.85, l: 0.8, s: 0, g: 0 } },
        { kode: 'III', arti: 'Keluhan leher disertai tanda neurologis.', n: { o: 0.85, l: 0.9, s: 0.95, g: 0 } },
        { kode: 'IV', arti: 'Fraktur atau dislokasi. Imobilisasi dan rujuk segera.', n: { o: 0.95, l: 1, s: 0.95, g: 0.55 } },
      ],
    },
    desc: 'Leher terlempar cepat ke belakang lalu ke depan, sehingga otot, ligamen, dan sendi faset servikal meregang melebihi batasnya.',
    clin: [['Keluhan', 'Nyeri dan kaku leher, sakit kepala, pusing; dapat muncul beberapa jam setelah kejadian.'], ['Waspada', 'Gunakan Canadian C-spine rule sebelum menilai gerak.'], ['Tes', 'ROM servikal, palpasi, pemeriksaan neurologis, Spurling bila aman.']],
    lapis: ['tulang', 'diskus', 'ligamen', 'saraf', 'otot'], tampil: ['multifidus_colli_muscle', 'semispinalis_colli_muscle'], sembunyi: ['nuchal_ligament'], kamera: { pusat: [-0.8, 147, 1.6], arah: [-0.8, 0.15, -0.65], jarak: 26 },
    efek: (n) => [
      { tipe: 'geser', pada: ['vertebra_c3', 'vertebra_c4', 'vertebra_c5', 'intervertebral_disc_c3_c4', 'intervertebral_disc_c4_c5', 'nucleus_pulposus_c3_c4', 'nucleus_pulposus_c4_c5'], arah: [0, 0, n.g] },
      { tipe: 'geser', pada: ['intervertebral_disc_c5_c6', 'nucleus_pulposus_c5_c6', 'interspinous_ligaments', 'ligamenta_flava', 'anterior_longitudinal_ligament', 'posterior_longitudinal_ligament', 'white_matter_of_spinal_cord_2'], arah: [0, 0, n.g], dariY: [146.4, 147.8] },
      { tipe: 'warna', pada: ['multifidus_colli_muscle', 'semispinalis_colli_muscle'], titik: [-1.2, 147.3, 0.6], radius: 4.2, warna: MERAH, kuat: n.o },
      { tipe: 'warna', pada: ['interspinous_ligaments', 'ligamenta_flava'], titik: [0, 147, 0.2], radius: 2.6, warna: MERAH, kuat: n.l },
      { tipe: 'warna', pada: ['roots_of_brachial_plexus', 'spinal_ganglion', 'anterior_root_of_spinal_nerve', 'posterior_root_of_spinal_nerve'], titik: [-3, 146.5, 3.8], radius: 3.4, warna: MERAH, kuat: n.s },
    ],
    label: (n) => [['vertebra_c5', n.g ? 'C5 bergeser' : 'Vertebra C5', [-2.6, 148, 2.4], !!n.g], ['vertebra_c7', 'Vertebra C7', [-1, 145, -1.8]], ['multifidus_colli_muscle', 'M. multifidus', [-1.4, 146.6, 1.2]], ['semispinalis_colli_muscle', 'M. semispinalis', [-1.6, 145, -0.6]], ['interspinous_ligaments', 'Lig. interspinosum', [0, 147, 0]], ['roots_of_brachial_plexus', 'Akar saraf', [-2.6, 146.6, 3.4]]],
  },
  {
    id: 'skoliosis', regio: 'punggung', nama: 'Skoliosis torakal', judul: 'Skoliosis', sub: 'Kurva torakal ke kanan · puncak T8', sakit: 'Skoliosis', mini: ['T7', 'T9'],
    grade: {
      sistem: 'Sudut Cobb', awal: 1, daftar: [
        { kode: 'Ringan', arti: 'Sekitar 10–25°.', n: { k: 1.8, r: 6 } },
        { kode: 'Sedang', arti: 'Sekitar 25–45°.', n: { k: 3.6, r: 14 } },
        { kode: 'Berat', arti: 'Lebih dari 45°.', n: { k: 5.8, r: 24 } },
      ],
    },
    desc: 'Tulang belakang melengkung ke samping disertai rotasi ruas, sehingga iga menonjol di sisi cembung (rib hump).',
    clin: [['Tanda', 'Bahu dan skapula tidak sejajar, lipat pinggang asimetris, rib hump.'], ['Pantau', 'Risiko bertambah besar saat masa pertumbuhan (tanda Risser rendah).'], ['Tes', 'Adam forward bend dengan skoliometer; foto berdiri untuk sudut Cobb.']],
    lapis: ['tulang', 'diskus'], kamera: { pusat: [0, 117, 1], arah: [0.12, 0.06, -1], jarak: 108, hp: 1.15 },
    sembunyi: ['white_matter_of_spinal_cord_2', 'cauda_equina'],
    efek: (n) => [
      { tipe: 'lengkung', pada: '*', z: 1.5, kurva: [{ y: 126.7, tinggi: 17, simpang: -n.k, rotasi: n.r }, { y: 106, tinggi: 10, simpang: n.k * 0.3, rotasi: -n.r * 0.5 }] },
      { tipe: 'warna', pada: ['vertebra_t7', 'vertebra_t8', 'vertebra_t9'], titik: [0, 126.7, 0], radius: 6, warna: MERAH, kuat: 0.6 },
    ],
    label: [['vertebra_c7', 'Vertebra C7', [0, 145, -2]], ['vertebra_t8', 'Puncak kurva (T8)', [0, 125, -4], true], ['eighth_rib', 'Rib hump', [-9, 122, -4], true], ['vertebra_l1', 'Vertebra L1', [0, 111, -1.5]], ['sacrum', 'Sakrum', [0, 92, -4]]],
  },
  {
    id: 'fraktur-kompresi', regio: 'punggung', nama: 'Fraktur kompresi L1', judul: 'Fraktur Kompresi', sub: 'Vertebra L1', sakit: 'Fraktur', mini: ['T12', 'L1'],
    grade: {
      sistem: 'Genant', awal: 1, daftar: [
        { kode: '1', arti: 'Ringan: tinggi korpus berkurang 20–25%.', n: { r: 0.23, s: 0.6 } },
        { kode: '2', arti: 'Sedang: tinggi korpus berkurang 25–40%.', n: { r: 0.34, s: 0.8 } },
        { kode: '3', arti: 'Berat: tinggi korpus berkurang lebih dari 40%.', n: { r: 0.52, s: 0.95 } },
      ],
    },
    desc: 'Bagian depan korpus vertebra L1 ambruk sehingga berbentuk baji dan tulang belakang condong ke depan. Paling sering terkait osteoporosis.',
    clin: [['Nyeri', 'Mendadak di pinggang atas atau punggung bawah, bertambah saat berdiri dan membungkuk.'], ['Waspada', 'Defisit neurologis, riwayat kanker, atau trauma berat perlu rujukan.'], ['Tes', 'Nyeri ketuk prosesus spinosus, supine sign; hindari fleksi berbeban.']],
    lapis: ['tulang', 'diskus', 'saraf'], kamera: { pusat: [0, 112, 2.4], arah: [-1, 0.08, 0.2], jarak: 40 },
    sembunyi: IGA_DAN_DADA,
    efek: (n) => [
      { tipe: 'putar', pada: ['vertebra_l1', 'white_matter_of_spinal_cord_2', 'cauda_equina'], titik: [0, 111.7, 2.8], arah: [1, 0, 0], sudut: SUDUT_BAJI(n.r), dariY: [110.4, 113.2] },
      { tipe: 'putar', pada: ATAS_L1, titik: [0, 111.7, 2.8], arah: [1, 0, 0], sudut: SUDUT_BAJI(n.r) },
      { tipe: 'osteofit', pada: ['vertebra_l1'], titik: [0, 112, 6.6], radius: 2.4, tebal: n.r * 0.7, warna: MERAH, radiusWarna: 3.4, kuat: n.s },
    ],
    label: [['vertebra_t12', 'Vertebra T12', [-2, 115, 4]], ['vertebra_l1', 'Korpus L1 ambruk', [-1.6, 112.2, 6], true], ['vertebra_l2', 'Vertebra L2', [-2, 108.6, 5]], ['intervertebral_disc_l1_l2', 'Diskus L1–L2', [-1.8, 110, 5]]],
  },
];
