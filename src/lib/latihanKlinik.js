// Latihan di klinik (akun terapis): dosis yang dipakai di klinik boleh berbeda dari dosis di rumah. Fungsi murni.
// Skema: supabase/migrations/20261226270000_dosis_latihan_klinik.sql dan 20261226330000_tambah_hapus_latihan_klinik.sql
import { bacaBeban, bacaDosis, tulisBeban } from './dosis.js';
import { guessExerciseType, isHoldExercise, jedaSet, parseDose, sanitizeTimerCfg } from './exerciseTimer.js';

// Istirahat antar set bawaan di klinik, ditetapkan pemilik. Portal pasien memakai bawaannya sendiri (exerciseTimer.js).
export const JEDA_ISOTONIK = 20, JEDA_TAHAN = 30;

const rapi = (t) => String(t || '').trim();

const tanpaSpasi = (t) => rapi(t).replace(/×/g, 'x').replace(/\s/g, '').toLowerCase();
/**
 * Baris program dari server -> latihan yang dijalankan di klinik. `rumah` = dosis home program, `percobaan` = memakai dosis klinik
 * (diingat dari sesi sebelumnya), `beda` = tulisannya tidak sama dengan di rumah. `lalu` = dosis terakhir di klinik yang sudah
 * digantikan dosis yang lebih baru. Latihan yang hanya ada di klinik (`hanya_klinik`) tidak punya dosis rumah.
 */
export const latihanKlinik = (e) => {
  const rumah = { dose: rapi(e.dose), timer: e.timer || null }, percobaan = !!rapi(e.clinic_dose);
  const x = { ...e, rumah, percobaan, ...(percobaan ? { dose: rapi(e.clinic_dose), timer: e.clinic_timer || null } : rumah) }, lalu = rapi(e.last_clinic?.dose);
  return { ...x, beda: percobaan && !e.hanya_klinik && tanpaSpasi(x.dose) !== tanpaSpasi(rumah.dose), lalu: !percobaan && lalu && tanpaSpasi(lalu) !== tanpaSpasi(x.dose) ? lalu : '' };
};

export const pakaiTimer = (e, dosis = e.dose, timer = e.timer) => isHoldExercise(e.exercise_type, dosis, timer);

// "3 x 30 detik" berulang setnya, "10 kali x tahan 5 detik" berulang gerakannya: jeda antarulangan tidak ikut bawaan antar set.
const adaUlangan = (d) => !!bacaDosis(d)?.some((a) => a.jenis === 'ulang');
/** Pengaturan timer latihan tahan yang belum diatur terapis. */
const bawaanTahan = (d) => {
  const c = parseDose(d);
  return { ...c, ...(c.sets > 1 ? { setRest: JEDA_TAHAN } : {}), ...(c.cycles > 1 && !adaUlangan(d) ? { rest: JEDA_TAHAN } : {}) };
};
const jedaIsotonik = (timer, d) => (timer?.setRest != null && timer.work == null ? jedaSet(timer) : guessExerciseType(d) === 'isometric' ? JEDA_TAHAN : JEDA_ISOTONIK);

/** Pengaturan timer latihan tahan bila dosisnya diganti menjadi `dosis`: angka gerak dari dosis, waktu istirahat yang sudah diatur tetap. */
const cfgTahan = (e, dosis) => {
  const lama = sanitizeTimerCfg(e.timer), baru = bawaanTahan(dosis);
  if (!lama) return baru;
  return dosis === rapi(e.dose) ? lama : { ...baru, rest: lama.rest, setRest: lama.setRest, prepare: lama.prepare, cooldown: lama.cooldown };
};

/** Latihan yang diberikan ke timer dan hitung set portal, dengan istirahat bawaan klinik yang sudah terisi. */
export const siapJalan = (e) => ({ ...e, timer: pakaiTimer(e) ? cfgTahan(e, rapi(e.dose)) : { setRest: jedaIsotonik(e.timer, e.dose) } });

/** Waktu istirahat yang bisa diatur untuk dosis ini: [{ kunci, label, nilai, mati }]. mati = hanya satu set, jadi belum terpakai. */
export const barisJeda = (e, dosis, ubahan = {}) => {
  const d = rapi(dosis), angka = bacaDosis(d) || [], punya = (j) => angka.some((a) => a.jenis === j);
  if (!pakaiTimer(e, d)) {
    if (angka.length && !punya('set')) return []; // "20 menit"
    return [{ kunci: 'setRest', label: 'Istirahat antarset', nilai: ubahan.setRest ?? jedaIsotonik(e.timer, d), mati: angka.some((a) => a.jenis === 'set' && a.nilai === 1) }];
  }
  const c = { ...cfgTahan(e, d), ...ubahan }, ulangan = punya('ulang');
  return [
    (ulangan || c.cycles > 1) && { kunci: 'rest', label: ulangan ? 'Istirahat antarulangan' : 'Istirahat antarset', nilai: c.rest, mati: c.cycles <= 1 },
    (punya('set') && ulangan || c.sets > 1) && { kunci: 'setRest', label: 'Istirahat antarset', nilai: c.setRest, mati: c.sets <= 1 },
  ].filter(Boolean);
};

