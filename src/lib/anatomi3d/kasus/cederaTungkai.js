// Patah tulang, pascaoperasi, cedera otot, dan gangguan saraf di panggul sampai kaki. Cara menulis kasus: lihat awal ../kasus.js.
import { MERAH, JINGGA, KUSAM } from './warna';
import { kasusStrain, patah, DERAJAT_LIGAMEN } from './bantu';

const JARI = ['first', 'second', 'third', 'fourth', 'fifth'];
const TELAPAK = ['calcaneus', 'navicular_bone', 'cuboid_bone', 'medial_cuneiform_bone', 'intermediate_cuneiform_bone', 'lateral_cuneiform_bone', ...JARI.map((n) => `${n}_metatarsal_bone`), ...JARI.flatMap((n) => ['proximal', 'middle', 'distal'].map((r) => `${r}_phalanx_of_${n}_finger_of_foot`))];
const TULANG_KAKI = ['talus', ...TELAPAK];
const OTOT_TELAPAK = ['flexor_digitorum_brevis', 'abductor_hallucis', 'abductor_digiti_minimi_of_foot'];
const LIGAMEN_LUTUT = ['anterior_cruciate_ligament', 'posterior_cruciate_ligament', 'transverse_ligament_of_knee', 'medial_meniscus', 'lateral_meniscus'];
const KAPUT = [-8.4, 86.1, 4.9]; // pusat kaput femur
const LEHER_FEMUR = [-0.7, -0.65, -0.25]; // arah kolum femur, dari kaput ke trokanter
const putusSubkapital = -49.45; // letak garis patah sepanjang LEHER_FEMUR

