// Uji kabar di pulau sesi terapis (src/lib/kabarPulau.js). Data karangan.
// Jalankan: node scripts/test-kabar-pulau.mjs
import assert from 'node:assert/strict';
import { ambilKabar, bacaKabar, bedaJadwal, belumHasil, cabutKabar, kabarHilang, kabari, kabarSisa, kalimatHasil, labelHasil, pasangPulau, sesiUtama } from '../src/lib/kabarPulau.js';
import { susunSetelah } from '../src/lib/setelahTerapi.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const J = (hm, h = 26) => new Date(`2026-12-${h}T${hm}:00+08:00`).getTime();
const jam = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(11, 16).replace(':', '.');
const sesi = (id, mulai, menit = 90, x = {}) => ({ id, apptId: `a${id}`, name: `Pasien ${id}`, slot: { start: J(mulai), end: J(mulai) + menit * 60000 }, recapRef: { appointment: { appointment_date: new Date(J(mulai)).toISOString(), duration_minutes: menit } },
  soapWritten: false, soapDone: false, recordId: null, setelah: null, diagnosa: [], hasTtv: false, vitals: null, apptOpen: true, soapMissingParts: ['SOAP'], soapMissing: 'SOAP', ...x });
const soap = { soapWritten: true, soapDone: true, recordId: 'r', soapMissingParts: [], soapMissing: null };

