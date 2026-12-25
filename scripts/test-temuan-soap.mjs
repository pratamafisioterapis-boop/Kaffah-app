// Uji temuan Objective sesi lanjutan (src/lib/temuanSoap.js). Data karangan.
// Jalankan: node scripts/test-temuan-soap.mjs
import assert from 'node:assert/strict';
import { atrofiBelumDiukur, bacaTemuan, barisTemuan, keadaanLalu, kunciTemuan, masihBermasalah, nilaiPerubahan, objectiveSalinan, pasangVital, rangkaianBerjalan, ringkasTemuan, tulisTemuan, templateTanpaVital } from '../src/lib/temuanSoap.js';
import { motorikUji, nilaiRaba, rabaLalu, tulisDermatom } from '../src/lib/petaTubuh/dermatom.js';
import { perjalananNyeri } from '../src/lib/perjalananNyeri.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const cari = (teks, label) => bacaTemuan(teks).find((x) => x.key === kunciTemuan(label));

const LUTUT = `**Vital Sign:** TD 120/80 mmHg | Nadi 78 x/mnt | SpO2 98%
Inspeksi
- Gaya jalan tampak antalgik.
- Ditemukan pembengkakan atau efusi pada lutut.
Palpasi
- Ditemukan peningkatan ketegangan pada otot quadriceps, hamstring, serta otot-otot sekitar lutut kanan.
- Nyeri tekan pada garis sendi medial (kanan).
Pemeriksaan Gerak
- Fleksi lutut : 95 derajat, nyeri Ada
- Ekstensi lutut : nyeri Tidak ada
- End-feel : keras
Kekuatan Otot
- Kekuatan quadriceps (0-5) : 3
- Kekuatan hamstring (0-5) : 5
Tes Spesifik
- Krepitasi : Ada
- SLR kiri : Positif pada 40 derajat
Pengukuran
- NPRS : 6/10
Update Kondisi: Nyeri sekarang 5/10 (turun dari 6/10), spasme otot berkurang.`;

