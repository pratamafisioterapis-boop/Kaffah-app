// Uji layar pilih latihan (src/lib/pilihLatihan.js). Data karangan. Jalankan: node scripts/test-pilih-latihan.mjs
import assert from 'node:assert/strict';
import { faseAwal, faseLatihan, ototAwal, urutHasil, wilayahAwal } from '../src/lib/pilihLatihan.js';
const bahu = { service: 'Musculoskeletal Treatment', diagnosis_key: 'frozen shoulder', caution: null };
const patah = { service: 'Musculoskeletal Treatment', diagnosis_key: 'fracture humerus', caution: null };
const saraf = { service: 'Neurological Rehabilitation', diagnosis_key: 'stroke', caution: null };
const p = [['A', 'B'], ['C', 'A'], ['D'], []];
const buka = (r, ph, n) => { const x = faseAwal(r, ph, n); return [x.fase, x.nyeri]; };
assert.deepEqual([10, 7, 6, 4, 3, 0].map((n) => faseAwal([bahu], p, n).fase), [0, 0, 1, 1, 2, 2]);
assert.deepEqual(buka([bahu], p, 5), [1, true]);
assert.deepEqual(buka([bahu], p, null), [0, false]);
assert.deepEqual(buka([patah], p, 1), [0, false]);
assert.deepEqual(buka([saraf], p, 1), [0, false]);
assert.deepEqual(buka([bahu, patah], p, 1), [0, false]); // satu saja yang menunggu dokter = tidak mengikuti nyeri
assert.deepEqual(buka([bahu], [['A'], [], [], []], 1), [0, false]); // fase kosong turun, tidak naik
assert.deepEqual(buka([bahu], [[], ['C'], [], []], 9), [1, false]);
assert.deepEqual(buka([], [[], [], [], []], 5), [0, false]);
const lib = { A: { mp: ['Rotator cuff', 'Deltoid'] }, C: { mp: ['Lower trapezius'] }, D: { mp: ['Biceps'] } };
assert.equal(wilayahAwal(p, lib), 'Bahu');
assert.equal(wilayahAwal([['B']], lib), '');
assert.equal(ototAwal(['Hip rotator', 'Rotator cuff'], 'Bahu'), 'Rotator cuff');
assert.equal(ototAwal(['Hip rotator', 'Rotator cuff'], ''), 'Hip rotator');
assert.equal(ototAwal([], 'Bahu'), '');
assert.equal(faseLatihan('A', p), 0);
assert.equal(faseLatihan('X', p), -1);
assert.deepEqual(urutHasil(['X', 'D', 'Y', 'C', 'X'], p), ['C', 'D', 'X', 'Y']);
console.log('uji pilih latihan lolos');
