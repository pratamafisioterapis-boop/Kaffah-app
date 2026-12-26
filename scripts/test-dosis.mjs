// Uji pembaca dosis (src/lib/dosis.js) dan timer pasien yang memakainya. Jalankan: node scripts/test-dosis.mjs
import assert from 'node:assert/strict';
import { bacaDosis, langkahDosis, ubahDosis } from '../src/lib/dosis.js';
import { parseDose, parseReps } from '../src/lib/exerciseTimer.js';
const baca = (t) => bacaDosis(t)?.map((a) => `${a.jenis}${a.nilai}`).join(' ') ?? null;
const kasus = {
  '3 x 10': 'set3 ulang10', '3 set x 10 repetisi': 'set3 ulang10', '10 kali x 3': 'set3 ulang10', '10x3 set': 'set3 ulang10', '12x3 set': 'set3 ulang12', '10 repetisi x 3 set': 'set3 ulang10',
  '10 kali': 'set1 ulang10', '10 kali per arah, 3 set': 'set3 ulang10', '10 kali per sisi x 3 set, tahan 5 detik': 'set3 ulang10 detik5',
  '10 kali x tahan 5 detik, 3 set': 'set3 ulang10 detik5', '5 repetisi x tahan selama 30 detik': 'set1 ulang5 detik30', '10 x tahan 5 detik': 'set1 ulang10 detik5',
  '3 x 30 detik per sisi': 'set3 detik30', '45 detik x 3': 'set3 detik45', '3 x 10 x tahan 5 detik': 'set3 ulang10 detik5', '20 menit': 'menit20', '3 x 1 menit': 'set3 menit1',
  '1,5 kg 10x3 set': 'set3 ulang10', 'beban 2kg 5x2 set': 'set2 ulang5', '3×12': 'set3 ulang12',
};
Object.entries(kasus).forEach(([t, h]) => assert.equal(baca(t), h, t));
// Tidak ditebak.
['', null, 'With band', 'Tiap 30 menit saat bekerja', '10-15 kali', '3 x 10-12', '1,5 menit', '2 aet', '4kg', 'With Gym ball 1 leg', '2 menit lalu 30 detik', '3 x 10 x 5'].forEach((t) => assert.equal(baca(t), null, String(t)));
// Hanya angkanya yang berubah.
assert.equal(ubahDosis('10 kali per sisi x 3 set, tahan 5 detik', 'detik', 10), '10 kali per sisi x 3 set, tahan 10 detik');
assert.equal(ubahDosis('1,5 kg 10x3 set', 'ulang', 12), '1,5 kg 12x3 set');
assert.equal(ubahDosis('10 kali x 3', 'set', 4), '10 kali x 4');
// Set ditambahkan lalu dilepas lagi: teksnya kembali seperti semula.
assert.equal(ubahDosis('10 kali per arah', 'set', 2), '10 kali per arah x 2 set');
assert.equal(ubahDosis('10 kali x tahan 5 detik', 'set', 2), '10 kali x tahan 5 detik, 2 set');
['10 kali per arah', '10 kali x tahan 5 detik', '3 kali, sesuai kebutuhan'].forEach((t) => assert.equal(ubahDosis(ubahDosis(t, 'set', 2), 'set', 1), t));
assert.equal(ubahDosis('3 x 10', 'set', 0), '1 x 10');
assert.equal(ubahDosis('With band', 'set', 3), 'With band');
assert.deepEqual([5, 10, 3].map((n) => langkahDosis('detik', n, 1)), [10, 15, 4]);
assert.deepEqual([10, 5].map((n) => langkahDosis('detik', n, -1)), [5, 4]);
assert.deepEqual([langkahDosis('menit', 10, 1), langkahDosis('menit', 5, 1), langkahDosis('set', 10, 1), langkahDosis('ulang', 1, -1)], [15, 6, 10, 1]);
// Yang diubah terapis terbaca sama oleh aplikasi pasien.
Object.keys(kasus).forEach((t) => {
  const b = bacaDosis(t), punya = (j) => b.some((a) => a.jenis === j);
  if (punya('ulang') && !punya('detik')) { const r = parseReps(ubahDosis(ubahDosis(t, 'set', 4), 'ulang', 9)); assert.deepEqual([r.sets, r.reps], [4, 9], t); }
  if (punya('ulang') && punya('detik')) { const p = parseDose(ubahDosis(ubahDosis(t, 'set', 4), 'detik', 20)); assert.deepEqual([p.sets, p.work], [4, 20], t); }
});
const timer = (t) => { const p = parseDose(t); return [p.sets, p.cycles, p.work]; };
assert.deepEqual(timer('10 kali x tahan 5 detik, 3 set'), [3, 10, 5]);
assert.deepEqual(timer('45 detik x 3'), [1, 3, 45]);
assert.deepEqual(timer('3 x 30 detik'), [1, 3, 30]);
assert.deepEqual(timer('3 x tahan 20 detik'), [1, 3, 20]);
assert.deepEqual(timer('20 menit'), [1, 1, 1200]);
assert.deepEqual(timer('3 x 10'), [3, 1, 30]);
console.log('uji dosis lolos');
