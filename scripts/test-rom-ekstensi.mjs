// Uji isian dan tulisan ROM ekstensi (src/lib/romEkstensi.js): arah lewat tombol, satu angka bertanda di database.
import assert from 'node:assert/strict';
import { bacaIsian, kataEkstensi, kataUbah, salahEkstensi, susunIsian, ubahEkstensi } from '../src/lib/romEkstensi.js';
import { applyMeasureBlock, entriesToRows, measureDelta, measureLine, stripMeasureBlock } from '../src/lib/postopSoap.js';
import { latestPair, validateMeasureValue } from '../src/lib/postop.js';
import { cekSoap, ukurSalah } from '../src/lib/cekSoap.js';
import { bacaTemuan } from '../src/lib/temuanSoap.js';

let n = 0;
const t = (nama, f) => { try { f(); n += 1; } catch (e) { console.error(`GAGAL ${nama}\n${e.message}`); process.exitCode = 1; } };
const EXT = { code: 'rom_ext', name: 'ROM ekstensi / extension deficit', unit: 'derajat', category: 'rom', bilateral: true, higher_is_better: false };
const FLEX = { code: 'rom_flex', name: 'ROM fleksi (goniometer)', unit: 'derajat', category: 'rom', bilateral: true, higher_is_better: true };
const simpan = (o, c) => entriesToRows([EXT], { rom_ext: { operated: o, contralateral: c } }).map((r) => r.value);

t('tombol dan derajat menjadi satu angka bertanda', () => {
  assert.deepEqual(simpan(susunIsian('hiper', '5'), susunIsian('lurus')), [-5, 0]);
  assert.deepEqual(simpan(susunIsian('kurang', '7,5'), ''), [7.5]);
  assert.equal(susunIsian('hiper', '-5a'), '-5');
});
t('angka tersimpan dan "pakai lagi" kembali ke arah yang benar', () => {
  assert.deepEqual([5, '5', 0, '0', -5, '-5', null, ''].map((v) => bacaIsian(v).arah), ['kurang', 'kurang', 'lurus', 'lurus', 'hiper', 'hiper', null, null]);
  assert.equal(bacaIsian(-5).derajat, '5');
});
t('arah tanpa derajat tidak tersimpan dan ditahan saat simpan', () => {
  assert.deepEqual(simpan('-', '+'), []);
  assert.equal(ukurSalah(EXT, { operated: '-', contralateral: '0' }), 'Isi derajatnya');
  assert.equal(validateMeasureValue(EXT, '+'), 'Isi derajatnya');
  assert.equal(ukurSalah(EXT, { operated: '-5', contralateral: '+5' }), '');
  assert.match(salahEkstensi('-50'), /paling besar 40/);
  assert.match(salahEkstensi('+250'), /paling besar 200/);
});
t('ditulis dengan kata', () => {
  assert.deepEqual([5, 0, -5, -2.5].map((x) => kataEkstensi(x)), ['kurang lurus 5 derajat', 'lurus', 'hiperekstensi 5 derajat', 'hiperekstensi 2,5 derajat']);
  assert.equal(measureLine(EXT, { operated: '-5', contralateral: '+5' }, { operated: 5 }), 'ROM ekstensi / extension deficit: operasi hiperekstensi 5 derajat, sehat kurang lurus 5 derajat, selisih 10 derajat (sebelumnya kurang lurus 5 derajat)');
  assert.equal(measureLine(EXT, { operated: '0' }, null), 'ROM ekstensi / extension deficit: operasi lurus');
  assert.equal(measureLine(EXT, { operated: '-' }, null), null);
});
t('membaik = makin dekat ke sisi sehat', () => {
  assert.deepEqual(ubahEkstensi('-5', 5, -5), { diff: -10, better: true });
  assert.deepEqual(ubahEkstensi('-10', -5, 0), { diff: -5, better: false });
  assert.deepEqual(ubahEkstensi('-5', 5, 0), { diff: -10, better: null });
  assert.equal(measureDelta(EXT, '+3', 8, '0').better, true);
});
t('tanpa sisi sehat, hiperekstensi tidak dinilai', () => {
  assert.equal(ubahEkstensi('-10', -5, '').better, null);
  assert.equal(ubahEkstensi('-3', 5, undefined).better, null);
  assert.equal(ubahEkstensi('3', 8, null).better, true);
  assert.equal(ubahEkstensi('5', 5, null).better, null);
});
t('perubahan', () => assert.deepEqual([kataUbah(-5), kataUbah(5, '°')], ['Ekstensi bertambah 5 derajat', 'Ekstensi berkurang 5°']));
t('tanpa persen simetri untuk ekstensi, fleksi tetap', () => {
  const s = (o, c) => ({ operated: [{ date: 'a', value: o }], contralateral: [{ date: 'a', value: c }], na: [] });
  assert.equal(latestPair(s(5, -5), EXT).lsi, null);
  assert.equal(latestPair(s(70, 140), FLEX).lsi, 50);
  assert.equal(measureLine(FLEX, { operated: '74', contralateral: '140' }, { operated: 60 }), 'ROM fleksi (goniometer): 74 / 140 derajat (operasi / sehat), LSI 53% (sebelumnya 60)');
  assert.equal(measureDelta(FLEX, '74', 60).better, true);
});
t('blok pengukuran lama dan baru tetap terbaca dan bisa diganti', () => {
  const lama = 'Pengukuran:\n• ROM ekstensi / extension deficit: 5 / 5 derajat (operasi / sehat), LSI 100%\n\nLuka kering.';
  const baru = applyMeasureBlock(lama, [measureLine(EXT, { operated: '-5', contralateral: '0' }, { operated: 5 })]);
  assert.ok(!baru.includes('LSI') && baru.endsWith('Luka kering.') && baru.match(/Pengukuran:/g).length === 1);
  assert.equal(stripMeasureBlock(baru), 'Luka kering.');
  assert.deepEqual(bacaTemuan(baru), []);
  const S = 'Pasien mengeluh lutut kaku setelah operasi.';
  assert.deepEqual(cekSoap({ subjective: S, objective: baru, assessment: 'Post op ACL', plan: 'Latihan' }), cekSoap({ subjective: S, objective: 'Luka kering.', assessment: 'Post op ACL', plan: 'Latihan' }));
});
if (!process.exitCode) console.log(`${n} uji lolos`);