t('merah hanya setelah sesi selesai, SOAP ada, dan ukuran utamanya kosong', () => {
  const a = sesi('A', '09:00', 90, { ...soap, diagnosa: ["Bell's palsy"] });
  assert.equal(belumHasil(a, J('10:20')), false); // sudah ditagih, tetapi sesinya masih jalan
  assert.equal(belumHasil(a, J('10:31')), true);
  assert.equal(labelHasil(a, J('10:31')), 'isi gerak wajah');
  assert.equal(belumHasil({ ...a, endedAt: '2026-12-26T02:00:00Z' }, J('10:05')), true); // diakhiri lebih awal
  assert.equal(belumHasil({ ...a, soapWritten: false, recordId: null }, J('10:31')), false);
  assert.equal(belumHasil({ ...a, diagnosa: [], setelah: { nyeri: 3 } }, J('10:31')), false);
  assert.equal(labelHasil({ ...a, diagnosa: ['Low back pain', "Bell's palsy"] }, J('10:31')), 'isi 2 hasil');
});
t('urutan pil: berjalan, belum diisi, berikutnya, SOAP tertinggal', () => {
  const a = sesi('A', '09:00', 90, soap), b = sesi('B', '10:30'), c = sesi('C', '15:30');
  assert.equal(sesiUtama([a, b, c], J('10:45'), true), 1);
  assert.equal(sesiUtama([a, c], J('10:45'), true), 0);
  assert.equal(sesiUtama([{ ...a, setelah: { nyeri: 2 } }, c], J('10:45'), true), 1);
  assert.equal(sesiUtama([sesi('A', '09:00')], J('12:00'), true), 0);
  assert.equal(sesiUtama([{ ...a, setelah: { nyeri: 2 } }], J('12:00'), true), -1);
  assert.equal(sesiUtama([], J('12:00'), true), -1);
});
t('kalimat hasil mengikuti ukuran utama', () => {
  const k = (s, awal, dx) => kalimatHasil(susunSetelah(s, awal), dx);
  assert.deepEqual(k({ nyeri: 3 }, { nyeri: 6 }, []), { judul: 'Nyeri 6 jadi 3', ikon: 'turun' });
  assert.deepEqual(k({ nyeri: 7 }, { nyeri: 6 }, []), { judul: 'Nyeri 6 jadi 7', ikon: 'cek' });
  assert.deepEqual(k({ nyeri: 6 }, { nyeri: 6 }, []), { judul: 'Nyeri tetap 6', ikon: 'cek' });
  assert.deepEqual(k({ nyeri: 0 }, { nyeri: null }, []), { judul: 'Nyeri 0', ikon: 'cek' });
  const w = (v) => [{ kunci: 'wajah', dx: "Bell's palsy", nilai: v }], semua = (x) => ({ alis: x, mata: x, senyum: x, pipi: x, cucu: x });
  assert.equal(k({ utama: w({ ...semua(1), mata: 2 }) }, { utama: w(semua(1)) }, ["Bell's palsy"]).judul, '1 gerakan wajah membaik');
  assert.equal(k({ utama: w(semua(1)), nyeri: 1 }, { utama: w(semua(1)), nyeri: 4 }, ["Bell's palsy"]).judul, 'Hasil gerak wajah tersimpan');
  assert.equal(k({ utama: [{ kunci: 'aktivitas', dx: 'Stroke', nilai: { teks: 'Berjalan di rumah', status: 'bantuan' } }] }, { utama: [{ kunci: 'aktivitas', dx: 'Stroke', nilai: null }] }, ['Stroke']).judul.startsWith('Berjalan di rumah: '), true);
});
t('booking baru, pindah jam, dan tensi; perbuatan sendiri tidak dikabarkan', () => {
  const a = sesi('A', '09:00'), o = { oleh: 'saya', jam };
  const beda = (l, b) => bedaJadwal(l, b, o);
  assert.deepEqual(beda([a], [a, sesi('C', '15:30')]).kabar.map((k) => [k.nada, k.judul, k.isi]), [['biru', 'Booking baru 15.30', 'Pasien C, hari ini']]);
  assert.deepEqual(beda([a], [a, sesi('C', '15:30', 90, { oleh: 'saya' })]).kabar, []);
  assert.deepEqual(beda([a], [a, sesi('C', '15:30', 90, { pindahan: true })]).kabar[0].judul, 'Pasien C pindah ke 15.30');
  assert.deepEqual(beda([a], [sesi('A', '10:30')]).kabar.map((k) => [k.nada, k.judul, k.isi]), [['oranye', 'Pasien A pindah ke 10.30', 'Sebelumnya 09.00']]);
  const ttv = { hasTtv: true, vitals: { systolic: 120, diastolic: 80, recorded_by: 'admin' } };
  assert.deepEqual(beda([a], [{ ...a, ...ttv }]).kabar.map((k) => [k.judul, k.isi]), [['Tensi sudah diisi admin', 'Pasien A, 120/80']]);
  assert.deepEqual(beda([a], [{ ...a, ...ttv, vitals: { ...ttv.vitals, recorded_by: 'saya' } }]).kabar, []);
  assert.deepEqual(beda([{ ...a, ...ttv }], [{ ...a, ...ttv }]).kabar, []);
  const tiga = beda([], [a, sesi('B', '10:30'), sesi('C', '15:30')]).kabar;
  assert.deepEqual(tiga.map((k) => [k.judul, k.isi]), [['3 booking baru hari ini', '09.00, 10.30, 15.30']]);
  assert.deepEqual(beda([a, sesi('C', '15:30')], [a]).hilang.map((s) => s.id), ['C']);
});
t('sesi yang hilang: batal, pindah hari, pindah terapis, atau tidak dikabarkan', () => {
  const c = sesi('C', '15:30'), o = { oleh: 'saya', therapistId: 't1', hari: '2026-12-26', now: J('11:00'), ymd: (x) => new Date(new Date(x).getTime() + 8 * 3600000).toISOString().slice(0, 10), hariJam: () => 'Senin 28 Des 10.00', jam };
  const a = (x) => ({ status: 'confirmed', therapist_id: 't1', appointment_date: new Date(J('15:30')).toISOString(), action_by: 'admin', ...x });
  const h = (x, p = {}) => { const k = kabarHilang(c, x, { ...o, ...p }); return k && [k.judul, k.isi]; };
  assert.deepEqual(h(a({ status: 'cancelled' })), ['Pasien C batal 15.30', 'Slotnya kosong lagi']);
  assert.deepEqual(h(null), ['Pasien C batal 15.30', 'Slotnya kosong lagi']);
  assert.deepEqual(h(a({ status: 'cancelled' }), { now: J('18:00') }), ['Pasien C batal 15.30', 'Sesi hari ini']);
  assert.equal(h(a({ status: 'cancelled', action_by: 'saya' })), null);
  assert.deepEqual(h(a({ status: 'rescheduled', appointment_date: new Date(J('10:00', 28)).toISOString() })), ['Pasien C pindah hari', 'Jadi Senin 28 Des 10.00']);
  assert.deepEqual(h(a({ therapist_id: 't2' })), ['Pasien C pindah terapis', 'Sesi 15.30 ditangani terapis lain']);
  assert.equal(h(a({})), null);
});
t('sisa 10 menit diingatkan sekali, hanya bila SOAP belum lengkap', () => {
  const b = sesi('B', '09:00'), sudah = new Set();
  assert.deepEqual(kabarSisa([b], J('10:15'), sudah), []);
  assert.deepEqual(kabarSisa([b], J('10:20'), sudah).map((k) => [k.nada, k.judul, k.isi, k.ke]), [['oranye', 'Sisa 10 menit', 'SOAP Pasien B belum selesai', 'soap']]);
  assert.deepEqual(kabarSisa([b], J('10:25'), sudah), []);
  assert.deepEqual(kabarSisa([{ ...b, ...soap }], J('10:25'), new Set()), []);
  assert.deepEqual(kabarSisa([{ ...b, apptOpen: false }], J('10:25'), new Set()), []);
  assert.equal(kabarSisa([{ ...b, soapWritten: true, soapMissingParts: ['TTV'], soapMissing: 'TTV' }], J('10:25'), new Set())[0].isi, 'TTV Pasien B belum diisi');
});
t('antrean: tanpa pulau ditolak, hasil sendiri didahulukan, merah tinggal sampai dicabut', () => {
  assert.equal(kabari({ id: 'x' }), false);
  const lepas = pasangPulau();
  assert.equal(kabari({ id: 'booking' }), true); kabari({ id: 'gagal', tetap: true, depan: true }); kabari({ id: 'booking' });
  assert.deepEqual(bacaKabar().antre.map((k) => k.id), ['gagal', 'booking']);
  ambilKabar('gagal'); assert.deepEqual([bacaKabar().antre.length, bacaKabar().merah.length], [1, 1]);
  kabari({ id: 'gagal', tetap: true }); assert.equal(bacaKabar().merah.length, 1);
  cabutKabar('gagal'); assert.deepEqual([bacaKabar().antre.map((k) => k.id), bacaKabar().merah], [['booking'], []]);
  lepas(); assert.deepEqual(bacaKabar(), { antre: [], merah: [] });
});
console.log(`${n} uji lolos`);
