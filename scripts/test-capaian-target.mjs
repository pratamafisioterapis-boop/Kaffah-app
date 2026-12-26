// Uji persen target terapi (src/lib/capaianTarget.js). Jalankan: node scripts/test-capaian-target.mjs
import assert from 'node:assert/strict';
import { hitungCapaian, PILIHAN_CAPAIAN, salinanTarget, susunTarget } from '../src/lib/capaianTarget.js';
import { jawabAktivitas } from '../src/lib/aktivitas.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const target = (text, lain = {}) => ({ id: 'g1', text, progress: 0, ...lain });
const NYERI = 'Nyeri pinggang turun dari 6/10 menjadi ≤3/10', LARI = 'Dapat kembali bertanding dengan percaya diri';
const soap = (lain = {}) => ({ objective: '', nyeri: null, aktivitas: [], goals: [], ...lain });
const persen = (text, kini, awal = {}) => hitungCapaian(target(text), soap(kini), [soap({ ...awal, goals: [target(text)] })])?.persen ?? null;
const satu = (goal, ctx) => susunTarget([goal], ctx)[0];

t('nyeri: 6 ke 3, sekarang 4 = 67%; naik lagi = turun; lewat sasaran = 100', () => {
  assert.deepEqual([6, 5, 4, 3, 1, 8].map((x) => persen(NYERI, { nyeri: x }, { nyeri: 6 })), [0, 33, 67, 100, 100, 0]);
  assert.equal(persen('Nyeri hilang saat beraktivitas (sekarang 2/10)', { nyeri: 1 }), 50);
});
t('tidak diperiksa hari ini: memakai hasil terakhir dan ditandai', () => {
  const h = hitungCapaian(target(NYERI), soap(), [soap({ nyeri: 4, goals: [target(NYERI)] })]);
  assert.equal(h.persen, 67); assert.equal(h.hariIni, false);
});
t('sudut gerak, kekuatan, dan keseimbangan dari Objective', () => {
  assert.equal(persen('Gerak fleksi lutut kanan bertambah dari 90° menjadi minimal 130°', { objective: 'ROM\n- Fleksi lutut kanan : 110 derajat' }), 50);
  assert.equal(persen('Skor keseimbangan Berg naik dari 30/56 menjadi minimal 40/56', { objective: 'Berg Balance Scale : 35/56' }), 50);
});
t('gerak wajah: mata dari sedikit bergerak ke hampir penuh = 50%', () => {
  const o = (x) => ({ objective: `- Menutup mata : ${x}` });
  assert.equal(persen('Mata pada sisi yang lemah dapat menutup rapat', o('hampir penuh'), o('sedikit bergerak')), 50);
  assert.equal(persen('Mata pada sisi yang lemah dapat menutup rapat', o('normal'), o('sedikit bergerak')), 100);
});
t('aktivitas: duduk 1 jam memakai jawaban aktivitas hari ini', () => {
  const a = (i) => ({ aktivitas: [{ dx: 'low back pain', ...jawabAktivitas('Duduk lama', '', i) }] }), T = 'Duduk 1 jam tanpa nyeri pinggang';
  assert.deepEqual([0, 1, 2, 3].map((i) => persen(T, a(i), a(0))), [0, 33, 67, 100]);
  assert.equal(persen('Berdiri 30 menit tanpa nyeri', a(3), a(0)), null);
});
t('SOAP lama yang hanya punya keterangan tetap bisa dibandingkan', () => {
  const T = 'Duduk 1 jam tanpa nyeri pinggang', kini = { aktivitas: [{ dx: 'x', ...jawabAktivitas('Duduk lama', '', 3) }] };
  assert.equal(persen(T, kini, { aktivitas: [{ dx: 'x', teks: 'Duduk lama', status: 'bantuan' }] }), 100);
});
t('target baru mulai dari 0 tanpa menagih apa pun', () => {
  const x = satu(target(NYERI), { kini: soap({ nyeri: 6 }) });
  assert.equal(x.keadaan, 'baru'); assert.equal(x.goal.progress, 0); assert.equal(x.perlu, false); assert.deepEqual(x.goal, target(NYERI));
});
t('sesi lanjutan: yang terukur otomatis, yang tidak terukur wajib dipilih', () => {
  const lalu = soap({ nyeri: 6, goals: [target(NYERI), target(LARI, { id: 'g2' })] });
  const [a, b] = susunTarget([target(NYERI), target(LARI, { id: 'g2' })], { kini: soap({ nyeri: 4 }), riwayat: [lalu] });
  assert.deepEqual(a.goal, { ...target(NYERI), progress: 67, cara: 'otomatis' }); assert.equal(a.perlu, false);
  assert.equal(b.hitung, null); assert.equal(b.perlu, true);
  PILIHAN_CAPAIAN.forEach(({ persen: p }) => { const x = satu(target(LARI, { progress: p, cara: 'pilih' }), { kini: soap(), riwayat: [soap({ goals: [target(LARI)] })] }); assert.deepEqual([x.goal.progress, x.goal.cara, x.perlu], [p, 'pilih', false]); });
});
t('koreksi terapis tercatat dan bertahan selama hasilnya sama', () => {
  const awal = soap({ nyeri: 6, goals: [target(NYERI)] });
  const k = satu(target(NYERI, { progress: 80, cara: 'koreksi' }), { kini: soap({ nyeri: 4 }), riwayat: [awal] });
  assert.deepEqual(k.goal, { ...target(NYERI), progress: 80, cara: 'koreksi', hitung: 67 });
  const riwayat = [soap({ nyeri: 4, goals: [k.goal] }), awal], bawa = salinanTarget({ goals: [k.goal] }).goals[0];
  assert.deepEqual(bawa, target(NYERI, { progress: 80 }));
  assert.equal(satu(bawa, { kini: soap({ nyeri: 4 }), riwayat }).goal.progress, 80);
  assert.deepEqual(satu(bawa, { kini: soap({ nyeri: 3 }), riwayat }).goal, { ...target(NYERI), progress: 100, cara: 'otomatis' });
});
t('SOAP lama dibuka atau diedit: persennya tetap, kecuali hasil periksanya diubah', () => {
  const g = target(NYERI, { progress: 25 }), lama = soap({ nyeri: 4, goals: [g] }), riwayat = [soap({ nyeri: 6, goals: [target(NYERI)] })];
  assert.equal(satu(g, { kini: soap({ nyeri: 4 }), riwayat, tersimpan: lama }).goal, g);
  assert.equal(satu(g, { kini: soap({ nyeri: 5 }), riwayat, tersimpan: lama }).goal.progress, 33);
});
t('persen selalu bilangan bulat 0-100 (dibaca SQL portal)', () => {
  for (let x = 0; x <= 10; x += 1) { const p = persen('Nyeri lutut turun dari 7/10 menjadi ≤0/10', { nyeri: x }); assert.ok(Number.isInteger(p) && p >= 0 && p <= 100); }
});
console.log(`${n} uji lulus`);
