// Uji pilihan naik (src/lib/kenaikan.js). Batasnya disetujui pemilik klinik. Jalankan: node scripts/test-kenaikan.mjs
import assert from 'node:assert/strict';
import { bolehNaik, izinNaik, jenisNaik, perluDiingatkan, pilihanNaik } from '../src/lib/kenaikan.js';
import { arahDosis } from '../src/lib/cekResep.js';
import { bacaBeban, bacaDosis, tulisBeban, ubahDosis } from '../src/lib/dosis.js';
import { parseDose, parseReps } from '../src/lib/exerciseTimer.js';
const tingkat = (nyeri, lalu, lain) => izinNaik({ nyeri, lalu, ...lain }).tingkat;
assert.deepEqual([0, 3, 4, 6, 7, 10].map((n) => tingkat(n, 10)), ['semua', 'semua', 'satu', 'satu', 'tidak', 'tidak']);
assert.deepEqual([[3, 2], [3, 1], [3, 3], [2, null], [null, 3]].map(([a, b]) => tingkat(a, b)), ['tidak', 'tidak', 'semua', 'semua', 'tidak']);
assert.equal(tingkat(1, 3, { boleh: false }), 'tidak');
assert.equal(tingkat(1, 3, { redFlag: true }), 'tidak');

const naik = (id, g, d, t = 'semua') => pilihanNaik(jenisNaik(id, g, d), d, t).map((p) => p.dosis);
// Daftar yang disetujui pemilik.
[
  ['LB08', 'Penguatan', '10 kali x tahan 5 detik, 3 set', ['10 kali x tahan 10 detik, 3 set']],
  ['KN01', 'Penguatan', '10 kali x tahan 10 detik', ['10 kali x tahan 10 detik, 2 set']],
  ['HP17', 'Penguatan', '3 x 10', ['3 x 12']],
  ['LB15', 'Peregangan', '3 x 30 detik per sisi', ['3 x 45 detik per sisi']],
  ['LB01', 'Stabilisasi/mobilitas', '10 kali x tahan 5 detik', ['10 kali x tahan 10 detik', '10 kali x tahan 5 detik, 2 set']],
  ['KN03', 'Mobilitas', '10 kali x 3', ['15 kali x 3']],
  ['HP02', 'Penguatan', '3 x 15 per sisi', []],
  ['AK01', 'Penguatan', '10 kali', ['12 kali', '10 kali x 2 set']],
  ['LB03', 'Mobilitas', '10 kali per sisi', ['15 kali per sisi', '10 kali per sisi x 2 set']],
  ['LB18', 'Neurodinamik', '10 kali', ['12 kali']],
  ['LB02', 'Mobilitas', '10 kali x tahan 10 detik per sisi', ['10 kali x tahan 15 detik per sisi']],
  ['LB09', 'Stabilisasi', '10 kali per sisi x 3 set, tahan 5 detik', ['10 kali per sisi x 3 set, tahan 10 detik']],
  ['GN09', 'Fungsional', '3 x 10', ['3 x 12']],
  ['GN02', 'Aerobik low-impact', '20 menit', ['25 menit']],
  ['LB05', 'Mobilitas', '10 kali, 2 set', ['15 kali, 2 set', '10 kali, 3 set']],
  ['SH01', 'Mobilitas', '3 x 45 detik', ['3 x 60 detik']],
  ['NR06', 'Fungsional', '15 menit', ['20 menit']],
  ['AK10', 'Keseimbangan', '3 x 30 detik per sisi', ['3 x 45 detik per sisi']],
  ['HP14', 'Penguatan', '3 x 14', ['3 x 15']],
  // Tanpa saran.
  ['NR01', 'Mobilitas', '10 kali tiap sendi', []], ['NR10', 'Peregangan', '45 detik x 3', []], ['RS01', 'Pernapasan', '5 menit', []], ['VS02', 'Vestibular', '1 menit', []],
  ['KN18', 'Return to sport', '3 x 8', []], ['NR19', 'Fungsional', '25 menit', []], ['HP17', 'Penguatan', 'With band', []],
].forEach(([id, g, d, h]) => assert.deepEqual(naik(id, g, d), h, `${id} ${d}`));
assert.deepEqual(naik('LB01', 'Stabilisasi/mobilitas', '10 kali x tahan 5 detik', 'satu'), ['10 kali x tahan 10 detik']);
assert.deepEqual(naik('KN01', 'Penguatan', '10 kali x tahan 10 detik', 'satu'), []);
assert.deepEqual(naik('HP17', 'Penguatan', '3 x 10', 'tidak'), []);
// Setiap pilihan benar-benar terbaca sebagai naik.
assert.equal(arahDosis('10 kali per sisi x 2 set', '10 kali per sisi'), 'naik');

const plan = (diagnosis_key, service = 'Musculoskeletal Treatment', caution = '') => ({ diagnosis_key, service, caution });
const boleh = (...p) => bolehNaik(p.map((x) => x.diagnosis_key), p);
assert.equal(boleh(plan('low back pain')), true);
assert.equal(boleh(plan('ischialgia', 'Neurological Rehabilitation')), true);
[plan('fracture'), plan('tumor of bone'), plan('stroke with hemiparesis', 'Neurological Rehabilitation'), plan('copd', 'Cardiorespiratory Physiotherapy'), plan('post op acl', 'Pre-Post Operative Rehabilitation'), plan('acl injury', 'Sport Injury Treatment', 'Pasca operasi ikuti protokol dokter')].forEach((p) => assert.equal(boleh(p), false, p.diagnosis_key));
assert.equal(boleh(plan('low back pain'), plan('stroke with hemiparesis', 'Neurological Rehabilitation')), false);
assert.equal(bolehNaik(['x'], [undefined]), false);

assert.equal(perluDiingatkan('LB15', 'Peregangan', '3 x 30 detik'), false);
assert.equal(perluDiingatkan('NR01', 'Mobilitas', '10 kali tiap sendi'), false);
assert.equal(perluDiingatkan('HP17', 'Penguatan', '3 x 10'), true);

// Beban di ujung dosis.
const b = tulisBeban('3 x 15 per sisi', '1,5 kg');
assert.equal(b, '3 x 15 per sisi, beban 1,5 kg');
assert.equal(bacaBeban(b), '1,5 kg');
assert.equal(tulisBeban(b, ''), '3 x 15 per sisi');
assert.equal(ubahDosis(b, 'ulang', 10), '3 x 10 per sisi, beban 1,5 kg');
assert.equal(ubahDosis('10 kali, beban band merah', 'set', 2), '10 kali x 2 set, beban band merah');
assert.deepEqual(bacaDosis('3 x 10, beban 2').map((a) => a.nilai), [3, 10]);
['3 x 10, beban 1,5 kg', '3 x 10, beban band merah', '10 kali x 3 set, beban 2 kg'].forEach((t) => { const r = parseReps(t); assert.deepEqual([r.sets, r.reps], [3, 10], t); });
assert.equal(parseDose('10 kali x tahan 5 detik, 3 set, beban 1 kg').sets, 3);
assert.equal(arahDosis('3 x 10, beban 1 kg', '3 x 15'), 'naik');
assert.equal(arahDosis('3 x 10, beban 2 kg', '3 x 10, beban 1 kg'), 'ubah');
console.log('uji kenaikan lolos');
