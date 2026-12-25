// Uji sisi keluhan (src/lib/sisiKeluhan.js). Kalimatnya dari template yang dipakai. Jalankan: node scripts/test-sisi-keluhan.mjs
import assert from 'node:assert/strict';
import { parseTemplate } from '../src/lib/subjectiveTemplate.js';
import { sisiBagian, sisiTitik, tanyaSisi, tokenSisi } from '../src/lib/sisiKeluhan.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const jumlah = (teks) => parseTemplate(teks).sections.flatMap((s) => s.sentences).reduce((a, s) => a + tokenSisi(s.tokens).length, 0);
const SISI = ['Pasien datang dengan keluhan bahu (kanan/kiri) terasa lepas yang dirasakan sejak (.....) hari/minggu/bulan yang lalu.',
  'Palpasi\n- (Ditemukan/Tidak ditemukan) peningkatan ketegangan pada otot betis serta otot-otot sekitar pergelangan kaki (kanan/kiri).',
  'Pasien datang dengan keluhan pergelangan tangan (kanan/kiri) terkulai yang dirasakan sejak (.....) hari/minggu/bulan yang lalu.'];
const BUKAN = ['Dalam aktivitas sehari-hari, pasien dominan menggunakan tangan (kanan/kiri), bekerja sebagai (.....).',
  'Pasien memiliki kebiasaan tidur miring ke (kanan/kiri) selama (.....) jam per hari.', 'Inspeksi\n- (Ditemukan/Tidak ditemukan) skoliosis atau lateral shift ke arah (kanan/kiri).'];
t('sisi keluhan dikenali', () => SISI.forEach((x) => { assert.ok(tanyaSisi(x), x); assert.equal(jumlah(x), 1, x); }));
t('tangan dominan, tidur miring, dan arah pergeseran bukan sisi keluhan', () => BUKAN.forEach((x) => { assert.ok(!tanyaSisi(x), x); assert.equal(jumlah(x), 0, x); }));
t('sisi dari bagian tubuh dan gambar', () => {
  assert.equal(sisiBagian([{ sisi: 'kanan' }, { sisi: null }]), 'kanan');
  assert.equal(sisiBagian([{ sisi: 'kanan' }, { sisi: 'kiri' }]), null);
  assert.equal(sisiTitik([{ nama: 'lutut kanan bagian depan' }, { nama: 'pinggang tengah' }]), 'kanan');
  assert.equal(sisiTitik([{ nama: 'lutut kanan' }, { nama: 'lutut kiri' }]), 'keduanya');
  assert.equal(sisiTitik([{ nama: 'pinggang tengah' }]), null);
});
console.log(`${n} uji lulus`);
