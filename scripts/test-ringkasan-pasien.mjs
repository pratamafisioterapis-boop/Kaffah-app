// Uji ringkasan pasien (src/lib/ringkasanPasien.js). Data karangan.
// Jalankan: node scripts/test-ringkasan-pasien.mjs
import assert from 'node:assert/strict';
import { bacaKeluhan, bacaPerhatian, bacaTindakan, ringkasPasien, seriSekarang, tandaSingkat } from '../src/lib/ringkasanPasien.js';
import { nilaiPerubahan } from '../src/lib/temuanSoap.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const S = 'Pasien datang dengan keluhan nyeri pada lutut kanan yang dirasakan sejak 3 bulan yang lalu. Pasien merasa kesulitan saat naik tangga. Nyeri terasa tajam.\n\nPasien memiliki riwayat hipertensi, tidak merokok.';
const soap = (tanggal, nyeri, sudut, lain = {}) => ({ tanggal, created_at: `${tanggal}T03:00:00Z`, nyeri, diagnosis: ['Knee osteoarthritis'], soap_continuation: null, subjective: S, objective: `- Fleksi lutut kanan : ${sudut} derajat, nyeri Ada`, plan: 'Modalitas elektrofisis: TENS (15 menit)', ...lain });

t('keluhan: lama sakit dipisah, dampak ikut', () => {
  const k = bacaKeluhan(S);
  assert.equal(k.utama, 'Nyeri pada lutut kanan.');
  assert.equal(k.sejak, '3 bulan');
  assert.deepEqual(k.rinci, ['Kesulitan saat naik tangga.']);
});
t('keluhan: dua lama berbeda dibiarkan utuh', () => {
  const k = bacaKeluhan('Pasien datang dengan keluhan nyeri bahu yang dirasakan sejak 2 minggu yang lalu dan nyeri lutut yang dirasakan sejak 1 bulan yang lalu.');
  assert.equal(k.sejak, '');
  assert.match(k.utama, /2 minggu.*1 bulan/);
});
t('keluhan: catatan bebas dan catatan kosong', () => {
  assert.equal(bacaKeluhan('**Skala Nyeri (NRS):** 5/10.\n\nNyeri lutut setelah jatuh').utama, 'Nyeri lutut setelah jatuh.');
  assert.equal(bacaKeluhan('Px mengeluhkan nyeri pada bahu').utama, 'Nyeri pada bahu.');
  assert.match(bacaKeluhan('Pasien datang dengan keluhan , terutama saat naik tangga.').utama, /^Pasien datang/);
  assert.equal(bacaKeluhan('**Skala Nyeri (NRS):** 5/10.'), null);
});
t('riwayat kesehatan: yang disangkal, milik keluarga, atau belum diisi tidak ikut', () => {
  assert.deepEqual(bacaPerhatian(S), ['Riwayat hipertensi, tidak merokok.']);
  ['Pasien tidak memiliki riwayat diabetes, gangguan tiroid, kehamilan, atau cedera pada area tersebut.', 'Riwayat kanker tidak.', 'Ibu pasien memiliki riwayat diabetes.', 'Pasien memiliki riwayat hipertensi (.....).',
    'Keluhan muncul setelah paparan pencetus (debu, atau alergi).', 'Dokter menyarankan batasan atau pantangan berupa tidak ada, dan pasien stabil.'].forEach((k) => assert.deepEqual(bacaPerhatian(k), [], k));
  assert.deepEqual(bacaPerhatian('Pasien belum pernah mengalami keluhan serupa dan memiliki riwayat cedera, operasi, atau penyakit penyerta berupa stroke.'), ['Riwayat stroke.']);
});
t('tindakan: koma di dalam kurung tidak memecah nama', () => {
  const x = bacaTindakan('Modalitas elektrofisis: TENS (20 menit (Wrist, Siku)), Ultrasound (US)\nManual therapy: Stretching\nExercise:\nFase 1 - Awal: Quad set (10 kali); Heel slide\nCatatan: pelan');
  assert.deepEqual(x.grup.map((g) => g.isi), [['TENS (20 menit (Wrist, Siku))', 'Ultrasound (US)'], ['Stretching'], ['Quad set (10 kali)', 'Heel slide']]);
  assert.equal(x.lain, 'Catatan: pelan');
  assert.equal(bacaTindakan('IR\nTENS').lain, 'IR\nTENS');
});
t('ringkasan: nyeri dan pemeriksaan dari awal ke terakhir', () => {
  const r = ringkasPasien([soap('2026-12-22', 4, 110), soap('2026-12-12', 7, 95), soap('2026-12-18', 5, 100)], '2026-12-25');
  assert.deepEqual(r.nyeri.deret.map((x) => x.nyeri), [7, 5, 4]);
  assert.equal(r.pemeriksaan[0].awal, '95°, nyeri');
  assert.equal(r.pemeriksaan[0].arah.arah, 'baik');
  assert.deepEqual(tandaSingkat(r).map((x) => x.teks), ['Nyeri 7 → 4', 'Fleksi lutut kanan 95°, nyeri → 110°, nyeri']);
});
t('tanda vital dan sisa singkatan bukan pemeriksaan', () => {
  const r = ringkasPasien([soap('2026-12-22', null, 100, { objective: '- SpO2 : 98\n- D : 0' })], '2026-12-25');
  assert.deepEqual(r.pemeriksaan, []);
  assert.deepEqual(tandaSingkat(r), []);
});
t('nyeri yang tidak turun ditandai', () => {
  const r = ringkasPasien([soap('2026-12-22', 6, 100), soap('2026-12-18', 6, 100), soap('2026-12-15', 6, 100)], '2026-12-25');
  assert.ok(r.nyeri.macet);
  assert.equal(ringkasPasien([soap('2026-12-22', 5, 100), soap('2026-12-18', 5, 100), soap('2026-12-15', 7, 100)], '2026-12-25').nyeri.macet, null);
  assert.equal(tandaSingkat(r)[0].teks, 'Nyeri belum turun, 6/10');
});
t('episode lama tidak ikut, kecuali terapis menjawab diagnosa sama', () => {
  assert.equal(seriSekarang([soap('2026-12-22', 4, 110), soap('2026-06-01', 8, 60)]).length, 1);
  assert.equal(seriSekarang([soap('2026-12-22', 4, 110, { soap_continuation: 'same' }), soap('2026-06-01', 8, 60)]).length, 2);
  assert.equal(seriSekarang([soap('2026-12-22', 4, 110), soap('2026-12-20', 8, 60, { diagnosis: ['Frozen shoulder'] })]).length, 1);
});
t('tindakan sesi lalu bukan milik hari ini', () => {
  const r = ringkasPasien([soap('2026-12-25', 3, 115, { plan: 'Manual therapy: Hari ini' }), soap('2026-12-22', 4, 110)], '2026-12-25');
  assert.equal(r.lalu.grup[0].isi[0], 'TENS (15 menit)');
  assert.equal(ringkasPasien([], '2026-12-25'), null);
});
t('temuan yang dulu angka lalu kata tidak dibandingkan', () => {
  assert.equal(nilaiPerubahan({ jenis: 'pilih', pasangan: ['penuh', 'terbatas'], nilai: 'penuh' }, { jenis: 'angka', nilai: 95, unit: 'derajat' }), null);
});
console.log(`${n} uji lolos`);
