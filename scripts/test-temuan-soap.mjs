// Uji temuan Objective sesi lanjutan (src/lib/temuanSoap.js). Data karangan.
// Jalankan: node scripts/test-temuan-soap.mjs
import assert from 'node:assert/strict';
import { atrofiBelumDiukur, bacaTemuan, barisTemuan, keadaanLalu, kunciTemuan, masihBermasalah, nilaiPerubahan, objectiveSalinan, pasangVital, rangkaianBerjalan, tulisTemuan } from '../src/lib/temuanSoap.js';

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
console.log(`${n} uji lulus`);