t('angka, pilihan, dan nyeri gerak terbaca', () => {
  const f = cari(LUTUT, 'Fleksi lutut');
  assert.deepEqual([f.nilai, f.unit, f.nyeri], [95, 'derajat', true]);
  assert.deepEqual([cari(LUTUT, 'Kekuatan quadriceps').nilai, cari(LUTUT, 'Kekuatan quadriceps').skala5], [3, true]);
  assert.equal(cari(LUTUT, 'Krepitasi').nilai, 'Ada');
  assert.equal(cari(LUTUT, 'SLR kiri').derajat, 40);
  assert.equal(cari(LUTUT, 'Ekstensi lutut').jenis, 'nyeri');
});
t('nyeri, tanda vital, dan teks bebas bukan temuan', () => {
  const k = bacaTemuan(`${LUTUT}\nTanda Vital\n- Nadi : 80 x/menit\n- Tekanan darah : 120/80 mmHg\n- BB : 60 kg`).map((x) => x.label);
  assert.ok(!k.some((l) => /nprs|vital|nadi|tekanan|update|end-feel|bb/i.test(l)), k.join());
});
t('label pendek memakai judul bagian, kanan-kiri dipisah, dua diagnosa dipecah', () => {
  const s = 'Kekuatan Otot (MMT 0-5)\n- Lengan kiri : 2\nTonus Otot (Modified Ashworth)\n- Lengan kiri : 1\nKekuatan Otot\n- Kekuatan otot (0-5) : kanan 5, kiri 3\n- Kekuatan quadriceps (0-5) : 4, sedangkan pada diagnosa lainnya kekuatan hamstring (0-5) : 3';
  assert.equal(cari(s, 'Kekuatan lengan kiri').nilai, 2);
  assert.equal(cari(s, 'Tonus lengan kiri').nilai, 1);
  assert.deepEqual([cari(s, 'Kekuatan otot kanan').nilai, cari(s, 'Kekuatan otot kiri').nilai], [5, 3]);
  assert.deepEqual([cari(s, 'Kekuatan quadriceps').nilai, cari(s, 'Kekuatan hamstring').nilai], [4, 3]);
});
t('ditulis lalu dibaca lagi hasilnya sama, dan bisa diganti atau dihapus', () => {
  const lalu = cari(LUTUT, 'Fleksi lutut');
  let o = tulisTemuan('Update Kondisi: Nyeri sekarang 3/10.', lalu.key, { ...lalu, nilai: 110, nyeri: false }, lalu);
  assert.ok(o.endsWith('- Fleksi lutut : 110 derajat, nyeri Tidak ada (sebelumnya 95 derajat, nyeri Ada)'), o);
  assert.deepEqual([cari(o, 'Fleksi lutut').nilai, cari(o, 'Fleksi lutut').nyeri], [110, false]);
  o = tulisTemuan(o, lalu.key, { ...lalu, nilai: 112.5 }, lalu);
  assert.equal(bacaTemuan(o).length, 1);
  assert.equal(cari(o, 'Fleksi lutut').nilai, 112.5);
  assert.equal(tulisTemuan(o, lalu.key, null), 'Update Kondisi: Nyeri sekarang 3/10.');
});
t('temuan masuk sebelum baris dermatom; ketikan terapis tetap', () => {
  const o = tulisTemuan('Catatan terapis.\n**Rasa raba (dermatom):** L5 kanan menurun.', 'krepitasi', { label: 'Krepitasi', jenis: 'pilih', pasangan: ['Tidak ada', 'Ada'], nilai: 'Tidak ada', nyeri: null }, null);
  assert.equal(o, 'Catatan terapis.\n- Krepitasi : Tidak ada\n**Rasa raba (dermatom):** L5 kanan menurun.');
});
t('arah perubahan', () => {
  const a = (l, v, u = 'derajat', x = {}) => ({ label: l, jenis: 'angka', unit: u, nilai: v, nyeri: null, ...x });
  const arah = (x, y) => nilaiPerubahan(x, y).arah;
  assert.equal(arah(a('Fleksi lutut', 110), a('Fleksi lutut', 95)), 'baik');
  assert.equal(arah(a('ODI', 20, '%'), a('ODI', 40, '%')), 'baik');
  assert.equal(arah(a('Tonus lengan kiri', 2, ''), a('Tonus lengan kiri', 1, '')), 'buruk');
  assert.equal(arah(a('Ekstensi lutut', 10), a('Ekstensi lutut', 0)), 'netral');
  assert.equal(arah(a('Kekuatan quadriceps', 4, '', { skala5: true }), a('Kekuatan quadriceps', 3, '', { skala5: true })), 'baik');
});
t('lingkar: arah ditentukan tujuan ukur, beda kecil dianggap tetap, titik ukur harus sama', () => {
  const l = (nilai, tujuan, b = 45) => ({ key: 'k', label: 'Lingkar paha kanan (10 cm di atas patella)', jenis: 'angka', unit: 'cm', nilai, tujuan, nyeri: null, banding: { sisi: 'kiri', nilai: b } });
  assert.equal(nilaiPerubahan(l(43.5, 'atrofi'), l(42)).arah, 'baik');
  assert.equal(nilaiPerubahan(l(43.5, 'bengkak'), l(42)).arah, 'buruk');
  assert.equal(nilaiPerubahan(l(42.5, 'bengkak'), l(42)).arah, 'tetap');
  assert.equal(nilaiPerubahan(l(43.5), l(42)).arah, 'netral');
  const b = barisTemuan(l(43.5, 'atrofi'), l(42));
  assert.equal(b, '- Lingkar paha kanan (10 cm di atas patella) : 43,5 cm, kiri 45 cm, tujuan ukur atrofi (sebelumnya 42 cm)');
  const x = bacaTemuan(b)[0];
  assert.deepEqual([x.nilai, x.tujuan, x.banding], [43.5, 'atrofi', { sisi: 'kiri', nilai: 45 }]);
  assert.equal(cari('Lingkar Lengan\n- Kanan : 28 cm pada titik 10 cm di atas siku', 'Lingkar Lengan kanan (10 cm di atas siku)').nilai, 28);
});
t('keadaan lalu: nilai terbaru dipakai, yang tidak diperiksa diambil dari sesi sebelumnya', () => {
  const r = [
    { created_at: '2026-12-20', objective: 'Update Kondisi: Nyeri sekarang 3/10.\n- Fleksi lutut : 110 derajat (sebelumnya 95 derajat)' },
    { created_at: '2026-12-15', objective: LUTUT },
  ];
  const k = keadaanLalu(r), f = k.temuan.find((x) => x.key === 'fleksi lutut'), q = k.temuan.find((x) => x.key === 'kekuatan quadriceps');
  assert.deepEqual([f.nilai, f.usang, q.nilai, q.usang], [110, false, 3, true]);
  assert.deepEqual(k.kualitatif.spasm, { lalu: 'berkurang', ada: true, lokasi: 'quadriceps, hamstring kanan' });
  assert.equal(k.kualitatif.tenderness.lokasi, 'garis sendi medial kanan');
  assert.equal(k.kualitatif.swelling.ada, true);
  assert.ok(!masihBermasalah(k.temuan.find((x) => x.key === 'kekuatan hamstring')));
});
t('rangkaian berhenti di SOAP dengan diagnosa berbeda', () => {
  const r = rangkaianBerjalan([{ id: 1, created_at: '2026-01-01' }, { id: 3, created_at: '2026-03-01', soap_continuation: 'same' }, { id: 2, created_at: '2026-02-01', soap_continuation: 'different' }]);
  assert.deepEqual(r.map((x) => x.id), [3, 2]);
});
t('salinan tidak membawa nyeri, Update Kondisi, dan tanda vital', () => {
  const s = objectiveSalinan(`${LUTUT}\nTanda Vital\n- Tekanan darah : 120/80 mmHg\n- Nadi : 78 x/menit\n**Skala nyeri (NPRS):** 5/10.`);
  assert.ok(!/NPRS|Update Kondisi|Vital|Tekanan|Nadi|Pengukuran/i.test(s), s);
  assert.ok(s.includes('- Fleksi lutut : 95 derajat, nyeri Ada') && s.includes('SLR kiri'));
  assert.ok(objectiveSalinan('Pengukuran\n- NPRS : 6/10\n- ODI : 40%').startsWith('Pengukuran\n- ODI'));
});
t('tanda vital hari ini mengganti yang lama', () => {
  assert.equal(pasangVital('**Vital Sign:** TD 1\nX', 'TD 2'), '**Vital Sign:** TD 2\nX');
  assert.equal(pasangVital('X\n**Vital Sign:** TD 1', 'TD 2'), '**Vital Sign:** TD 2\nX');
  assert.equal(pasangVital('', ''), '');
});
t('atrofi yang belum diukur ditawarkan dengan lokasinya', () => {
  assert.deepEqual(atrofiBelumDiukur('Inspeksi\n- Ditemukan atrofi otot quadriceps.'), { lokasi: 'Paha' });
  assert.deepEqual(atrofiBelumDiukur('- Ditemukan atrofi otot sekitar bahu.'), { lokasi: 'Lengan atas' });
  assert.deepEqual(atrofiBelumDiukur('Atrofi otot : Ada'), { lokasi: '' });
  assert.equal(atrofiBelumDiukur('- Tidak ditemukan atrofi otot quadriceps.\nAtrofi otot : Tidak ada'), null);
  assert.equal(atrofiBelumDiukur('- Ditemukan atrofi otot quadriceps.\n- Lingkar paha kiri : 42 cm, tujuan ukur atrofi'), null);
});
t('refleks terbaca, dibandingkan, dan ditulis lagi', () => {
  const lalu = cari('- Refleks Achilles kanan : menurun', 'Refleks Achilles kanan');
  assert.equal(lalu.nilai, 'menurun'); assert.ok(masihBermasalah(lalu));
  const kini = { ...lalu, nilai: 'normal' };
  assert.equal(barisTemuan(kini, lalu), '- Refleks Achilles kanan : normal (sebelumnya menurun)');
  assert.equal(nilaiPerubahan(kini, lalu).arah, 'baik'); assert.ok(!masihBermasalah(kini));
  assert.equal(nilaiPerubahan({ ...lalu, nilai: 'hilang' }, lalu).arah, 'buruk');
  assert.equal(nilaiPerubahan({ ...lalu, nilai: 'meningkat' }, lalu).arah, 'netral');
  assert.equal(cari('- Refleks patologis (Babinski) : Ada', 'Refleks patologis (Babinski)').pasangan.length, 2);
});
t('sensasi dengan lokasinya tetap terbaca', () => {
  const lalu = cari('- Sensasi raba : menurun pada area wrist', 'Sensasi raba');
  assert.equal(ringkasTemuan(lalu), 'menurun pada area wrist');
  assert.equal(barisTemuan({ ...lalu, nilai: 'normal', area: undefined }, lalu), '- Sensasi raba : normal (sebelumnya menurun pada area wrist)');
});
t('dermatom sesi lalu: hanya yang masih terganggu, dari pemeriksaan terakhirnya', () => {
  const d = (uji) => tulisDermatom('', uji);
  const r = rabaLalu([
    { objective: d({ 'S1 kiri': 'normal' }), created_at: '2026-12-20' },
    { objective: d({ 'L5 kanan': 'menurun', 'S1 kiri': 'hilang', 'L4 kanan': 'normal' }), created_at: '2026-12-10' },
  ]);
  assert.deepEqual(r.map((x) => [x.nama, x.hasil, x.usang]), [['L5 kanan', 'menurun', true]]);
  assert.equal(nilaiRaba('normal', 'menurun').arah, 'baik'); assert.equal(nilaiRaba('hilang', 'menurun').arah, 'buruk'); assert.equal(nilaiRaba(undefined, 'menurun'), null);
});
t('kemungkinan gangguan motorik hanya untuk akar yang terganggu', () => {
  const m = motorikUji({ 'L5 kanan': 'menurun', 'L5 kiri': 'normal', 'L4 kiri': 'normal', V1: 'hilang', 'V1 kiri': 'hilang', 'S3 kiri': 'menurun' });
  assert.deepEqual(m.map((x) => [x.kode, x.sisi, x.rujuk]), [['L5', ['kanan'], false], ['S3', ['kiri'], true]]);
});
t('nyeri tidak turun dibanding tiga catatan lalu', () => {
  const R = (...a) => a.map((nyeri, i) => ({ nyeri, tanggal: `2026-12-${20 - i}T02:00:00Z` })); // terbaru dulu
  assert.deepEqual(perjalananNyeri(R(6, 5, 6, 8), 6).macet, { sejak: '18 Des', angka: [6, 5, 6, 6] });
  assert.equal(perjalananNyeri(R(6, 5, 6, 8), 5).macet, null);
  assert.equal(perjalananNyeri(R(6, 5, 6, 8), null).macet, null);
  assert.equal(perjalananNyeri(R(0, 0, 0), 0).macet, null);
  assert.equal(perjalananNyeri(R(6, 6), 6).macet, null);
  assert.equal(perjalananNyeri(R(6, null, 5, 8), 9).macet.angka.length, 4);
  assert.equal(perjalananNyeri(R(6, 5, 6, 8), 6).banding, 'Turun 2 dari awal (17 Des)');
  assert.deepEqual(perjalananNyeri(R(3, 4, 5, 6, 7), 3).deret.map((x) => x.nyeri), [7, 5, 4, 3]);
});
t('template tidak menanyakan tensi, nadi, SpO2 yang diisi di TTV; tes ortostatik tetap', () => {
  assert.equal(templateTanpaVital('Tanda Vital\nTekanan darah : (.....)/(.....) mmHg\nNadi : (.....) x/menit\nSuhu : (.....) C\nInspeksi\n- Bengkak'), 'Tanda Vital\nSuhu : (.....) C\nInspeksi\n- Bengkak');
  assert.equal(templateTanpaVital('Tanda Vital\nTekanan darah : (.....)/(.....) mmHg\nNadi : (.....) x/menit\nSpO2 : (.....)%\nInspeksi\n- Nadi distal teraba (Ya/Tidak).'), 'Inspeksi\n- Nadi distal teraba (Ya/Tidak).');
  const orto = 'Tanda Vital\nTD duduk : (.....)/(.....) mmHg\nNadi : (.....) x/menit\nFungsi\nTUG : (.....) detik';
  assert.equal(templateTanpaVital(orto), orto.replace('Nadi : (.....) x/menit\n', ''));
});
console.log(`${n} uji lulus`);
