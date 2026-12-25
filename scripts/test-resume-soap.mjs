// Uji isi resume medis dari SOAP (src/lib/resumeDariSoap.js). Data karangan. Jalankan: node scripts/test-resume-soap.mjs
import assert from 'node:assert/strict';
import { susunResume } from '../src/lib/resumeDariSoap.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const LAT = { SH01: { name: 'Pendulum', grp: 'Mobilitas' }, SH02: { name: 'Sleeper stretch', grp: 'Peregangan' }, SH03: { name: 'External rotation band', grp: 'Penguatan' } };
const awal = { tanggal: '2026-12-15', created_at: '2026-12-15T03:00:00Z', diagnosis: ['dx1'], terapis: 't1', nyeri: 8, soap_continuation: null,
  subjective: 'Pasien datang dengan keluhan nyeri pada bahu kanan yang dirasakan sejak 3 bulan yang lalu. Pasien memiliki riwayat hipertensi.\n**Skrining red flag:** tidak ditemukan.',
  objective: '- Fleksi bahu kanan : 95 derajat, nyeri Ada\n- Empty can : Negatif\n**Skala nyeri (NPRS):** 8/10.',
  plan_data: { epa: ['TENS', 'Shockwave (ESWT)'], manual: ['Joint mobilization (Maitland)'], exercises: { SH01: true, SH02: true }, aktivitas: [{ dx: 'x', teks: 'Mengangkat tangan', status: 'belum' }] } };
const kini = { ...awal, tanggal: '2026-12-23', created_at: '2026-12-23T03:00:00Z', terapis: 't2', nyeri: 5, soap_continuation: 'same', subjective: 'Update Perkembangan: Membaik. Tidur lebih nyenyak.',
  objective: '- Fleksi bahu kanan : 130 derajat, nyeri Tidak ada (sebelumnya 95 derajat)\nUpdate Kondisi: nyeri 5/10', setelah: [{ nyeri: 3, temuan: null }],
  plan_data: { epa: ['Infrared (IR)', 'Ultrasound (US)'], manual: [], exercises: { SH03: true, SH02: false }, aktivitas: [{ dx: 'x', teks: 'Mengangkat tangan', status: 'sulit' }] } };
const vital = { systolic: 130, diastolic: 80, pulse: 78, spo2: '98.0' };
const susun = (records, x = {}) => susunResume({ records, vital, latihan: LAT, label: (id) => ({ dx1: 'Frozen shoulder', dx2: 'Low back pain' }[id]), ...x });

t('anamnesa dari SOAP pertama, pemeriksaan dari keadaan terbaru', () => {
  const r = susun([awal, kini]);
  assert.equal(r.tanggal, '2026-12-23'); assert.equal(r.terapis, 't2');
  assert.match(r.isi.anamnesa, /^Nyeri pada bahu kanan\. Dirasakan sejak 3 bulan sebelum 15-12-2026\..*hipertensi\. Perkembangan terakhir: Membaik\. Tidur lebih nyenyak\.$/);
  const p = r.isi.pemeriksaan_fisik.split('\n');
  assert.equal(p[0], 'TD 130/80 mmHg, nadi 78 x/menit, SpO2 98%'); assert.equal(p[1], 'Nyeri (NPRS): 5/10, awal 8/10, setelah terapi 3/10');
  assert.ok(p.includes('Fleksi bahu kanan: 130°, tanpa nyeri') || p.some((x) => x.startsWith('Fleksi bahu kanan: 130°')), p.join('|'));
  assert.ok(p.includes('Mengangkat tangan: bisa sendiri, masih sulit, awal belum bisa'), p.join('|'));
  assert.ok(!/\*\*|red flag/i.test(r.isi.anamnesa + r.isi.pemeriksaan_fisik));
});
t('program terapi mencakup seluruh rangkaian', () => {
  const { isi } = susun([kini, awal]);
  assert.deepEqual([...isi.program_terapi].sort(), ['infrared', 'manual_therapy', 'strengthening_exercise', 'stretching_exercise', 'tens', 'usd']);
  assert.equal(isi.program_terapi_lainnya, 'Shockwave (ESWT), Latihan mobilitas');
  assert.equal(isi.diagnosa, 'Frozen shoulder'); assert.deepEqual(isi.diagnosa_id, ['dx1']); assert.equal(isi.blood_pressure, '130/80'); assert.equal(isi.spo2, '98'); assert.equal(isi.weight, '');
});
t('keluhan lama yang berbeda tidak tercampur', () => {
  const lama = { ...awal, tanggal: '2026-10-01', created_at: '2026-10-01T03:00:00Z', diagnosis: ['dx2'], nyeri: 9, objective: '- Lasegue : Positif', plan_data: { epa: ['Hot pack'], exercises: {} } };
  const r = susun([lama, { ...awal, soap_continuation: 'different' }, kini]);
  assert.ok(!/Lasegue|9\/10/.test(r.isi.pemeriksaan_fisik)); assert.ok(!/Hot pack/.test(r.isi.program_terapi_lainnya));
});
t('Objective bebas disalin, dan pasien tanpa SOAP', () => {
  const r = susun([{ ...awal, objective: '**Skala nyeri (NPRS):** 8/10.\nROM bahu terbatas ke segala arah', plan_data: null }], { vital: null });
  assert.equal(r.isi.pemeriksaan_fisik, 'Nyeri (NPRS): 8/10\nROM bahu terbatas ke segala arah'); assert.deepEqual(r.isi.program_terapi, []);
  assert.equal(susun([]), null);
});
console.log(`${n} uji lulus`);
