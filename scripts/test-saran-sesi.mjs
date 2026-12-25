// Uji saran latihan sesi (src/lib/saranSesi.js). Data karangan.
// Jalankan: node scripts/test-saran-sesi.mjs
import assert from 'node:assert/strict';
import { bisaFaseNyeri, faseDariNyeri, gabungRencana, susunSaran, teksPerhatian, terapkanSaran } from '../src/lib/saranSesi.js';
import { ringkasPasien } from '../src/lib/ringkasanPasien.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const lib = Object.fromEntries(['AA01', 'AA02', 'BB01', 'BB02', 'CC01', 'ZZ01'].map((id) => [id, { n: `Latihan ${id}`, d: '3 x 10', c: '' }]));
const rencana = gabungRencana([{ f: [['AA01', 'AA02'], ['BB01', 'BB02'], ['CC01']], c: 'BB01 hanya bila stabil.' }]);
const soap = (tanggal, nyeri, latihan = [], lain = {}) => ({ tanggal, created_at: `${tanggal}T03:00:00Z`, nyeri, diagnosis: ['X'], subjective: 'Pasien datang dengan keluhan nyeri lutut.', objective: '- Fleksi lutut : 100 derajat, nyeri Ada', plan: 'x',
  plan_data: { epa: ['TENS'], manual: [], dose: { TENS: '15 menit' }, exercises: Object.fromEntries(latihan.map((x) => [x, true])), exDose: { [latihan[0]]: '2 x 8' } }, ...lain });
const saran = (records, lain = {}) => susunSaran({ ringkas: ringkasPasien(records, '2026-12-25'), rencana, lib, ...lain });

