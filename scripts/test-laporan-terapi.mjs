// Uji isi laporan terapi pasien (src/lib/laporanTerapi/isi.js) dan daftar gambarnya. Data karangan.
// Jalankan: node scripts/test-laporan-terapi.mjs
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { artiHasil, gerakNormal, pilahSaran, susunLaporan } from '../src/lib/laporanTerapi/isi.js';
import { GAMBAR_DIAGNOSA, gambarDiagnosa } from '../src/lib/ilustrasiKasus/gambar.js';
import { infoBagian } from '../src/lib/bagianDiagnosa.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const S = 'Pasien datang dengan keluhan nyeri pada bahu kanan yang dirasakan sejak 3 bulan yang lalu.';
const soap = (tanggal, nyeri, sudut, lain = {}) => ({ tanggal, created_at: `${tanggal}T03:00:00Z`, nyeri, diagnosis: ['Frozen shoulder'], soap_continuation: 'same', subjective: S, objective: `- Fleksi bahu kanan : ${sudut} derajat, nyeri Ada\n- Empty can : Negatif`, ...lain });

t('kunjungan pertama: tanpa pembanding', () => {
  const r = susunLaporan({ riwayat: [soap('2026-12-23', 6, 95, { ini: true })], kunjungan: ['2026-12-23'], goals: [{ text: 'Nyeri turun' }, { text: ' ' }] });
  assert.equal(r.label, 'Kunjungan pertama');
  assert.deepEqual(r.nyeri, { kini: 6, awal: null });
  assert.equal(r.adaAwal, false);
  assert.deepEqual([r.membaik, r.target], [[], ['Nyeri turun']]);
  assert.equal(r.hasil.find((h) => /Fleksi/.test(h.label)).arti, 'Normalnya sekitar 180°.');
  assert.equal(r.hasil.find((h) => /Empty/.test(h.label)).normal, true);
});
t('kunjungan lanjutan: awal dibanding hari ini, kunjungan tanpa SOAP ikut dihitung', () => {
  const r = susunLaporan({ riwayat: [soap('2026-12-15', 6, 95), soap('2026-12-23', 3, 140, { ini: true }), soap('2026-12-19', 5, 120)], kunjungan: ['2026-12-15', '2026-12-17', '2026-12-19', '2026-12-23'] });
  assert.equal(r.label, 'Kunjungan ke-4');
  assert.deepEqual(r.nyeri, { kini: 3, awal: 6 });
  assert.deepEqual(r.membaik, ['Nyeri turun dari 6/10 menjadi 3/10', 'Fleksi bahu kanan: dari 95° menjadi 140°']);
});
t('laporan kunjungan lama tidak memuat kunjungan sesudahnya', () => {
  const r = susunLaporan({ riwayat: [soap('2026-12-15', 6, 95), soap('2026-12-23', 3, 140), soap('2026-12-19', 5, 120, { ini: true })], kunjungan: ['2026-12-15', '2026-12-19'] });
  assert.equal(r.ke, 2);
  assert.deepEqual(r.nyeri, { kini: 5, awal: 6 });
});
t('nyeri naik tidak disebut membaik; nyeri kosong tidak ditampilkan', () => {
  assert.deepEqual(susunLaporan({ riwayat: [soap('2026-12-15', 3, 95), soap('2026-12-19', 7, 95, { ini: true })], kunjungan: [] }).membaik, []);
  assert.equal(susunLaporan({ riwayat: [soap('2026-12-15', 3, 95), soap('2026-12-19', null, 95, { ini: true })], kunjungan: [] }).nyeri, null);
});
t('pemeriksaan yang tidak diulang hari ini tidak ikut', () => {
  const r = susunLaporan({ riwayat: [soap('2026-12-15', 6, 95), soap('2026-12-19', 5, 0, { ini: true, objective: '- Empty can : Positif' })], kunjungan: [] });
  assert.deepEqual(r.hasil.map((h) => h.label), ['Empty can']);
});
t('keluhan lain sebelumnya, dan riwayat yang gagal dimuat', () => {
  const ini = soap('2026-12-23', 6, 95, { ini: true, soap_continuation: null });
  assert.equal(susunLaporan({ riwayat: [ini, soap('2026-12-20', 8, 60, { diagnosis: ['Ankle sprain'] })], kunjungan: ['2026-12-20', '2026-12-23'] }).label, 'Kunjungan pertama untuk keluhan ini');
  assert.equal(susunLaporan({ riwayat: [ini], kunjungan: null }).label, '');
});
t('arti hasil: hanya yang pasti', () => {
  assert.equal(gerakNormal('Fleksi lumbal'), null);
  assert.equal(gerakNormal('Fleksi aktif lutut kiri'), 135);
  assert.equal(artiHasil({ label: 'Fleksi lumbal', kini: 'terbatas, nyeri' }), 'Gerakan belum penuh dan terasa nyeri.');
  assert.equal(artiHasil({ label: 'Ekstensi lumbal', kini: 'penuh, nyeri' }), '');
  assert.equal(artiHasil({ label: 'Kekuatan abduksi', kini: '4/5' }), 'Normalnya 5/5.');
});
t('saran dipilah menjadi lakukan, hindari, dan penutup', () => {
  const b = (text) => ({ type: 'bullet', text });
  const r = pilahSaran([b('Latihan setiap hari'), b('Hindari mengangkat beban'), b('Segera hubungi terapis bila nyeri berat')]);
  assert.deepEqual([r.lakukan, r.hindari, r.penutup], [['Latihan setiap hari'], ['Hindari mengangkat beban'], ['Segera hubungi terapis bila nyeri berat']]);
  assert.deepEqual(pilahSaran([{ type: 'heading', text: 'Segera kontrol atau ke dokter bila' }, b('Demam')]).bahaya, ['Demam']);
});
t('setiap gambar diagnosa ada, dan diagnosa umum tidak punya gambar', () => {
  const folder = new URL('../public/ilustrasi-diagnosa/', import.meta.url);
  const dipakai = new Set(Object.values(GAMBAR_DIAGNOSA).map(([g, merah]) => { assert.ok(merah, g); return `${g}.jpg`; }));
  dipakai.forEach((f) => assert.ok(existsSync(new URL(f, folder)), f));
  assert.deepEqual(readdirSync(folder).filter((f) => !dipakai.has(f)), []);
  ['strain', 'contusion', 'myalgia', 'doms', 'myofascial pain syndrome', 'post op fracture', 'avulsion fracture', 'post op debridement'].forEach((k) => assert.equal(gambarDiagnosa(k), null, k));
});
t('diagnosa umum: setiap bagian tubuh yang bisa dipilih punya gambar', () => {
  const kurang = ['joint stiffness', 'myofascial pain syndrome', 'myalgia', 'doms', 'strain', 'contusion', 'fracture', 'post op fracture', 'avulsion fracture', 'post op debridement']
    .flatMap((k) => infoBagian(k).daftar.filter((b) => !b.umum).map((b) => `${k} ${b.id}`)).filter((k) => !gambarDiagnosa(k));
  assert.deepEqual(kurang, []);
});
console.log(`${n} uji lolos`);
