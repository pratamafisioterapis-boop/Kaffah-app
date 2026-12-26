// Uji tanda tombol PDF di Daily Recaps (src/lib/laporanTerapi/statusKirim.js). Data karangan.
// Jalankan: node scripts/test-kirim-laporan.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keadaanLaporan, pesanLaporan } from '../src/lib/laporanTerapi/statusKirim.js';
import { kosongSetelah } from '../src/lib/setelahTerapi.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const selesai = { end_time: '2026-12-26T10:00:00+08:00', recap_date: '2026-12-26' };
const k = (x) => keadaanLaporan({ recap: selesai, ...x }).kunci;

t('belum siap: tanpa SOAP, sesi berjalan, setelah terapi kosong', () => {
  assert.equal(k({ baris: null }), 'belum');
  assert.equal(k({ baris: {}, recap: { end_time: null } }), 'belum');
  const kosong = kosongSetelah(selesai, ['Low back pain'], null);
  assert.equal(k({ baris: {}, kosong }), 'belum');
  assert.match(keadaanLaporan({ recap: selesai, baris: {}, kosong }).judul, /Setelah terapi belum diisi: Nyeri/);
  assert.equal(k({ baris: {}, kosong: kosongSetelah(selesai, ['Low back pain'], { nyeri: 3, utama: [] }) }), 'siap');
});
t('sesi sebelum aturan setelah terapi berlaku tetap bisa dikirim', () => {
  const lama = { ...selesai, recap_date: '2026-12-24' };
  assert.equal(k({ recap: lama, baris: {}, kosong: kosongSetelah(lama, ['Low back pain'], null) }), 'siap');
});
t('perlu diperbaiki menahan, juga yang sudah pernah dikirim', () => {
  assert.equal(k({ baris: { ditahan: 'sisi terbalik' } }), 'ditahan');
  assert.equal(k({ baris: { ditahan: 'sisi terbalik', status: 'terkirim' } }), 'ditahan');
});
t('yang sudah dikirim tetap hijau walau setelah terapi kosong', () => assert.equal(k({ baris: { status: 'terkirim_manual' }, kosong: ['Nyeri'] }), 'terkirim'));
t('setiap status di database punya tanda', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261226250000_laporan_pdf_daily_recap.sql', import.meta.url), 'utf8');
  const daftar = [.../check \(status in \(([^)]*)\)/.exec(sql)[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  assert.equal(daftar.length, 7);
  daftar.forEach((status) => assert.notEqual(k({ baris: { status } }), 'siap', status));
});
t('pesan manual memuat tanggal dan tautan, tanpa isi klinis', () => {
  const p = pesanLaporan({ tanggal: '26 Desember 2026', url: 'https://contoh.id/r/abc123', klinik: 'Klinik Contoh' });
  assert.match(p, /tanggal 26 Desember 2026\./);
  assert.ok(p.split('\n').includes('https://contoh.id/r/abc123'));
});
console.log(`${n} uji lolos`);
