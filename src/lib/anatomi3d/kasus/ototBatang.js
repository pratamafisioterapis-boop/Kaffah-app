// Otot dan sendi punggung, pinggang, serta tulang ekor. Cara menulis kasus: lihat awal ../kasus.js.
import { MERAH, JINGGA } from './warna';
import { kasusStrain } from './bantu';

const TRAPEZIUS = ['ascending_part_of_trapezius_muscle', 'transverse_part_of_trapezius_muscle', 'descending_part_of_trapezius_muscle'];
const LATISIMUS = ['latissimus_dorsi_muscle', 'latissimus_dorsi_muscle_kiri'];
const LENGAN_ATAS = ['humerus', 'humerus_kiri'];
// titik picu: simpul kecil yang menebal di dalam otot
const PICU = [['ascending_part_of_trapezius_muscle', [-7.4, 143.2, 0.4]], ['levator_scapulae', [-6, 142.6, -1.4]], ['rhomboid_major_muscle', [-4.4, 133.6, -5.3]], ['infraspinatus_muscle', [-11.4, 133, -4.6]]];

export const OTOT_BATANG = [
  {
    id: 'myofascial', regio: 'belikat', nama: 'Myofascial pain (titik picu)', judul: 'Myofascial Pain Syndrome', sub: 'Titik picu (trigger point) leher dan punggung atas', sakit: 'Titik picu',
    desc: 'Simpul kecil yang tegang di dalam serat otot terasa nyeri saat ditekan dan dapat menjalarkan nyeri ke tempat lain.',
    clin: [['Nyeri', 'Pegal dalam dan menetap; penekanan simpul memunculkan nyeri jalar yang dikenali pasien.'], ['Tanda', 'Pita otot tegang teraba (taut band), dapat disertai kedutan setempat.'], ['Tes', 'Palpasi datar atau cubit, bandingkan kanan dan kiri; nilai ROM.']],
    lapis: ['tulang', 'otot'], sembunyi: ['serratus_anterior_muscle', ...LENGAN_ATAS, ...LATISIMUS, 'transverse_part_of_trapezius_muscle', 'descending_part_of_trapezius_muscle'], kamera: { pusat: [-3, 139.5, -3], arah: [-0.22, 0.16, -1], jarak: 66, hp: 1.1 },
    efek: PICU.flatMap(([pada, titik]) => [
      { tipe: 'bengkak', pada: [pada], titik, radius: 0.9, tebal: 0.45, warna: MERAH, radiusWarna: 1.5, kuat: 1 },
      { tipe: 'warna', pada: [pada], titik, radius: 4.5, warna: JINGGA, kuat: 0.5 },
    ]),
    label: [['ascending_part_of_trapezius_muscle', 'M. trapezius atas', [-3, 148.4, -0.6]], ['levator_scapulae', 'M. levator skapula', [-5.4, 144, 0.4]], ['rhomboid_major_muscle', 'M. rhomboid', [-3, 136, -4.8]], ['infraspinatus_muscle', 'M. infraspinatus', [-9.6, 131, -5.8]], ['infraspinatus_muscle', 'Titik picu', [-11.4, 133, -4.8], true], ['ascending_part_of_trapezius_muscle', 'Titik picu', [-7.4, 143.4, 0.4], true]],
  },
  kasusStrain({
    id: 'strain-rhomboid', regio: 'belikat', tombol: 'punggung', nama: 'Strain rhomboid', judul: 'Strain Rhomboid', sub: 'Rhomboid mayor, di antara skapula dan tulang belakang',
    desc: 'Serat rhomboid tertarik atau robek, biasanya setelah menarik, mendayung, atau mengangkat dengan bahu membulat.',
    clin: [['Nyeri', 'Di antara tulang belikat dan tulang belakang; bertambah saat menarik bahu ke belakang.'], ['Waspada', 'Nyeri belikat tanpa pemicu gerak: pertimbangkan leher, paru, jantung, atau empedu.'], ['Tes', 'Retraksi skapula dengan tahanan, palpasi tepi medial skapula.']],
    lapis: ['tulang', 'otot'], sembunyi: ['serratus_anterior_muscle', ...TRAPEZIUS, ...LENGAN_ATAS, ...LATISIMUS], kamera: { pusat: [-3.5, 136, -4], arah: [-0.2, 0.08, -1], jarak: 50, hp: 1.15 },
    pada: ['rhomboid_major_muscle'], titik: [-4, 134.4, -5.2], arah: [0.62, 0.78, 0],
    label: [['rhomboid_major_muscle_kiri', 'M. rhomboid mayor', [4, 135, -5]], ['rhomboid_minor_muscle', 'M. rhomboid minor', [-3.4, 141, -3.6]], ['scapula', 'Skapula', [-9, 130, -5.6]], ['infraspinatus_muscle', 'M. infraspinatus', [-11, 134, -4.6]]],
  }),
  kasusStrain({
    id: 'strain-latissimus', regio: 'belikat', tombol: 'punggung', nama: 'Strain latissimus dorsi', judul: 'Strain Latissimus Dorsi', sub: 'Sisi belakang ketiak',
    desc: 'Serat latissimus dorsi tertarik saat gerakan menarik kuat, melempar, memanjat, atau pull-up.',
    clin: [['Nyeri', 'Belakang ketiak hingga sisi punggung; bertambah saat menarik atau mengangkat lengan penuh.'], ['Tanda', 'Memar atau lekukan otot pada robekan berat.'], ['Tes', 'Ekstensi dan adduksi bahu dengan tahanan, regangan lengan di atas kepala.']],
    lapis: ['tulang', 'otot'], sembunyi: ['serratus_anterior_muscle'], jangkau: 34, kamera: { pusat: [-5, 130, -2], arah: [-0.55, 0.06, -1], jarak: 82, hp: 1.1 },
    pada: ['latissimus_dorsi_muscle'], titik: [-14.6, 125.6, -3.6], arah: [0.45, 0.9, 0],
    label: [['latissimus_dorsi_muscle', 'M. latisimus dorsi', [-9, 121, -6]], ['teres_major_muscle', 'M. teres mayor', [-14, 131, -2]], ['descending_part_of_trapezius_muscle', 'M. trapezius bawah', [-3, 128, -6.4]]],
  }),
  {
    id: 'skapula-winging', regio: 'belikat', tombol: 'punggung', nama: 'Skapula menonjol (winging)', judul: 'Skapula Menonjol', sub: 'Kelemahan atau strain serratus anterior', sakit: 'Winging',
    desc: 'Serratus anterior lemah atau cedera sehingga tidak menahan skapula pada dinding dada. Tepi dalam skapula terangkat ke belakang seperti sayap.',
    clin: [['Penyebab', 'Kelemahan atau strain otot, atau gangguan N. torakalis longus.'], ['Keluhan', 'Bahu cepat lelah dan sulit mengangkat lengan ke depan melewati bahu.'], ['Tes', 'Wall push-up, scapular assistance test, kekuatan serratus anterior.']],
    lapis: ['tulang', 'otot'], hanya: ['vertebra_c3', 'vertebra_c4', 'vertebra_c5', 'vertebra_c6', 'vertebra_c7', ...Array.from({ length: 10 }, (_, i) => `vertebra_t${i + 1}`), ...['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'].flatMap((n) => [`${n}_rib`, `${n}_rib_kiri`]), 'scapula', 'scapula_kiri', 'clavicle', 'clavicle_kiri', 'humerus', 'humerus_kiri', 'serratus_anterior_muscle'],
    kamera: { pusat: [-4, 132, -1], arah: [-0.75, 0.16, -1], jarak: 70, hp: 1.15 },
    efek: [
      { tipe: 'putar', pada: ['scapula'], titik: [-15.6, 136, 1.6], arah: [-0.12, 1, 0], sudut: 27 },
      { tipe: 'geser', pada: ['serratus_anterior_muscle'], arah: [-0.6, 0, -3.2], dariX: [-9.6, -6.6] },
      { tipe: 'warna', pada: ['serratus_anterior_muscle'], titik: [-13, 126, 0], radius: 13, warna: JINGGA, kuat: 0.7 },
    ],
    label: [['scapula', 'Skapula kanan', [-11, 134, -4]], ['scapula', 'Tepi terangkat', [-6.6, 131, -5.2], true], ['serratus_anterior_muscle', 'M. seratus anterior', [-14.2, 123, 1]], ['scapula_kiri', 'Skapula kiri', [9, 131, -5]], ['vertebra_t4', 'Vertebra torakal', [0, 136, -5]]],
  },
  {
    id: 'lbp-otot', regio: 'pinggang', nama: 'Nyeri pinggang otot (LBP)', sakit: 'Tegang', judul: 'Nyeri Pinggang Otot', sub: 'Strain lumbosakral',
    desc: 'Otot punggung bawah tertarik atau tegang, umumnya setelah mengangkat, membungkuk memutar, atau duduk lama. Nyeri tidak berasal dari saraf terjepit.',
    clin: [['Nyeri', 'Pinggang satu atau dua sisi, dapat sampai bokong; tidak melewati lutut.'], ['Tanda', 'Spasme otot, kaku saat bangun dari duduk; kekuatan dan refleks normal.'], ['Waspada', 'Gangguan BAK atau BAB, baal selangkangan, demam, atau berat badan turun: segera rujuk.'], ['Tes', 'ROM lumbal, palpasi, straight leg raise (negatif).']],
    lapis: ['tulang', 'otot'], sembunyi: ['gluteus_maximus_muscle', 'gluteus_medius_muscle', 'gluteus_maximus_muscle_kiri', 'gluteus_medius_muscle_kiri', 'internal_abdominal_oblique_muscle', 'internal_abdominal_oblique_muscle_kiri'], kamera: { pusat: [-0.5, 103.5, -1.5], arah: [-0.28, 0.12, -1], jarak: 62, hp: 1.1 },
    efek: [
      { tipe: 'bengkak', pada: ['iliocostalis_lumborum_muscle', 'longissimus_thoracis_muscle'], titik: [-3.3, 101.6, -1.7], radius: 4, tebal: 0.4, warna: MERAH, radiusWarna: 6.5, kuat: 0.95 },
      { tipe: 'warna', pada: ['quadratus_lumborum_muscle', 'multifidus_lumborum_muscle'], titik: [-4, 101.5, 0], radius: 5, warna: JINGGA, kuat: 0.7 },
    ],
    label: [['longissimus_thoracis_muscle_kiri', 'M. longisimus torasis', [3, 109, -2.4]], ['iliocostalis_lumborum_muscle', 'M. iliokostalis lumborum', [-7, 109, -2.4]], ['quadratus_lumborum_muscle', 'M. kuadratus lumborum', [-6.6, 104, 0]], ['hip_bone', 'Krista iliaka', [-8, 99.4, -1]], ['sacrum', 'Sakrum', [0, 92, -3.4]], ['iliocostalis_lumborum_muscle', 'Otot tegang', [-3.6, 101.8, -1.8], true]],
  },
  {
    id: 'facet-lumbal', regio: 'lumbal', nama: 'Sendi facet / spondilosis lumbal', judul: 'Sindrom Sendi Facet', sub: 'Spondilosis lumbal · L4–L5', sakit: 'Artrosis', mini: ['L4', 'L5'],
    grade: {
      sistem: 'Weishaupt', awal: 1, daftar: [
        { kode: '1', arti: 'Celah sendi menyempit, osteofit kecil, atau hipertrofi ringan.', n: { o: 0.5, b: 0.1, s: 0.55 } },
        { kode: '2', arti: 'Celah menyempit, osteofit atau hipertrofi sedang, erosi subartikular ringan.', n: { o: 0.85, b: 0.2, s: 0.8 } },
        { kode: '3', arti: 'Celah sangat sempit, osteofit besar, hipertrofi berat, erosi berat, atau kista.', n: { o: 1.2, b: 0.3, s: 1 } },
      ],
    },
    desc: 'Sendi facet di belakang ruas tulang menipis dan membesar oleh osteofit, sehingga nyeri saat punggung ditekuk ke belakang.',
    clin: [['Nyeri', 'Pinggang dekat garis tengah, dapat ke bokong atau paha; bertambah saat berdiri lama atau menengadah.'], ['Tanda', 'Kaku pagi singkat, lebih nyaman saat membungkuk atau duduk.'], ['Tes', 'Ekstensi-rotasi lumbal (Kemp); diagnosis pasti dengan blok saraf medial branch.']],
    lapis: ['tulang', 'diskus'], kamera: { pusat: [-0.6, 99.8, 1], arah: [-0.7, 0.14, -1], jarak: 25 },
    efek: (n) => [-1, 1].flatMap((s) => [
      { tipe: 'bengkak', pada: ['vertebra_l4', 'vertebra_l5'], titik: [2.2 * s, 100, 1], radius: 1.4, tebal: n.b },
      { tipe: 'osteofit', pada: ['vertebra_l4', 'vertebra_l5'], titik: [2.2 * s, 100, 1], radius: 1.9, tebal: n.o, warna: MERAH, radiusWarna: 2.4, kuat: n.s },
    ]),
    label: [['vertebra_l4', 'Vertebra L4', [0, 101.4, -1]], ['vertebra_l5', 'Vertebra L5', [0, 97.6, -1.6]], ['sacrum', 'Sakrum', [-2, 93, -2]], ['vertebra_l5', 'Sendi facet L4–L5', [2.4, 100, 0.9]], ['vertebra_l4', 'Osteofit', [-2.4, 100, 0.8], true]],
  },
  {
    id: 'koksidinia', regio: 'ekor', nama: 'Nyeri tulang ekor (koksidinia)', judul: 'Koksidinia', sub: 'Tulang ekor (koksigis)', sakit: 'Nyeri',
    desc: 'Tulang ekor meradang atau bergeser, sering setelah jatuh terduduk, persalinan, atau duduk lama di alas keras.',
    clin: [['Nyeri', 'Tepat di tulang ekor; bertambah saat duduk dan saat bangkit dari duduk.'], ['Tanda', 'Nyeri tekan tulang ekor, lebih ringan saat duduk condong ke depan.'], ['Tes', 'Palpasi koksigis; foto duduk dan berdiri bila perlu menilai gerakannya.']],
    lapis: ['tulang', 'ligamen'], sembunyi: ['gluteus_maximus_muscle', 'gluteus_maximus_muscle_kiri'], kamera: { pusat: [0, 87.6, -2], arah: [-0.55, 0.02, -1], jarak: 38 },
    efek: [
      { tipe: 'putar', pada: ['coccyx'], titik: [0, 86, -2.6], arah: [1, 0, 0], sudut: -28 },
      { tipe: 'warna', pada: ['coccyx'], titik: [0, 84.8, -2.4], radius: 3.4, warna: MERAH, kuat: 0.95 },
      { tipe: 'warna', pada: ['sacrum'], titik: [0, 86.2, -2.8], radius: 1.8, warna: MERAH, kuat: 0.6 },
    ],
    label: [['sacrum', 'Sakrum', [0, 92, -3.6]], ['coccyx', 'Tulang ekor (koksigis)', [0, 85.4, -3]], ['sacrotuberous_ligament', 'Lig. sakrotuberosum', [-3.4, 85, -1]], ['hip_bone', 'Tulang duduk (iskium)', [-6, 81, -0.2]], ['coccyx', 'Bergeser ke depan', [0, 83.8, -2], true]],
  },
];
