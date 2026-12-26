// Uji aturan isian Plan (src/lib/planSoap.js). Contoh dosisnya bentuk yang benar-benar dipakai di SOAP.
// Jalankan: node scripts/test-plan-soap.mjs
import assert from 'node:assert/strict';
import { ALASAN_TANPA_LATIHAN, alasanSah, durasiKetuk, durasiSah, kurangPlan, planSalinan, rapikanDurasi, rapikanPlan, saranTampil, tanpaDurasi, tindakanBawaan } from '../src/lib/planSoap.js';
import { suggestGoals } from '../src/lib/goalSuggestions.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const ex = { KN01: true };
const target = [{ id: 'g1', text: 'Naik tangga tanpa nyeri', progress: 0 }];

t('durasi yang dipakai terapis dikenali', () => {
  ['15 menit', '2x15 menit', '2x15', '15 menit (Knee)', 'pada lutut 10 menit', '10 menjt', '2000 shot'].forEach((d) => assert.ok(durasiSah(d), d));
  ['', null, undefined, 'Betis', 'Setelah exercise', '0 menit', '-'].forEach((d) => assert.ok(!durasiSah(d), String(d)));
});
t('tombol ketuk hanya untuk durasi polos', () => {
  assert.deepEqual(['15 menit', '15 menit ', '10', '5 menit'].map(durasiKetuk), [15, 15, 10, 5]);
  assert.deepEqual(['25 menit', '2x15 menit', '15 menit (Knee)', '', null].map(durasiKetuk), [null, null, null, null, null]);
});
t('angka saja menjadi menit, teks lain dibiarkan', () => assert.deepEqual(['12', ' 2x15 menit ', '2000 shot', ''].map(rapikanDurasi), ['12 menit', '2x15 menit', '2000 shot', '']));
t('SOAP baru: durasi tiap modalitas dan target wajib', () => {
  assert.deepEqual(kurangPlan(null).map((k) => k.id), ['latihan', 'target']);
  assert.deepEqual(kurangPlan({ epa: ['TENS'], dose: {}, exercises: ex, goals: target }), [{ id: 'durasi', teks: 'durasi TENS' }]);
  assert.equal(kurangPlan({ epa: ['TENS', 'IR', 'US'], dose: { US: '5 menit' }, exercises: ex, goals: target })[0].teks, 'durasi 2 modalitas');
  assert.deepEqual(kurangPlan({ epa: ['TENS'], dose: { TENS: '15 menit' }, exercises: ex, goals: target }), []);
});
t('manual therapy dan latihan tidak ditagih durasinya', () => assert.deepEqual(kurangPlan({ manual: ['Myofascial release'], exercises: { KN01: true }, goals: target }), []));
t('target yang kosong atau asal belum dihitung', () => {
  ['', '  ', '-', 'ok', '100'].forEach((text) => assert.equal(kurangPlan({ exercises: ex, goals: [{ id: 'a', text }] }).length, 1, text));
  assert.equal(rapikanPlan({ epa: [], goals: [...target, { id: 'b', text: ' ' }] }).goals.length, 1);
  assert.equal(rapikanPlan(null), null);
});
t('edit SOAP lama: yang sudah kosong tidak ditagih, yang baru dihapus atau ditambah ditagih', () => {
  const lama = { epa: ['TENS'], dose: {} };
  assert.deepEqual(kurangPlan(lama, lama), []);
  assert.deepEqual(kurangPlan({ epa: ['TENS', 'IR'], dose: {} }, lama).map((k) => k.teks), ['durasi IR']);
  assert.deepEqual(kurangPlan({ epa: [] }, { epa: [], goals: target }).map((k) => k.id), ['target']);
  assert.deepEqual(kurangPlan(null, null), []);
});
t('latihan wajib, atau alasan belum diberi latihan', () => {
  assert.deepEqual(kurangPlan({ exercises: { KN01: false }, goals: target }).map((k) => k.id), ['latihan']);
  ALASAN_TANPA_LATIHAN.forEach((a) => assert.deepEqual(kurangPlan({ tanpa_latihan: a, goals: target }), [], a));
  ['', ' ', '-', 'ya', '...'].forEach((a) => assert.ok(!alasanSah(a), a));
  const lama = { goals: target };
  assert.deepEqual(kurangPlan(lama, lama), []); // SOAP lama tanpa latihan tidak ditagih
  assert.deepEqual(kurangPlan({ goals: target }, { exercises: ex, goals: target }).map((k) => k.id), ['latihan']);
});
t('alasan tidak terbawa ke sesi berikutnya, dan hilang begitu ada latihan', () => {
  const pd = { epa: ['TENS'], dose: { TENS: '15 menit' }, exercises: {}, tanpa_latihan: 'Nyeri masih berat' };
  assert.equal('tanpa_latihan' in planSalinan(pd), false);
  assert.equal(rapikanPlan({ ...pd, exercises: ex }).tanpa_latihan, undefined);
  assert.equal(rapikanPlan({ ...pd, tanpa_latihan: ' - ' }).tanpa_latihan, undefined);
  assert.equal(rapikanPlan(pd).tanpa_latihan, 'Nyeri masih berat');
});
t('dua diagnosa: saran bergantian, tanpa dobel', () => {
  const a = { epa: ['TENS', 'US', 'IR', 'ESWT'] }, b = { epa: ['IR', 'TENS', 'Cold pack', 'Hot pack'] };
  assert.deepEqual(saranTampil([a], 'epa'), ['TENS', 'US', 'IR', 'ESWT']);
  assert.deepEqual(saranTampil([a, b], 'epa'), ['TENS', 'IR', 'US', 'Cold pack', 'ESWT', 'Hot pack']);
  assert.deepEqual(saranTampil(null, 'manual'), []);
  assert.deepEqual(tanpaDurasi({ epa: 'rusak' }), []);
});
t('selalu ada saran target, juga bila S dan O tidak terbaca', () => {
  assert.ok(suggestGoals({ subjective: 'recovery', objective: '', diagnoses: [] }).length >= 2);
  assert.ok(suggestGoals({ diagnoses: ['Knee osteoarthritis'] }).length >= 2);
});
t('sesi lanjutan: saran target nyeri memakai angka hari ini saja', () => {
  const s = suggestGoals({
    subjective: 'Pasien datang dengan keluhan nyeri lutut kanan saat naik tangga.',
    objective: 'Update Kondisi: nyeri sekarang 4/10\n**Skala nyeri (NPRS):** 6/10\nPemeriksaan Gerak\n- Fleksi lutut : 100 derajat, nyeri Ada',
    diagnoses: ['Knee osteoarthritis'],
  });
  assert.ok(s.some((x) => /dari 4\/10/.test(x)));
  assert.ok(!s.some((x) => /dari 6\/10/.test(x)));
});
t('salinan sesi lalu: jawaban aktivitas dan cara menghitung target tidak ikut', () => {
  const lalu = { epa: ['TENS'], goals: [{ ...target[0], progress: 80, cara: 'koreksi', hitung: 67 }], aktivitas: [{ dx: 'low back pain', teks: 'Duduk lama', status: 'sulit', ukur: '10 sampai 30 menit', tingkat: 1, dari: 3 }] };
  const asli = structuredClone(lalu);
  assert.deepEqual(planSalinan(lalu), { epa: ['TENS'], goals: [{ ...target[0], progress: 80 }], aktivitas: [{ dx: 'low back pain', teks: 'Duduk lama', status: '' }] });
  assert.deepEqual(lalu, asli);
});
const lalu = { epa: ['TENS', 'US'], manual: ['Massage'], dose: { TENS: '10 menit', US: '' }, exercises: { KN01: true }, exDose: {}, exFreq: { KN01: { x: 2 } }, goals: target, notes: 'x' };
const LIB = { KN01: { n: 'Quad set', d: '3 x 10' } };
t('tindakan bawaan: yang bukan pilihan tindakan tidak menghapus konfirmasi', () => {
  const sama = (kini, asal = [lalu], lib = LIB) => assert.ok(tindakanBawaan(kini, asal, lib));
  sama(structuredClone(lalu));
  sama(lalu, [lalu], {}); // katalog belum dimuat
  sama({ ...lalu, epa: ['US', 'TENS'], nebulizer: {}, exTimer: {}, exercises: { KN01: true, KN02: false } }); // bentuk dari editor Plan
  sama({ ...lalu, dose: { TENS: '10 menit', US: '5 menit' } }); // durasi yang kosong wajib diisi
  sama({ ...lalu, exDose: { KN01: '3 x 10' } }); // dosis katalog ditulis lengkap
  sama({ ...lalu, goals: [], notes: 'y', aktivitas: [{}], tanpa_latihan: 'Nyeri berat' });
  sama({ notes: 'Plan lama' }, [{ notes: 'Plan lama' }]);
});
t('tindakan dipilih terapis: konfirmasi tidak perlu', () => {
  const beda = (kini, asal = [lalu]) => assert.ok(!tindakanBawaan(kini, asal, LIB));
  beda({ ...lalu, epa: ['TENS'] });
  beda({ ...lalu, epa: ['TENS', 'US', 'IR'] });
  beda({ ...lalu, manual: [] });
  beda({ ...lalu, dose: { TENS: '15 menit', US: '' } });
  beda({ ...lalu, dose: { TENS: '', US: '' } });
  beda({ ...lalu, dose: { ...lalu.dose, Massage: '10 menit' } });
  beda({ ...lalu, exercises: {} });
  beda({ ...lalu, exercises: { KN01: true, KN02: true } });
  beda({ ...lalu, exDose: { KN01: '3 x 12' } });
  beda({ ...lalu, exFreq: {} });
  beda({ ...lalu, epa: ['TENS', 'US', 'Nebulizer'] });
  beda(lalu, [null, undefined]);
  beda({ epa: ['TENS'], dose: { TENS: '10 menit' } }, [{ notes: 'Plan lama' }]);
});
t('saran dan Plan lama yang dimasukkan aplikasi tetap bawaan', () => {
  const saran = { ...lalu, exercises: { KN01: true, KN02: true } };
  assert.ok(tindakanBawaan(saran, [lalu, saran], LIB));
  assert.ok(tindakanBawaan(lalu, [lalu, saran], LIB));
  assert.ok(!tindakanBawaan({ ...saran, epa: ['TENS'] }, [lalu, saran], LIB));
});
console.log(`${n} uji lolos`);
