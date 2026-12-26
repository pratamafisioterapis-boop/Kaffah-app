import assert from 'node:assert/strict';
import { arahDosis, bacaDosis, sesiSama, perluDicek, tandaResep, ubahDosis } from '../src/lib/cekResep.js';
const lama = { exercises: { A: true, B: true, C: true }, exDose: { A: '3 x 10' }, exFreq: { B: { week: 3, day: 1 } } };
assert.deepEqual(perluDicek(lama, lama), []);
assert.deepEqual(perluDicek(lama, null), ['A', 'B', 'C']);
assert.deepEqual(perluDicek({ exercises: { A: true, B: true, C: false, D: true }, exDose: { A: '3 x 12' }, exFreq: { B: { week: 3, day: 1 } } }, lama), ['A', 'D']);
assert.deepEqual(perluDicek({ ...lama, exFreq: {} }, lama), ['B']);
assert.deepEqual(perluDicek(null, lama), []);
assert.notEqual(tandaResep(lama), tandaResep({ ...lama, exDose: {} }));
assert.deepEqual(bacaDosis('3 set x 10 repetisi'), { set: 3, isi: 10, label: 'Ulangan' });
assert.equal(bacaDosis('2 x 30 detik per sisi').label, 'Detik');
assert.equal(bacaDosis('10 kali x tahan 5 detik'), null);
assert.equal(ubahDosis('3 set x tahan 20 detik per sisi', { isi: 25 }), '3 set x tahan 25 detik per sisi');
assert.equal(ubahDosis('1 x 10', { set: 0 }), '1 x 10');
const lib = { A: { d: '3 x 10' } };
assert.equal(sesiSama('A', lama, [lama, lama, lama], lib), 3);
assert.equal(sesiSama('A', lama, [lama, { exercises: { A: true }, exDose: { A: '3 x 8' } }, lama], lib), 1);
assert.equal(sesiSama('A', lama, [lama, { exercises: { A: true } }], lib), 2); // dosis kosong = dosis bawaan
assert.equal(sesiSama('A', lama, [{ exercises: { B: true } }, lama], lib), 0);
assert.equal(sesiSama('B', { ...lama, exFreq: {} }, [lama], lib), 0); // jadwal baru diganti
assert.equal(sesiSama('A', null, null, lib), 0);
assert.equal(arahDosis('3 x 12', '3 x 10'), 'naik');
assert.equal(arahDosis('2 x 10', '3 x 10'), 'turun');
assert.equal(arahDosis('4 x 8', '3 x 10'), 'ubah');
assert.equal(arahDosis('3 x 10', '3 x 10 '), null);
assert.equal(arahDosis('2 x 30 detik', '3 x 10'), 'ubah');
console.log('uji cek resep lolos');
