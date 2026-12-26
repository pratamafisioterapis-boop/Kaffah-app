// Uji daftar keluarga di detail pasien. Jalankan: node scripts/test-keluarga-pasien.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/lib/familyRelations.js', import.meta.url), 'utf8');
const { familyOf, relationLabelFor } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

const orang = (id, patientId, name, gender) => ({ id, patient_id: patientId, patients: { full_name: name, gender } });
const hub = (from, to, relation) => ({ from_member_id: from, to_member_id: to, relation });
const A = {
  family_members: [
    orang('m1', 'nenek', 'Ratna', 'Perempuan'), orang('m2', 'cucu', 'Dina', 'Perempuan'),
    orang('m3', 'ipar', 'Bagus', null), orang('m4', 'hilang', 'x', null),
  ],
  family_relations: [hub('m1', 'm2', 'kakek_nenek'), hub('m2', 'm3', 'ipar')],
};
A.family_members[3].patients = null;
const lihat = (groups, id) => familyOf(groups, id).map((p) => [p.name, ...p.relations]);

// Arah hubungan mengikuti pasien yang dibuka; yang belum diisi di bawah.
assert.deepEqual(lihat([A], 'nenek'), [['Dina', 'cucu'], ['Bagus']]);
assert.deepEqual(lihat([A], 'cucu'), [['Bagus', 'ipar'], ['Ratna', 'kakek_nenek']]);
// Hubungan antara dua orang lain tidak ikut.
assert.deepEqual(lihat([A], 'ipar'), [['Dina', 'ipar'], ['Ratna']]);

// Dua grup dengan orang yang sama: satu baris, hubungannya digabung tanpa ganda.
const B = {
  family_members: [orang('n1', 'nenek', 'Ratna', 'Perempuan'), orang('n2', 'cucu', 'Dina', 'Perempuan')],
  family_relations: [hub('n1', 'n2', 'kakek_nenek')],
};
assert.deepEqual(lihat([A, B], 'cucu'), [['Bagus', 'ipar'], ['Ratna', 'kakek_nenek']]);

// Tidak ada grup, bukan anggota, atau sendirian: kosong.
assert.deepEqual(familyOf([], 'nenek'), []);
assert.deepEqual(familyOf(null, 'nenek'), []);
assert.deepEqual(familyOf([A], 'orang-lain'), []);
assert.deepEqual(familyOf([{ family_members: [B.family_members[0]] }], 'nenek'), []);

// Sebutan mengikuti jenis kelamin hanya bila tercatat.
assert.equal(relationLabelFor('kakek_nenek', 'Perempuan'), 'Nenek');
assert.equal(relationLabelFor('kakek_nenek', 'Laki-laki'), 'Kakek');
assert.equal(relationLabelFor('kakek_nenek', '-'), 'Kakek atau nenek');
assert.equal(relationLabelFor('orang_tua', undefined), 'Orang tua');
assert.equal(relationLabelFor('cucu', 'Perempuan'), 'Cucu');
console.log('Keluarga pasien: semua lolos');
