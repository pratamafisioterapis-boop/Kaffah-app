// Uji pilihan bagian tubuh diagnosa umum (src/lib/bagianDiagnosa.js) dan kelengkapan baris latihan/sarannya untuk Strain dan Contusion.
// Jalankan: node scripts/test-bagian-diagnosa.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bagianBeda, bagianKurang, infoBagian, labelDenganBagian, labelPencarian, templateDenganBagian } from '../src/lib/bagianDiagnosa.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const S_STRAIN = 'Pasien datang dengan keluhan nyeri pada otot (.....) sisi (kanan/kiri) yang muncul setelah (olahraga/gerakan mendadak), menjalar ke (.....).';
const S_MEMAR = 'Pasien datang dengan keluhan nyeri, bengkak, dan memar pada (.....) sisi (kanan/kiri) yang muncul setelah benturan. (Terdapat/Tidak terdapat) kesemutan, menjalar ke (.....).';
const O = '- Nyeri tekan atau trigger point pada area (.....) (kanan/kiri).\nGerak sendi (.....) : (.....) derajat, nyeri (Ada/Tidak ada)\nKekuatan otot (.....) (0-5) : kanan (.....), kiri (.....)';
const strain = { strain: [{ bagian: 'betis', sisi: 'kanan' }] };
const memar = { contusion: [{ bagian: 'lutut', sisi: 'kiri' }] };

t('bagian dan sisi wajib diisi', () => {
  assert.equal(bagianKurang({}, 'Strain'), 'bagian');
  assert.equal(bagianKurang({ contusion: [{ bagian: 'lutut', sisi: null }] }, 'contusion '), 'sisi');
  assert.equal(bagianKurang({ contusion: [{ bagian: 'lainnya', sisi: null }] }, 'contusion '), null);
  assert.equal(bagianKurang(memar, 'contusion '), null);
});
t('diagnosa per otot yang lama tidak ikut ditanya', () => {
  ['Strain Gastroc', 'Contusion Hamstring', 'Quadriceps strain', 'Wrist strain'].forEach((l) => assert.equal(infoBagian(l), undefined, l));
});
t('nama diagnosa dan kunci latihan menyebut bagiannya', () => {
  assert.equal(labelDenganBagian('contusion ', memar), 'contusion (lutut kiri)');
  assert.equal(labelDenganBagian('Strain', { strain: [{ bagian: 'lainnya' }] }), 'Strain');
  assert.deepEqual(labelPencarian(['Strain', 'contusion ', 'Low back pain'], { ...strain, ...memar }), ['strain betis', 'contusion lutut', 'Low back pain']);
  assert.deepEqual(labelPencarian(['Strain'], { strain: [{ bagian: 'lainnya' }] }), ['Strain']);
});
t('template S dan O strain', () => {
  assert.equal(templateDenganBagian(S_STRAIN, strain, 'Strain'), 'Pasien datang dengan keluhan nyeri pada otot betis kanan yang muncul setelah (olahraga/gerakan mendadak), menjalar ke (.....).');
  assert.equal(templateDenganBagian(O, strain, 'Strain'), '- Nyeri tekan atau trigger point pada area betis kanan.\nGerak dorsofleksi pergelangan kaki kanan : (.....) derajat, nyeri (Ada/Tidak ada)\nKekuatan otot betis (0-5) : kanan (.....), kiri (.....)'.replace('Gerak dorsofleksi', 'Dorsofleksi'));
});
t('template S dan O contusion', () => {
  assert.equal(templateDenganBagian(S_MEMAR, memar, 'contusion '), 'Pasien datang dengan keluhan nyeri, bengkak, dan memar pada lutut kiri yang muncul setelah benturan. (Terdapat/Tidak terdapat) kesemutan, menjalar ke (.....).');
  assert.equal(templateDenganBagian(O, memar, 'contusion '), '- Nyeri tekan atau trigger point pada area lutut kiri.\nFleksi lutut kiri : (.....) derajat, nyeri (Ada/Tidak ada)\nEkstensi lutut kiri : (.....) derajat, nyeri (Ada/Tidak ada)\nKekuatan otot paha depan (0-5) : kanan (.....), kiri (.....)');
});
t('"Lainnya" menyisakan titik-titik untuk diketik', () => {
  const lain = { contusion: [{ bagian: 'lainnya', sisi: null }] };
  assert.equal(templateDenganBagian(S_MEMAR, lain, 'contusion'), S_MEMAR);
  const campur = templateDenganBagian(`${S_MEMAR}\n${O}`, { contusion: [...memar.contusion, ...lain.contusion] }, 'contusion');
  assert.ok(campur.includes('memar pada lutut kiri dan (.....)') && campur.includes('area lutut kiri dan area (.....)'), campur);
  assert.ok(!/lainnya/.test(campur), campur);
});
t('teks yang masih menyebut bagian lama ditandai', () => {
  assert.deepEqual(bagianBeda('memar pada siku kiri, area lutut kiri', memar, ['contusion ']), ['siku kiri']);
  assert.deepEqual(bagianBeda('nyeri pada otot betis kanan', strain, ['Strain']), []);
});
t('setiap bagian Strain dan Contusion punya baris latihan dan saran', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261225210000_strain_contusion_pilih_area.sql', import.meta.url), 'utf8');
  ['strain', 'contusion'].forEach((k) => infoBagian(k).daftar.filter((b) => !b.umum).forEach((b) => assert.match(sql, new RegExp(`\\('[a-z ]*\\b${k}\\b[a-z ]*', '${b.id}', '${b.nama}'`), `${k} ${b.id}`)));
});
console.log(`${n} uji lolos`);
