// Uji isi pesan laporan portal pasien (supabase/functions/_shared/laporan_portal.ts). Data karangan. Jalankan: node scripts/test-laporan-portal.mjs
import assert from 'node:assert/strict';
import { berbunyi, kabarTeks } from '../supabase/functions/_shared/laporan_portal.ts';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const kabar = (jenis, isi, lain = {}) => ({ id: 'x', versi: 1, chat_id: null, message_id: null, nama: 'Sari Contoh', terapis: 'Rina Contoh', jenis, isi, ...lain });
const hari = (lain = {}) => kabar('harian', { tanggal: '2026-12-26', buka: [], total: 4, selesai: [], mulai: [], pesan: 0, keluhan: 0, ...lain });
const latihan = (lain = {}) => ({ nama: 'Bridging', detik: null, set: null, target: null, nyeri: null, catatan: null, ...lain });

t('buka portal saja', () => {
  assert.equal(kabarTeks(hari({ buka: [{ jam: '08.12', cara: 'aplikasi' }] })), '📱 Aktivitas portal, Sab 26 Des\nSari Contoh · terapis Rina Contoh\n\nBuka portal 08.12 lewat aplikasi');
  assert.match(kabarTeks(hari({ buka: [{ jam: '08.12', cara: 'aplikasi' }, { jam: '19.05', cara: 'aplikasi' }] })), /Buka portal 2 kali: 08\.12, 19\.05 lewat aplikasi$/);
  assert.match(kabarTeks(hari({ buka: [{ jam: '08.12', cara: null }, { jam: '19.05', cara: 'browser' }] })), /Buka portal 2 kali: 08\.12, 19\.05 \(browser\)$/);
});
t('latihan: rincian hanya yang ada', () => {
  const x = kabarTeks(hari({ selesai: [latihan(), latihan({ nama: 'Clamshell', detik: 45, set: 3, nyeri: 0 }), latihan({ nama: 'Wall sit', detik: 250, set: 2, target: 3, nyeri: 6, catatan: 'Ngilu' })], mulai: [{ nama: 'Pendulum', jam: '13.45' }] }));
  assert.match(x, /Latihan selesai 3 dari 4\n✅ Bridging\n✅ Clamshell: 3 set, 45 detik, nyeri 0\/10\n✅ Wall sit: 2 dari 3 set, 4 menit, nyeri 6\/10 ⚠️\n {5}"Ngilu"\n▶️ Pendulum: mulai 13\.45, belum ditandai selesai$/);
  assert.match(kabarTeks(hari({ total: null, selesai: [latihan()] })), /Latihan selesai 1\n/);
  assert.match(kabarTeks(hari({ total: 0, selesai: [latihan()] })), /Latihan selesai 1\n/);
});
t('keluhan dibedakan dari laporan angka saja', () => {
  const isi = { jam: '09.00', nyeri: 3, ukuran: null, keluhan: [], cerita: null };
  assert.match(kabarTeks(kabar('keluhan', isi)), /^📝 Laporan kondisi, 09\.00\n[^\n]+\n\nNyeri 3\/10$/);
  assert.match(kabarTeks(kabar('keluhan', { ...isi, nyeri: null, ukuran: 'Sesak 4/10', keluhan: ['Batuk'], cerita: 'Setelah naik tangga' })), /^📝 Keluhan pasien[\s\S]*\n\nSesak 4\/10\nBatuk\n"Setelah naik tangga"$/);
});
t('pasang aplikasi, tanpa terapis', () => assert.equal(kabarTeks(kabar('pasang', { jam: '13.42', perangkat: 'ios', cara: 'ikon' }, { terapis: null })), '📲 Aplikasi portal dipasang, 13.42\nSari Contoh\niPhone atau iPad'));
t('baris aslinya sudah dihapus: tidak ada pesan', () => assert.equal(kabarTeks(kabar('pesan', null)), null));
t('tidak melewati batas Telegram', () => assert.ok(kabarTeks(kabar('pesan', { jam: '09.00', pesan: 'a'.repeat(9000) })).length < 4096));
t('hanya pesan dan keluhan yang berbunyi', () => assert.deepEqual(['harian', 'pesan', 'keluhan', 'pasang'].map((j) => berbunyi(kabar(j, null))), [false, true, true, false]));
console.log(`${n} lolos`);
