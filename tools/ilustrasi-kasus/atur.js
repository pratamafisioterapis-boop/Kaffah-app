// Pengaturan gambar per ilustrasi bila berbeda dari kasus 3D bernama sama:
// kasus (id kasus 3D), grade (nomor urut), kamera, label ([struktur, teks, [x, y, z], panas]), ubah (field kasus lain, misalnya efek),
// dekat (pengali jarak kamera), normal (field kasus khusus panel Normal), potong (lebar bidikan paling kecil, bagian dari kanvas),
// titik ({ nomor urut bagian: [x, y] } atau { n, s } per panel, bagian dari lebar dan tinggi gambar jadi) bila titik otomatis jatuh di struktur lain.
import { MERAH, JINGGA } from '@/lib/anatomi3d/kasus/warna';
import { STRAIN, strain } from '@/lib/anatomi3d/kasus/bantu';

const TRAPEZIUS = ['ascending_part_of_trapezius_muscle', 'transverse_part_of_trapezius_muscle', 'descending_part_of_trapezius_muscle'];
const LATISIMUS = ['latissimus_dorsi_muscle', 'latissimus_dorsi_muscle_kiri'];
const robekan = (pada, titik, arah, radius = 2) => strain({ ...STRAIN[1].n, r: radius }, [pada], titik, arah);
const belakangBahu = (pada, titik, arah, label, radius) => ({
  kasus: 'strain-rhomboid', kamera: { pusat: [-13.5, 133.5, -2], arah: [-0.45, 0.08, -1], jarak: 40 },
  ubah: { sembunyi: ['serratus_anterior_muscle', ...TRAPEZIUS, ...LATISIMUS], efek: robekan(pada, titik, arah, radius) }, label: [...label, [pada, 'cedera', titik, true]],
});
const skiatik = { tipe: 'warna', pada: ['sciatic_nerve'], titik: [-7.4, 83, -0.8], radius: 9, warna: MERAH, kuat: 0.95 };

// sendi sakroiliaka dilihat dari belakang, sisi yang dirasakan pasien
const panggulBelakang = { kasus: 'sakroiliitis', kamera: { pusat: [-4, 92, 0], arah: [-0.25, 0.2, -1], jarak: 40 }, label: [['sacrum', '', [-0.8, 92, -3.6]], ['hip_bone', '', [-10, 95, -1]], ['sacrum', '', [-4.6, 93, -1.6], true]] };
const sendiPanggul = (radius, kuat) => ({ tipe: 'warna', pada: ['sacrum', 'hip_bone'], titik: [-4.6, 93, -1.4], radius, warna: MERAH, kuat });

