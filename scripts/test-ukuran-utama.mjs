// Uji ukuran utama per diagnosa: node scripts/test-ukuran-utama.mjs
import assert from 'node:assert/strict';
import { bacaSkala, bacaWajah, bedaWajah, LEMAH, templateTanpaWajah, deretUkuran, kelompokUkuran, nyeriUtama, pisahSkala, SKALA, tulisSkala, tulisWajah, ukuranDari, ukuranUtama } from '../src/lib/ukuranUtama.js';
import { daftarKelompok } from '../src/lib/targetDiagnosa.js';

let n = 0; const uji = (nama, f) => { f(); n += 1; console.log('ok', nama); };

uji('semua kelompok yang disebut memang ada', () => {
  const ada = new Set(daftarKelompok().map((g) => g.id));
  Object.keys(kelompokUkuran()).forEach((id) => assert.ok(ada.has(id), id));
});
uji('semua diagnosa punya satu ukuran', () => daftarKelompok().flatMap((g) => g.diagnosa).forEach((d) => {
  const u = ukuranUtama(d);
  assert.ok(u.jenis === 'skala' ? SKALA[u.kunci].kata.length === 11 : u.jenis === 'wajah' || u.aktivitas, d);
}));
uji('diagnosa contoh', () => {
  assert.equal(ukuranUtama("Bell's palsy").jenis, 'wajah');
  assert.equal(ukuranUtama('Stroke with hemiparesis').aktivitas, 'Berjalan di rumah');
  assert.equal(ukuranUtama('Broncho Pneumonia').kunci, 'sesak');
  assert.equal(ukuranUtama('Low back pain').kunci, 'nyeri');
  assert.equal(ukuranUtama('Myalgia (Paha kanan)').kunci, 'nyeri');
  assert.equal(ukuranUtama('ketikan bebas').kunci, 'nyeri');
});
uji('nyeri wajib hanya bila utama', () => {
  assert.equal(nyeriUtama(["Bell's palsy"]), false);
  assert.equal(nyeriUtama(['Stroke with hemiparesis', 'Frozen shoulder']), true);
  assert.equal(nyeriUtama([]), true);
  assert.equal(ukuranDari(['Low back pain', 'Ankle sprain']).length, 1);
  assert.equal(ukuranDari(['Stroke with hemiparesis', 'Scoliosis']).length, 2);
});
uji('skala di Objective', () => {
  const o = 'Inspeksi\n- Pola napas tampak normal.\n**Rasa raba (dermatom):** x';
  const b = tulisSkala(o, 'sesak', 4);
  assert.equal(bacaSkala(b, 'sesak'), 4);
  assert.equal(bacaSkala(tulisSkala(b, 'sesak', 0), 'sesak'), 0);
  assert.equal(tulisSkala(b, 'sesak', null), o);
  assert.equal(bacaSkala(b, 'pusing'), null);
  assert.equal(bacaSkala('- Borg dyspnea : 3/10', 'sesak'), 3);
  assert.equal(bacaSkala('Borg dyspnea : (.....)/10', 'sesak'), null);
  assert.deepEqual(pisahSkala(b), { baris: '**Sesak:** 4/10.', sisa: o });
});
uji('gerak wajah: kata template dan persen lama', () => {
  assert.deepEqual(bacaWajah('Gerak Otot Wajah\n- Angkat alis : lemah\n- Menutup mata : normal\n- Tersenyum : tidak ada'), { alis: LEMAH, mata: 3, senyum: 0 });
  assert.deepEqual(bacaWajah('- Istirahat : 30% x 20 = 6\n- Mengerutkan Dahi : 0% x 10 = 0\n- Menutup Mata : 70% x 30 = 21\n- Tersenyum : 30% x 30 = 9\n- Bersiul : 100% x 10 = 10'), { alis: 0, mata: 2, senyum: 1, cucu: 3 });
  assert.equal(bacaWajah('- Fleksi lutut : 90 derajat'), null);
  assert.equal(bacaWajah('Angkat alis : (.....)'), null);
});
uji('menulis gerak wajah tidak menyentuh baris lain', () => {
  const o = 'Inspeksi\n- Wajah simetris.\nGerak Otot Wajah\n- Angkat alis : lemah\nTes Spesifik\n- Fungsi minum/berkumur : lemah';
  const b = tulisWajah(tulisWajah(o, 'alis', 2), 'mata', 1);
  assert.equal(b, 'Inspeksi\n- Wajah simetris.\nGerak Otot Wajah\n- Angkat alis : hampir penuh\n- Menutup mata : sedikit bergerak\nTes Spesifik\n- Fungsi minum/berkumur : lemah');
  assert.equal(tulisWajah('', 'senyum', 3), 'Gerak Otot Wajah\n- Tersenyum : normal');
});
uji('lemah tidak dibandingkan, template tanpa gerak wajah', () => {
  assert.equal(bedaWajah(2, LEMAH), 0); assert.equal(bedaWajah(0, 2), 2);
  assert.equal(templateTanpaWajah('Inspeksi\nGerak Otot Wajah (normal/lemah/tidak ada)\nAngkat alis : (.....)\nMencucu : (.....)\nTes Spesifik'), 'Inspeksi\nTes Spesifik');
});
uji('deret per sesi', () => {
  const sesi = [{ no: 1, date: '2026-12-01', vas: 6, ukur: '**Sesak:** 7/10.' }, { no: 2, date: '2026-12-03', vas: null, ukur: '' }, { no: 3, date: '2026-12-05', vas: 2, ukur: '**Sesak:** 3/10.', aktivitas: [{ dx: 'stroke with hemiparesis', teks: 'Berjalan di rumah', status: 'bantuan' }] }];
  assert.deepEqual(deretUkuran(sesi, { jenis: 'skala', kunci: 'sesak' }).map((x) => x.nilai), [7, 3]);
  assert.deepEqual(deretUkuran(sesi, { jenis: 'skala', kunci: 'nyeri' }).map((x) => x.nilai), [6, 2]);
  assert.equal(deretUkuran(sesi, { jenis: 'aktivitas', dx: 'Stroke with hemiparesis' })[0].nilai.status, 'bantuan');
});
console.log(`${n} lolos`);
