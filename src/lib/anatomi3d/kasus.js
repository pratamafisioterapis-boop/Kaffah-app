// Data kasus menu "Anatomi 3D". Kasus baru: tambahkan di KASUS (dan strukturnya di tools/anatomi3d/regio.mjs bila belum ada di berkas glb).
// Koordinat dalam cm: +Y atas, +Z depan, sisi kanan tubuh = X negatif.
//
// efek (keadaan sakit; tombol Normal mengembalikannya ke bentuk asli):
//   tonjol / dorong : titik di sekitar `titik` tergeser sejauh `arah`, makin jauh makin kecil (radius)
//   geser           : seluruh struktur tergeser; `dariY` [a, b] = bertahap dari tinggi a ke b
//   bengkak         : permukaan mengembang setebal `tebal`
//   osteofit        : tonjolan tulang tidak rata setebal `tebal`
//   robek           : celah tegak lurus `arah` selebar 2 x `lebar`, hanya di dalam `radius`
//   warna           : tanpa perubahan bentuk
// Semua boleh diberi `warna` (dan titikWarna / radiusWarna bila areanya berbeda). Maksimal 3 warna per struktur.
// potong: jendela pada tulang (bagian dengan x < potong.x, atau x > potong.x bila sisi: 1, dan z < potong.z di rentang y dibuang) agar kanal saraf terlihat.
// kamera.hp: pengali jarak di layar tegak (bawaan 1.25).
// label: [struktur, teks, titik terdekat, hanya saat sakit]

const MERAH = '#d3200f';
const JINGGA = '#e8590c';

export const REGIO = {
  lumbal: { label: 'Lumbal', pusat: [0, 100.5, 2.5], radius: 11 },
  servikal: { label: 'Servikal', pusat: [0, 147, 2.5], radius: 9 },
  bahu: { label: 'Bahu', pusat: [-15, 138, 1], radius: 14 },
  siku: { label: 'Siku', pusat: [-23, 109, 2], radius: 12 },
  tangan: { label: 'Tangan', pusat: [-27, 82.5, 8.5], radius: 15 },
  panggul: { label: 'Panggul', pusat: [-8, 87.5, 1.5], radius: 15 },
  lutut: { label: 'Lutut', pusat: [-7.7, 43.5, 2.5], radius: 12 },
  kaki: { label: 'Kaki', pusat: [-8.5, 7, 4], radius: 17 },
};

export const LAPISAN = {
  tulang: { nama: 'Tulang', warna: '#e6d3ae' },
  diskus: { nama: 'Diskus dan nukleus', warna: '#a79fe0' },
  ligamen: { nama: 'Ligamen', warna: '#dfe3e6' },
  kapsul: { nama: 'Kapsul sendi', warna: '#9fb8d3' },
  otot: { nama: 'Otot dan tendon', warna: '#c0564b' },
  saraf: { nama: 'Saraf', warna: '#f3c63a' },
  bursa: { nama: 'Bursa', warna: '#67b7d8' },
};
// Nama lapisan "diskus" berbeda per regio
export const namaLapisan = (k, regio) => (k !== 'diskus' ? k === 'bursa' && regio === 'tangan' ? 'Selubung tendon' : LAPISAN[k].nama
  : regio === 'lutut' ? 'Meniskus' : ['bahu', 'panggul'].includes(regio) ? 'Labrum' : LAPISAN.diskus.nama);

const hnp = ({ ruas, atas, bawah, akar, disk, titik, arah, dorong, saraf, titikSaraf, potong, kamera, desc, clin, servikal }) => ({
  id: `hnp-${disk}`, regio: servikal ? 'servikal' : 'lumbal', nama: `HNP ${ruas}`, judul: servikal ? 'HNP Servikal' : 'HNP Lumbal', sub: `Hernia nukleus pulposus · ${ruas}`,
  sakit: 'HNP', mini: [atas, bawah], banding: true, desc, clin, lapis: ['tulang', 'diskus', 'saraf'], kamera, potong,
  efek: [
    { tipe: 'tonjol', pada: [`intervertebral_disc_${disk}`], titik, arah, radius: servikal ? 0.6 : 1.15, warna: MERAH, titikWarna: titik.map((v, i) => v + arah[i] * 0.2), radiusWarna: servikal ? 0.75 : 1.5, kuat: 1 },
    { tipe: 'dorong', pada: saraf, titik: titikSaraf, arah: dorong, radius: servikal ? 0.8 : 1.3, warna: MERAH, radiusWarna: servikal ? 0.8 : 1.3, kuat: 0.75 },
  ],
  label: [
    [`vertebra_${atas.toLowerCase()}`, `Vertebra ${atas}`, [-3, kamera.pusat[1] + (servikal ? 0.9 : 2.2), 4]],
    [bawah === 'S1' ? 'sacrum' : `vertebra_${bawah.toLowerCase()}`, bawah === 'S1' ? 'Sakrum (S1)' : `Vertebra ${bawah}`, [-3, kamera.pusat[1] - (servikal ? 1.1 : 2.4), 4]],
    [`intervertebral_disc_${disk}`, `Diskus ${ruas}`, [-3, kamera.pusat[1], servikal ? 4.6 : 5.5]],
    [`intervertebral_disc_${disk}`, 'Herniasi diskus', titik.map((v, i) => v + arah[i] * 0.3), true],
    [saraf[0], `Akar saraf ${akar}`, titikSaraf],
  ],
});

