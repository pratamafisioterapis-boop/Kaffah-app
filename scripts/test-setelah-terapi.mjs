// Uji hasil setelah terapi (src/lib/setelahTerapi.js) dan pengaruhnya ke sesi berikutnya. Data karangan.
// Jalankan: node scripts/test-setelah-terapi.mjs
import assert from 'node:assert/strict';
import { periksaSetelah, statusSetelah, susunSetelah, tulisSetelah, waktuSetelah } from '../src/lib/setelahTerapi.js';
import { bacaTemuan, keadaanLalu } from '../src/lib/temuanSoap.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const O = '- Fleksi lumbal : 40 derajat, nyeri Ada\n- Lasegue : Positif pada 45 derajat\n**Skala nyeri (NPRS):** 6/10.';
const [fleksi, lasegue] = bacaTemuan(O);
const teks = tulisSetelah([{ kini: { ...fleksi, nilai: 60, nyeri: false }, awal: fleksi }, { kini: { ...lasegue, nilai: 'Negatif', derajat: null }, awal: lasegue }]);

t('teks temuan memakai bentuk Objective dan terbaca lagi', () => {
  assert.equal(teks, '- Fleksi lumbal : 60 derajat, nyeri Tidak ada (sebelumnya 40 derajat, nyeri Ada)\n- Lasegue : Negatif (sebelumnya Positif pada 45 derajat)');
  assert.deepEqual(bacaTemuan(teks).map((x) => [x.key, x.nilai]), [['fleksi lumbal', 60], ['lasegue', 'Negatif']]);
});
t('sebelum dan sesudah untuk PDF (dengan Objective) dan portal (tanpa Objective) sama', () => {
  const s = { nyeri: 3, sistolik: 118, diastolik: 78, temuan: teks };
  const pdf = susunSetelah(s, { nyeri: 6, objective: O, sistolik: 130, diastolik: 80 });
  assert.deepEqual(pdf.map((b) => [b.label, b.awal, b.kini, b.arah]), [
    ['Nyeri', '6/10', '3/10', 'baik'], ['Tekanan darah', '130/80', '118/78 mmHg', ''], ['Fleksi lumbal', '40°, nyeri', '60°', 'baik'], ['Lasegue', 'positif (45°)', 'negatif', 'baik']]);
  const portal = susunSetelah({ nyeri: 3, temuan: teks }, { nyeri: 6 });
  assert.deepEqual(portal.map((b) => [b.label, b.awal, b.kini]), pdf.filter((b) => b.label !== 'Tekanan darah').map((b) => [b.label, b.awal, b.kini]));
  assert.deepEqual(susunSetelah(null, {}), []);
  assert.deepEqual(susunSetelah({ nyeri: 0 }, {}).map((b) => [b.awal, b.kini, b.arah]), [['', '0/10', '']]);
});
t('nilai setelah terapi menjadi nilai awal sesi berikutnya, nyeri sebelum terapi tidak berubah', () => {
  const lalu = keadaanLalu([{ objective: O, subjective: '', created_at: '2026-12-26', setelah: { nyeri: 3, temuan: teks } }, { objective: '- Fleksi lumbal : 20 derajat', created_at: '2026-12-20' }]);
  const f = lalu.temuan.find((x) => x.key === 'fleksi lumbal');
  assert.deepEqual([f.nilai, f.sesudah, f.usang], [60, true, false]);
  assert.equal(lalu.temuan.length, 2);
  assert.equal(keadaanLalu([{ objective: O, setelah: [] }]).temuan[0].nilai, 40);
});
t('isian: nyeri wajib, tensi opsional tapi berpasangan dan wajar', () => {
  assert.match(periksaSetelah({ nyeri: null, sistolik: '', diastolik: '' }), /Nyeri/);
  assert.equal(periksaSetelah({ nyeri: 0, sistolik: '', diastolik: '' }), null);
  assert.equal(periksaSetelah({ nyeri: 2, sistolik: '120', diastolik: '80' }), null);
  ['120|', '|80', '80|120', '400|80', '120|5', '120.5|80'].forEach((x) => { const [a, b] = x.split('|'); assert.ok(periksaSetelah({ nyeri: 2, sistolik: a, diastolik: b }), x); });
});
t('kapan ditagih: 20 menit sebelum sesi 90 menit berakhir, atau begitu sesi diakhiri', () => {
  const mulai = Date.parse('2026-12-26T01:00:00Z'), s = { soapWritten: true, recordId: 'x', recapRef: { appointment: { appointment_date: new Date(mulai).toISOString(), duration_minutes: 60 } } };
  assert.equal(waktuSetelah(s), mulai + 70 * 60000);
  assert.equal(statusSetelah(s, mulai + 69 * 60000), 'nanti');
  assert.equal(statusSetelah(s, mulai + 70 * 60000), 'isi');
  assert.equal(statusSetelah({ ...s, endedAt: new Date(mulai + 30 * 60000).toISOString() }, mulai + 31 * 60000), 'isi');
  assert.equal(statusSetelah({ ...s, setelah: { nyeri: 2 } }, mulai), 'sudah');
  assert.equal(statusSetelah({ ...s, soapWritten: false }, mulai + 9e6), null);
});
console.log(`${n} uji lulus`);