export const ATUR = {
  'oa-lutut': { kamera: { jarak: 29, pusat: [-7.4, 43.4, 2.5] }, label: [['femur', '', [-9, 48.6, 5]], ['patella', '', [-8.8, 44.8, 7]], ['tibia', '', [-8, 38.6, 4]], ['medial_meniscus', '', [-4.3, 43, 3]], ['tibia', '', [-3.8, 41.6, 3.2], true]] },
  'hnp-l4_l5': { kamera: { jarak: 14, pusat: [0, 100.4, 2.4], arah: [-1, 0.25, -0.1] }, ubah: { sembunyi: ['intervertebral_disc_l5_s1', 'nucleus_pulposus_l5_s1'] },
    label: [['vertebra_l4', '', [-3, 101.9, 4.2]], ['intervertebral_disc_l4_l5', '', [-2.8, 99.8, 5]], ['cauda_equina', '', [-1, 102.2, 1.6]], ['intervertebral_disc_l4_l5', '', [-1.3, 99.5, 2.5], true]] },
  iskialgia: { kasus: 'piriformis', ubah: { efek: [skiatik] },
    label: [['sciatic_nerve', '', [-7.5, 78, -1]], ['piriformis_muscle', '', [-9, 88.6, 0]], ['sacrum', '', [-3, 91, -3.5]], ['femur', '', [-14, 85, 1]], ['sciatic_nerve', '', [-7, 85.6, -0.8], true]] },
  sakroiliaka: { ...panggulBelakang, ubah: { efek: [sendiPanggul(2.8, 0.9)] } },
  'spondilitis-ankilosa': { ...panggulBelakang, ubah: { efek: [sendiPanggul(3.8, 1), { tipe: 'osteofit', pada: ['sacrum', 'hip_bone'], titik: [-4.6, 93, -1.4], radius: 2.6, tebal: 0.3 }] } },
  'ra-tangan': { grade: 1 },
  'rotator-cuff': { titik: { 1: [0.375, 0.75] }, kasus: 'robek-rotator-cuff', ubah: { efek: [
    { tipe: 'bengkak', pada: ['supraspinatus_muscle'], titik: [-17.6, 140, 2.4], radius: 3.4, tebal: 0.22, warna: MERAH, radiusWarna: 4.2, kuat: 0.95 },
    { tipe: 'warna', pada: ['infraspinatus_muscle'], titik: [-18.4, 138.8, 1.4], radius: 3, warna: JINGGA, kuat: 0.6 }] },
    label: [['supraspinatus_muscle', '', [-9.4, 141, -2.2]], ['humerus', '', [-18.6, 133, 4]], ['scapula', '', [-16, 141.6, 0.2]], ['subscapularis_muscle', '', [-13.4, 135.6, 3.4]], ['supraspinatus_muscle', '', [-17.6, 140.3, 2.4], true]] },
  'strain-infraspinatus': belakangBahu('infraspinatus_muscle', [-13.2, 134.6, -3.8], [-0.7, 0.5, 0.5], [['infraspinatus_muscle', '', [-10, 133, -5.6]], ['scapula', '', [-8, 139.5, -3.4]], ['teres_minor_muscle', '', [-15.6, 133, -2.6]]]),
  'strain-teres-minor': belakangBahu('teres_minor_muscle', [-15.6, 133.6, -2.4], [-0.7, 0.6, 0.5], [['teres_minor_muscle', '', [-13, 131.6, -3.8]], ['infraspinatus_muscle', '', [-11, 134, -4.8]], ['scapula', '', [-8, 139.5, -3.4]]], 1.2),
  'strain-teres-mayor': belakangBahu('teres_major_muscle', [-14.8, 130, -1.6], [-0.6, 0.5, 0.6], [['teres_major_muscle', '', [-12.4, 128, -3.6]], ['infraspinatus_muscle', '', [-11, 134, -4.8]], ['scapula', '', [-8, 139.5, -3.4]]], 1.3),
  'strain-trapezius': { kasus: 'myofascial', kamera: { pusat: [-4, 140, -2], arah: [-0.3, 0.2, -1], jarak: 62 }, ubah: { sembunyi: ['serratus_anterior_muscle', ...LATISIMUS], efek: robekan('ascending_part_of_trapezius_muscle', [-6.4, 144.4, -1], [0.5, 0.8, -0.2], 1.4) },
    label: [['ascending_part_of_trapezius_muscle', '', [-3, 149, -0.8]], ['transverse_part_of_trapezius_muscle', '', [-6, 140.6, -4.4]], ['descending_part_of_trapezius_muscle', '', [-3.4, 132, -6]], ['ascending_part_of_trapezius_muscle', '', [-6.4, 144.4, -1], true]] },
  'strain-levator': { titik: { 1: [0.542, 0.728] }, kasus: 'strain-rhomboid', kamera: { pusat: [-5, 144, -1], arah: [-0.45, 0.12, -1], jarak: 44 }, ubah: { sembunyi: ['serratus_anterior_muscle', ...TRAPEZIUS, ...LATISIMUS, 'humerus', 'humerus_kiri'], efek: [
    { tipe: 'bengkak', pada: ['levator_scapulae'], titik: [-5.6, 144, 0], radius: 4, tebal: 0.3, warna: MERAH, radiusWarna: 5.5, kuat: 0.95 }] },
    label: [['levator_scapulae', '', [-3.8, 149, 1]], ['scapula', '', [-10, 134, -5]], ['levator_scapulae', '', [-5.8, 143.4, -0.6], true]] },
  'strain-scm': { kasus: 'tortikolis', ubah: { efek: robekan('sternocleidomastoid_muscle', [-3.9, 147.6, 7.4], [-0.2, 0.9, -0.4], 1.1) },
    label: [['sternocleidomastoid_muscle', '', [-2.4, 143, 9.4]], ['sternocleidomastoid_muscle', '', [-3.9, 147.6, 7.6], true], ['mandible', '', [0, 150, 13]], ['temporal_bone', '', [-5.4, 155.4, 3]]] },
  'strain-serratus': { kasus: 'skapula-winging', kamera: { pusat: [-9, 129, 2], arah: [-1, 0.06, 0.12], jarak: 56 }, ubah: { sembunyi: ['humerus', 'humerus_kiri'], efek: robekan('serratus_anterior_muscle', [-14, 126, 4], [0, 0.6, 0.8]) },
    label: [['serratus_anterior_muscle', '', [-14.4, 121, 2]], ['scapula', '', [-13, 134, -3]], ['seventh_rib', '', [-10, 121, 9]], ['serratus_anterior_muscle', '', [-14, 126, 4], true]] },
  'diskus-bulging': { kasus: 'hnp-l4_l5', grade: 0, kamera: { jarak: 14, pusat: [0, 100.4, 2.4], arah: [-1, 0.25, -0.1] }, ubah: { sembunyi: ['intervertebral_disc_l5_s1', 'nucleus_pulposus_l5_s1'] },
    label: [['vertebra_l4', '', [-3, 101.9, 4.2]], ['intervertebral_disc_l4_l5', '', [-2.8, 99.8, 5]], ['cauda_equina', '', [-1, 102.2, 1.6]], ['intervertebral_disc_l4_l5', '', [-1.3, 99.5, 2.5], true]] },
  thr: { normal: { redup: [] }, titik: { 0: [0.667, 0.567] } },
  tmj: { titik: { 0: [0.3, 0.15], 1: { n: [0.455, 0.53], s: [0.45, 0.45] }, 3: { n: [0.43, 0.42], s: null }, 4: { s: [0.53, 0.43] } }, kamera: { pusat: [-4.8, 156.8, 6.6], jarak: 17 } },
  'spondilosis-servikal': { titik: { 0: [0.645, 0.42] }, dekat: 0.62 },
  'stenosis-servikal': { titik: { 0: [0.68, 0.43], 3: { s: [0.585, 0.5] } }, dekat: 0.7 },
  'stenosis-lumbal': { titik: { 3: { s: [0.575, 0.46] } }, dekat: 0.62 },
  'oa-panggul': { titik: { 0: [0.55, 0.2] }, dekat: 0.7 },
  cts: { dekat: 0.72 },
  'trigger-finger': { dekat: 0.6 },
  'de-quervain': { dekat: 0.75 },
  acl: { titik: { 0: [0.2, 0.3], 1: [0.45, 0.8], 2: { n: [0.555, 0.44], s: [0.55, 0.42] }, 3: [0.62, 0.4], 4: { s: [0.52, 0.52] } }, dekat: 0.72 },
  'hnp-c5_c6': { titik: { 0: [0.33, 0.4], 1: { n: [0.585, 0.5], s: [0.56, 0.485] }, 2: [0.64, 0.53], 3: { s: [0.575, 0.525] } }, kamera: { pusat: [0, 147.2, 3], arah: [-1, 0.2, -0.3], jarak: 14 }, ubah: { sembunyi: ['superior_trunk_of_brachial_plexus', 'middle_trunk_of_brachial_plexus', 'inferior_trunk_of_brachial_plexus'] } },
  pfps: { ubah: { efek: [{ tipe: 'geser', pada: ['patella'], arah: [-0.55, 0, -0.1] }, { tipe: 'putar', pada: ['patella'], titik: [-9.6, 44.5, 6], arah: [0, 1, 0], sudut: -11 }, { tipe: 'warna', pada: ['patella', 'femur'], titik: [-9.8, 45, 6], radius: 2.6, warna: MERAH, kuat: 0.95 }] } },
  'facet-lumbal': { titik: { 1: [0.47, 0.9] } },
  myofascial: { titik: { 1: [0.616, 0.442] } },
  'strain-rhomboid': { titik: { 0: [0.487, 0.518], 2: [0.602, 0.381] } },
  'fraktur-kolum-femur': { titik: { 2: [0.731, 0.652] } },
  'impingement-bahu': { titik: { 4: [0.287, 0.695] } },
  'tendinopati-biseps': { titik: { 0: [0.391, 0.822] } },
  'strain-deltoid': { titik: { 2: [0.237, 0.509], 3: [0.708, 0.122] } },
  'cubital-tunnel': { titik: { 0: [0.423, 0.476] } },
  'fraktur-ulna': { titik: { 2: [0.471, 0.095], 3: [0.483, 0.506] } },
  'acl-pascaoperasi': { titik: { 1: [0.547, 0.862] } },
  'strain-quadriceps': { titik: { 2: [0.57, 0.759] } },
  'tennis-elbow': { titik: { 1: [0.488, 0.745], 2: [0.53, 0.71] } },
  'fraktur-colles': { titik: { 0: [0.4625, 0.248], 1: [0.381, 0.212] } },
  'pes-anserinus': { titik: { 0: [0.535, 0.222], 1: [0.6225, 0.205] } },
  'instabilitas-bahu': { titik: { 2: { n: null, s: [0.324, 0.365] } } },
  'instabilitas-patela': { titik: { 1: { n: null } } },
};