export const KASUS = [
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
    desc: 'Vertebra L5 bergeser ke depan terhadap sakrum. Diskus L5–S1 ikut tertarik dan akar saraf L5 dapat teregang atau terjepit di foramen.',
    clin: [['Nyeri', 'Pinggang bawah, bertambah saat ekstensi atau berdiri lama; dapat menjalar ke tungkai.'], ['Tanda', 'Step-off teraba pada prosesus spinosus; hamstring sering tegang.'], ['Tes', 'Stork test (nyeri ekstensi satu tungkai), foto lateral untuk derajat Meyerding.']],
    lapis: ['tulang', 'diskus', 'saraf'], kamera: { pusat: [0, 98.6, 2.2], arah: [-1, 0.08, 0.12], jarak: 38 },
    efek: [
      { tipe: 'geser', pada: ['vertebra_l5', 'vertebra_l4', 'vertebra_l3', 'vertebra_l2', 'intervertebral_disc_l4_l5', 'intervertebral_disc_l3_l4', 'intervertebral_disc_l2_l3', 'nucleus_pulposus_l4_l5', 'nucleus_pulposus_l3_l4', 'nucleus_pulposus_l2_l3'], arah: [0, -0.25, 1.15] },
      { tipe: 'geser', pada: ['intervertebral_disc_l5_s1', 'nucleus_pulposus_l5_s1', 'cauda_equina', 'anterior_longitudinal_ligament', 'posterior_longitudinal_ligament', 'ligamenta_flava', 'supraspinous_ligament', 'interspinous_ligaments'], arah: [0, -0.25, 1.15], dariY: [95.2, 97.6] },
      { tipe: 'warna', pada: ['intervertebral_disc_l5_s1'], titik: [0, 96.2, 3.8], radius: 4.5, warna: MERAH, kuat: 0.7 },
      { tipe: 'warna', pada: ['cauda_equina'], titik: [-1.6, 96.8, 1.8], radius: 1.6, warna: MERAH, kuat: 0.8 },
    ],
    label: [['vertebra_l4', 'Vertebra L4', [-3, 101.6, 5]], ['vertebra_l5', 'Vertebra L5', [-3, 98.4, 5]], ['sacrum', 'Sakrum (S1)', [-3.5, 94.5, 2.5]], ['intervertebral_disc_l5_s1', 'Diskus L5–S1 tergeser', [-2.4, 96, 4.8], true]],
  },
  {
    id: 'stenosis-lumbal', regio: 'lumbal', nama: 'Stenosis lumbal', judul: 'Stenosis Lumbal', sub: 'Penyempitan kanal spinal · L4–L5', sakit: 'Stenosis', mini: ['L4', 'L5'],
    desc: 'Kanal spinal menyempit karena penebalan ligamentum flavum dan penonjolan diskus, sehingga saraf kauda ekuina terjepit dari depan dan belakang.',
    clin: [['Nyeri', 'Klaudikasio neurogenik: tungkai nyeri, berat, atau kesemutan saat berjalan atau berdiri.'], ['Tanda', 'Membaik saat duduk atau membungkuk (shopping cart sign).'], ['Tes', 'Bedakan dari klaudikasio vaskular dengan nadi perifer dan tes sepeda.']],
    lapis: ['tulang', 'diskus', 'ligamen', 'saraf'], sembunyi: ['anterior_longitudinal_ligament', 'supraspinous_ligament', 'interspinous_ligaments', 'posterior_longitudinal_ligament'], potong: { pada: ['vertebra_l4', 'vertebra_l5'], x: -0.8, z: 2.9, y: [90, 120] }, kamera: { pusat: [0, 99.8, 1.8], arah: [-0.86, 0.2, -0.5], jarak: 30 },
    efek: [
      { tipe: 'bengkak', pada: ['ligamenta_flava'], titik: [0, 99.6, 0.3], radius: 2.4, tebal: 0.4, warna: JINGGA, kuat: 0.9 },
      { tipe: 'tonjol', pada: ['intervertebral_disc_l4_l5'], titik: [0, 99.5, 3.1], arah: [0, 0, -0.6], radius: 1.8, warna: MERAH, kuat: 0.9 },
      { tipe: 'warna', pada: ['cauda_equina'], titik: [0, 99.5, 1.8], radius: 1.8, warna: MERAH, kuat: 0.8 },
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
  {
    id: 'robek-rotator-cuff', regio: 'bahu', nama: 'Robekan rotator cuff', judul: 'Robekan Rotator Cuff', sub: 'Tendon supraspinatus', sakit: 'Robek',
    desc: 'Tendon supraspinatus robek di dekat perlekatannya pada tuberkulum mayus humerus, sehingga kekuatan mengangkat lengan berkurang.',
    clin: [['Nyeri', 'Sisi luar bahu, terutama malam hari dan saat mengangkat lengan.'], ['Tanda', 'Kelemahan abduksi dan rotasi eksternal; drop arm pada robekan besar.'], ['Tes', 'Empty can (Jobe), drop arm, external rotation lag sign.']],
    lapis: ['tulang', 'otot', 'ligamen'], sembunyi: ['acromial_part_of_deltoid_muscle', 'clavicular_part_of_deltoid_muscle', 'scapular_spinal_part_of_deltoid_muscle'], kamera: { pusat: [-16, 137.5, 1], arah: [-0.55, 0.75, 0.75], jarak: 38 },
    efek: [{ tipe: 'robek', pada: ['supraspinatus_muscle'], titik: [-17.6, 140.2, 2.4], arah: [-0.8, -0.3, 0.4], radius: 4, lebar: 0.6 },
      { tipe: 'bengkak', pada: ['supraspinatus_muscle'], titik: [-17.6, 140, 2.4], radius: 5, tebal: 0.1 }],
    label: [['supraspinatus_muscle', 'M. supraspinatus', [-10.2, 141, -2.4]], ['humerus', 'Humerus', [-19, 134, 3]], ['scapula', 'Akromion', [-17, 141.4, 0]], ['supraspinatus_muscle', 'Robekan tendon', [-16.9, 140.3, 2.4], true], ['subscapularis_muscle', 'M. subskapularis', [-15.5, 136.5, 4.5]]],
  },
  {
    id: 'impingement-bahu', regio: 'bahu', nama: 'Impingement bahu', judul: 'Impingement Subakromial', sub: 'Bursitis dan tendinopati supraspinatus', sakit: 'Impingement',
    desc: 'Bursa subakromial meradang dan membengkak, sehingga ruang di bawah akromion menyempit dan tendon supraspinatus ikut teriritasi.',
    clin: [['Nyeri', 'Sisi anterolateral bahu saat mengangkat lengan atau meraih ke atas.'], ['Tanda', 'Painful arc pada abduksi sekitar 60–120°.'], ['Tes', 'Neer, Hawkins-Kennedy, painful arc.']],
    lapis: ['tulang', 'otot', 'ligamen', 'bursa'], sembunyi: ['acromial_part_of_deltoid_muscle', 'clavicular_part_of_deltoid_muscle', 'scapular_spinal_part_of_deltoid_muscle'], kamera: { pusat: [-16.2, 138.5, 1.6], arah: [-0.7, 0.2, 0.75], jarak: 36 },
    efek: [
      { tipe: 'bengkak', pada: ['subacromial_bursa', 'subdeltoid_bursa'], tebal: 0.22, titik: [-17, 140, 2.2], radiusWarna: 5, warna: MERAH, kuat: 0.9 },
      { tipe: 'warna', pada: ['supraspinatus_muscle'], titik: [-17.6, 140, 2.4], radius: 2.6, warna: MERAH, kuat: 0.75 },
    ],
    label: [['scapula', 'Akromion', [-16.8, 141.4, 0.5]], ['subacromial_bursa', 'Bursa subakromial', [-16.6, 140.6, 2.8]], ['subdeltoid_bursa', 'Bursa subdeltoid', [-19, 139, 4]], ['coraco_acromial_ligament', 'Lig. korakoakromial', [-14.6, 140.8, 3.6]], ['humerus', 'Humerus', [-19, 134, 3]]],
  },
  {
    id: 'frozen-shoulder', regio: 'bahu', nama: 'Frozen shoulder', judul: 'Frozen Shoulder', sub: 'Kapsulitis adhesiva', sakit: 'Kapsulitis',
    desc: 'Kapsul sendi glenohumeral meradang, menebal, dan mengerut, sehingga gerak bahu terbatas secara aktif maupun pasif.',
    clin: [['Nyeri', 'Bahu nyeri difus, sering mengganggu tidur pada fase awal.'], ['Tanda', 'Pola kapsular: rotasi eksternal paling terbatas, lalu abduksi, lalu rotasi internal.'], ['Fase', 'Freezing, frozen, lalu thawing; dapat berlangsung 1–3 tahun.']],
    lapis: ['tulang', 'kapsul', 'ligamen', 'diskus'], kamera: { pusat: [-16, 137.8, 2], arah: [-0.45, 0.12, 0.9], jarak: 38 },
    efek: [
      { tipe: 'bengkak', pada: ['articular_capsule_of_glenohumeral_joint'], tebal: 0.16, titik: [-16, 138, 2.5], radiusWarna: 7, warna: MERAH, kuat: 0.95 },
      { tipe: 'warna', pada: ['coracohumeral_ligament'], titik: [-16, 139.5, 4], radius: 5, warna: MERAH, kuat: 0.8 },
    ],
    label: [['humerus', 'Humerus', [-19, 133, 3]], ['articular_capsule_of_glenohumeral_joint', 'Kapsul sendi', [-16.5, 136, 4.4]], ['scapula', 'Skapula', [-12, 133, 1]], ['clavicle', 'Klavikula', [-11, 141.6, 4]], ['coracohumeral_ligament', 'Lig. korakohumeral', [-15.8, 139.8, 4]]],
  },
  {
    id: 'tennis-elbow', regio: 'siku', nama: 'Tennis elbow', judul: 'Tennis Elbow', sub: 'Epikondilalgia lateral · tendon ECRB', sakit: 'Tendinopati',
    desc: 'Tendon ekstensor pergelangan tangan, terutama ECRB, mengalami degenerasi di perlekatannya pada epikondilus lateral akibat beban berulang.',
    clin: [['Nyeri', 'Epikondilus lateral, bertambah saat menggenggam atau mengangkat benda.'], ['Tanda', 'Kekuatan genggam menurun karena nyeri.'], ['Tes', 'Cozen, Mill, Maudsley.']],
    lapis: ['tulang', 'otot', 'ligamen'], sembunyi: ['extensor_carpi_radialis_longus'], kamera: { pusat: [-23.6, 108.6, 2], arah: [-1, 0.12, 0.1], jarak: 38 },
    efek: [
      { tipe: 'robek', pada: ['extensor_carpi_radialis_brevis'], titik: [-24.7, 111.5, 2.1], arah: [0.1, 1, 0.1], radius: 0.9, lebar: 0.05 },
      { tipe: 'bengkak', pada: ['extensor_carpi_radialis_brevis', 'extensor_digitorum'], titik: [-24.5, 111.6, 1.9], radius: 1.8, tebal: 0.14, warna: MERAH, radiusWarna: 2.6, kuat: 0.95 },
      { tipe: 'warna', pada: ['humerus'], titik: [-24.3, 111.8, 1.8], radius: 1.5, warna: MERAH, kuat: 0.7 },
    ],
    label: [['humerus', 'Epikondilus lateral', [-24.4, 112.6, 1.8]], ['extensor_carpi_radialis_brevis', 'Tendinopati ECRB', [-25, 111.2, 2.2], true], ['extensor_digitorum', 'M. ekstensor digitorum', [-25.2, 104, 1]], ['extensor_carpi_radialis_brevis', 'M. ECRB', [-26, 105, 3.4]]],
  },
  {
    id: 'golfer-elbow', regio: 'siku', nama: "Golfer's elbow", judul: "Golfer's Elbow", sub: 'Epikondilalgia medial · fleksor-pronator', sakit: 'Tendinopati',
    desc: 'Tendon bersama fleksor-pronator (pronator teres dan fleksor karpi radialis) mengalami degenerasi di epikondilus medial.',
    clin: [['Nyeri', 'Epikondilus medial, bertambah saat fleksi pergelangan atau pronasi melawan tahanan.'], ['Tanda', 'Periksa juga N. ulnaris: kesemutan jari manis dan kelingking.'], ['Tes', "Golfer's elbow test (ekstensi pasif pergelangan dan siku), fleksi pergelangan melawan tahanan."]],
    lapis: ['tulang', 'otot', 'saraf', 'ligamen'], kamera: { pusat: [-21.6, 108.6, 2.4], arah: [0.92, 0.12, 0.45], jarak: 38 },
    efek: [
      { tipe: 'bengkak', pada: ['superficial_head_of_pronator_teres', 'flexor_carpi_radialis', 'palmaris_longus_muscle', 'humero_ulnar_head_of_flexor_digitorum_superficialis', 'humeral_head_of_flexor_carpi_ulnaris'], titik: [-19.1, 111.2, 2.1], radius: 1.8, tebal: 0.12, warna: MERAH, radiusWarna: 2.4, kuat: 0.95 },
      { tipe: 'warna', pada: ['humerus'], titik: [-18.9, 111.4, 1.8], radius: 1.5, warna: MERAH, kuat: 0.7 },
    ],
    label: [['humerus', 'Epikondilus medial', [-18.7, 111.9, 1.6]], ['superficial_head_of_pronator_teres', 'M. pronator teres', [-21.5, 108, 4.5]], ['flexor_carpi_radialis', 'M. fleksor karpi radialis', [-21.5, 105, 4]], ['ulnar_nerve', 'N. ulnaris', [-19, 113, 1]], ['flexor_carpi_radialis', 'Tendinopati fleksor', [-19.3, 110.8, 2.5], true]],
  },
  {
    id: 'cts', regio: 'tangan', nama: 'Carpal tunnel syndrome', judul: 'Carpal Tunnel Syndrome', sub: 'Kompresi N. medianus', sakit: 'Kompresi',
    desc: 'Tekanan di terowongan karpal meningkat. N. medianus terjepit di antara retinakulum fleksor dan tendon fleksor jari.',
    clin: [['Sensorik', 'Kesemutan ibu jari, telunjuk, jari tengah, dan setengah jari manis, terutama malam hari.'], ['Motorik', 'Kelemahan abduksi ibu jari; atrofi tenar pada kasus lanjut.'], ['Tes', 'Phalen, Tinel, kompresi karpal (Durkan).']],
    lapis: ['tulang', 'otot', 'ligamen', 'saraf'], sembunyi: ['humero_ulnar_head_of_flexor_digitorum_superficialis', 'extensor_retinaculum_of_wrist', 'abductor_pollicis_longus', 'extensor_pollicis_brevis', 'extensor_pollicis_longus', 'abductor_pollicis_brevis', 'opponens_pollicis_muscle', 'superficial_head_of_flexor_pollicis_brevis', 'flexor_carpi_radialis', 'superficial_branch_of_radial_nerve'], redup: ['flexor_retinaculum_of_wrist'],
    kamera: { pusat: [-27, 83.6, 8.6], arah: [0.62, 0.12, 0.85], jarak: 42 },
    efek: [
      { tipe: 'bengkak', pada: ['flexor_retinaculum_of_wrist'], tebal: 0.08, titik: [-26.4, 85.8, 8.4], radiusWarna: 5, warna: JINGGA, kuat: 0.8 },
      { tipe: 'bengkak', pada: ['median_nerve'], titik: [-26.3, 88.2, 8.3], radius: 1.4, tebal: 0.14, warna: MERAH, titikWarna: [-26.3, 85.6, 8.6], radiusWarna: 3.4, kuat: 0.95 },
      { tipe: 'warna', pada: ['common_palmar_digital_branches_of_median_nerve', 'proper_palmar_digital_branches_of_median_nerve'], titik: [-27, 84, 9], radius: 10, warna: MERAH, kuat: 0.55 },
    ],
    label: [['median_nerve', 'N. medianus', [-26.2, 89.5, 8]], ['flexor_retinaculum_of_wrist', 'Retinakulum fleksor', [-25, 85.6, 9]], ['flexor_digitorum_profundus', 'Tendon fleksor jari', [-25.5, 82, 9]], ['median_nerve', 'Saraf terjepit', [-26.4, 85.6, 8.7], true], ['radius', 'Radius', [-28, 90, 6]]],
  },
  {
    id: 'de-quervain', regio: 'tangan', nama: 'De Quervain', judul: 'De Quervain', sub: 'Tenosinovitis APL dan EPB', sakit: 'Tenosinovitis',
    desc: 'Selubung tendon APL dan EPB di sisi radial pergelangan menebal dan meradang, sehingga tendon sulit meluncur.',
    clin: [['Nyeri', 'Sisi ibu jari pergelangan tangan, bertambah saat menggenggam, memeras, atau menggendong bayi.'], ['Tanda', 'Bengkak dan nyeri tekan di prosesus stiloideus radii.'], ['Tes', 'Finkelstein, Eichhoff, WHAT test.']],
    lapis: ['tulang', 'otot', 'bursa', 'saraf'], sembunyi: ['flexor_digitorum_profundus', 'humero_ulnar_head_of_flexor_digitorum_superficialis', 'flexor_pollicis_longus', 'flexor_carpi_radialis', 'median_nerve', 'common_palmar_digital_branches_of_median_nerve', 'proper_palmar_digital_branches_of_median_nerve', 'palmar_branch_of_median_nerve'],
    kamera: { pusat: [-28.3, 85, 7.3], arah: [-1, 0.15, 0.25], jarak: 36 },
    efek: [
      { tipe: 'bengkak', pada: ['tendon_sheath_abd_pollicis_longus_ext_pollicis_brevis'], tebal: 0.18, titik: [-28.8, 86, 6.6], radiusWarna: 6, warna: MERAH, kuat: 0.95 },
      { tipe: 'warna', pada: ['abductor_pollicis_longus', 'extensor_pollicis_brevis'], titik: [-28.8, 86.4, 6.4], radius: 3, warna: MERAH, kuat: 0.7 },
    ],
    label: [['radius', 'Radius', [-28.4, 90, 6]], ['tendon_sheath_abd_pollicis_longus_ext_pollicis_brevis', 'Selubung tendon', [-29.2, 86.4, 6.6]], ['abductor_pollicis_longus', 'Tendon APL', [-28.6, 88.8, 6]], ['extensor_pollicis_brevis', 'Tendon EPB', [-30.6, 82.6, 8.6]], ['first_metacarpal_bone', 'Metakarpal I', [-30, 82, 9]]],
  },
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
    desc: 'Kartilago sendi panggul menipis, celah sendi menyempit, dan osteofit tumbuh di tepi kaput femur dan asetabulum.',
    clin: [['Nyeri', 'Lipat paha, dapat menjalar ke paha depan hingga lutut.'], ['Tanda', 'Kaku pagi kurang dari 60 menit; rotasi internal terbatas lebih dulu.'], ['Tes', 'FABER, hip scour, rotasi internal pasif.']],
    lapis: ['tulang', 'diskus'], kamera: { pusat: [-9, 86, 4], arah: [-0.45, 0.05, 1], jarak: 46 },
    efek: [
      { tipe: 'geser', pada: ['femur'], arah: [0.12, 0.22, 0] },
      { tipe: 'osteofit', pada: ['femur'], titik: [-9.6, 86, 4.4], radius: 2.6, tebal: 0.5, warna: MERAH, radiusWarna: 3, kuat: 0.75 },
      { tipe: 'osteofit', pada: ['hip_bone'], titik: [-9, 87.5, 5], radius: 3, tebal: 0.45, warna: MERAH, radiusWarna: 3, kuat: 0.7 },
      { tipe: 'warna', pada: ['acetabular_labrum'], titik: [-8.5, 86.5, 5], radius: 5, warna: JINGGA, kuat: 0.8 },
    ],
    label: [['hip_bone', 'Tulang panggul', [-9, 95, 7]], ['femur', 'Femur', [-12.6, 80, 3]], ['acetabular_labrum', 'Labrum asetabulum', [-9.5, 88, 5]], ['femur', 'Osteofit', [-10.4, 86.4, 5], true]],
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
    id: 'acl', regio: 'lutut', nama: 'Robekan ACL', judul: 'Robekan ACL', sub: 'Ligamen krusiatum anterior', sakit: 'Robek',
    desc: 'ACL robek, sehingga tibia dapat bergeser ke depan dan lutut tidak stabil saat berputar.',
    clin: [['Mekanisme', 'Umumnya tanpa kontak: mendarat, berhenti mendadak, atau berputar; sering terdengar bunyi "pop".'], ['Tanda', 'Bengkak cepat dalam beberapa jam, lutut terasa goyah.'], ['Tes', 'Lachman, anterior drawer, pivot shift.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['patella', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament'], potong: { pada: ['femur'], sisi: 1, x: -7.75, z: 99, y: [0, 200] },
    redup: ['posterior_cruciate_ligament'],
    kamera: { pusat: [-7.6, 43.6, 2], arah: [0.62, 0.3, 0.85], jarak: 25 },
    efek: [
      { tipe: 'robek', pada: ['anterior_cruciate_ligament'], titik: [-7.4, 43.8, 2.4], arah: [-0.45, 0.74, -0.5], radius: 4, lebar: 0.22 },
      { tipe: 'geser', pada: ['tibia', 'fibula', 'medial_meniscus', 'lateral_meniscus', 'transverse_ligament_of_knee'], arah: [0, 0, 0.35] },
      { tipe: 'geser', pada: ['anterior_cruciate_ligament', 'posterior_cruciate_ligament', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament', 'fibular_collateral_ligament'], arah: [0, 0, 0.35], dariY: [45.6, 42.4] },
    ],
    label: [['femur', 'Femur', [-8, 49, 5]], ['tibia', 'Tibia', [-8, 38, 4]], ['anterior_cruciate_ligament', 'ACL', [-6.9, 42.9, 3.1]], ['posterior_cruciate_ligament', 'PCL', [-6.7, 44.6, 1.6]], ['anterior_cruciate_ligament', 'Robekan ACL', [-7.4, 43.8, 2.4], true], ['medial_meniscus', 'Meniskus medial', [-5, 43, 3]]],
  },
  {
    id: 'meniskus', regio: 'lutut', nama: 'Robekan meniskus', judul: 'Robekan Meniskus', sub: 'Meniskus medial, tanduk posterior', sakit: 'Robek',
    desc: 'Meniskus medial robek di bagian belakang, area yang paling sering menerima beban jepit saat lutut menekuk dan berputar.',
    clin: [['Nyeri', 'Garis sendi medial, bertambah saat jongkok atau berputar.'], ['Tanda', 'Bengkak bertahap, bunyi klik, atau lutut terkunci.'], ['Tes', 'McMurray, Thessaly, nyeri tekan garis sendi.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['femur', 'patella', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament', 'fibular_collateral_ligament'], kamera: { pusat: [-7.6, 42.6, 1.8], arah: [0.35, 0.95, 0.75], jarak: 27 },
    efek: [
      { tipe: 'robek', pada: ['medial_meniscus'], titik: [-5, 42.7, 0.4], arah: [0.75, 0, 0.66], radius: 2.4, lebar: 0.14 },
      { tipe: 'warna', pada: ['medial_meniscus'], titik: [-5, 42.7, 0.4], radius: 1.7, warna: MERAH, kuat: 0.8 },
    ],
    label: [['medial_meniscus', 'Meniskus medial', [-4.6, 43, 2.6]], ['lateral_meniscus', 'Meniskus lateral', [-10.6, 43.2, 2.4]], ['anterior_cruciate_ligament', 'ACL', [-7.3, 43.6, 2.6]], ['posterior_cruciate_ligament', 'PCL', [-7, 43.4, 0.6]], ['tibia', 'Tibia', [-7.5, 40, 5.4]], ['medial_meniscus', 'Robekan', [-5, 42.9, 0.5], true]],
  },
  {
    id: 'oa-lutut', regio: 'lutut', nama: 'Osteoartritis lutut', judul: 'Osteoartritis Lutut', sub: 'Dominan kompartemen medial', sakit: 'Osteoartritis',
    desc: 'Kartilago menipis, celah sendi medial menyempit, dan osteofit tumbuh di tepi sendi. Meniskus ikut terjepit dan aus.',
    clin: [['Nyeri', 'Saat menumpu, naik turun tangga, atau berdiri dari duduk.'], ['Tanda', 'Kaku pagi kurang dari 30 menit, krepitasi, dapat tampak varus.'], ['Tes', 'Nyeri tekan garis sendi, ROM, 30-second chair stand.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament'], kamera: { pusat: [-7.6, 43.6, 2.5], arah: [0.3, 0.04, 1], jarak: 34 },
    efek: [
      { tipe: 'dorong', pada: ['femur'], titik: [-5, 44.5, 2.4], arah: [0, -0.5, 0], radius: 5 },
      { tipe: 'osteofit', pada: ['femur'], titik: [-4, 44, 3], radius: 2.6, tebal: 0.65, warna: MERAH, radiusWarna: 2.6, kuat: 0.55 },
      { tipe: 'osteofit', pada: ['tibia'], titik: [-4.2, 41.8, 3], radius: 2.6, tebal: 0.65, warna: MERAH, radiusWarna: 2.6, kuat: 0.55 },
      { tipe: 'warna', pada: ['medial_meniscus'], titik: [-5, 43, 2], radius: 4, warna: JINGGA, kuat: 0.8 },
    ],
    label: [['femur', 'Femur', [-8, 49, 5]], ['patella', 'Patela', [-8.4, 44.6, 7]], ['tibia', 'Tibia', [-8, 38, 4]], ['medial_meniscus', 'Celah sendi menyempit', [-4.3, 43, 3], true], ['tibia', 'Osteofit', [-3.8, 41.6, 3.2], true]],
  },
  {
    id: 'tendinopati-patela', regio: 'lutut', nama: 'Tendinopati patela', judul: 'Tendinopati Patela', sub: "Jumper's knee", sakit: 'Tendinopati',
    desc: 'Tendon patela mengalami degenerasi di kutub bawah patela akibat beban lompat dan mendarat berulang.',
    clin: [['Nyeri', 'Kutub bawah patela saat melompat, berlari, atau jongkok.'], ['Tanda', 'Nyeri terlokalisir dan bertambah sesuai beban pada tendon.'], ['Tes', 'Single leg decline squat, nyeri tekan kutub bawah patela.']],
    lapis: ['tulang', 'otot', 'diskus'], sembunyi: ['iliotibial_tract'], kamera: { pusat: [-8, 44, 3], arah: [-0.65, 0.1, 0.85], jarak: 38 },
    efek: [{ tipe: 'bengkak', pada: ['rectus_femoris_muscle'], titik: [-8.4, 41.6, 6.4], radius: 1.5, tebal: 0.25, warna: MERAH, radiusWarna: 2, kuat: 0.95 }],
    label: [['rectus_femoris_muscle', 'Tendon kuadriseps', [-8.6, 48.5, 7]], ['patella', 'Patela', [-9.6, 44.6, 6.6]], ['tibia', 'Tuberositas tibia', [-8.5, 38, 5.4]], ['rectus_femoris_muscle', 'Tendinopati patela', [-8.4, 41.6, 6.7], true]],
  },
  {
    id: 'sprain-ankle', regio: 'kaki', nama: 'Sprain ankle lateral', judul: 'Sprain Ankle Lateral', sub: 'Robekan ATFL', sakit: 'Robek',
    desc: 'ATFL robek saat kaki terpuntir ke dalam (inversi dan plantarfleksi). CFL dapat ikut cedera pada derajat yang lebih berat.',
    clin: [['Nyeri', 'Depan bawah maleolus lateral, disertai bengkak dan memar.'], ['Tanda', 'Gunakan Ottawa ankle rules untuk menentukan perlunya foto.'], ['Tes', 'Anterior drawer ankle, talar tilt.']],
    lapis: ['tulang', 'ligamen'], sembunyi: ['plantar_aponeurosis'], kamera: { pusat: [-9.6, 6, 1.6], arah: [-0.85, 0.25, 0.55], jarak: 32 },
    efek: [
      { tipe: 'robek', pada: ['anterior_talofibular_ligament'], titik: [-9.7, 6.6, 1.7], arah: [0.7, 0, 0.7], radius: 1.6, lebar: 0.18 },
      { tipe: 'warna', pada: ['calcaneofibular_ligament'], titik: [-9.8, 6, -0.4], radius: 1.8, warna: JINGGA, kuat: 0.8 },
      { tipe: 'warna', pada: ['fibula', 'talus'], titik: [-9.8, 6.7, 1.6], radius: 1.3, warna: MERAH, kuat: 0.5 },
    ],
    label: [['fibula', 'Fibula (maleolus lateral)', [-11, 8.5, 0.6]], ['talus', 'Talus', [-8.6, 7.6, 3]], ['anterior_talofibular_ligament', 'Robekan ATFL', [-9.7, 6.7, 1.8], true], ['calcaneofibular_ligament', 'CFL', [-9.8, 5.8, -0.5]], ['calcaneus', 'Kalkaneus', [-9.4, 3.5, -1]]],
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
    desc: 'Tendon Achilles menebal dan mengalami degenerasi 2–6 cm di atas perlekatannya pada kalkaneus.',
    clin: [['Nyeri', 'Belakang tumit saat mulai bergerak dan setelah aktivitas.'], ['Tanda', 'Penebalan tendon dan kaku pagi hari.'], ['Tes', 'Nyeri tekan midportion, Royal London Hospital test; Thompson untuk menyingkirkan ruptur.']],
    lapis: ['tulang', 'otot', 'bursa'], sembunyi: ['flexor_digitorum_brevis', 'abductor_hallucis', 'abductor_digiti_minimi_of_foot'], kamera: { pusat: [-8, 8.8, 0], arah: [-0.75, 0.12, -0.75], jarak: 48, hp: 1.5 },
    efek: [{ tipe: 'bengkak', pada: ['calcaneal_tendon'], titik: [-7.6, 9.2, -2.4], radius: 2.6, tebal: 0.32, warna: MERAH, radiusWarna: 3.4, kuat: 0.95 }],
    label: [['calcaneal_tendon', 'Tendon Achilles', [-7.6, 14, -2.6]], ['calcaneus', 'Kalkaneus', [-8, 3.6, -3.4]], ['soleus_muscle', 'M. soleus', [-9.4, 17, -1.5]], ['calcaneal_tendon', 'Penebalan tendon', [-7.8, 9.2, -2.9], true], ['fibula', 'Fibula', [-11, 10, 0]]],
  },
];
