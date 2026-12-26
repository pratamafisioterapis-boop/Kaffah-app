// Dosis latihan di klinik: percobaan vs rumah, istirahat antar set, dan pengaturan timer yang disimpan.
import assert from 'node:assert/strict';
import { bacaAlat, barisJeda, contohDosis, latihanKlinik, pakaiTimer, pilihanAngka, pilihanKg, samaDenganRumah, siapJalan, tidakBerubah, timerUntuk, tulisAlat } from '../src/lib/latihanKlinik.js';
import { bacaDosis, ubahDosis } from '../src/lib/dosis.js';
import { isHoldExercise, jedaSet, parseDose, parseReps, sanitizeTimerCfg } from '../src/lib/exerciseTimer.js';

let n = 0; const uji = (nama, f) => { f(); n += 1; console.log('ok', nama); };
const iso = (x = {}) => latihanKlinik({ exercise_id: 'A', exercise_type: 'isotonic', dose: '3 x 10', timer: null, ...x });
const tahan = (x = {}) => latihanKlinik({ exercise_id: 'B', exercise_type: 'isometric', dose: '5 kali x tahan 15 detik, 2 set', timer: null, ...x });

uji('tanpa percobaan memakai dosis rumah', () => { const e = iso(); assert.equal(e.dose, '3 x 10'); assert.equal(e.percobaan, false); });
uji('percobaan dipakai di klinik, dosis rumah tetap terbaca', () => {
  const e = iso({ clinic_dose: '3 x 12', clinic_timer: { setRest: 60 } });
  assert.equal(e.dose, '3 x 12'); assert.equal(e.rumah.dose, '3 x 10'); assert.equal(e.percobaan, true); assert.equal(jedaSet(e.timer), 60);
});
uji('istirahat antar set isotonik: bawaan 20, bisa diubah', () => {
  const e = iso(); assert.deepEqual(barisJeda(e, e.dose).map((b) => [b.kunci, b.nilai, b.mati]), [['setRest', 20, false]]);
  assert.equal(timerUntuk(e, '3 x 10'), null); assert.deepEqual(timerUntuk(e, '3 x 12', { setRest: 90 }), { setRest: 90 });
  assert.deepEqual(timerUntuk(iso({ timer: { setRest: 90 } }), '4 x 10'), { setRest: 90 }); // mengubah set tidak menghapus istirahatnya
});
uji('satu set: istirahat antar set belum terpakai, durasi saja tidak punya', () => { assert.equal(barisJeda(iso(), '10 kali')[0].mati, true); assert.deepEqual(barisJeda(iso(), '20 menit'), []); assert.deepEqual(barisJeda(tahan(), '10 menit'), []); });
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
  assert.equal(barisJeda(e, '3 x 60 detik')[0].nilai, 30); assert.equal(barisJeda(e, '3 x 5 menit')[0].nilai, 30);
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
uji('istirahat bawaan yang dijalankan: isotonik 20, isometrik dan tahan 30, yang diatur terapis tetap', () => {
  const jeda = (e) => { const t = siapJalan(e).timer; return [t.rest, t.setRest]; };
  assert.equal(jedaSet(siapJalan(iso()).timer), 20); assert.equal(jedaSet(siapJalan(iso({ timer: { setRest: 45 } })).timer), 45); assert.equal(jedaSet(siapJalan(iso({ timer: { setRest: 0 } })).timer), 0);
  assert.equal(jedaSet(siapJalan(iso({ dose: '10 kali x tahan 5 detik, 3 set' })).timer), 30); // tercatat isotonik tetapi ditahan
  assert.deepEqual(jeda(tahan()), [3, 30]); assert.deepEqual(jeda(tahan({ dose: '3 x 30 detik' })), [30, 30]); assert.deepEqual(jeda(tahan({ dose: '3 x 10' })), [0, 30]);
  const t = { prepare: 5, work: 40, rest: 10, cycles: 4, sets: 2, setRest: 60, cooldown: 0, reps: 0 }; assert.deepEqual(siapJalan(tahan({ timer: t })).timer, t);
  assert.equal(jedaSet(null), 45); assert.equal(parseDose('3 x 30 detik').rest, 15); assert.equal(parseDose('3 x 10').setRest, 45); // portal pasien tidak berubah
});
uji('dosis klinik yang diingat, dan dosis terakhir yang sudah digantikan', () => {
  const lalu = { dose: '3 x 12', on: '2026-12-20' };
  assert.deepEqual([iso({ clinic_dose: '3 x 12', last_clinic: lalu })].map((e) => [e.dose, e.beda, e.lalu]), [['3 x 12', true, '']]);
  assert.deepEqual([iso({ dose: '2 x 15', last_clinic: lalu })].map((e) => [e.dose, e.beda, e.lalu]), [['2 x 15', false, '3 x 12']]);
  assert.equal(iso({ dose: '3 × 12', last_clinic: lalu }).lalu, ''); assert.equal(iso({ dose: '3 × 12', clinic_dose: '3 x 12', clinic_timer: { setRest: 40 } }).beda, false); // hanya istirahatnya berbeda
  assert.equal(iso({ hanya_klinik: true, clinic_dose: '3 x 12' }).beda, false);
});
uji('digulir: set dan ulangan tidak tertukar, kata lainnya tetap', () => {
  const baca = (t) => Object.fromEntries((bacaDosis(t) || []).map((a) => [a.jenis, a.nilai]));
  ['10 kali x 3', '10 x 3', '3 x 10', '3 x 10 per sisi', '10 kali per arah', '10 x tahan 5 detik', '10 kali x tahan 5 detik, 3 set', '3 x 30 detik per sisi', '3 x 10, beban sandbag 2 kg'].forEach((awal) => {
    const jenis = Object.keys(baca(awal));
    jenis.forEach((j) => pilihanAngka(j, baca(awal)[j]).forEach((v) => {
      const t = ubahDosis(awal, j, v), b = baca(t); assert.deepEqual(b, { ...baca(awal), [j]: v }, `${awal} ${j} ${v} -> ${t}`);
      if (b.ulang && !b.detik) { const r = parseReps(t); assert.deepEqual([r.sets, r.reps], [b.set, b.ulang], t); }
      if (/per sisi/.test(awal)) assert.ok(/per sisi/.test(t)); if (/per arah/.test(awal)) assert.ok(/per arah/.test(t));
    }));
    if (jenis.includes('ulang')) for (let s = 1; s <= 10; s += 1) for (let u = 1; u <= 30; u += 1) assert.deepEqual(baca(ubahDosis(ubahDosis(awal, 'set', s), 'ulang', u)), { ...baca(awal), set: s, ulang: u }, `${awal} ${s} ${u}`);
  });
  assert.equal(ubahDosis('10 kali per arah', 'ulang', 12), '12 kali per arah');
});
uji('pilihan angka selalu memuat angka yang sedang dipakai', () => { assert.ok(pilihanAngka('jeda', 47).includes(47)); assert.equal(pilihanAngka('detik', 62).indexOf(62), 60); assert.equal(pilihanAngka('set', 12).at(-1), 12); assert.ok(pilihanKg('sandbag', 1.25).includes(1.25)); });
uji('beban: ditulis di ujung dosis, terbaca lagi, dosis dan timer tidak ikut berubah', () => {
  assert.equal(tulisAlat('3 x 10', 'sandbag'), '3 x 10, beban sandbag 1 kg'); assert.equal(tulisAlat('3 x 10, beban sandbag 1 kg', 'kettlebell', 2.5), '3 x 10, beban kettlebell 2,5 kg');
  assert.equal(tulisAlat('3 x 10', 'mini band'), '3 x 10, beban mini band ringan'); assert.equal(tulisAlat('3 x 10, beban mini band berat', ''), '3 x 10');
  assert.deepEqual(bacaAlat('3 x 10, beban barbell 2,5 kg'), { alat: 'barbell', kg: 2.5 }); assert.deepEqual(bacaAlat('3 x 10, beban Mini band sedang'), { alat: 'mini band', tingkat: 'sedang' });
  assert.deepEqual(bacaAlat('3 x 10, beban band merah'), { lain: 'band merah' }); assert.deepEqual(bacaAlat('3 x 10, beban sandbag merah'), { lain: 'sandbag merah' }); assert.deepEqual(bacaAlat('3 x 10'), {});
  ['3 x 10', '10 kali x tahan 5 detik, 3 set', '10 menit'].forEach((d) => ['sandbag', 'barbell', 'kettlebell', 'mini band'].forEach((a) => { const b = tulisAlat(d, a); assert.deepEqual(bacaDosis(b), bacaDosis(d)); assert.deepEqual(parseDose(b), parseDose(d), b); assert.equal(isHoldExercise(null, b), isHoldExercise(null, d)); }));
});
console.log(`${n} lolos`);
