// Uji isian dan tulisan ROM ekstensi (src/lib/romEkstensi.js): arah lewat tombol, satu angka bertanda di database.
import assert from 'node:assert/strict';
import { angkaIsian, bacaIsian, bacaKataEkstensi, kataEkstensi, kataUbah, salahEkstensi, labelEkstensi, susunIsian, ubahEkstensi } from '../src/lib/romEkstensi.js';
import { applyMeasureBlock, entriesToRows, measureDelta, measureLine, stripMeasureBlock } from '../src/lib/postopSoap.js';
import { latestPair, validateMeasureValue } from '../src/lib/postop.js';
import { cekSoap, ukurSalah } from '../src/lib/cekSoap.js';
import { bacaTemuan, masihBermasalah, nilaiPerubahan, ringkasTemuan, tulisTemuan } from '../src/lib/temuanSoap.js';
import { isFilled, parseTemplate, renderTemplate } from '../src/lib/subjectiveTemplate.js';
import { suggestGoals } from '../src/lib/goalSuggestions.js';
import { hitungCapaian } from '../src/lib/capaianTarget.js';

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
// ── SOAP non operasi: hanya teks ──
const T = 'LGS\nFleksi lutut : (.....) derajat, nyeri (Ada/Tidak ada)\nEkstensi lutut : (.....) derajat, nyeri (Ada/Tidak ada)\nEkstensi siku kanan : (.....) derajat, nyeri (Ada/Tidak ada)\nEkstensi hip : (.....) derajat, nyeri (Ada/Tidak ada)\nDorsofleksi ankle lutut ekstensi : (.....) derajat\nResisted ekstensi lutut (nyeri) : (.....)';
const satu = (teks) => bacaTemuan(teks)[0];
t('label dan kata', () => {
  assert.deepEqual(['Ekstensi lutut', 'ROM ekstensi siku kiri', 'Ekstensi knee sinistra', 'Kekuatan ekstensi lutut', 'Resisted ekstensi lutut', 'Ekstensi hip', 'Dorsofleksi ankle lutut ekstensi'].map(labelEkstensi), [true, true, true, false, false, false, false]);
  assert.deepEqual([5, 0, -5, 2.5].map((n) => bacaKataEkstensi(kataEkstensi(n))), [5, 0, -5, 2.5]);
  assert.deepEqual([bacaKataEkstensi('5 derajat'), bacaKataEkstensi('-5 derajat'), bacaKataEkstensi('Full ROM')], [null, null, null]);
  assert.deepEqual(['', '+', '-', '0', '+5', '-5', '-50'].map(angkaIsian), [null, null, null, 0, 5, -5, null]);
});
t('template: hanya ekstensi lutut dan siku yang memakai tombol arah', () => {
  const p = parseTemplate(T), tok = p.sections.flatMap((s) => s.sentences).map((s) => s.tokens.find((x) => x.t === 'free'));
  assert.deepEqual(tok.map((x) => !!x?.ekstensi), [false, true, true, false, false, false]);
  const e = p.sections.flatMap((s) => s.sentences)[1].tokens, sudut = e.find((x) => x.t === 'free').id, nyeri = e.find((x) => x.t === 'choice');
  const tulis = (v, n) => renderTemplate(p, { [sudut]: v, ...(n ? { [nyeri.id]: nyeri.flag ? n : [n] } : {}) });
  assert.equal(tulis('-5', 'Tidak ada'), 'LGS\n- Ekstensi lutut : hiperekstensi 5 derajat, nyeri Tidak ada');
  assert.equal(tulis('0', 'Ada'), 'LGS\n- Ekstensi lutut : lurus, nyeri Ada');
  assert.equal(tulis('+7.5'), 'LGS\n- Ekstensi lutut : kurang lurus 7,5 derajat');
  assert.equal(tulis('+', 'Ada'), 'LGS\n- Ekstensi lutut : nyeri Ada');
  assert.ok(!isFilled(e.find((x) => x.t === 'free'), '-') && !isFilled(e.find((x) => x.t === 'free'), '+5.5.5'));
});
t('tulisan baru terbaca lagi, catatan lama tetap seperti semula', () => {
  const b = satu('- Ekstensi lutut : hiperekstensi 5 derajat, nyeri Ada (sebelumnya 5 derajat)');
  assert.deepEqual([b.nilai, b.unit, b.nyeri, b.kata, ringkasTemuan(b)], [-5, 'derajat', true, true, 'hiperekstensi 5°, nyeri']);
  const l = satu('- Ekstensi lutut : -5 derajat');
  assert.deepEqual([l.nilai, l.kata, ringkasTemuan(l)], [-5, undefined, '-5°']);
  assert.equal(tulisTemuan('- Ekstensi lutut : lurus', b.key, { ...b, nyeri: false }, satu('- Ekstensi lutut : 10 derajat, nyeri Ada')), '- Ekstensi lutut : hiperekstensi 5 derajat, nyeri Tidak ada (sebelumnya 10 derajat, nyeri Ada)');
});
t('perubahan: arah lama yang tidak pasti tidak dinilai', () => {
  const u = (a, b) => { const x = nilaiPerubahan(satu(`- Ekstensi lutut : ${a}`), satu(`- Ekstensi lutut : ${b}`)); return x && `${x.arah} ${x.teks}`; };
  assert.equal(u('kurang lurus 5 derajat', 'kurang lurus 10 derajat'), 'baik Membaik');
  assert.equal(u('kurang lurus 5 derajat', 'lurus'), 'buruk Memburuk');
  assert.equal(u('hiperekstensi 10 derajat', 'hiperekstensi 5 derajat'), 'netral Ekstensi bertambah 5°');
  assert.equal(u('lurus', 'lurus'), 'tetap Tetap');
  assert.equal(u('kurang lurus 5 derajat', '10 derajat'), null);
  assert.equal(u('kurang lurus 5 derajat', '0 derajat'), 'buruk Memburuk');
  assert.equal(u('5 derajat', '10 derajat'), 'netral Turun 5°');
});
t('lurus tidak ditagih lagi, hiperekstensi tetap ditawarkan', () => assert.deepEqual(['lurus, nyeri Tidak ada', 'lurus, nyeri Ada', 'hiperekstensi 5 derajat', 'kurang lurus 5 derajat'].map((x) => masihBermasalah(satu(`- Ekstensi lutut : ${x}`))), [false, true, true, true]));
t('target: hiperekstensi bukan kurang lurus', () => {
  const g = (x) => suggestGoals({ subjective: 'Nyeri lutut', objective: `LGS\n- Ekstensi lutut : ${x}`, diagnoses: ['Joint stiffness'] }).filter((y) => /lurus penuh/.test(y));
  assert.equal(g('hiperekstensi 5 derajat, nyeri Tidak ada').length, 0);
  assert.match(g('kurang lurus 10 derajat, nyeri Tidak ada')[0], /sekarang kurang 10°/);
  assert.match(g('10 derajat, nyeri Tidak ada')[0], /sekarang kurang 10°/);
  const h = (x) => hitungCapaian({ id: 'a', text: 'Lutut dapat lurus penuh (sekarang kurang 10°)' }, { objective: `- Ekstensi lutut : ${x}` }, [])?.persen;
  assert.deepEqual(['kurang lurus 5 derajat', '5 derajat', 'lurus', 'hiperekstensi 5 derajat'].map(h), [50, 50, 100, 100]);
});
t('pengecekan sudut tetap berlaku', () => {
  const c = (x) => cekSoap({ subjective: 'Pasien mengeluh nyeri lutut kanan.', objective: `Bengkak ringan.\n- Ekstensi lutut : ${x}`, assessment: 'Knee pain', plan: 'TENS 15 menit' }).map((y) => y.kode);
  assert.deepEqual(c('hiperekstensi 5 derajat'), []);
  assert.deepEqual(c('kurang lurus 40 derajat'), ['gerak']);
  assert.ok(c('kurang lurus 250 derajat').includes('mustahil'));
});
if (!process.exitCode) console.log(`${n} uji lolos`);