t('batas fase menurut nyeri', () => assert.deepEqual([10, 7, 6, 4, 3, 0].map(faseDariNyeri), [0, 0, 1, 1, 2, 2]));
t('nyeri turun ke 4: latihan fase 2 ditawarkan, fase 1 bisa dihentikan, fase 3 ditunda', () => {
  const s = saran([soap('2026-12-22', 4, ['AA01', 'BB01', 'ZZ01']), soap('2026-12-18', 7, ['AA01'])]);
  assert.equal(s.fase, 2);
  assert.deepEqual(s.baru.map((x) => x.id), ['BB02']);
  assert.deepEqual(s.lama.map((x) => x.id), ['AA01']);
  assert.deepEqual(s.teruskan.map((x) => x.id), ['epa:TENS', 'BB01', 'ZZ01']);
  assert.deepEqual(s.tunda, { nama: ['Latihan CC01'], syarat: 'Tunggu nyeri 3/10 atau kurang.' });
  assert.ok(s.peringatan.includes('Latihan BB01 hanya bila stabil.'));
});
t('belum membaik setelah 3 sesi: yang belum dicoba, tidak menaikkan fase', () => {
  const s = saran([soap('2026-12-22', 6, ['BB01']), soap('2026-12-18', 6, ['BB02']), soap('2026-12-15', 6, ['AA01'])]);
  assert.deepEqual(s.macet.angka, [6, 6, 6]);
  assert.deepEqual(s.baru.map((x) => x.id), ['AA02']);
  assert.equal(s.lama.length, 0);
  assert.equal(s.periksa[0].label, 'Fleksi lutut');
  assert.equal(saran([soap('2026-12-22', 6), soap('2026-12-18', 6)]).macet, null);
});
t('latihan fase di atas nyeri hari ini: bisa dihentikan, tidak muncul dua kali', () => {
  const s = saran([soap('2026-12-22', 5, ['CC01'])]);
  assert.deepEqual(s.lama.map((x) => [x.id, x.catatan]), [['CC01', 'Latihan fase 3, nyeri masih 5/10.']]);
  assert.equal(s.tunda, null);
  assert.ok(!s.teruskan.some((x) => x.id === 'CC01'));
});
t('fase menurut nyeri hanya untuk otot, sendi, dan cedera olahraga', () => {
  const p = (diagnosis_key, service, caution = '') => bisaFaseNyeri({ diagnosis_key, service, caution });
  assert.ok(p('low back pain', 'Musculoskeletal Treatment', 'Tetap aktif.'));
  assert.ok(!p('stroke with hemiparesis', 'Neurological Rehabilitation'));
  assert.ok(!p('fracture', 'Musculoskeletal Treatment'));
  assert.ok(!p('acl injury', 'Sport Injury Treatment', 'Pasca operasi ikuti protokol dokter.'));
  assert.ok(!bisaFaseNyeri(undefined));
});
t('red flag atau nyeri kosong: tidak ada latihan', () => {
  const s = saran([soap('2026-12-22', 4, [], { subjective: 'Pasien datang dengan keluhan nyeri.\n**Skrining red flag:** ada, perlu dirinci' })]);
  assert.equal(s.tahan, 'redflag');
  assert.equal(s.baru.length + s.teruskan.length, 0);
  assert.equal(saran([soap('2026-12-22', null)]).tahan, 'nyeri');
});
t('tekanan darah dan riwayat hipertensi mengingatkan ukur ulang', () => {
  assert.match(saran([soap('2026-12-22', 4)], { td: { tinggi: true, teks: '150/95' } }).peringatan[0], /150\/95/);
  assert.ok(saran([soap('2026-12-22', 4, [], { subjective: 'Pasien mengeluh nyeri. Pasien memiliki riwayat hipertensi.' })]).peringatan.includes('Ukur tekanan darah sebelum latihan.'));
});
t('pasca operasi mengikuti protokol, bukan nyeri', () => {
  const s = saran([soap('2026-12-22', 1, ['AA01'])], { postop: { label: 'Fase 1: Proteksi', latihan: [{ id: 'AA01', dose: '10x' }, { id: 'AA02', dose: '5x' }], berikut: ['CC01'], batasan: ['Restriksi operator: jangan menekuk'], waktu: '3 minggu sejak operasi' } });
  assert.equal(s.fase, null);
  assert.deepEqual(s.baru.map((x) => [x.id, x.dosis]), [['AA02', '5x']]);
  assert.equal(s.peringatan[0], 'Restriksi operator: jangan menekuk');
});
t('masuk ke Plan: dosis terapis tidak ditimpa, yang dihentikan hilang bersih', () => {
  const asal = { epa: ['TENS'], exercises: { AA01: true, BB01: true }, exDose: { AA01: '1x', BB01: 'milik terapis' }, exFreq: { AA01: 2 } };
  const h = terapkanSaran(asal, { tambah: [{ id: 'BB01', dosis: '3x' }, { id: 'BB02', dosis: '3x' }], lepas: ['AA01'] });
  assert.deepEqual(h, { epa: ['TENS'], exercises: { BB01: true, BB02: true }, exDose: { BB01: 'milik terapis', BB02: '3x' }, exFreq: {} });
  assert.equal(asal.exercises.AA01, true);
  assert.deepEqual(terapkanSaran(null, { tambah: [{ id: 'AA01', dosis: '' }], lepas: [] }).exercises, { AA01: true });
});
t('jadwal bawaan hanya untuk latihan yang baru dipilih', () => {
  const j = { week: 3, day: 1 };
  const h = terapkanSaran({ exercises: { AA01: true }, exFreq: { BB02: { week: 5, day: 1 } } }, { tambah: ['AA01', 'BB01', 'BB02', 'CC01'].map((id) => ({ id, dosis: '', jadwal: id === 'CC01' ? null : j })), lepas: [] });
  assert.deepEqual(h.exFreq, { BB01: j, BB02: { week: 5, day: 1 } });
});
t('kode latihan di teks perhatian diganti nama', () => assert.equal(teksPerhatian('AA01 hanya bila ringan; XX99 tidak dikenal.', lib), 'Latihan AA01 hanya bila ringan; XX99 tidak dikenal.'));
console.log(`${n} uji lolos`);
