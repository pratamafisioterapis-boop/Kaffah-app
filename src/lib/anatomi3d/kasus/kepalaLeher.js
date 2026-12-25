// Otak, wajah, rahang, dan leher. Cara menulis kasus: lihat awal ../kasus.js.
import { MERAH, JINGGA, KUSAM } from './warna';


const LEHER = ['ascending_part_of_trapezius_muscle', 'ascending_part_of_trapezius_muscle_kiri', 'splenius_capitis_muscle', 'splenius_capitis_muscle_kiri', 'sternocleidomastoid_muscle', 'sternocleidomastoid_muscle_kiri'];
const RUAS_LEHER = ['vertebra_c3', 'vertebra_c4', 'vertebra_c5', 'vertebra_c6', 'vertebra_c7'];
const TANPA_LEHER = [...LEHER, ...RUAS_LEHER, 'occipitalis_muscle', 'occipitalis_muscle_kiri', 'superior_head_of_lateral_pterygoid_muscle', 'inferior_head_of_lateral_pterygoid_muscle'];
const TENGKORAK = ['frontal_bone', 'occipital_bone', 'sphenoid_bone', 'mandible', 'atlas_c1', 'axis_c2', ...['maxilla', 'parietal_bone', 'temporal_bone', 'zygomatic_bone', 'nasal_bone'].flatMap((n) => [n, `${n}_kiri`])];
const MULUT = [-0.4, -2.6]; // sudut mulut bergerak penuh, garis tengah tetap
const UJUNG_PIPI = [-5.2, -2.9]; // pangkal otot di tulang pipi tetap, ujungnya ikut sudut mulut
// gerak wajah kanan: alis, kelopak bawah, sudut mulut
const wajah = (alis, kelopak, mulut) => [
  { tipe: 'geser', pada: ['frontalis_muscle'], arah: [0, alis, 0], dariY: [167, 161.5] },
  { tipe: 'dorong', pada: ['orbital_part_of_orbicularis_oculi', 'palpebral_part_of_orbicularis_oculi'], titik: [-3, 158.2, 12.8], arah: [0, kelopak, 0], radius: 1.6 },
  { tipe: 'geser', pada: ['orbicularis_oris_muscle', 'mentalis_muscle', 'depressor_labii_inferioris', 'depressor_anguli_oris'], arah: mulut, dariX: MULUT },
  { tipe: 'geser', pada: ['zygomaticus_major_muscle', 'zygomaticus_minor_muscle', 'risorius_muscle', 'bucinator'], arah: mulut, dariX: UJUNG_PIPI },
  { tipe: 'geser', pada: ['levator_labii_superioris'], arah: mulut, dariY: [157.6, 155] },
];
const OTOT_WAJAH_KANAN = ['frontalis_muscle', 'orbital_part_of_orbicularis_oculi', 'palpebral_part_of_orbicularis_oculi', 'orbicularis_oris_muscle', 'zygomaticus_major_muscle', 'zygomaticus_minor_muscle', 'levator_labii_superioris', 'risorius_muscle', 'bucinator', 'depressor_anguli_oris', 'depressor_labii_inferioris', 'mentalis_muscle', 'nasalis_muscle'];
const KAMERA_WAJAH = { pusat: [-0.6, 157.4, 7], arah: [-0.55, 0.04, 1], jarak: 50, hp: 1.35 };
const LABEL_WAJAH = [['frontalis_muscle', 'M. frontalis', [-3, 164, 13]], ['orbital_part_of_orbicularis_oculi', 'M. orbikularis okuli', [-4.8, 158, 12]], ['zygomaticus_major_muscle', 'M. zigomatikus mayor', [-4.4, 156, 11.6]], ['orbicularis_oris_muscle_kiri', 'M. orbikularis oris', [1.6, 153, 14]]];

