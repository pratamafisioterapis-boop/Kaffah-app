// Uji Detail Recap Harian (src/lib/detailRecap.js) dan tanda merah di daftarnya. Data karangan.
// Jalankan: node scripts/test-detail-recap.mjs
import assert from 'node:assert/strict';
import { langkahRecap, rincianBayar, statusBayar } from '../src/lib/detailRecap.js';
import { kosongSetelah } from '../src/lib/setelahTerapi.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const Q = { needs_soap: true, soap_done: true, total: 200000 };

t('tombol utama: TTV dulu, lalu pembayaran, lalu edit', () => {
  const r = { amount: 0, end_time: 'x' };
  assert.equal(langkahRecap(r, { ...Q, soap_done: false }, true), 'ttv');
  assert.equal(langkahRecap(r, { ...Q, soap_done: false }), 'edit'); // pembayaran masih terkunci
  assert.equal(langkahRecap(r, Q), 'bayar');
  assert.equal(langkahRecap({ ...r, payment_method: 'Cash', amount: 200000 }, Q), 'edit');
  assert.equal(langkahRecap({ ...r, package_tracking_id: 'p' }, Q), 'edit');
  assert.equal(langkahRecap({ ...r, special_type: 'free' }, Q), 'edit');
});
t('klinik tanpa SOAP-first: pembayaran ditawarkan setelah sesi selesai', () => {
  assert.equal(langkahRecap({ amount: 150000 }), 'edit');
  assert.equal(langkahRecap({ amount: 150000, end_time: 'x' }), 'bayar');
});
t('status: beli paket dibayar, memakai kuota tidak ditagih', () => {
  assert.equal(statusBayar({ package_tracking_id: 'p', is_package_purchase: true, amount: 900000, payment_method: 'Qris' }, Q), 'dibayar');
  assert.equal(statusBayar({ package_tracking_id: 'p', amount: '0' }, Q), 'paket');
  assert.equal(statusBayar({ payment_splits: [{}, {}] }, Q), 'dibayar');
  assert.equal(statusBayar({ amount: 0 }, { ...Q, soap_done: false }), 'terkunci');
});
t('rincian: diskon, barang, tips, tagihan', () => {
  const r = rincianBayar({ amount: '180000', amount_original: '200000', discount_value: '10', discount_type: 'percentage', goods_amount: 50000, tips_amount: 20000, payment_method: 'Cash' }, Q);
  assert.deepEqual([r.nominal, r.potongan, r.total, r.tagihan], [200000, 20000, 250000, null]);
  const b = rincianBayar({ amount: 0, amount_original: 0 }, Q);
  assert.deepEqual([b.nominal, b.tagihan, b.total], [200000, 200000, 200000]);
  const k = rincianBayar({ amount: 0 }, { needs_soap: true, soap_done: false, total: null });
  assert.deepEqual([k.nominal, k.tagihan, k.total], [0, null, 0]);
  assert.equal(rincianBayar({ amount: 0, amount_original: Infinity, discount_value: 100, payment_method: 'x' }).nominal, 0);
  assert.equal(rincianBayar({ amount: 150000, amount_original: 200000, payment_method: 'x' }).nominal, 150000);
});
t('merah: sesi selesai sejak 26 Des yang ukuran utamanya kosong', () => {
  const r = { recap_date: '2026-12-26', end_time: 'x' }, dx = ['Tennis elbow'];
  assert.deepEqual(kosongSetelah(r, dx, undefined), ['Nyeri']);
  assert.deepEqual(kosongSetelah(r, dx, { nyeri: 0, utama: [] }), []);
  assert.deepEqual(kosongSetelah(r, dx, { nyeri: 3, utama: null }), []);
  assert.deepEqual(kosongSetelah({ ...r, end_time: null }, dx, undefined), []);
  assert.deepEqual(kosongSetelah({ ...r, recap_date: '2026-12-25' }, dx, undefined), []);
  assert.deepEqual(kosongSetelah({ ...r, special_type: 'konsultasi' }, dx, undefined), []);
  assert.deepEqual(kosongSetelah(null, dx, undefined), []);
  assert.deepEqual(kosongSetelah(r, null, undefined), ['Nyeri']);
});
t('merah: ukuran selain nyeri ikut daftar per diagnosa', () => {
  const r = { recap_date: '2026-12-27', end_time: 'x' }, dx = ['Stroke with hemiparesis'];
  assert.deepEqual(kosongSetelah(r, dx, { nyeri: 2, utama: [] }), ['Berjalan di rumah']);
  assert.deepEqual(kosongSetelah(r, dx, { nyeri: null, utama: [{ kunci: 'aktivitas', dx: dx[0], nilai: { teks: 'Berjalan di rumah', status: 'bantu' } }] }), []);
});
console.log(`${n} uji lulus`);
