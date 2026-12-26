// Dosis latihan di klinik: percobaan vs rumah, istirahat antar set, dan pengaturan timer yang disimpan.
import assert from 'node:assert/strict';
import { barisJeda, contohDosis, latihanKlinik, pakaiTimer, samaDenganRumah, tidakBerubah, timerUntuk } from '../src/lib/latihanKlinik.js';
import { isHoldExercise, jedaSet, parseDose, sanitizeTimerCfg } from '../src/lib/exerciseTimer.js';

let n = 0; const uji = (nama, f) => { f(); n += 1; console.log('ok', nama); };
const iso = (x = {}) => latihanKlinik({ exercise_id: 'A', exercise_type: 'isotonic', dose: '3 x 10', timer: null, ...x });
const tahan = (x = {}) => latihanKlinik({ exercise_id: 'B', exercise_type: 'isometric', dose: '5 kali x tahan 15 detik, 2 set', timer: null, ...x });

uji('tanpa percobaan memakai dosis rumah', () => { const e = iso(); assert.equal(e.dose, '3 x 10'); assert.equal(e.percobaan, false); });
uji('percobaan dipakai di klinik, dosis rumah tetap terbaca', () => {
  const e = iso({ clinic_dose: '3 x 12', clinic_timer: { setRest: 60 } });
  assert.equal(e.dose, '3 x 12'); assert.equal(e.rumah.dose, '3 x 10'); assert.equal(e.percobaan, true); assert.equal(jedaSet(e.timer), 60);
});
uji('istirahat antar set isotonik: bawaan 45, bisa diubah', () => {
  const e = iso(); assert.deepEqual(barisJeda(e, e.dose).map((b) => [b.kunci, b.nilai]), [['setRest', 45]]);
  assert.equal(timerUntuk(e, '3 x 10'), null); assert.deepEqual(timerUntuk(e, '3 x 12', { setRest: 90 }), { setRest: 90 });
  assert.deepEqual(timerUntuk(iso({ timer: { setRest: 90 } }), '4 x 10'), { setRest: 90 }); // mengubah set tidak menghapus istirahatnya
});
uji('satu set tidak punya istirahat antar set', () => assert.deepEqual(barisJeda(iso(), '10 kali'), []));
uji('pengaturan timer lama milik latihan tahan tidak dibaca sebagai istirahat isotonik', () => assert.equal(jedaSet({ prepare: 5, work: 30, setRest: 30 }), 45));
uji('istirahat 0 dan di luar batas', () => { assert.equal(jedaSet({ setRest: 0 }), 0); assert.equal(jedaSet({ setRest: 999 }), 300); assert.equal(jedaSet(null), 45); assert.equal(jedaSet({ setRest: null }), 45); });
uji('istirahat saja bukan pengaturan timer', () => { assert.equal(sanitizeTimerCfg({ setRest: 60 }), null); assert.equal(isHoldExercise(null, '3 x 10', { setRest: 60 }), false); });
uji('latihan tahan: angka mengikuti dosis, istirahat mengikuti yang diatur', () => {
  const e = tahan(); assert.deepEqual(barisJeda(e, e.dose).map((b) => [b.kunci, b.label, b.nilai]), [['rest', 'Istirahat antarulangan', 3], ['setRest', 'Istirahat antarset', 30]]);
  assert.equal(timerUntuk(e, '5 kali x tahan 20 detik, 2 set'), null); // tidak diatur = ikut dosis
  const t = timerUntuk(e, '5 kali x tahan 20 detik, 2 set', { setRest: 60 }); assert.equal(t.work, 20); assert.equal(t.cycles, 5); assert.equal(t.sets, 2); assert.equal(t.setRest, 60);
  const e2 = tahan({ timer: t }), t2 = timerUntuk(e2, '5 kali x tahan 10 detik, 2 set'); assert.equal(t2.work, 10); assert.equal(t2.setRest, 60);
});
uji('3 x 30 detik: jedanya antar set, dan ikut dosis bila belum diatur', () => {
  const e = tahan({ dose: '3 x 30 detik' }); assert.deepEqual(barisJeda(e, e.dose).map((b) => b.label), ['Istirahat antarset']);
  assert.equal(barisJeda(e, '3 x 60 detik')[0].nilai, parseDose('3 x 60 detik').rest);
});
uji('timer yang diatur manual dan dosis yang tidak terbaca tidak hilang saat hanya istirahat diubah', () => {
  const t = { prepare: 5, work: 40, rest: 10, cycles: 4, sets: 2, setRest: 30, cooldown: 0, reps: 0 }, e = tahan({ dose: 'With band', timer: t });
  assert.deepEqual(timerUntuk(e, 'With band', { rest: 20 }), { ...t, rest: 20 }); assert.deepEqual(timerUntuk(e, 'With band'), t);
});
uji('kembali sama dengan rumah bukan percobaan', () => {
  const e = iso({ clinic_dose: '3 x 12' }); assert.equal(samaDenganRumah(e, '3 x 10', null), true); assert.equal(samaDenganRumah(e, '3 x 10', { setRest: 60 }), false);
  assert.equal(tidakBerubah(e, '3 x 12', null), true);
});
uji('contoh dosis hanya bila angkanya belum terbaca, beban dibawa', () => {
  assert.deepEqual(contohDosis(iso(), '3 x 10'), []); assert.deepEqual(contohDosis(iso(), '3 x 45 detik'), []); assert.deepEqual(contohDosis(tahan(), '10 menit'), []);
  assert.equal(contohDosis(iso(), 'dumble 2,5 kg')[0], '3 x 10, beban 2,5 kg'); assert.equal(contohDosis(tahan(), '2 set')[0], '10 kali x tahan 5 detik');
  contohDosis(tahan(), '5kg').forEach((d) => assert.ok(pakaiTimer(tahan(), d) && parseDose(d).work > 0));
});
console.log(`${n} lolos`);
