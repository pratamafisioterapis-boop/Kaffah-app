// Uji jenis operasi dan penentu fase yang dibaca dari diagnosa (src/lib/postop.js).
// Jalankan: node scripts/test-operasi-diagnosa.mjs
import assert from 'node:assert/strict';
import { effectiveProcedureCode, penentuFase } from '../src/lib/postop.js';
import { labelDenganBagian } from '../src/lib/bagianDiagnosa.js';

const kasus = (nama) => ({ procedure_code: 'other', procedure_name: nama });
const tulang = (id) => labelDenganBagian('Post op fracture', { 'post op fracture': [{ bagian: id }] }, { klinis: true, sisi: false });
const istilah = (label, isi) => labelDenganBagian(label, { istilah: { [label.toLowerCase()]: isi } }, { klinis: true, sisi: false });

const HARAP = [
  ['Post op ACL reconstruction', 'acl_recon', 'waktu'],
  ['Post op ACL and meniscus', 'acl_meniscus_repair', 'waktu'],
  ['Post op ACL reconstruction + Post op meniscus repair', 'acl_meniscus_repair', 'waktu'],
  ['Post op meniscus repair', 'meniscus_repair', 'waktu'],
  ['Rekontruksi PCL', 'pcl_recon', 'waktu'],
  ['Post op ATFL repair', 'ankle_ligament', 'waktu'],
  ['Post joint replacement (knee)', 'tka', 'kondisi'],
  ['Post joint replacement (hip)', 'tha', 'kondisi'],
  [istilah('Post joint replacement (hip)', 'hemiarthroplasty'), 'tha', 'kondisi'],
  [tulang('kolum-femur'), 'hip_fracture_fixation', 'izin'],
  [tulang('pergelangan-kaki'), 'ankle_fracture_orif', 'izin'],
  [tulang('radius-distal'), 'distal_radius_orif', 'izin'],
  [tulang('patella'), 'other', 'izin'],
  ['Post Op Fracture Femur', 'other', 'izin'],
  ['Post Op Fracture Humerus', 'other', 'izin'],
  ['Post Op Tendon Repair', 'other', 'waktu'],
  [istilah('Post Op Tendon Repair', 'post op achilles repair'), 'achilles_repair', 'waktu'],
  [istilah('Post Op Tendon Repair', 'post op rotator cuff repair'), 'rcr', 'waktu'],
  [istilah('Post Arthroscopy', 'meniscectomy'), 'meniscectomy', 'kondisi'],
  [istilah('Post op lumbar', 'discectomy'), 'lumbar_discectomy', 'kondisi'],
  [istilah('Post op lumbar', 'laminectomy'), 'laminectomy', 'kondisi'],
  [istilah('Post op lumbar', 'fusi lumbal'), 'lumbar_fusion', 'izin'],
  [istilah('Post op lumbar', 'TLIF'), 'lumbar_fusion', 'izin'],
  // Diagnosanya belum menyebut operasi yang mana: tidak ditebak.
  ['Post Arthroscopy', 'other', null],
  ['Post op lumbar', 'other', null],
  ['post op elbow', 'other', null],
  ['Post op debridement', 'other', null],
  ['Post Amputation', 'other', null],
];
HARAP.forEach(([nama, kode, penentu]) => {
  assert.equal(effectiveProcedureCode(kasus(nama)), kode, nama);
  assert.equal(penentuFase(kasus(nama)), penentu, nama);
});
// Kode yang dipilih terapis tetap menang atas nama.
assert.equal(effectiveProcedureCode({ procedure_code: 'tka', procedure_name: 'ACL' }), 'tka');
console.log(`ok - ${HARAP.length} diagnosa`);