export const CEDERA_TUNGKAI = [
  {
    id: 'fai', regio: 'panggul', nama: 'Impingement panggul (FAI) dan labrum', judul: 'Impingement Panggul (FAI)', sub: 'Femoroacetabular impingement dan robekan labrum', sakit: 'Impingement',
    desc: 'Tonjolan tulang di leher femur (cam) atau tepi asetabulum yang berlebih (pincer) menjepit labrum saat panggul menekuk dan berputar ke dalam.',
    clin: [['Nyeri', 'Lipat paha dalam, sering ditunjukkan dengan tangan membentuk huruf C; bertambah saat duduk rendah atau jongkok.'], ['Tanda', 'Rotasi internal dan fleksi terbatas; labrum robek dapat berbunyi klik.'], ['Tes', 'FADIR, FABER; foto panggul untuk menilai cam dan pincer.']],
    lapis: ['tulang', 'diskus'], kamera: { pusat: [-9.6, 85.8, 5], arah: [-0.62, 0.34, 1], jarak: 32 },
    efek: [
      { tipe: 'bengkak', pada: ['femur'], titik: [-10.6, 87, 5.6], radius: 1.5, tebal: 0.75, warna: MERAH, radiusWarna: 1.7, kuat: 0.85 },
      { tipe: 'bengkak', pada: ['hip_bone'], titik: [-9.6, 88.8, 5.6], radius: 1.3, tebal: 0.35, warna: JINGGA, radiusWarna: 1.5, kuat: 0.8 },
      { tipe: 'warna', pada: ['acetabular_labrum'], titik: [-9.4, 88, 6], radius: 2.4, warna: MERAH, kuat: 1 },
      { tipe: 'robek', pada: ['acetabular_labrum'], titik: [-9.4, 88, 6], arah: [0.7, 0.5, -0.5], radius: 1.4, lebar: 0.12 },
    ],
    label: [['hip_bone', 'Asetabulum', [-9.8, 90, 5]], ['acetabular_labrum', 'Labrum asetabulum', [-8, 85, 7.4]], ['femur', 'Leher femur', [-11.4, 84.6, 4.6]], ['femur', 'Tonjolan cam', [-10.8, 87.2, 5.8], true], ['acetabular_labrum', 'Labrum robek', [-9.4, 88.2, 6], true]],
  },
  {
    id: 'fraktur-kolum-femur', regio: 'panggul', nama: 'Fraktur leher femur', judul: 'Fraktur Leher Femur', sub: 'Kolum femur, subkapital', sakit: 'Fraktur',
    grade: {
      sistem: 'Garden', awal: 2, daftar: [
        { kode: 'I', arti: 'Tidak lengkap atau terimpaksi valgus.', n: { w: 0.05, g: 0, p: -4 } },
        { kode: 'II', arti: 'Lengkap, tanpa pergeseran.', n: { w: 0.1, g: 0, p: 0 } },
        { kode: 'III', arti: 'Lengkap, bergeser sebagian.', n: { w: 0.14, g: 0.5, p: 7 } },
        { kode: 'IV', arti: 'Lengkap, bergeser penuh.', n: { w: 0.16, g: 1, p: 0 } },
      ],
    },
    desc: 'Leher femur patah di dekat kepalanya. Makin besar pergeseran, makin besar risiko aliran darah ke kepala femur terputus.',
    clin: [['Mekanisme', 'Jatuh ringan pada lansia dengan osteoporosis; stres berulang pada pelari.'], ['Tanda', 'Tungkai tampak lebih pendek dan berputar ke luar, tidak mampu menumpu.'], ['Fisioterapi', 'Setelah operasi: mobilisasi dini, latihan jalan sesuai batas beban dari dokter.']],
    lapis: ['tulang'], redup: ['hip_bone'], kamera: { pusat: [-9.8, 84.2, 4.4], arah: [-0.5, 0.12, 1], jarak: 38 },
    efek: (n) => [
      ...patah(['femur'], [-9.9, 85, 4.5], LEHER_FEMUR, { lebar: n.w, panas: 2.6 }),
      { tipe: 'geser', pada: ['femur'], arah: [-0.5 * n.g, 2.6 * n.g, -0.5 * n.g], dariArah: [...LEHER_FEMUR, putusSubkapital - 0.05, putusSubkapital + 0.05] },
      { tipe: 'putar', pada: ['femur'], titik: [-9.9, 85, 4.5], arah: [0, 0, 1], sudut: n.p, dariArah: [...LEHER_FEMUR, putusSubkapital - 0.05, putusSubkapital + 0.05] },
    ],
    label: (n) => [['femur', 'Kaput femur', [-9.4, 87.6, 6]], ['femur', 'Trokanter mayor', [-14, 85, 2.6]], ['hip_bone', 'Tulang panggul', [-9, 95, 7]], ['femur', n.g ? 'Patah, bergeser' : 'Garis patah', [-10.2, 84.6, 6], true]],
  },
  {
    id: 'thr', regio: 'panggul', nama: 'Pascaoperasi ganti sendi panggul (THR)', judul: 'Ganti Sendi Panggul', sub: 'Total hip replacement (THR)', sakit: 'Pascaoperasi',
    desc: 'Kepala femur diganti kepala buatan pada batang logam yang ditanam di tulang paha. Mangkuk logam dipasang di asetabulum.',
    clin: [['Pencegahan', 'Pendekatan posterior: hindari fleksi lebih dari 90°, adduksi, dan rotasi internal sesuai arahan operator.'], ['Waspada', 'Betis bengkak nyeri, sesak, luka bernanah, atau nyeri mendadak dan kaki memendek: segera rujuk.'], ['Fisioterapi', 'Jalan dini dengan alat bantu, penguatan abduktor dan gluteus.'], ['Tes', 'Timed Up and Go, 6-minute walk, HOOS.']],
    lapis: ['tulang', 'implan'], redup: ['femur'], sembunyi: ['sacrum'], kamera: { pusat: [-10, 82.6, 4.6], arah: [-0.62, 0.1, 1], jarak: 40 },
    efek: [
      { tipe: 'robek', pada: ['femur'], titik: KAPUT, arah: LEHER_FEMUR, radius: 4, lebar: 12 },
      { tipe: 'hilang', pada: ['acetabular_labrum', 'ligament_of_head_of_femur', 'articular_capsule_of_hip_joint'] },
      { tipe: 'tanam', id: 'implan_mangkuk', bentuk: 'bola', titik: KAPUT, ukuran: [2.75, 2.75, 2.75], arah: [0.68, 0.62, -0.3], mangkuk: true },
      { tipe: 'tanam', id: 'implan_kepala', bentuk: 'bola', titik: [KAPUT[0] - 0.35, KAPUT[1] - 0.35, KAPUT[2] + 0.1], ukuran: [1.85, 1.85, 1.85] },
      { tipe: 'tanam', id: 'implan_batang', bentuk: 'tabung', jalur: [[-8.9, 85.6, 4.7], [-10.6, 84, 4.3], [-11.5, 81.4, 3.9], [-11.5, 77.6, 3.9], [-11.1, 73.6, 4.6]], tebal: [0.62, 0.66, 0.95, 0.8, 0.5] },
    ],
    label: [['hip_bone', 'Tulang panggul', [-9, 95, 7]], ['femur', 'Femur', [-13.4, 80, 3]], ['implan_mangkuk', 'Mangkuk asetabulum', [-8.6, 88.6, 5.6], true], ['implan_kepala', 'Kepala femur buatan', [-9.6, 85.8, 6.4], true], ['implan_batang', 'Batang femur (stem)', [-11.2, 77, 4.6], true]],
  },
  {
    id: 'fraktur-femur', regio: 'paha', nama: 'Fraktur batang femur', judul: 'Fraktur Batang Femur', sub: 'Sepertiga tengah tulang paha', sakit: 'Fraktur',
    desc: 'Batang tulang paha patah akibat benturan kuat. Tarikan otot paha membuat ujung tulang bergeser dan tungkai memendek.',
    clin: [['Waspada', 'Kegawatan: perdarahan dalam bisa banyak; periksa nadi dan saraf, segera rujuk.'], ['Tanda', 'Paha bengkak, bentuk berubah, tidak mampu menumpu.'], ['Fisioterapi', 'Setelah fiksasi: ROM lutut, aktivasi quadriceps, latihan jalan bertahap.']],
    lapis: ['tulang'], hanya: ['femur', 'hip_bone', 'tibia', 'fibula', 'patella'], kamera: { pusat: [-9.6, 64, 4], arah: [-0.45, 0.05, 1], jarak: 82, hp: 1.1 },
    efek: [
      ...patah(['femur'], [-10.1, 63, 5], [0.35, 1, 0.1], { lebar: 0.16, panas: 3.4 }),
      { tipe: 'geser', pada: ['femur'], arah: [1.5, 1.3, -1.2], dariArah: [0.35, 1, 0.1, 60.05, 59.9] },
      { tipe: 'geser', pada: ['tibia', 'fibula', 'patella'], arah: [1.5, 1.3, -1.2] },
    ],
    label: [['femur', 'Femur bagian atas', [-11, 72, 6]], ['femur', 'Femur bagian bawah', [-8.6, 54, 5.6]], ['patella', 'Patela', [-8.4, 44.6, 7]], ['femur', 'Garis patah', [-10, 63.4, 6.4], true]],
  },
  {
    id: 'acl-pascaoperasi', regio: 'lutut', nama: 'Pascaoperasi ACL', judul: 'Pascaoperasi ACL', sub: 'Rekonstruksi dengan cangkok tendon', sakit: 'Pascaoperasi',
    desc: 'ACL yang robek diganti cangkok tendon yang melewati terowongan di femur dan tibia. Cangkok perlu berbulan-bulan untuk menyatu dan menguat.',
    clin: [['Awal', 'Kejar ekstensi penuh, kendalikan bengkak, aktifkan quadriceps.'], ['Waspada', 'Cangkok paling lemah sekitar minggu 6-12; hindari beban geser yang belum waktunya.'], ['Kembali olahraga', 'Umumnya tidak sebelum 9 bulan dan setelah lulus tes, bukan berdasarkan waktu saja.'], ['Tes', 'Simetri kekuatan quadriceps dan hop test minimal 90%, Lachman.']],
    lapis: ['tulang', 'diskus', 'ligamen', 'implan'], sembunyi: ['patella', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament', 'fibular_collateral_ligament'], redup: ['femur', 'tibia'], kamera: { pusat: [-7.8, 43, 2.8], arah: [0.55, 0.16, 1], jarak: 31 },
    efek: [
      { tipe: 'hilang', pada: ['anterior_cruciate_ligament'] },
      { tipe: 'tanam', id: 'cangkok_acl', bentuk: 'tabung', jalur: [[-10.4, 47.2, 1.9], [-8.7, 45.2, 1.5], [-7.4, 43.1, 2.7], [-6, 39.4, 4.3]], tebal: 0.38 },
      { tipe: 'tanam', id: 'implan_sekrup_femur', bentuk: 'tabung', jalur: [[-10.95, 46.9, 2.6], [-10.5, 47.3, 1.9], [-10.05, 47.7, 1.2]], tebal: 0.24 },
      { tipe: 'tanam', id: 'implan_sekrup_tibia', bentuk: 'tabung', jalur: [[-5.75, 39, 4.75], [-6.1, 40, 4.4], [-6.5, 41.2, 3.9]], tebal: [0.52, 0.42] },
    ],
    label: [['femur', 'Femur', [-5, 47, 3.4]], ['tibia', 'Tibia', [-8.6, 38, 5]], ['posterior_cruciate_ligament', 'PCL', [-7, 43, 0.6]], ['cangkok_acl', 'Cangkok ACL', [-7.8, 43.8, 2.4], true], ['implan_sekrup_tibia', 'Sekrup tibia', [-6, 39.8, 4.6], true], ['implan_sekrup_femur', 'Kancing femur', [-10.6, 47.3, 2.2], true]],
  },
  {
    id: 'meniskus-pascaoperasi', regio: 'lutut', nama: 'Pascaoperasi meniskus', judul: 'Pascaoperasi Meniskus', sub: 'Jahitan meniskus medial', sakit: 'Pascaoperasi',
    desc: 'Robekan meniskus dijahit agar menyatu kembali. Bila bagian yang rusak tidak dapat dijahit, sebagian meniskus diangkat (meniscectomy parsial).',
    clin: [['Jahitan', 'Beban dan fleksi dalam dibatasi lebih lama, umumnya 4-6 minggu sesuai arahan operator.'], ['Meniscectomy', 'Umumnya boleh menumpu lebih cepat sesuai nyeri dan bengkak.'], ['Waspada', 'Lutut terkunci lagi, bengkak berulang, betis nyeri bengkak: laporkan ke dokter.'], ['Tes', 'ROM, bengkak (stroke test), kekuatan quadriceps.']],
    lapis: ['tulang', 'diskus', 'ligamen', 'implan'], sembunyi: ['femur', 'patella', 'medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'superficial_part_of_tibial_collateral_ligament', 'deep_part_of_tibial_collateral_ligament', 'fibular_collateral_ligament'], kamera: { pusat: [-6.8, 42.6, 1.4], arah: [0.4, 0.95, 0.6], jarak: 23 },
    efek: [
      { tipe: 'warna', pada: ['medial_meniscus'], titik: [-5, 42.7, 0.4], radius: 1.4, warna: JINGGA, kuat: 0.75 },
      { tipe: 'robek', pada: ['medial_meniscus'], titik: [-5, 42.7, 0.4], arah: [0.75, 0, 0.66], radius: 2.4, lebar: 0.03 },
      { tipe: 'tanam', id: 'jahitan_meniskus', bentuk: 'tabung', jalur: [[-5.55, 43.1, -0.25], [-5.2, 43.45, 0.25], [-4.85, 43.45, 0.6], [-4.45, 43.1, 0.95]], tebal: 0.075 },
      { tipe: 'tanam', id: 'jahitan_meniskus_2', bentuk: 'tabung', jalur: [[-5.95, 43, 0.15], [-5.6, 43.35, 0.6], [-5.25, 43.4, 0.95], [-4.75, 43.15, 1.35]], tebal: 0.075 },
    ],
    label: [['medial_meniscus', 'Meniskus medial', [-4.6, 43, 2.6]], ['lateral_meniscus', 'Meniskus lateral', [-10.6, 43.2, 2.4]], ['anterior_cruciate_ligament', 'ACL', [-7.3, 43.6, 2.6]], ['tibia', 'Tibia', [-7.5, 40, 5.4]], ['jahitan_meniskus', 'Jahitan meniskus', [-5, 43.4, 0.4], true]],
  },
  {
    id: 'lcl', regio: 'lutut', nama: 'Cedera LCL', judul: 'Cedera LCL', sub: 'Ligamen kolateral lateral', sakit: 'Cedera',
    grade: { sistem: 'Derajat sprain', awal: 1, daftar: DERAJAT_LIGAMEN },
    desc: 'LCL teregang atau robek karena lutut terdorong ke luar (varus), sering bersama cedera sudut posterolateral.',
    clin: [['Nyeri', 'Sisi luar lutut, sepanjang ligamen dari femur ke kepala fibula.'], ['Waspada', 'Periksa N. peroneus: kelemahan mengangkat kaki atau baal punggung kaki.'], ['Tes', 'Varus stress pada 0° dan 30°, dial test untuk sudut posterolateral.']],
    lapis: ['tulang', 'diskus', 'ligamen'], sembunyi: ['medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'iliotibial_tract'], kamera: { pusat: [-10, 43, 2], arah: [-1, 0.08, 0.35], jarak: 31 },
    efek: (n) => [
      { tipe: 'putar', pada: ['tibia', 'fibula', 'medial_meniscus', 'lateral_meniscus'], titik: [-4.6, 42.8, 2], arah: [0, 0, 1], sudut: 5 * n.g },
      { tipe: 'putar', pada: ['fibular_collateral_ligament', 'anterior_cruciate_ligament', 'posterior_cruciate_ligament'], titik: [-4.6, 42.8, 2], arah: [0, 0, 1], sudut: 5 * n.g, dariY: [44.6, 41.6] },
      { tipe: 'warna', pada: ['fibular_collateral_ligament'], titik: [-11.6, 43.4, 1.3], radius: 2.6, warna: n.r ? MERAH : JINGGA, kuat: n.s },
      { tipe: 'robek', pada: ['fibular_collateral_ligament'], titik: n.r > 1 ? [-11.6, 43.4, 1.3] : [-11.6, 43.4, 0.9], arah: [0, 1, 0.1], radius: n.r || 0.1, lebar: n.w },
    ],
    label: (n) => [['femur', 'Femur', [-11, 47, 3]], ['fibula', 'Kepala fibula', [-12, 40.4, 1.4]], ['tibia', 'Tibia', [-9.4, 37.6, 4]], ['patella', 'Patela', [-9.8, 44.6, 6.6]], ['fibular_collateral_ligament', n.nama, [-11.6, 43.6, 1.4], true]],
  },
  {
    id: 'tkr', regio: 'lutut', nama: 'Pascaoperasi ganti sendi lutut (TKR)', judul: 'Ganti Sendi Lutut', sub: 'Total knee replacement (TKR)', sakit: 'Pascaoperasi',
    desc: 'Permukaan sendi yang rusak diganti lapisan logam di femur dan tibia, dengan bantalan polietilen di antaranya.',
    clin: [['Target awal', 'Ekstensi penuh dan fleksi sekitar 90° pada minggu-minggu awal, lalu 110° atau lebih.'], ['Waspada', 'Betis bengkak nyeri, sesak, demam, atau luka bernanah: segera rujuk.'], ['Fisioterapi', 'Jalan dini, kendalikan bengkak, kuatkan quadriceps.'], ['Tes', 'ROM, Timed Up and Go, 30-second chair stand, KOOS.']],
    lapis: ['tulang', 'implan', 'ligamen'], sembunyi: ['medial_patellar_retinaculum', 'lateral_patellar_retinaculum', 'patella', 'deep_part_of_tibial_collateral_ligament'], kamera: { pusat: [-7.6, 43, 2.8], arah: [-0.42, 0.16, 1], jarak: 32 },
    efek: [
      { tipe: 'hilang', pada: LIGAMEN_LUTUT },
      { tipe: 'geser', pada: ['femur', 'fibular_collateral_ligament', 'superficial_part_of_tibial_collateral_ligament'], arah: [0, 0.35, 0], dariY: [42.4, 43.2] },
      { tipe: 'tanam', id: 'implan_femur', bentuk: 'cangkang', dari: 'femur', bidang: [[0, -1, 0.5, -44.9], [1, 0, 0, -11.15], [-1, 0, 0, 3.9]], tebal: 0.2, geser: [0, 0.35, 0] },
      { tipe: 'tanam', id: 'implan_bantalan', bentuk: 'cangkang', dari: 'tibia', bidang: [[0, 1, 0, 42.1]], tebal: 0.34 },
      { tipe: 'tanam', id: 'implan_tibia', bentuk: 'cangkang', dari: 'tibia', bidang: [[0, 1, 0, 41.45], [0, -1, 0, -42.1]], tebal: 0.24 },
    ],
    label: [['femur', 'Femur', [-10, 48, 4]], ['tibia', 'Tibia', [-9, 38, 4.6]], ['implan_femur', 'Komponen femur', [-9.6, 44.6, 5.6], true], ['implan_bantalan', 'Bantalan polietilen', [-9.6, 42.6, 4.6], true], ['implan_tibia', 'Komponen tibia', [-9.4, 41.7, 4.8], true]],
  },
  {
    id: 'fraktur-patela', regio: 'lutut', nama: 'Fraktur patela', judul: 'Fraktur Patela', sub: 'Garis patah melintang', sakit: 'Fraktur',
    desc: 'Tempurung lutut patah melintang. Tarikan quadriceps memisahkan potongan atas dan bawah.',
    clin: [['Mekanisme', 'Jatuh langsung ke lutut atau kontraksi quadriceps mendadak.'], ['Tanda', 'Bengkak cepat, celah teraba, tidak mampu mengangkat tungkai lurus.'], ['Fisioterapi', 'Setelah fiksasi: ekstensi dijaga, fleksi ditambah bertahap sesuai arahan dokter.']],
    lapis: ['tulang', 'otot'], sembunyi: ['iliotibial_tract', 'vastus_medialis_muscle', 'vastus_lateralis_muscle'], redup: ['rectus_femoris_muscle'], kamera: { pusat: [-8, 43.8, 4], arah: [-0.4, 0.14, 1], jarak: 28 },
    efek: [
      ...patah(['patella'], [-8.4, 44.5, 6.3], [0.08, 1, 0], { lebar: 0.1, panas: 1.8 }),
      { tipe: 'geser', pada: ['patella'], arah: [0, 0.75, 0.1], dariArah: [0.08, 1, 0, 43.8, 43.86] },
      { tipe: 'geser', pada: ['rectus_femoris_muscle'], arah: [0, 0.75, 0.1], dariY: [43.6, 45] },
    ],
    label: [['patella', 'Patela', [-8.4, 46, 6.8]], ['rectus_femoris_muscle', 'Tendon patela', [-8.4, 40.6, 6]], ['femur', 'Femur', [-5, 46, 4]], ['patella', 'Garis patah', [-7.4, 44.7, 6.8], true]],
  },
  {
    id: 'pfps', regio: 'lutut', nama: 'Nyeri patelofemoral (PFPS)', judul: 'Nyeri Patelofemoral', sub: 'Patellofemoral pain syndrome', sakit: 'Nyeri',
    desc: 'Tekanan berlebih di belakang tempurung lutut, sering karena beban naik terlalu cepat, kontrol panggul kurang, atau patela condong ke luar.',
    clin: [['Nyeri', 'Sekitar atau belakang patela saat jongkok, naik turun tangga, atau duduk lama.'], ['Bedakan', 'Nyeri tepat di tendon patela mengarah ke tendinopati patela.'], ['Tes', 'Jongkok (paling peka), step down, patellar tilt.']],
    lapis: ['tulang', 'otot'], sembunyi: ['iliotibial_tract', 'rectus_femoris_muscle'], kamera: { pusat: [-8, 44, 4], arah: [-0.12, 0.62, 1], jarak: 28 },
    efek: [
      { tipe: 'geser', pada: ['patella'], arah: [-0.55, 0, -0.1] },
      { tipe: 'putar', pada: ['patella'], titik: [-9.6, 44.5, 6], arah: [0, 1, 0], sudut: -11 },
      { tipe: 'warna', pada: ['patella'], titik: [-9, 44.4, 5.4], radius: 1.9, warna: MERAH, kuat: 1 },
      { tipe: 'warna', pada: ['femur'], titik: [-9.8, 45, 5.4], radius: 2, warna: MERAH, kuat: 0.85 },
    ],
    label: [['patella', 'Patela', [-8, 45.4, 7]], ['vastus_medialis_muscle', 'M. vastus medialis', [-5, 49, 5]], ['vastus_lateralis_muscle', 'M. vastus lateralis', [-11, 50, 4.6]], ['femur', 'Tekanan berlebih', [-10, 45.2, 5.4], true]],
  },
  {
    id: 'instabilitas-patela', regio: 'lutut', nama: 'Instabilitas patela', judul: 'Instabilitas Patela', sub: 'Patela bergeser ke sisi luar', sakit: 'Bergeser',
    desc: 'Tempurung lutut bergeser keluar dari alurnya ke sisi luar. Jaringan penahan di sisi dalam (retinakulum dan MPFL) teregang atau robek.',
    clin: [['Mekanisme', 'Berputar dengan kaki menapak, atau benturan dari sisi dalam.'], ['Tanda', 'Bengkak, nyeri sisi dalam patela, rasa takut saat patela didorong ke luar.'], ['Tes', 'Patellar apprehension, patellar glide; foto untuk menyingkirkan fraktur.']],
    lapis: ['tulang', 'ligamen'], sembunyi: ['iliotibial_tract', 'lateral_patellar_retinaculum'], kamera: { pusat: [-8, 44, 4], arah: [0.12, 0.42, 1], jarak: 29 },
    efek: [
      { tipe: 'geser', pada: ['patella'], arah: [-2.3, 0, -0.75] },
      { tipe: 'putar', pada: ['patella'], titik: [-8.4, 44.5, 6], arah: [0, 1, 0], sudut: -26 },
      { tipe: 'warna', pada: ['medial_patellar_retinaculum'], titik: [-6, 44.4, 6], radius: 2.6, warna: MERAH, kuat: 0.9 },
      { tipe: 'robek', pada: ['medial_patellar_retinaculum'], titik: [-5.6, 44.6, 6], arah: [1, 0, -0.5], radius: 3.4, lebar: 0.25 },
      { tipe: 'warna', pada: ['femur'], titik: [-10.6, 45, 5], radius: 1.4, warna: MERAH, kuat: 0.8 },
    ],
    label: [['patella', 'Patela', [-8.4, 45, 7.1]], ['femur', 'Alur femur', [-7.6, 45.4, 4.8]], ['tibia', 'Tibia', [-7.4, 39.6, 5.6]], ['medial_patellar_retinaculum', 'Penahan sisi dalam robek', [-5.4, 44.6, 5.8], true]],
  },
  {
    id: 'kista-baker', regio: 'lutut', nama: 'Kista Baker', judul: 'Kista Baker', sub: 'Kista popliteal di belakang lutut', sakit: 'Kista',
    desc: 'Cairan sendi berlebih terdorong ke belakang lutut dan membentuk benjolan. Penyebab umumnya osteoartritis atau robekan meniskus.',
    clin: [['Keluhan', 'Benjolan dan rasa penuh di lipat lutut; bertambah saat lutut lurus atau ditekuk penuh.'], ['Waspada', 'Betis mendadak bengkak dan nyeri: bedakan kista pecah dengan trombosis vena dalam (DVT).'], ['Tes', 'Foucher sign: benjolan mengeras saat ekstensi, melunak saat fleksi; USG.']],
    lapis: ['tulang', 'diskus', 'ligamen', 'otot', 'bursa'], tampil: ['semitendinosus_muscle', 'gracilis_muscle'], sembunyi: ['iliotibial_tract', 'vastus_medialis_muscle', 'vastus_lateralis_muscle', 'rectus_femoris_muscle', 'suprapatellar_bursa', 'deep_infrapatellar_bursa', 'subcutaneous_prepatellar_bursa', 'anserine_bursa', 'infrapatellar_fat_pad'], kamera: { pusat: [-7.2, 43, 0], arah: [0.4, 0.1, -1], jarak: 33 },
    efek: [
      { tipe: 'tanam', id: 'kista_baker', bentuk: 'bola', titik: [-6.3, 43.4, -1.7], ukuran: [1.45, 2.2, 1.3] },
      { tipe: 'warna', pada: ['medial_meniscus'], titik: [-5.6, 42.6, -0.4], radius: 1.8, warna: MERAH, kuat: 0.75 },
    ],
    label: [['femur', 'Femur', [-8, 48.6, 2]], ['fibula', 'Fibula', [-11.4, 39, 0.4]], ['tibia', 'Tibia', [-8, 38, 0]], ['semitendinosus_muscle', 'M. semitendinosus', [-4.4, 48, -1]], ['kista_baker', 'Kista Baker', [-6.3, 43.8, -2.8], true]],
  },
  kasusStrain({
    id: 'strain-betis', regio: 'betis', nama: 'Strain betis', judul: 'Strain Betis', sub: 'Gastroknemius medial',
    desc: 'Gastroknemius medial robek di dekat perbatasannya dengan tendon Achilles, sering saat menolak mendadak (tennis leg).',
    clin: [['Mekanisme', 'Sprint, melompat, atau perubahan arah; terasa seperti ditendang dari belakang.'], ['Waspada', 'Betis bengkak tanpa cedera jelas: singkirkan trombosis vena dalam (DVT).'], ['Tes', 'Jinjit satu kaki, palpasi, Thompson (menyingkirkan ruptur Achilles).']],
    lapis: ['tulang', 'otot'], sembunyi: ['popliteus_muscle', 'tibialis_anterior_muscle', 'extensor_digitorum_longus', 'extensor_hallucis_longus'], kamera: { pusat: [-8, 26, 0], arah: [0.3, 0.05, -1], jarak: 96, hp: 1.05 },
    pada: ['medial_head_of_gastrocnemius'], titik: [-6.4, 24.4, -4.2], arah: [0.1, 1, 0.1],
    label: [['medial_head_of_gastrocnemius', 'M. gastroknemius medial', [-5.6, 34, -4]], ['lateral_head_of_gastrocnemius', 'M. gastroknemius lateral', [-11, 34, -4]], ['soleus_muscle', 'M. soleus', [-11.6, 23, -1.6]], ['calcaneal_tendon', 'Tendon Achilles', [-7.4, 10, -2.4]]],
  }),
  kasusStrain({
    id: 'strain-popliteus', regio: 'betis', nama: 'Strain popliteus', judul: 'Strain Popliteus', sub: 'Otot kecil di belakang lutut',
    desc: 'Popliteus, otot pembuka kunci lutut, tertarik atau robek; sering pada pelari turunan atau cedera putar lutut.',
    clin: [['Nyeri', 'Belakang hingga sisi luar lutut; bertambah saat turun tangga atau lari menurun.'], ['Bedakan', 'Kista Baker, cedera meniskus lateral, sudut posterolateral.'], ['Tes', 'Garrick test (rotasi eksternal dengan tahanan), palpasi di belakang LCL.']],
    lapis: ['tulang', 'otot', 'saraf'], hanya: ['femur', 'tibia', 'fibula', 'popliteus_muscle', 'soleus_muscle', 'tibial_nerve', 'common_fibular_nerve'], redup: ['soleus_muscle'], kamera: { pusat: [-8.4, 40.6, 0], arah: [-0.12, 0.06, -1], jarak: 40 },
    pada: ['popliteus_muscle'], titik: [-7.8, 38.4, -0.4], arah: [0.5, -0.8, 0.15],
    label: [['popliteus_muscle', 'M. popliteus', [-9.6, 40.6, -0.8]], ['femur', 'Femur', [-7, 47.4, 0.6]], ['tibial_nerve', 'N. tibialis', [-8.2, 44, -1]], ['fibula', 'Kepala fibula', [-11.6, 40, 0.6]]],
  }),
  {
    id: 'tibialis-anterior', regio: 'betis', nama: 'Tendinitis tibialis anterior', judul: 'Tendinitis Tibialis Anterior', sub: 'Depan pergelangan kaki', sakit: 'Tendinitis',
    desc: 'Tendon tibialis anterior teriritasi di depan pergelangan kaki, umumnya karena beban lari atau jalan menanjak naik cepat, atau tali sepatu terlalu kencang.',
    clin: [['Nyeri', 'Depan pergelangan sampai sisi dalam kaki; bertambah saat menuruni tangga atau berlari.'], ['Tanda', 'Bengkak atau krepitasi di sepanjang tendon.'], ['Tes', 'Dorsofleksi-inversi dengan tahanan, jalan dengan tumit.']],
    lapis: ['tulang', 'otot'], hanya: ['femur', 'tibia', 'fibula', 'patella', ...TULANG_KAKI, 'tibialis_anterior_muscle', 'extensor_digitorum_longus', 'extensor_hallucis_longus'], kamera: { pusat: [-8, 13, 5], arah: [0.62, 0.22, 1], jarak: 62, hp: 1.1 },
    efek: [
      { tipe: 'bengkak', pada: ['tibialis_anterior_muscle'], titik: [-7, 7.6, 3.9], radius: 3.2, tebal: 0.24, warna: MERAH, radiusWarna: 6, kuat: 1 },
      { tipe: 'warna', pada: ['medial_cuneiform_bone'], titik: [-6.2, 4.6, 7.6], radius: 1.6, warna: MERAH, kuat: 0.6 },
    ],
    label: [['tibialis_anterior_muscle', 'M. tibialis anterior', [-9.4, 24, 5]], ['extensor_hallucis_longus', 'M. ekstensor halusis longus', [-8, 6.4, 7]], ['tibia', 'Tibia', [-7, 18, 4]], ['tibialis_anterior_muscle', 'Tendon meradang', [-7, 7.8, 4.4], true]],
  },
  {
    id: 'foot-drop', regio: 'betis', nama: 'Foot drop (N. peroneus)', judul: 'Foot Drop', sub: 'Gangguan N. peroneus komunis di kepala fibula', sakit: 'Foot drop',
    desc: 'N. peroneus komunis terjepit di kepala fibula. Otot pengangkat kaki melemah sehingga ujung kaki jatuh dan terseret saat berjalan.',
    clin: [['Motorik', 'Lemah dorsofleksi dan eversi; jalan dengan lutut diangkat tinggi (steppage).'], ['Sensorik', 'Baal punggung kaki dan sisi luar betis bawah.'], ['Bedakan', 'Radikulopati L5: inversi dan abduksi panggul ikut lemah.'], ['Tes', 'Kekuatan otot, Tinel di kepala fibula, EMG bila perlu.']],
    lapis: ['tulang', 'otot', 'saraf'], hanya: ['femur', 'tibia', 'fibula', 'patella', ...TULANG_KAKI, 'tibialis_anterior_muscle', 'extensor_digitorum_longus', 'common_fibular_nerve', 'deep_fibular_nerve', 'superficial_fibular_nerve'], redup: ['extensor_digitorum_longus'], kamera: { pusat: [-9, 17.5, 4], arah: [-1, 0.08, 0.42], jarak: 104, hp: 1.2 },
    efek: [
      { tipe: 'putar', pada: TULANG_KAKI, titik: [-7.6, 7.4, 1.4], arah: [1, 0, 0], sudut: 30 },
      { tipe: 'putar', pada: ['tibialis_anterior_muscle', 'extensor_digitorum_longus', 'deep_fibular_nerve', 'superficial_fibular_nerve'], titik: [-7.6, 7.4, 1.4], arah: [1, 0, 0], sudut: 30, dariY: [11, 6.5] },
      { tipe: 'warna', pada: ['tibialis_anterior_muscle', 'extensor_digitorum_longus'], titik: [-9.6, 28, 3.6], radius: 30, warna: '#b9a99a', kuat: 0.8 },
      { tipe: 'bengkak', pada: ['common_fibular_nerve', 'deep_fibular_nerve', 'superficial_fibular_nerve'], titik: [-12, 38.8, 0.6], radius: 2, tebal: 0.16, warna: MERAH, radiusWarna: 4.5, kuat: 1 },
    ],
    label: [['fibula', 'Kepala fibula', [-11.8, 40.6, 1.6]], ['tibialis_anterior_muscle', 'M. tibialis anterior', [-10.6, 28, 4.6]], ['deep_fibular_nerve', 'N. peroneus profundus', [-9.7, 20, 2.4]], ['common_fibular_nerve', 'Saraf terjepit', [-12, 38.8, 0.4], true], ['first_metatarsal_bone', 'Ujung kaki jatuh', [-7, 4, 11], true]],
  },
  {
    id: 'doms', regio: 'tungkai', nama: 'Nyeri otot setelah latihan (DOMS)', judul: 'DOMS', sub: 'Delayed onset muscle soreness', sakit: 'Nyeri otot',
    desc: 'Serat otot mengalami kerusakan mikro setelah latihan baru atau lebih berat dari biasanya, terutama gerakan eksentrik. Pulih sendiri dalam beberapa hari.',
    clin: [['Waktu', 'Muncul 12-24 jam setelah latihan, puncak 24-72 jam, umumnya hilang dalam 5-7 hari.'], ['Bedakan', 'Strain: nyeri mendadak saat aktivitas dan di satu titik.'], ['Waspada', 'Nyeri dan bengkak hebat dengan urine gelap: curigai rabdomiolisis, segera rujuk.'], ['Penanganan', 'Aktivitas ringan, tidur cukup, beban dinaikkan bertahap.']],
    lapis: ['tulang', 'otot'], sembunyi: ['gluteus_maximus_muscle', 'gluteus_medius_muscle', 'tensor_fasciae_latae', 'iliotibial_tract', 'sartorius_muscle'], tampil: ['semitendinosus_muscle'], kamera: { pusat: [-8.5, 47, 1.5], arah: [-1, 0.03, 0.75], jarak: 176, hp: 1.02 },
    efek: [
      { tipe: 'bengkak', pada: ['rectus_femoris_muscle', 'vastus_lateralis_muscle', 'vastus_medialis_muscle'], titik: [-10, 64, 6], radius: 11, tebal: 0.28, warna: MERAH, radiusWarna: 17, kuat: 0.85 },
      { tipe: 'warna', pada: ['long_head_of_biceps_femoris', 'semitendinosus_muscle', 'semimembranosus_muscle'], titik: [-9, 62, -2], radius: 16, warna: JINGGA, kuat: 0.75 },
      { tipe: 'bengkak', pada: ['lateral_head_of_gastrocnemius', 'medial_head_of_gastrocnemius', 'soleus_muscle'], titik: [-9, 32, -3], radius: 7, tebal: 0.2, warna: MERAH, radiusWarna: 11, kuat: 0.8 },
    ],
    label: [['rectus_femoris_muscle', 'M. rektus femoris', [-10, 70, 8]], ['vastus_lateralis_muscle', 'M. vastus lateralis', [-13, 60, 4]], ['long_head_of_biceps_femoris', 'Hamstring', [-10.6, 58, -2]], ['lateral_head_of_gastrocnemius', 'M. gastroknemius', [-12.6, 33, -3]], ['tibialis_anterior_muscle', 'M. tibialis anterior', [-10.6, 28, 4.6]]],
  },
  {
    id: 'taji-tumit', regio: 'kaki', nama: 'Taji tumit (heel spur)', judul: 'Taji Tumit', sub: 'Osteofit di bawah kalkaneus', sakit: 'Taji',
    desc: 'Tonjolan tulang tumbuh di bawah tumit pada tempat melekat otot dan fasia telapak. Sering terlihat di foto tanpa menimbulkan nyeri.',
    clin: [['Nyeri', 'Biasanya berasal dari plantar fasciitis yang menyertai, bukan dari tajinya.'], ['Tanda', 'Nyeri tekan tumit bagian dalam; nyeri pada langkah pertama pagi hari.'], ['Tes', 'Windlass test, foto lateral tumit.']],
    lapis: ['tulang', 'ligamen'], sembunyi: ['tibiocalcaneal_ligament'], kamera: { pusat: [-7.6, 4.6, 2.4], arah: [1, -0.08, 0.1], jarak: 31 },
    efek: [
      { tipe: 'tonjol', pada: ['calcaneus'], titik: [-7.6, 1.6, -0.7], arah: [0.15, -0.25, 2.4], radius: 0.75, warna: MERAH, radiusWarna: 1.5, kuat: 1 },
      { tipe: 'warna', pada: ['plantar_aponeurosis'], titik: [-7.6, 1.6, 0], radius: 2.6, warna: JINGGA, kuat: 0.8 },
    ],
    label: [['calcaneus', 'Kalkaneus', [-6.6, 4, -2]], ['plantar_aponeurosis', 'Fasia plantaris', [-7.6, 1.8, 6]], ['talus', 'Talus', [-6.4, 7, 2]], ['navicular_bone', 'Navikular', [-5.6, 6, 5]], ['calcaneus', 'Taji tumit', [-7.5, 1.6, 0.2], true]],
  },
  {
    id: 'metatarsalgia', regio: 'kaki', nama: 'Metatarsalgia', judul: 'Metatarsalgia', sub: 'Bantalan depan telapak kaki', sakit: 'Nyeri',
    desc: 'Tekanan berlebih pada kepala metatarsal II-IV mengiritasi sendi dan jaringan di bawahnya.',
    clin: [['Nyeri', 'Bantalan depan telapak saat berjalan atau berdiri, seperti menginjak kerikil.'], ['Bedakan', 'Neuroma Morton: kesemutan di sela jari III-IV; fraktur stres: nyeri di batang tulang.'], ['Tes', 'Palpasi kepala metatarsal, Mulder click, periksa alas kaki dan kapalan.']],
    lapis: ['tulang'], tampil: ['sesamoid_bones_of_foot'], jangkau: 24, kamera: { pusat: [-9.4, 2, 11], arah: [0.16, -1, -0.12], jarak: 34, hp: 1.3 },
    efek: [['second', [-9.2, 1.7, 12.6]], ['third', [-10.6, 1.6, 12.2]], ['fourth', [-11.9, 1.6, 11.4]]].flatMap(([n, titik]) => [
      { tipe: 'bengkak', pada: [`${n}_metatarsal_bone`], titik, radius: 0.8, tebal: 0.12, warna: MERAH, radiusWarna: 1.6, kuat: 1 },
      { tipe: 'warna', pada: [`proximal_phalanx_of_${n}_finger_of_foot`], titik, radius: 1.8, warna: JINGGA, kuat: 0.7 },
    ]),
    label: [['first_metatarsal_bone', 'Metatarsal I', [-7, 3, 10]], ['fifth_metatarsal_bone', 'Metatarsal V', [-12.4, 2.4, 8]], ['sesamoid_bones_of_foot', 'Sesamoid', [-7.2, 1.2, 12.4]], ['third_metatarsal_bone', 'Kepala metatarsal II-IV', [-10.6, 1.5, 12.2], true]],
  },
  {
    id: 'fraktur-metatarsal', regio: 'kaki', nama: 'Fraktur metatarsal V', judul: 'Fraktur Metatarsal V', sub: 'Pangkal tulang telapak sisi kelingking', sakit: 'Fraktur',
    grade: {
      sistem: 'Lawrence-Botte', awal: 1, daftar: [
        { kode: 'Zona 1', arti: 'Avulsi tuberositas; biasanya sembuh tanpa operasi.', n: { t: [-11.6, 3, 4.9], a: [0.45, 0, 1], nama: 'Avulsi tuberositas' } },
        { kode: 'Zona 2', arti: 'Fraktur Jones di batas metafisis-diafisis; risiko tidak menyatu lebih tinggi.', n: { t: [-11.3, 2.9, 6.3], a: [0.1, 0, 1], nama: 'Fraktur Jones' } },
        { kode: 'Zona 3', arti: 'Fraktur diafisis proksimal, umumnya fraktur stres pada atlet.', n: { t: [-11.8, 2.6, 7.7], a: [0, 0.1, 1], nama: 'Fraktur diafisis' } },
      ],
    },
    desc: 'Pangkal metatarsal V patah, umumnya saat kaki terkilir ke dalam atau karena beban berulang.',
    clin: [['Tanda', 'Nyeri tekan dan bengkak di sisi luar kaki; sulit menumpu.'], ['Waspada', 'Setelah ankle terkilir, selalu raba pangkal metatarsal V (Ottawa rules).'], ['Fisioterapi', 'Beban bertahap sesuai zona dan arahan dokter; latih peroneus dan keseimbangan.']],
    lapis: ['tulang'], jangkau: 24, kamera: { pusat: [-10.6, 3.6, 7], arah: [-1, 0.55, 0.1], jarak: 29, hp: 1.35 },
    efek: (n) => [
      ...patah(['fifth_metatarsal_bone'], n.t, n.a, { lebar: 0.09, panas: 1.4 }),
    ],
    label: (n) => [['fifth_metatarsal_bone', 'Metatarsal V', [-12.8, 2.4, 9.4]], ['cuboid_bone', 'Kuboid', [-10.6, 5, 4.6]], ['calcaneus', 'Kalkaneus', [-9.8, 4, 0.6]], ['fifth_metatarsal_bone', n.nama, [n.t[0] - 0.5, n.t[1] + 0.4, n.t[2]], true]],
  },
  {
    id: 'neuropati', regio: 'sarafkaki', nama: 'Neuropati diabetik / perifer', judul: 'Neuropati Perifer', sub: 'Pola kaus kaki (stocking)', sakit: 'Neuropati',
    desc: 'Ujung saraf terpanjang rusak lebih dulu, umumnya karena diabetes, sehingga rasa di kedua kaki hilang mulai dari jari lalu naik.',
    clin: [['Keluhan', 'Baal, kesemutan, atau terbakar pada kedua kaki; bertambah malam hari.'], ['Waspada', 'Luka tanpa rasa: periksa telapak setiap hari dan pakai alas kaki tertutup.'], ['Tes', 'Monofilamen 10 g, garpu tala 128 Hz, refleks Achilles, keseimbangan.']],
    lapis: ['tulang', 'saraf'], redup: ['tibia', 'fibula', ...TULANG_KAKI], kamera: { pusat: [-9.4, 7.4, 6.4], arah: [-0.85, 0.55, 0.9], jarak: 50, hp: 1.35 },
    efek: [
      { tipe: 'warna', pada: ['tibial_nerve', 'sural_nerve', 'saphenous_nerve', 'saraf_plantaris', 'saraf_peroneus_profundus', 'saraf_peroneus_superfisialis'], titik: [-9.6, 1, 14], radius: 16, warna: MERAH, kuat: 0.95 },
      { tipe: 'warna', pada: ['saraf_plantaris', 'saraf_peroneus_profundus', 'saraf_peroneus_superfisialis'], titik: [-10, 1, 16.4], radius: 7, warna: KUSAM, kuat: 0.95 },
    ],
    label: [['tibial_nerve', 'N. tibialis', [-6.4, 11, 0]], ['sural_nerve', 'N. suralis', [-11, 6, 0]], ['saraf_peroneus_superfisialis', 'N. peroneus superfisialis', [-10.6, 13, 2]], ['saraf_plantaris', 'N. plantaris', [-9.4, 2, 6]], ['saraf_peroneus_superfisialis', 'Ujung saraf rusak lebih dulu', [-10.4, 1.8, 16], true]],
  },
  {
    id: 'tendinopati-peroneal', regio: 'kaki', nama: 'Tendinopati peroneal', judul: 'Tendinopati Peroneal', sub: 'Peroneus longus dan brevis', sakit: 'Tendinopati',
    desc: 'Tendon peroneus teriritasi saat melewati belakang mata kaki luar, sering setelah sprain ankle berulang.',
    clin: [['Nyeri', 'Belakang dan bawah mata kaki luar; bertambah saat berlari di permukaan miring.'], ['Tanda', 'Bengkak di belakang maleolus lateral; tendon dapat terasa melompat bila subluksasi.'], ['Tes', 'Eversi dengan tahanan, peroneal compression test.']],
    lapis: ['tulang', 'otot'], sembunyi: [...OTOT_TELAPAK, 'soleus_muscle', 'lateral_head_of_gastrocnemius', 'medial_head_of_gastrocnemius'], kamera: { pusat: [-9.6, 6.6, 2], arah: [-1, 0.12, -0.12], jarak: 38 },
    efek: [
      { tipe: 'bengkak', pada: ['fibularis_longus_muscle', 'fibularis_brevis_muscle'], titik: [-9.8, 5.8, -0.4], radius: 2.2, tebal: 0.2, warna: MERAH, radiusWarna: 4, kuat: 1 },
    ],
    label: [['fibula', 'Maleolus lateral', [-10.6, 7.6, 1]], ['fibularis_longus_muscle', 'M. peroneus longus', [-11.4, 15, -0.4]], ['fibularis_brevis_muscle', 'M. peroneus brevis', [-11.2, 2.8, 3.8]], ['calcaneal_tendon', 'Tendon Achilles', [-7.6, 9, -2.6]], ['fibularis_longus_muscle', 'Tendon menebal', [-10, 5.4, -0.6], true]],
  },
  {
    id: 'kuboid', regio: 'kaki', nama: 'Sindrom kuboid', judul: 'Sindrom Kuboid', sub: 'Sendi kalkaneokuboid', sakit: 'Bergeser',
    desc: 'Tulang kuboid sedikit bergeser ke bawah sehingga sendi di sisi luar kaki terkunci dan nyeri, sering setelah sprain ankle.',
    clin: [['Nyeri', 'Sisi luar tengah kaki; bertambah saat menolak atau berjalan tanpa alas kaki.'], ['Bedakan', 'Fraktur metatarsal V, tendinopati peroneal.'], ['Tes', 'Midtarsal adduction test, tekanan dorsal-plantar pada kuboid.']],
    lapis: ['tulang'], kamera: { pusat: [-10, 4, 4.6], arah: [-1, 0.16, 0.12], jarak: 27 },
    efek: [
      { tipe: 'geser', pada: ['cuboid_bone'], arah: [0.15, -0.55, 0], warna: MERAH, titik: [-10, 4.4, 4.4], radius: 3, kuat: 0.8 },
      { tipe: 'putar', pada: ['cuboid_bone'], titik: [-9.8, 4.4, 4.4], arah: [0, 0, 1], sudut: 9 },
      { tipe: 'warna', pada: ['calcaneus'], titik: [-9.8, 4.6, 3.4], radius: 1.2, warna: JINGGA, kuat: 0.8 },
    ],
    label: [['calcaneus', 'Kalkaneus', [-9.8, 4, 0]], ['fifth_metatarsal_bone', 'Metatarsal V', [-12.2, 2.6, 7.6]], ['fibula', 'Maleolus lateral', [-10.6, 7.4, 1]], ['cuboid_bone', 'Kuboid bergeser ke bawah', [-10.8, 4, 4.8], true]],
  },
];