export const KEPALA_LEHER = [
  {
    id: 'stroke', regio: 'otak', nama: 'Stroke (hemiparesis)', judul: 'Stroke Iskemik', sub: 'Arteri serebri media kanan · hemiparesis kiri', sakit: 'Stroke',
    desc: 'Sumbatan di arteri serebri media kanan menghentikan aliran darah ke korteks motorik dan sensorik, sehingga lengan, wajah, dan tungkai kiri melemah.',
    clin: [['Motorik', 'Kelemahan sisi berlawanan; lengan dan wajah biasanya lebih berat daripada tungkai.'], ['Lain', 'Baal, abai sisi kiri (hemisfer kanan), atau afasia (hemisfer dominan).'], ['Waspada', 'Wajah mencong, lengan jatuh, bicara pelo mendadak: segera ke IGD.'], ['Tes', 'Kekuatan otot, Modified Ashworth, Berg Balance, 10-meter walk.']],
    lapis: ['otak', 'pembuluh'], redup: ['lobus_temporal'], kamera: { pusat: [-2, 162.6, 3.4], arah: [-1, 0.22, 0.42], jarak: 40 },
    efek: [
      { tipe: 'warna', pada: ['lobus_frontal', 'korteks_motorik', 'korteks_sensorik', 'lobus_parietal', 'lobus_temporal'], titik: [-7, 164.6, 3.4], radius: 6.4, warna: MERAH, kuat: 0.85 },
      { tipe: 'warna', pada: ['lobus_frontal', 'korteks_motorik', 'korteks_sensorik', 'lobus_parietal', 'lobus_temporal'], titik: [-7, 164.6, 3.4], radius: 3.6, warna: '#4a2320', kuat: 0.85 },
      { tipe: 'warna', pada: ['arteri_serebri_media'], titik: [-6, 164, 4], radius: 14, warna: KUSAM, kuat: 0.8 },
      { tipe: 'tanam', id: 'trombus', bentuk: 'bola', titik: [-3.1, 161, 7.6], ukuran: [0.75, 0.42, 0.42] },
    ],
    label: [['korteks_motorik', 'Korteks motorik', [-4, 168.2, 3.4]], ['korteks_sensorik', 'Korteks sensorik', [-4.4, 167.6, 0.6]], ['lobus_frontal', 'Lobus frontal', [-4.4, 164.6, 11]], ['serebelum', 'Serebelum', [-4, 156.8, -1.6]], ['korteks_motorik', 'Daerah infark', [-6, 165, 4.6], true], ['trombus', 'Sumbatan (trombus)', [-3.1, 161, 7.9], true]],
  },
  {
    id: 'bells-palsy', regio: 'kepala', nama: "Bell's palsy", judul: "Bell's Palsy", sub: 'Kelumpuhan N. fasialis perifer · sisi kanan', sakit: 'Lumpuh',
    grade: {
      sistem: 'House-Brackmann', awal: 3, daftar: [
        { kode: 'I', arti: 'Normal: fungsi wajah normal di semua area.', n: { k: 0 } },
        { kode: 'II', arti: 'Ringan: lemah hanya tampak bila diamati; mata menutup dengan usaha minimal.', n: { k: 0.2 } },
        { kode: 'III', arti: 'Sedang: asimetri jelas tetapi tidak merusak bentuk; mata menutup dengan usaha.', n: { k: 0.42 } },
        { kode: 'IV', arti: 'Sedang-berat: asimetri jelas saat bergerak; mata tidak menutup penuh.', n: { k: 0.65 } },
        { kode: 'V', arti: 'Berat: gerak nyaris tidak ada; asimetri saat diam.', n: { k: 0.85 } },
        { kode: 'VI', arti: 'Total: tidak ada gerakan.', n: { k: 1 } },
      ],
    },
    desc: 'N. fasialis bengkak di kanal tulang temporal, sehingga otot wajah satu sisi melemah: alis turun, mata sulit menutup, dan sudut mulut jatuh.',
    clin: [['Keluhan', 'Wajah satu sisi melemah dalam 1-3 hari; dapat disertai nyeri belakang telinga.'], ['Bedakan', 'Dahi ikut lemah pada lesi perifer; dahi masih bergerak mengarah ke stroke.'], ['Waspada', 'Mata yang tidak menutup perlu dilindungi agar kornea tidak kering.'], ['Tes', 'Angkat alis, tutup mata, tersenyum, menggembungkan pipi.']],
    lapis: ['tulang', 'otot', 'saraf'], sembunyi: [...TANPA_LEHER, 'temporalis_muscle', 'superficial_part_of_masseter', 'deep_part_of_masseter'], kamera: KAMERA_WAJAH,
    efek: (n) => [
      ...wajah(-0.9 * n.k, -0.45 * n.k, [0.25 * n.k, -1 * n.k, 0]),
      { tipe: 'warna', pada: OTOT_WAJAH_KANAN, titik: [-3.5, 158, 12], radius: 14, warna: '#b9a99a', kuat: 0.9 * n.k },
      { tipe: 'bengkak', pada: ['facial_nerve_vii'], titik: [-5, 156.6, 4.8], radius: 1.8, tebal: 0.12 * Math.sqrt(n.k), warna: MERAH, radiusWarna: 3, kuat: Math.sqrt(n.k) },
    ],
    label: (n) => [...LABEL_WAJAH, ['facial_nerve_vii', 'N. fasialis', [-6, 156, 6.4]], ...(n.k ? [['orbicularis_oris_muscle', 'Sudut mulut turun', [-3, 152.8, 13], true]] : [])],
  },
  {
    id: 'spasme-hemifasial', regio: 'kepala', nama: 'Spasme hemifasial', judul: 'Spasme Hemifasial', sub: 'Kedutan otot wajah satu sisi', sakit: 'Spasme',
    desc: 'N. fasialis teriritasi, umumnya karena tertekan pembuluh darah dekat batang otak. Otot wajah satu sisi berkedut di luar kendali, biasanya mulai dari kelopak mata.',
    clin: [['Keluhan', 'Kedutan kelopak mata yang meluas ke pipi dan mulut; bertambah saat stres atau lelah.'], ['Bedakan', 'Blefarospasme mengenai kedua mata; tik dapat ditahan sesaat.'], ['Tes', 'Pemeriksaan saraf kranial; rujuk untuk MRI bila belum pernah diperiksa.']],
    lapis: ['tulang', 'otot', 'saraf'], sembunyi: [...TANPA_LEHER, 'temporalis_muscle', 'superficial_part_of_masseter', 'deep_part_of_masseter'], kamera: KAMERA_WAJAH,
    efek: [
      ...wajah(0.3, 0.45, [-0.35, 0.55, 0]),
      { tipe: 'warna', pada: ['orbital_part_of_orbicularis_oculi', 'palpebral_part_of_orbicularis_oculi', 'zygomaticus_major_muscle', 'zygomaticus_minor_muscle', 'risorius_muscle', 'levator_labii_superioris'], titik: [-3.8, 157, 12], radius: 7, warna: MERAH, kuat: 0.75 },
      { tipe: 'warna', pada: ['facial_nerve_vii'], titik: [-4, 157, 7], radius: 12, warna: MERAH, kuat: 0.7 },
    ],
    label: [...LABEL_WAJAH, ['facial_nerve_vii', 'N. fasialis teriritasi', [-6, 156, 6.4], true]],
  },
  {
    id: 'tmj', regio: 'kepala', nama: 'Gangguan sendi rahang (TMJ)', judul: 'Gangguan Sendi Rahang', sub: 'Sendi temporomandibular (TMJ)', sakit: 'Diskus bergeser',
    desc: 'Diskus sendi rahang bergeser ke depan kondilus sehingga rahang berbunyi klik atau tersangkut. Otot maseter dan pterigoid sering ikut tegang.',
    clin: [['Nyeri', 'Depan telinga, bertambah saat mengunyah atau menguap; dapat disertai sakit kepala.'], ['Tanda', 'Bunyi klik atau krepitasi, rahang menyimpang saat membuka.'], ['Tes', 'Buka mulut maksimal (terbatas bila di bawah 40 mm), palpasi maseter dan temporalis.']],
    lapis: ['tulang', 'diskus', 'otot'], hanya: ['temporal_bone', 'mandible', 'sphenoid_bone', 'maxilla', 'parietal_bone', 'frontal_bone', 'occipital_bone', 'articular_disc_of_temporomandibular_joint', 'articular_capsule_of_temporomandibular_joint', 'superior_head_of_lateral_pterygoid_muscle', 'inferior_head_of_lateral_pterygoid_muscle', 'superficial_part_of_masseter', 'deep_part_of_masseter', 'zygomatic_bone'],
    redup: ['zygomatic_bone', 'deep_part_of_masseter'], kamera: { pusat: [-4.8, 156.6, 7], arah: [-1, 0.04, 0.24], jarak: 21 },
    efek: [
      { tipe: 'geser', pada: ['articular_disc_of_temporomandibular_joint'], arah: [-0.1, -0.35, 0.95], warna: MERAH, titik: [-4.6, 157.6, 6.6], radius: 2.4, kuat: 0.85 },
      { tipe: 'warna', pada: ['mandible', 'temporal_bone'], titik: [-4.9, 157.4, 6], radius: 1.4, warna: MERAH, kuat: 0.6 },
      { tipe: 'bengkak', pada: ['superficial_part_of_masseter', 'deep_part_of_masseter'], titik: [-5.6, 154.6, 8.4], radius: 2.4, tebal: 0.22, warna: MERAH, radiusWarna: 2.6, kuat: 0.6 },
    ],
    label: [['temporal_bone', 'Tulang temporal', [-6.6, 159.6, 5]], ['mandible', 'Kondilus rahang', [-4.9, 156.6, 6]], ['superficial_part_of_masseter', 'M. maseter', [-5.6, 153.4, 8.2]], ['articular_disc_of_temporomandibular_joint', 'Diskus sendi', [-4.8, 157.6, 6]], ['articular_disc_of_temporomandibular_joint', 'Bergeser ke depan', [-4.6, 157.4, 6.8], true]],
  },
  {
    id: 'tension-headache', regio: 'kepala', nama: 'Nyeri kepala tegang (TTH)', judul: 'Nyeri Kepala Tegang', sub: 'Tension-type headache', sakit: 'Tegang',
    desc: 'Otot kepala dan leher atas tegang dan nyeri tekan, sehingga kepala terasa seperti diikat.',
    clin: [['Nyeri', 'Dua sisi, terasa menekan, ringan sampai sedang; tidak bertambah saat aktivitas biasa.'], ['Tanda', 'Nyeri tekan temporalis, suboksipital, dan trapezius atas; tanpa mual berat.'], ['Waspada', 'Nyeri kepala mendadak sangat hebat, demam, atau defisit saraf: segera rujuk.'], ['Tes', 'Palpasi otot perikranial, craniocervical flexion test.']],
    lapis: ['tulang', 'otot'], sembunyi: ['superior_head_of_lateral_pterygoid_muscle', 'inferior_head_of_lateral_pterygoid_muscle'], tampil: ['atlas_c1', 'axis_c2'], kamera: { pusat: [-1, 157.2, 3], arah: [-1, 0.12, -0.42], jarak: 54 },
    efek: [
      { tipe: 'bengkak', pada: ['temporalis_muscle', 'temporalis_muscle_kiri'], titik: [-7, 160.6, 6], radius: 4, tebal: 0.18, warna: MERAH, radiusWarna: 5.6, kuat: 0.85 },
      { tipe: 'warna', pada: ['frontalis_muscle', 'frontalis_muscle_kiri'], titik: [-3, 164, 13], radius: 5, warna: JINGGA, kuat: 0.7 },
      { tipe: 'warna', pada: ['occipitalis_muscle', 'occipitalis_muscle_kiri'], titik: [-3.6, 160, -4], radius: 5, warna: MERAH, kuat: 0.8 },
      { tipe: 'warna', pada: ['ascending_part_of_trapezius_muscle', 'splenius_capitis_muscle', 'ascending_part_of_trapezius_muscle_kiri', 'splenius_capitis_muscle_kiri'], titik: [-3, 153, -0.6], radius: 6, warna: MERAH, kuat: 0.85 },
    ],
    label: [['temporalis_muscle', 'M. temporalis', [-7.4, 162, 6]], ['occipitalis_muscle', 'M. oksipitalis', [-4.6, 160, -3.4]], ['splenius_capitis_muscle', 'M. splenius kapitis', [-4.6, 153, 1.6]], ['ascending_part_of_trapezius_muscle', 'M. trapezius atas', [-3, 149, -0.6]], ['sternocleidomastoid_muscle', 'Otot SCM', [-4.4, 149, 5.6]]],
  },
  {
    id: 'tortikolis', regio: 'kepala', tombol: 'servikal', nama: 'Tortikolis (leher terkunci)', judul: 'Tortikolis', sub: 'Spasme M. sternokleidomastoideus kanan', sakit: 'Spasme',
    desc: 'Otot sternokleidomastoideus kanan memendek dan tegang, sehingga kepala miring ke kanan dan wajah berputar ke kiri.',
    clin: [['Keluhan', 'Leher kaku mendadak, sering saat bangun tidur; nyeri saat menoleh.'], ['Tanda', 'Kepala miring ke sisi otot yang tegang, dagu mengarah ke sisi sebaliknya.'], ['Waspada', 'Demam, trauma, atau gejala saraf: periksa lebih lanjut. Pada bayi, cari benjolan otot.'], ['Tes', 'ROM servikal, palpasi SCM, skrining saraf.']],
    lapis: ['tulang', 'otot'], hanya: [...TENGKORAK, ...RUAS_LEHER, 'sternocleidomastoid_muscle', 'sternocleidomastoid_muscle_kiri'], tampil: ['atlas_c1', 'axis_c2'], kamera: { pusat: [0, 153.5, 5], arah: [-0.28, 0.02, 1], jarak: 62 },
    efek: [
      { tipe: 'putar', pada: '*', titik: [0, 149, 2.5], arah: [0, 0, 1], sudut: 15, dariY: [142, 154] },
      { tipe: 'putar', pada: '*', titik: [0, 149, 2.5], arah: [0, 1, 0], sudut: 20, dariY: [142, 154] },
      { tipe: 'bengkak', pada: ['sternocleidomastoid_muscle'], titik: [-3.8, 148, 6], radius: 4.5, tebal: 0.3, warna: MERAH, radiusWarna: 7, kuat: 0.85 },
    ],
    label: [['sternocleidomastoid_muscle', 'Otot SCM kanan', [-3.6, 146, 7]], ['sternocleidomastoid_muscle', 'Spasme', [-4.6, 150, 5], true], ['mandible', 'Dagu', [0, 150, 13]], ['temporal_bone', 'Prosesus mastoideus', [-5.4, 155.4, 3]]],
  },
  {
    id: 'nyeri-leher', regio: 'belikat', nama: 'Nyeri leher otot (cervicalgia)', sakit: 'Tegang', judul: 'Nyeri Leher Otot', sub: 'Trapezius atas dan levator skapula',
    desc: 'Otot belakang leher tegang atau tertarik, umumnya karena posisi menetap lama, gerakan mendadak, atau tidur dengan posisi salah.',
    clin: [['Nyeri', 'Belakang leher hingga puncak bahu; bertambah saat menoleh atau menunduk lama.'], ['Tanda', 'ROM leher terbatas, nyeri tekan; tanpa kelemahan atau baal lengan.'], ['Tes', 'ROM servikal, Spurling (negatif), craniocervical flexion test.']],
    lapis: ['tulang', 'otot'], sembunyi: ['serratus_anterior_muscle', 'latissimus_dorsi_muscle', 'latissimus_dorsi_muscle_kiri', 'humerus', 'humerus_kiri'], kamera: { pusat: [-1.5, 146, -1], arah: [-0.3, 0.22, -1], jarak: 62, hp: 1.15 },
    efek: [
      { tipe: 'bengkak', pada: ['ascending_part_of_trapezius_muscle'], titik: [-4.6, 145.4, -1.2], radius: 3, tebal: 0.35, warna: MERAH, radiusWarna: 5, kuat: 0.95 },
      { tipe: 'bengkak', pada: ['levator_scapulae', 'splenius_capitis_muscle'], titik: [-4.2, 147, 1.4], radius: 3, tebal: 0.15, warna: MERAH, radiusWarna: 5, kuat: 0.8 },
    ],
    label: [['ascending_part_of_trapezius_muscle', 'M. trapezius atas', [-2, 150, -0.6]], ['splenius_capitis_muscle_kiri', 'M. splenius kapitis', [4.8, 153, 1.4]], ['levator_scapulae', 'M. levator skapula', [-4.6, 148, 2]], ['scapula', 'Skapula', [-9, 134, -5]], ['ascending_part_of_trapezius_muscle', 'Otot tegang', [-4.6, 145.4, -1.2], true]],
  },
  {
    id: 'spondilosis-servikal', regio: 'servikal', nama: 'Spondilosis servikal', judul: 'Spondilosis Servikal', sub: 'Perubahan degeneratif · C5–C6', sakit: 'Spondilosis', mini: ['C5', 'C6'],
    grade: {
      sistem: 'Kellgren-Lawrence', awal: 1, daftar: [
        { kode: '1', arti: 'Osteofit depan minimal, tinggi diskus normal.', n: { o: 0.14, t: 0, s: 0.4 } },
        { kode: '2', arti: 'Osteofit depan jelas, diskus sedikit menyempit.', n: { o: 0.3, t: 0.12, s: 0.6 } },
        { kode: '3', arti: 'Diskus menyempit sedang, sklerosis ujung vertebra, osteofit.', n: { o: 0.45, t: 0.28, s: 0.8 } },
        { kode: '4', arti: 'Diskus sangat menyempit, sklerosis berat, osteofit besar banyak.', n: { o: 0.65, t: 0.45, s: 1 } },
      ],
    },
    desc: 'Diskus C5–C6 menipis dan osteofit tumbuh di tepi vertebra serta sendi faset, sehingga leher kaku dan foramen saraf dapat menyempit.',
    clin: [['Nyeri', 'Leher kaku dan pegal; dapat menjalar ke bahu, atau ke lengan bila saraf terjepit.'], ['Tanda', 'Rotasi dan ekstensi terbatas. Perubahan di foto sering ada tanpa keluhan.'], ['Waspada', 'Jalan goyah, tangan kikuk, atau refleks meningkat: curigai mielopati.'], ['Tes', 'ROM, Spurling, distraksi, refleks dan kekuatan lengan.']],
    lapis: ['tulang', 'diskus', 'saraf'], kamera: { pusat: [0, 147, 3], arah: [-1, 0.1, 0.55], jarak: 27 },
    efek: (n) => [
      { tipe: 'geser', pada: ['vertebra_c3', 'vertebra_c4', 'vertebra_c5', 'intervertebral_disc_c3_c4', 'intervertebral_disc_c4_c5', 'nucleus_pulposus_c3_c4', 'nucleus_pulposus_c4_c5'], arah: [0, -n.t, -n.t * 0.15] },
      { tipe: 'geser', pada: ['intervertebral_disc_c5_c6', 'nucleus_pulposus_c5_c6'], arah: [0, -n.t, 0], dariY: [146.6, 147.6] },
      { tipe: 'osteofit', pada: ['vertebra_c5'], titik: [-0.4, 147.4, 5], radius: 1.7, tebal: n.o * 1.5, warna: MERAH, radiusWarna: 1.5, kuat: n.s },
      { tipe: 'osteofit', pada: ['vertebra_c6'], titik: [-0.4, 146.8, 5], radius: 1.7, tebal: n.o * 1.5, warna: MERAH, radiusWarna: 1.5, kuat: n.s },
      { tipe: 'osteofit', pada: ['vertebra_c5', 'vertebra_c6'], titik: [-2.4, 147.2, 1.6], radius: 1.2, tebal: n.o * 0.8, warna: JINGGA, radiusWarna: 1.3, kuat: n.s },
      { tipe: 'warna', pada: ['intervertebral_disc_c5_c6'], titik: [0, 147, 4.4], radius: 4, warna: KUSAM, kuat: n.s * 0.8 },
    ],
    label: [['vertebra_c5', 'Vertebra C5', [-1.4, 148.2, 4.8]], ['vertebra_c6', 'Vertebra C6', [-1.4, 145.8, 4.8]], ['intervertebral_disc_c5_c6', 'Diskus C5–C6', [-1.4, 147, 4.6]], ['vertebra_c5', 'Osteofit', [-0.2, 147.3, 5.1], true], ['vertebra_c6', 'Sendi faset', [-2.6, 147, 1.6]]],
  },
  {
    id: 'thoracic-outlet', regio: 'leherdepan', nama: 'Thoracic outlet syndrome', judul: 'Thoracic Outlet Syndrome', sub: 'Celah skalenus dan kostoklavikular', sakit: 'Terjepit',
    desc: 'Pleksus brakialis dan pembuluh subklavia terjepit di antara otot skalenus, iga pertama, dan klavikula.',
    clin: [['Keluhan', 'Kesemutan dan berat di lengan, sering sisi jari manis dan kelingking; bertambah saat lengan di atas kepala.'], ['Waspada', 'Lengan pucat dan dingin, atau bengkak kebiruan: curigai tipe vaskular, segera rujuk.'], ['Tes', 'Roos (EAST), Adson, Wright, kompresi supraklavikular.']],
    lapis: ['tulang', 'otot', 'saraf', 'pembuluh'], redup: ['clavicle'], sembunyi: ['scapula', 'scalenus_posterior_muscle'], kamera: { pusat: [-5.8, 143, 5], arah: [-0.42, 0.3, 1], jarak: 32 },
    efek: [
      { tipe: 'bengkak', pada: ['scalenus_anterior_muscle', 'scalenus_medius_muscle'], titik: [-4.4, 144, 5.2], radius: 2.6, tebal: 0.24, warna: MERAH, radiusWarna: 3.4, kuat: 0.7 },
      { tipe: 'warna', pada: ['pleksus_brakialis', 'roots_of_brachial_plexus'], titik: [-6, 143.8, 3.8], radius: 3, warna: MERAH, kuat: 1 },
      { tipe: 'warna', pada: ['arteri_subklavia'], titik: [-5, 142, 5.2], radius: 1.8, warna: '#5a0f12', kuat: 0.9 },
    ],
    label: [['scalenus_anterior_muscle', 'M. skalenus anterior', [-3.4, 145.4, 5.8]], ['scalenus_medius_muscle', 'M. skalenus medius', [-3.4, 148, 4.6]], ['pleksus_brakialis', 'Pleksus brakialis', [-9.6, 141.4, 3.6]], ['arteri_subklavia', 'A. subklavia', [-10.4, 140.4, 5]], ['vena_subklavia', 'V. subklavia', [-7.4, 141.2, 6.2]], ['clavicle', 'Klavikula', [-7, 141, 9]], ['first_rib', 'Iga I', [-6, 140.2, 8]], ['pleksus_brakialis', 'Saraf terjepit', [-6, 143.8, 3.9], true]],
  },
];