/** Pengaturan yang disimpan bersama dosis baru. null = mengikuti dosis (dan istirahat bawaan). */
export const timerUntuk = (e, dosis, ubahan = {}) => {
  const d = rapi(dosis), adaUbahan = Object.keys(ubahan).length > 0;
  if (!pakaiTimer(e, d)) {
    if (ubahan.setRest != null) return { setRest: ubahan.setRest };
    return e.timer?.setRest != null && e.timer.work == null ? { setRest: e.timer.setRest } : null;
  }
  return adaUbahan || sanitizeTimerCfg(e.timer) ? { ...cfgTahan(e, d), ...ubahan } : null;
};

const sama = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b || {}).sort());
/** Dosis yang dipilih sama persis dengan dosis rumah: tidak perlu dicatat sebagai percobaan. */
export const samaDenganRumah = (e, dosis, timer) => rapi(dosis) === e.rumah.dose && sama(timer, e.rumah.timer);
/** Belum ada yang berubah dari dosis yang sedang dipakai. */
export const tidakBerubah = (e, dosis, timer) => rapi(dosis) === rapi(e.dose) && sama(timer, e.timer);

/** Contoh bentuk dosis bila angkanya belum bisa diatur dengan tombol (mis. "2 set", "With band"). Beban yang tertulis dibawa. */
export const contohDosis = (e, dosis) => {
  const angka = bacaDosis(dosis) || [], ada = (...j) => angka.some((a) => j.includes(a.jenis)), tahan = pakaiTimer(e, dosis);
  if (tahan ? ada('detik', 'menit') : ada('ulang', 'detik', 'menit')) return [];
  const beban = bacaBeban(dosis) || /\d+(?:[.,]\d+)?\s*(?:kg|lbs?)(?![a-z])/i.exec(String(dosis || ''))?.[0];
  return (tahan ? ['10 kali x tahan 5 detik', '3 x 30 detik', '10 menit'] : ['3 x 10', '3 x 12', '2 x 15']).map((d) => (beban ? tulisBeban(d, beban) : d));
};

// Pilihan angka untuk digulir. Angka besar melompat 5 supaya gulirannya pendek; angka yang sedang dipakai selalu ada.
const deret = (dari, sampai, langkah) => Array.from({ length: Math.floor((sampai - dari) / langkah) + 1 }, (_, i) => dari + i * langkah);
const ANGKA = { set: deret(1, 10, 1), ulang: deret(1, 100, 1), detik: [...deret(1, 60, 1), ...deret(65, 300, 5)], menit: deret(1, 90, 1), jeda: deret(0, 300, 5) };
export const pilihanAngka = (jenis, kini) => { const a = ANGKA[jenis]; return a.includes(kini) ? a : [...a, kini].sort((x, y) => x - y); };

// Alat beban. Ditulis di ujung dosis lewat tulisBeban ("3 x 10, beban sandbag 2 kg"), jadi ikut terbaca di portal, SOAP, dan PDF.
export const ALAT_BEBAN = [{ kunci: 'sandbag', nama: 'Sandbag', maks: 20 }, { kunci: 'barbell', nama: 'Barbell', maks: 150 }, { kunci: 'kettlebell', nama: 'Kettlebell', maks: 60 }, { kunci: 'mini band', nama: 'Mini band', tingkat: ['ringan', 'sedang', 'berat'] }];
/** { alat, kg, tingkat } dari teks dosis; `lain` = beban yang ditulis bebas ("band merah"). Tanpa beban = objek kosong. */
export const bacaAlat = (dosis) => {
  const b = bacaBeban(dosis).trim(), alat = ALAT_BEBAN.find((a) => b.toLowerCase().startsWith(`${a.kunci} `));
  if (!b) return {};
  const sisa = alat ? b.slice(alat.kunci.length + 1).trim().toLowerCase() : '', kg = /^(\d+(?:[.,]\d+)?)\s*kg$/.exec(sisa)?.[1];
  if (alat?.maks && kg) return { alat: alat.kunci, kg: Number(kg.replace(',', '.')) };
  if (alat?.tingkat?.includes(sisa)) return { alat: alat.kunci, tingkat: sisa };
  return { lain: b };
};
export const tulisKg = (n) => String(n).replace('.', ',');
/** nilai = kg, atau tingkat untuk mini band. Alat baru mulai dari yang paling ringan. */
export const tulisAlat = (dosis, kunci, nilai) => {
  const a = ALAT_BEBAN.find((x) => x.kunci === kunci);
  return tulisBeban(dosis, a ? `${kunci} ${a.tingkat ? nilai || a.tingkat[0] : `${tulisKg(nilai || 1)} kg`}` : '');
};
export const pilihanKg = (kunci, kini) => { const a = deret(0.5, ALAT_BEBAN.find((x) => x.kunci === kunci).maks, 0.5); return a.includes(kini) ? a : [...a, kini].sort((x, y) => x - y); };
