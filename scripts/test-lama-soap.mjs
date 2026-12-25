// Uji ringkasan lama pengisian SOAP (src/lib/analisaLamaSoap.js). Data karangan.
// Jalankan: node scripts/test-lama-soap.mjs
import assert from 'node:assert/strict';
import { nilaiTengah, ringkasLama, teksLama } from '../src/lib/analisaLamaSoap.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const R = (jenis, detik, disimpan, terapisId) => ({ jenis, detik, disimpan, terapisId, terapis: `Terapis ${terapisId}` });
const rows = [
  R('lanjutan', 120, '2026-12-21T01:00:00Z', 'B'), R('lanjutan', 180, '2026-12-22T01:00:00Z', 'A'), R('lanjutan', 5000, '2026-12-23T01:00:00Z', 'A'),
  R('pasien_baru', 600, '2026-12-20T17:00:00Z', 'A'), // Senin 21 Des 01:00 WITA
  R('pasien_baru', 700, '2026-12-20T15:00:00Z', null), // Minggu 20 Des 23:00 WITA
];

t('nilai tengah tidak tergeser satu form yang terbuka lama', () => { assert.equal(nilaiTengah([120, 180, 5000]), 180); assert.equal(nilaiTengah([100, 200]), 150); assert.equal(nilaiTengah([]), null); });
t('tulisan lama', () => { assert.equal(teksLama(45), '45 detik'); assert.equal(teksLama(372), '6,2 menit'); assert.equal(teksLama(null), '-'); });
t('per jenis tetap dari semua kunjungan saat jenis disaring', () => {
  const r = ringkasLama(rows, 'lanjutan');
  assert.deepEqual(r.perJenis.map((x) => [x.key, x.jumlah, x.tengah]), [['lanjutan', 3, 180], ['pasien_baru', 2, 650]]);
  assert.equal(r.jumlah, 3); assert.equal(r.tengah, 180);
  assert.deepEqual(r.perTerapis.map((x) => [x.key, x.jumlah]), [['A', 2], ['B', 1]]);
});
t('minggu dimulai Senin menurut zona klinik', () => assert.deepEqual(ringkasLama(rows).perMinggu.map((x) => [x.key, x.jumlah]), [['2026-12-14', 1], ['2026-12-21', 4]]));
t('kosong', () => { const r = ringkasLama([]); assert.equal(r.jumlah, 0); assert.equal(r.tengah, null); });
console.log(`${n} uji lulus`);
