// Bahu, siku, dan tangan. Cara menulis kasus: lihat awal ../kasus.js.
import { MERAH, JINGGA } from './warna';

export const LENGAN = [
  {
    id: 'robek-rotator-cuff', regio: 'bahu', nama: 'Robekan rotator cuff', judul: 'Robekan Rotator Cuff', sub: 'Tendon supraspinatus', sakit: 'Robek',
    grade: {
      sistem: 'Ukuran robekan (Cofield)', awal: 1, daftar: [
        { kode: 'Kecil', arti: 'Robekan kurang dari 1 cm.', n: { r: 1.7, w: 0.3 } },
        { kode: 'Sedang', arti: 'Robekan 1–3 cm.', n: { r: 4, w: 0.65 } },
        { kode: 'Besar', arti: 'Robekan 3–5 cm; tendon mulai tertarik ke medial.', n: { r: 6, w: 1.3 } },
        { kode: 'Masif', arti: 'Robekan lebih dari 5 cm; tendon lain seperti infraspinatus ikut robek.', n: { r: 8, w: 2, infra: true } },
      ],
    },
    desc: 'Tendon supraspinatus robek di dekat perlekatannya pada tuberkulum mayus humerus, sehingga kekuatan mengangkat lengan berkurang.',
    clin: [['Nyeri', 'Sisi luar bahu, terutama malam hari dan saat mengangkat lengan.'], ['Tanda', 'Kelemahan abduksi dan rotasi eksternal; drop arm pada robekan besar.'], ['Tes', 'Empty can (Jobe), drop arm, external rotation lag sign.']],
    lapis: ['tulang', 'otot', 'ligamen'], sembunyi: ['acromial_part_of_deltoid_muscle', 'clavicular_part_of_deltoid_muscle', 'scapular_spinal_part_of_deltoid_muscle'], kamera: { pusat: [-16, 137.5, 1], arah: [-0.55, 0.75, 0.75], jarak: 38 },
    efek: (n) => [{ tipe: 'robek', pada: ['supraspinatus_muscle'], titik: [-17.6, 140.2, 2.4], arah: [-0.8, -0.3, 0.4], radius: n.r, lebar: n.w },
      ...(n.infra ? [{ tipe: 'robek', pada: ['infraspinatus_muscle'], titik: [-18.8, 139, 1.2], arah: [-0.8, -0.3, 0.3], radius: 5, lebar: 1.1 }] : []),
      { tipe: 'bengkak', pada: ['supraspinatus_muscle'], titik: [-17.6, 140, 2.4], radius: 5, tebal: 0.1 }],
    label: [['supraspinatus_muscle', 'M. supraspinatus', [-10.2, 141, -2.4]], ['humerus', 'Humerus', [-19, 134, 3]], ['scapula', 'Akromion', [-17, 141.4, 0]], ['supraspinatus_muscle', 'Robekan tendon', [-16.9, 140.3, 2.4], true], ['subscapularis_muscle', 'M. subskapularis', [-15.5, 136.5, 4.5]]],
  },
  {
    id: 'impingement-bahu', regio: 'bahu', nama: 'Impingement bahu', judul: 'Impingement Subakromial', sub: 'Bursitis dan tendinopati supraspinatus', sakit: 'Impingement',
    grade: {
      sistem: 'Neer', awal: 1, daftar: [
        { kode: 'I', arti: 'Edema dan perdarahan; umumnya reversibel, khas usia di bawah 25 tahun.', n: { b: 0.12, w: JINGGA, s: 0.4 } },
        { kode: 'II', arti: 'Fibrosis bursa dan tendinitis cuff; khas usia 25–40 tahun.', n: { b: 0.24, w: MERAH, s: 0.8 } },
        { kode: 'III', arti: 'Taji akromion dan robekan cuff; khas usia di atas 40 tahun.', n: { b: 0.28, w: MERAH, s: 0.95, taji: true } },
      ],
    },
    desc: 'Bursa subakromial meradang dan membengkak, sehingga ruang di bawah akromion menyempit dan tendon supraspinatus ikut teriritasi.',
    clin: [['Nyeri', 'Sisi anterolateral bahu saat mengangkat lengan atau meraih ke atas.'], ['Tanda', 'Painful arc pada abduksi sekitar 60–120°.'], ['Tes', 'Neer, Hawkins-Kennedy, painful arc.']],
    lapis: ['tulang', 'otot', 'ligamen', 'bursa'], sembunyi: ['acromial_part_of_deltoid_muscle', 'clavicular_part_of_deltoid_muscle', 'scapular_spinal_part_of_deltoid_muscle'], kamera: { pusat: [-16.2, 138.5, 1.6], arah: [-0.7, 0.2, 0.75], jarak: 36 },
    efek: (n) => [
      { tipe: 'bengkak', pada: ['subacromial_bursa', 'subdeltoid_bursa'], tebal: n.b, titik: [-17, 140, 2.2], radiusWarna: 5, warna: n.w, kuat: 0.9 },
      { tipe: 'warna', pada: ['supraspinatus_muscle'], titik: [-17.6, 140, 2.4], radius: 2.6, warna: n.w, kuat: n.s },
      ...(n.taji ? [{ tipe: 'osteofit', pada: ['scapula'], titik: [-16.4, 140.8, 2.9], radius: 1.3, tebal: 0.5, warna: MERAH, radiusWarna: 1.3, kuat: 0.8 }, { tipe: 'robek', pada: ['supraspinatus_muscle'], titik: [-18, 139.9, 2.8], arah: [-0.8, -0.3, 0.4], radius: 1.6, lebar: 0.25 }] : []),
    ],
    label: (n) => [
      ...(n.taji ? [['scapula', 'Taji akromion', [-16.4, 140.7, 3], true]] : []),
      ['scapula', 'Akromion', [-16.8, 141.4, 0.5]], ['subacromial_bursa', 'Bursa subakromial', [-16.6, 140.6, 2.8]], ['subdeltoid_bursa', 'Bursa subdeltoid', [-19, 139, 4]], ['coraco_acromial_ligament', 'Lig. korakoakromial', [-14.6, 140.8, 3.6]], ['humerus', 'Humerus', [-19, 134, 3]]],
  },
  {
    id: 'frozen-shoulder', regio: 'bahu', nama: 'Frozen shoulder', judul: 'Frozen Shoulder', sub: 'Kapsulitis adhesiva', sakit: 'Kapsulitis',
    grade: {
      sistem: 'Fase', awal: 1, daftar: [
        { kode: 'Freezing', arti: 'Nyeri dominan dan ruang gerak makin menurun.', n: { b: 0.1, w: MERAH, s: 0.95 } },
        { kode: 'Frozen', arti: 'Nyeri berkurang, kekakuan menetap.', n: { b: 0.24, w: JINGGA, s: 0.95 } },
        { kode: 'Thawing', arti: 'Ruang gerak pulih bertahap.', n: { b: 0.08, w: JINGGA, s: 0.45 } },
      ],
    },
    desc: 'Kapsul sendi glenohumeral meradang, menebal, dan mengerut, sehingga gerak bahu terbatas secara aktif maupun pasif.',
    clin: [['Nyeri', 'Bahu nyeri difus, sering mengganggu tidur pada fase awal.'], ['Tanda', 'Pola kapsular: rotasi eksternal paling terbatas, lalu abduksi, lalu rotasi internal.'], ['Perjalanan', 'Dapat berlangsung 1–3 tahun.']],
    lapis: ['tulang', 'kapsul', 'ligamen', 'diskus'], kamera: { pusat: [-16, 137.8, 2], arah: [-0.45, 0.12, 0.9], jarak: 38 },
    efek: (n) => [
      { tipe: 'bengkak', pada: ['articular_capsule_of_glenohumeral_joint'], tebal: n.b, titik: [-16, 138, 2.5], radiusWarna: 7, warna: n.w, kuat: n.s },
      { tipe: 'warna', pada: ['coracohumeral_ligament'], titik: [-16, 139.5, 4], radius: 5, warna: n.w, kuat: n.s },
    ],
    label: [['humerus', 'Humerus', [-19, 133, 3]], ['articular_capsule_of_glenohumeral_joint', 'Kapsul sendi', [-16.5, 136, 4.4]], ['scapula', 'Skapula', [-12, 133, 1]], ['clavicle', 'Klavikula', [-11, 141.6, 4]], ['coracohumeral_ligament', 'Lig. korakohumeral', [-15.8, 139.8, 4]]],
  },
  {
    id: 'tennis-elbow', regio: 'siku', nama: 'Tennis elbow', judul: 'Tennis Elbow', sub: 'Epikondilalgia lateral · tendon ECRB', sakit: 'Tendinopati',
    grade: {
      sistem: 'Nirschl', awal: 1, daftar: [
        { kode: '1', arti: 'Peradangan awal, reversibel.', n: { b: 0.07, w: JINGGA, r: 0 } },
        { kode: '2', arti: 'Degenerasi angiofibroblastik pada tendon.', n: { b: 0.14, w: MERAH, r: 0 } },
        { kode: '3', arti: 'Degenerasi disertai robekan tendon.', n: { b: 0.15, w: MERAH, r: 0.09 } },
        { kode: '4', arti: 'Seperti tahap 3, ditambah fibrosis atau kalsifikasi.', n: { b: 0.2, w: MERAH, r: 0.16, kapur: true } },
      ],
    },
    desc: 'Tendon ekstensor pergelangan tangan, terutama ECRB, mengalami degenerasi di perlekatannya pada epikondilus lateral akibat beban berulang.',
    clin: [['Nyeri', 'Epikondilus lateral, bertambah saat menggenggam atau mengangkat benda.'], ['Tanda', 'Kekuatan genggam menurun karena nyeri.'], ['Tes', 'Cozen, Mill, Maudsley.']],
    lapis: ['tulang', 'otot', 'ligamen'], sembunyi: ['extensor_carpi_radialis_longus'], kamera: { pusat: [-23.6, 108.6, 2], arah: [-1, 0.12, 0.1], jarak: 38 },
    efek: (n) => [
      { tipe: 'robek', pada: ['extensor_carpi_radialis_brevis'], titik: [-24.6, 111.3, 0.5], arah: [0.1, 1, 0.1], radius: 1.1, lebar: n.r },
      { tipe: 'bengkak', pada: ['extensor_carpi_radialis_brevis', 'extensor_digitorum'], titik: [-24.5, 111.4, 0.4], radius: 1.8, tebal: n.b, warna: n.w, radiusWarna: 2.6, kuat: 0.95 },
      ...(n.kapur ? [{ tipe: 'osteofit', pada: ['humerus'], titik: [-24.4, 112.2, 1], radius: 0.9, tebal: 0.5 }] : []),
      { tipe: 'warna', pada: ['humerus'], titik: [-24.2, 111.8, 1], radius: 1.5, warna: n.w, kuat: 0.7 },
    ],
    label: [['humerus', 'Epikondilus lateral', [-24.2, 112.6, 1.2]], ['extensor_carpi_radialis_brevis', 'Tendinopati ECRB', [-24.8, 111.2, 0.5], true], ['extensor_digitorum', 'M. ekstensor digitorum', [-25.2, 104, 1]], ['extensor_carpi_radialis_brevis', 'M. ECRB', [-26, 105, 3.4]]],
  },
  {
    id: 'golfer-elbow', regio: 'siku', nama: "Golfer's elbow", judul: "Golfer's Elbow", sub: 'Epikondilalgia medial · fleksor-pronator', sakit: 'Tendinopati',
    grade: {
      sistem: 'Nirschl', awal: 1, daftar: [
        { kode: '1', arti: 'Peradangan awal, reversibel.', n: { b: 0.07, w: JINGGA, r: 0 } },
        { kode: '2', arti: 'Degenerasi angiofibroblastik pada tendon.', n: { b: 0.14, w: MERAH, r: 0 } },
        { kode: '3', arti: 'Degenerasi disertai robekan tendon.', n: { b: 0.15, w: MERAH, r: 0.09 } },
        { kode: '4', arti: 'Seperti tahap 3, ditambah fibrosis atau kalsifikasi.', n: { b: 0.2, w: MERAH, r: 0.16, kapur: true } },
      ],
    },
    desc: 'Tendon bersama fleksor-pronator (pronator teres dan fleksor karpi radialis) mengalami degenerasi di epikondilus medial.',
    clin: [['Nyeri', 'Epikondilus medial, bertambah saat fleksi pergelangan atau pronasi melawan tahanan.'], ['Tanda', 'Periksa juga N. ulnaris: kesemutan jari manis dan kelingking.'], ['Tes', "Golfer's elbow test (ekstensi pasif pergelangan dan siku), fleksi pergelangan melawan tahanan."]],
    lapis: ['tulang', 'otot', 'saraf', 'ligamen'], kamera: { pusat: [-21.6, 108.6, 2.4], arah: [0.92, 0.12, 0.45], jarak: 38 },
    efek: (n) => [
      { tipe: 'robek', pada: ['superficial_head_of_pronator_teres', 'flexor_carpi_radialis'], titik: [-19.3, 110.8, 2.4], arah: [0.3, 1, 0], radius: 1.1, lebar: n.r },
      { tipe: 'bengkak', pada: ['superficial_head_of_pronator_teres', 'flexor_carpi_radialis', 'palmaris_longus_muscle', 'humero_ulnar_head_of_flexor_digitorum_superficialis', 'humeral_head_of_flexor_carpi_ulnaris'], titik: [-19.1, 111.2, 2.1], radius: 1.8, tebal: n.b, warna: n.w, radiusWarna: 2.4, kuat: 0.95 },
      { tipe: 'warna', pada: ['humerus'], titik: [-18.9, 111.4, 1.8], radius: 1.5, warna: n.w, kuat: 0.7 },
      ...(n.kapur ? [{ tipe: 'osteofit', pada: ['humerus'], titik: [-18.7, 111.6, 1.8], radius: 0.8, tebal: 0.45 }] : []),
    ],
    label: [['humerus', 'Epikondilus medial', [-18.7, 111.9, 1.6]], ['superficial_head_of_pronator_teres', 'M. pronator teres', [-21.5, 108, 4.5]], ['flexor_carpi_radialis', 'M. fleksor karpi radialis', [-21.5, 105, 4]], ['ulnar_nerve', 'N. ulnaris', [-19, 113, 1]], ['flexor_carpi_radialis', 'Tendinopati fleksor', [-19.3, 110.8, 2.5], true]],
  },
  {
    id: 'cts', regio: 'tangan', nama: 'Carpal tunnel syndrome', judul: 'Carpal Tunnel Syndrome', sub: 'Kompresi N. medianus', sakit: 'Kompresi',
    grade: {
      sistem: 'Derajat (NCV/EMG)', awal: 1, daftar: [
        { kode: 'Ringan', arti: 'Hantaran sensorik N. medianus melambat, motorik masih normal.', n: { r: 0.05, b: 0.06, s: 0.5 } },
        { kode: 'Sedang', arti: 'Hantaran sensorik dan motorik melambat.', n: { r: 0.08, b: 0.14, s: 0.85 } },
        { kode: 'Berat', arti: 'Tanda kerusakan akson; dapat disertai atrofi tenar.', n: { r: 0.12, b: 0.2, s: 1 } },
      ],
    },
    desc: 'Tekanan di terowongan karpal meningkat. N. medianus terjepit di antara retinakulum fleksor dan tendon fleksor jari.',
    clin: [['Sensorik', 'Kesemutan ibu jari, telunjuk, jari tengah, dan setengah jari manis, terutama malam hari.'], ['Motorik', 'Kelemahan abduksi ibu jari; atrofi tenar pada kasus lanjut.'], ['Tes', 'Phalen, Tinel, kompresi karpal (Durkan).']],
    lapis: ['tulang', 'otot', 'ligamen', 'saraf'], sembunyi: ['humero_ulnar_head_of_flexor_digitorum_superficialis', 'extensor_retinaculum_of_wrist', 'abductor_pollicis_longus', 'extensor_pollicis_brevis', 'extensor_pollicis_longus', 'abductor_pollicis_brevis', 'opponens_pollicis_muscle', 'superficial_head_of_flexor_pollicis_brevis', 'flexor_carpi_radialis', 'superficial_branch_of_radial_nerve'], redup: ['flexor_retinaculum_of_wrist'],
    kamera: { pusat: [-27, 83.6, 8.6], arah: [0.62, 0.12, 0.85], jarak: 42 },
    efek: (n) => [
      { tipe: 'bengkak', pada: ['flexor_retinaculum_of_wrist'], tebal: n.r, titik: [-26.4, 85.8, 8.4], radiusWarna: 5, warna: JINGGA, kuat: 0.8 },
      { tipe: 'bengkak', pada: ['median_nerve'], titik: [-26.3, 88.2, 8.3], radius: 1.4, tebal: n.b, warna: MERAH, titikWarna: [-26.3, 85.6, 8.6], radiusWarna: 3.4, kuat: n.s },
      { tipe: 'warna', pada: ['common_palmar_digital_branches_of_median_nerve', 'proper_palmar_digital_branches_of_median_nerve'], titik: [-27, 84, 9], radius: 10, warna: MERAH, kuat: n.s * 0.65 },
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
    id: 'ac-joint', regio: 'bahu', nama: 'Cedera sendi AC', judul: 'Cedera Sendi AC', sub: 'Sendi akromioklavikular', sakit: 'Cedera',
    grade: {
      sistem: 'Rockwood', awal: 2, daftar: [
        { kode: 'I', arti: 'Ligamen AC teregang; ligamen korakoklavikular utuh.', n: { g: [0, 0, 0], ac: 0, cc: 0 } },
        { kode: 'II', arti: 'Ligamen AC robek, ligamen korakoklavikular teregang; klavikula sedikit naik.', n: { g: [0, 0.4, 0], ac: 0.14, cc: 0 } },
        { kode: 'III', arti: 'Ligamen AC dan korakoklavikular robek; jarak korakoklavikular naik 25–100%.', n: { g: [0, 1.1, 0], ac: 0.2, cc: 0.14 } },
        { kode: 'IV', arti: 'Ujung klavikula bergeser ke belakang, masuk atau menembus trapezius.', n: { g: [0, 0.7, -2], ac: 0.2, cc: 0.14 } },
        { kode: 'V', arti: 'Jarak korakoklavikular naik lebih dari 100%.', n: { g: [0, 2.6, 0], ac: 0.2, cc: 0.2 } },
        { kode: 'VI', arti: 'Ujung klavikula turun ke bawah akromion atau korakoid; sangat jarang.', n: { g: [0.3, -2.6, 1.6], ac: 0.2, cc: 0.2 } },
      ],
    },
    desc: 'Jatuh pada sisi bahu merusak ligamen akromioklavikular, lalu ligamen korakoklavikular, sehingga ujung klavikula bergeser.',
    clin: [['Nyeri', 'Tepat di atas sendi AC, bertambah saat lengan menyilang dada.'], ['Tanda', 'Benjolan ujung klavikula (step-off) pada derajat III dan V.'], ['Tes', 'Cross-body adduction, Paxinos, nyeri tekan sendi AC.']],
    lapis: ['tulang', 'ligamen'], tampil: ['articular_capsule_of_acromioclavicular_joint'], sembunyi: ['coracohumeral_ligament'], kamera: { pusat: [-13.6, 140.2, 1.6], arah: [-0.35, 0.65, 0.9], jarak: 32 },
    efek: (n) => [
      { tipe: 'geser', pada: ['clavicle'], arah: n.g, dariX: [-3.5, -13] },
      { tipe: 'geser', pada: ['conoid_ligament', 'trapezoid_ligament'], arah: n.g.map((v) => v * 0.85), dariY: [139.4, 141.6] },
      { tipe: 'geser', pada: ['acromioclavicular_ligament', 'articular_capsule_of_acromioclavicular_joint'], arah: n.g, dariX: [-15.6, -14.4] },
      { tipe: 'warna', pada: ['acromioclavicular_ligament', 'articular_capsule_of_acromioclavicular_joint'], titik: [-15, 141.7, 1.4], radius: 2.2, warna: n.ac ? MERAH : JINGGA, kuat: 0.85 },
      { tipe: 'robek', pada: ['acromioclavicular_ligament', 'articular_capsule_of_acromioclavicular_joint'], titik: [-15, 141.7, 1.4], arah: [1, 0, 0.2], radius: 3, lebar: n.ac },
      { tipe: 'robek', pada: ['conoid_ligament', 'trapezoid_ligament'], titik: [-11.8, 140.6, 3], arah: [0, 1, 0], radius: 3, lebar: n.cc },
      { tipe: 'warna', pada: ['conoid_ligament', 'trapezoid_ligament'], titik: [-11.8, 140.6, 3], radius: 2.4, warna: n.cc ? MERAH : JINGGA, kuat: n.cc ? 0.7 : n.ac ? 0.6 : 0 },
    ],
    label: (n) => [['clavicle', 'Klavikula', [-9, 141.8, 5]], ['scapula', 'Akromion', [-16.8, 141.2, 1]], ['acromioclavicular_ligament', n.ac ? 'Lig. AC robek' : 'Lig. AC teregang', [-15.2, 142, 1.4], true], ['trapezoid_ligament', n.cc ? 'Lig. korakoklavikular robek' : 'Lig. korakoklavikular', [-12.6, 140.8, 3.6], !!n.cc], ['scapula', 'Prosesus korakoid', [-14.4, 139.2, 5.2]], ['humerus', 'Humerus', [-19, 134, 3]]],
  },
  {
    id: 'instabilitas-bahu', regio: 'bahu', nama: 'Instabilitas bahu anterior', judul: 'Instabilitas Bahu', sub: 'Pergeseran kaput humerus ke depan', sakit: 'Bergeser',
    grade: {
      sistem: 'Hawkins (pergeseran)', awal: 1, daftar: [
        { kode: '1', arti: 'Kaput humerus bergeser sampai tepi glenoid.', n: { g: [0.4, 0, 0.8], l: 0.4 } },
        { kode: '2', arti: 'Kaput melewati tepi glenoid, lalu kembali spontan.', n: { g: [0.8, -0.4, 1.7], l: 0.8 } },
        { kode: '3', arti: 'Kaput melewati tepi glenoid dan tertahan di luar (dislokasi).', n: { g: [2.4, -2.4, 3], l: 1 } },
      ],
    },
    desc: 'Kaput humerus bergeser ke depan terhadap glenoid. Labrum dan kapsul bagian depan bawah dapat robek (lesi Bankart).',
    clin: [['Keluhan', 'Bahu terasa mau lepas, terutama posisi abduksi dan rotasi eksternal.'], ['Waspada', 'Pada dislokasi akut periksa N. aksilaris dan nadi sebelum tindakan apa pun.'], ['Tes', 'Apprehension, relocation, load and shift.']],
    lapis: ['tulang', 'diskus', 'ligamen'], kamera: { pusat: [-15.2, 137, 2.6], arah: [-0.95, 0.12, 0.45], jarak: 38 }, sembunyi: ['coracohumeral_ligament'],
    efek: (n) => [
      { tipe: 'geser', pada: ['humerus', 'long_head_of_biceps_brachii'], arah: n.g },
      { tipe: 'geser', pada: ['articular_capsule_of_glenohumeral_joint'], arah: n.g, dariX: [-14.4, -16.6] },
      { tipe: 'warna', pada: ['glenoid_labrum'], titik: [-14.4, 136.6, 3], radius: 2, warna: MERAH, kuat: n.l },
      { tipe: 'warna', pada: ['articular_capsule_of_glenohumeral_joint'], titik: [-15, 136.6, 4], radius: 3, warna: MERAH, kuat: n.l * 0.7 },
    ],
    label: [['humerus', 'Kaput humerus', [-17, 138, 5]], ['scapula', 'Akromion', [-16.8, 141.2, 1]], ['glenoid_labrum', 'Labrum anterior', [-14.4, 136.8, 3], true], ['scapula', 'Prosesus korakoid', [-14.4, 139.2, 5.2]], ['scapula', 'Skapula', [-11.5, 133, 1]]],
  },
  {
    id: 'tendinopati-biseps', regio: 'bahu', nama: 'Tendinopati biseps', judul: 'Tendinopati Biseps', sub: 'Kaput longum di sulkus bisipitalis', sakit: 'Tendinopati',
    grade: {
      sistem: 'Kontinum tendon (Cook dan Purdam)', awal: 1, daftar: [
        { kode: 'Reaktif', arti: 'Tendon menebal merata akibat beban mendadak; masih reversibel.', n: { b: 0.08, w: JINGGA, r: 0 } },
        { kode: 'Disrepair', arti: 'Struktur kolagen mulai terganggu.', n: { b: 0.14, w: MERAH, r: 0 } },
        { kode: 'Degeneratif', arti: 'Struktur rusak menetap, risiko robek meningkat.', n: { b: 0.18, w: MERAH, r: 0.07 } },
      ],
    },
    desc: 'Tendon biseps kaput longum teriritasi saat melewati sulkus di depan humerus, sering bersama masalah rotator cuff.',
    clin: [['Nyeri', 'Depan bahu, dapat menjalar ke otot biseps; bertambah saat mengangkat atau meraih.'], ['Tanda', 'Nyeri tekan di sulkus bisipitalis.'], ['Tes', 'Speed, Yergason, uppercut.']],
    lapis: ['tulang', 'otot'], tampil: ['short_head_of_biceps_brachii'], sembunyi: ['acromial_part_of_deltoid_muscle', 'clavicular_part_of_deltoid_muscle', 'scapular_spinal_part_of_deltoid_muscle'], kamera: { pusat: [-17, 136.4, 2.6], arah: [-0.45, 0.15, 0.9], jarak: 36 },
    efek: (n) => [
      { tipe: 'bengkak', pada: ['long_head_of_biceps_brachii'], titik: [-18.3, 137.6, 4.4], radius: 2.2, tebal: n.b, warna: n.w, radiusWarna: 3.4, kuat: 0.95 },
      { tipe: 'robek', pada: ['long_head_of_biceps_brachii'], titik: [-18.1, 137.8, 4.6], arah: [0, 1, 0], radius: 0.6, lebar: n.r },
    ],
    label: [['long_head_of_biceps_brachii', 'Tendinopati biseps', [-18.3, 137.8, 4.5], true], ['long_head_of_biceps_brachii', 'Biseps kaput longum', [-18.4, 131, 4.2]], ['short_head_of_biceps_brachii', 'Biseps kaput breve', [-15, 135, 5.4]], ['subscapularis_muscle', 'M. subskapularis', [-15.5, 136.5, 4.5]], ['humerus', 'Humerus', [-19.4, 136.5, 2.4]]],
  },
  {
    id: 'cubital-tunnel', regio: 'siku', nama: 'Cubital tunnel syndrome', judul: 'Cubital Tunnel Syndrome', sub: 'Kompresi N. ulnaris di siku', sakit: 'Kompresi',
    grade: {
      sistem: 'McGowan', awal: 1, daftar: [
        { kode: 'I', arti: 'Kesemutan tanpa kelemahan otot.', n: { b: 0.05, s: 0.55 } },
        { kode: 'II', arti: 'Kelemahan dan atrofi ringan sampai sedang pada otot intrinsik tangan.', n: { b: 0.11, s: 0.85 } },
        { kode: 'III', arti: 'Kelemahan berat dan atrofi nyata.', n: { b: 0.17, s: 1 } },
      ],
    },
    desc: 'N. ulnaris tertekan atau teregang di belakang epikondilus medial, terutama saat siku lama menekuk.',
    clin: [['Sensorik', 'Kesemutan kelingking dan setengah jari manis, memburuk saat siku menekuk.'], ['Motorik', 'Kelemahan jepit dan genggam; tanda Froment atau claw hand pada kasus lanjut.'], ['Tes', 'Tinel di siku, elbow flexion test, ULTT ulnaris.']],
    lapis: ['tulang', 'saraf', 'ligamen'], kamera: { pusat: [-20.4, 110.4, 1.4], arah: [0.8, 0.12, -0.75], jarak: 30 },
    efek: (n) => [
      { tipe: 'bengkak', pada: ['ulnar_nerve'], titik: [-18.4, 112.6, 1], radius: 1.6, tebal: n.b, warna: MERAH, titikWarna: [-18.4, 111.4, 1], radiusWarna: 3.6, kuat: n.s },
      { tipe: 'warna', pada: ['ulnar_collateral_ligament'], titik: [-18.8, 110.6, 1.4], radius: 1.6, warna: JINGGA, kuat: 0.6 },
    ],
    label: [['humerus', 'Epikondilus medial', [-18.8, 111.8, 2]], ['ulna', 'Olekranon', [-21.6, 110.6, -0.6]], ['ulnar_nerve', 'N. ulnaris', [-18, 115, 1.2]], ['ulnar_nerve', 'Saraf tertekan', [-18.4, 111, 0.9], true], ['ulnar_collateral_ligament', 'Lig. kolateral ulnar', [-19.4, 109.6, 1.8]]],
  },
  {
    id: 'oa-cmc1', regio: 'tangan', nama: 'Osteoartritis pangkal ibu jari', judul: 'Osteoartritis CMC I', sub: 'Sendi trapeziometakarpal', sakit: 'Osteoartritis',
    grade: {
      sistem: 'Eaton-Littler', awal: 2, daftar: [
        { kode: 'I', arti: 'Celah sendi normal atau sedikit melebar (efusi, kelemahan ligamen).', n: { g: [-0.08, -0.08, 0], o: 0, w: JINGGA, s: 0.5 } },
        { kode: 'II', arti: 'Celah sendi sedikit menyempit; osteofit atau serpihan di bawah 2 mm.', n: { g: [-0.08, 0.03, -0.02], o: 0.16, w: MERAH, s: 0.55 } },
        { kode: 'III', arti: 'Celah sendi nyata menyempit; osteofit atau serpihan di atas 2 mm.', n: { g: [-0.28, 0.1, -0.08], o: 0.34, w: MERAH, s: 0.7 } },
        { kode: 'IV', arti: 'Seperti III, disertai kerusakan sendi skafotrapezial.', n: { g: [-0.4, 0.15, -0.12], o: 0.5, w: MERAH, s: 0.85, stt: true } },
      ],
    },
    desc: 'Kartilago sendi di pangkal ibu jari menipis, osteofit tumbuh, dan metakarpal I bergeser ke sisi radial.',
    clin: [['Nyeri', 'Pangkal ibu jari saat menjepit, membuka tutup botol, atau memutar kunci.'], ['Tanda', 'Pangkal ibu jari menonjol (shoulder sign), jepitan melemah.'], ['Tes', 'Grind test, nyeri tekan sendi CMC I; bedakan dari De Quervain.']],
    lapis: ['tulang'], kamera: { pusat: [-28.8, 83.9, 8.2], arah: [-0.75, 0.1, 0.75], jarak: 24 },
    efek: (n) => [
      { tipe: 'geser', pada: ['first_metacarpal_bone', 'proximal_phalanx_of_first_finger_of_hand', 'distal_phalanx_of_first_finger_of_hand'], arah: n.g },
      { tipe: 'osteofit', pada: ['first_metacarpal_bone'], titik: [-28.7, 84.4, 8.6], radius: 1, tebal: n.o, warna: n.w, radiusWarna: 1.3, kuat: n.s },
      { tipe: 'osteofit', pada: ['trapezium_bone'], titik: [-28.6, 84.6, 8.6], radius: 1, tebal: n.o, warna: n.w, radiusWarna: 1.3, kuat: n.s },
      ...(n.stt ? [{ tipe: 'osteofit', pada: ['scaphoid_bone', 'trapezium_bone', 'trapezoid_bone'], titik: [-27.8, 85.4, 7.6], radius: 0.9, tebal: 0.25, warna: MERAH, radiusWarna: 1.2, kuat: 0.8 }] : []),
    ],
    label: (n) => [['first_metacarpal_bone', 'Metakarpal I', [-30.6, 82.4, 9.8]], ['trapezium_bone', 'Trapezium', [-28.4, 85, 8.4]], ['scaphoid_bone', n.stt ? 'Sendi skafotrapezial rusak' : 'Skafoid', [-27.8, 85.6, 7.6], !!n.stt], ['first_metacarpal_bone', n.o ? 'Osteofit' : 'Sendi CMC I longgar', [-29.4, 84.2, 8.6], true]],
  },
  {
    id: 'trigger-finger', regio: 'tangan', nama: 'Trigger finger', judul: 'Trigger Finger', sub: 'Stenosing tenosynovitis · jari tengah', sakit: 'Nodul',
    grade: {
      sistem: 'Green', awal: 1, daftar: [
        { kode: 'I', arti: 'Nyeri dan riwayat tersangkut, tidak tampak saat diperiksa; nyeri tekan pulley A1.', n: { b: 0.07, s: 0.55 } },
        { kode: 'II', arti: 'Jari tersangkut, masih dapat diluruskan sendiri.', n: { b: 0.14, s: 0.8 } },
        { kode: 'III', arti: 'Jari terkunci; perlu dibantu tangan lain atau tidak dapat menekuk penuh.', n: { b: 0.2, s: 0.95 } },
        { kode: 'IV', arti: 'Jari terkunci dengan kontraktur fleksi sendi PIP.', n: { b: 0.26, s: 1 } },
      ],
    },
    desc: 'Tendon fleksor jari menebal membentuk nodul dan tersangkut di pulley A1, di pangkal jari.',
    clin: [['Keluhan', 'Jari tersangkut atau berbunyi klik, terutama pagi hari.'], ['Tanda', 'Nodul teraba dan nyeri di lipat telapak distal; lebih sering pada diabetes.'], ['Tes', 'Buka tutup genggaman berulang, palpasi pulley A1.']],
    lapis: ['tulang', 'otot', 'bursa'], tampil: ['synovial_sheaths_of_digits_of_hand'], sembunyi: ['tendon_sheath_abd_pollicis_longus_ext_pollicis_brevis', 'abductor_pollicis_longus', 'extensor_pollicis_brevis', 'extensor_pollicis_longus'], kamera: { pusat: [-27.6, 78.4, 9.4], arah: [0.35, 0.1, 1], jarak: 32 },
    efek: (n) => [
      { tipe: 'bengkak', pada: ['flexor_digitorum_profundus', 'humero_ulnar_head_of_flexor_digitorum_superficialis'], titik: [-27.4, 78, 9.9], radius: 0.8, tebal: n.b, warna: MERAH, radiusWarna: 1.2, kuat: n.s },
      { tipe: 'bengkak', pada: ['synovial_sheaths_of_digits_of_hand'], titik: [-27.6, 76.8, 10.4], radius: 0.8, tebal: n.b * 0.5, warna: MERAH, radiusWarna: 1.1, kuat: n.s * 0.8 },
    ],
    label: [['humero_ulnar_head_of_flexor_digitorum_superficialis', 'Tendon fleksor jari', [-27, 81, 9.2]], ['flexor_digitorum_profundus', 'Nodul di pulley A1', [-27.4, 78, 10], true], ['synovial_sheaths_of_digits_of_hand', 'Selubung tendon', [-27.9, 74.6, 11.6]], ['third_metacarpal_bone', 'Metakarpal III', [-26.8, 80, 8.6]]],
  },
  {
    id: 'tfcc', regio: 'tangan', nama: 'Cedera TFCC', judul: 'Cedera TFCC', sub: 'Triangular fibrocartilage complex', sakit: 'Robek',
    desc: 'Diskus artikularis di antara ulna dan tulang karpal robek akibat jatuh bertumpu tangan, puntiran, atau aus.',
    clin: [['Nyeri', 'Sisi ulnar pergelangan, bertambah saat memutar gagang pintu atau menumpu.'], ['Tanda', 'Bunyi klik; sendi radioulnar distal dapat terasa goyah.'], ['Tes', 'Fovea sign, ulnocarpal stress, press test.']],
    lapis: ['tulang', 'diskus', 'ligamen'], tampil: ['articular_disc_of_distal_radio_ulnar_joint', 'palmar_radio_ulnar_ligament', 'dorsal_radio_ulnar_ligament', 'ulnar_collateral_ligament_of_wrist_joint'], sembunyi: ['flexor_retinaculum_of_wrist', 'extensor_retinaculum_of_wrist', 'triquetrum_bone', 'pisiform_bone', 'lunate_bone', 'hamate_bone', 'capitate_bone', 'fifth_metacarpal_bone', 'fourth_metacarpal_bone', 'third_metacarpal_bone'],
    kamera: { pusat: [-25.6, 86.6, 6.8], arah: [0.4, -0.95, 0.45], jarak: 17 },
    efek: [
      { tipe: 'robek', pada: ['articular_disc_of_distal_radio_ulnar_joint'], titik: [-25.3, 86.2, 6.9], arah: [1, 0, 0.3], radius: 0.5, lebar: 0.07 },
      { tipe: 'warna', pada: ['articular_disc_of_distal_radio_ulnar_joint'], titik: [-25.3, 86.2, 6.9], radius: 0.7, warna: MERAH, kuat: 0.8 },
    ],
    label: [['radius', 'Radius', [-27, 87.4, 7.6]], ['ulna', 'Ulna', [-24.2, 87.4, 6.6]], ['articular_disc_of_distal_radio_ulnar_joint', 'Robekan diskus TFCC', [-25.3, 86.1, 6.9], true], ['scaphoid_bone', 'Skafoid', [-27.2, 85.4, 7.6]]],
  },
];
