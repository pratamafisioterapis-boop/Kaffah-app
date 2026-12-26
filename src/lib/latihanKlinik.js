// Latihan di klinik (akun terapis): dosis yang dipakai di klinik boleh berbeda dari dosis di rumah. Fungsi murni.
// Skema: supabase/migrations/20261226270000_dosis_latihan_klinik.sql
import { bacaDosis, tulisBeban } from './dosis.js';
import { isHoldExercise, jedaSet, parseDose, sanitizeTimerCfg } from './exerciseTimer.js';

const rapi = (t) => String(t || '').trim();

/** Baris program dari server -> latihan yang dijalankan di klinik. `rumah` = dosis home program, `percobaan` = dosis klinik berbeda. */
export const latihanKlinik = (e) => {
  const rumah = { dose: rapi(e.dose), timer: e.timer || null };
  const percobaan = !!rapi(e.clinic_dose);
  return { ...e, rumah, percobaan, ...(percobaan ? { dose: rapi(e.clinic_dose), timer: e.clinic_timer || null } : rumah) };
};

export const pakaiTimer = (e, dosis = e.dose, timer = e.timer) => isHoldExercise(e.exercise_type, dosis, timer);

/** Pengaturan timer latihan tahan bila dosisnya diganti menjadi `dosis`: angka gerak dari dosis, waktu istirahat yang sudah diatur tetap. */
const cfgTahan = (e, dosis) => {
  const lama = sanitizeTimerCfg(e.timer);
  if (dosis === rapi(e.dose)) return lama || parseDose(dosis);
  const baru = parseDose(dosis);
  return lama ? { ...baru, rest: lama.rest, setRest: lama.setRest, prepare: lama.prepare, cooldown: lama.cooldown } : baru;
};

/** Waktu istirahat yang bisa diatur untuk dosis ini: [{ kunci, label, nilai }]. */
export const barisJeda = (e, dosis, ubahan = {}) => {
  const d = rapi(dosis);
  if (!pakaiTimer(e, d)) {
    const set = bacaDosis(d)?.find((a) => a.jenis === 'set')?.nilai;
    return set === 1 ? [] : [{ kunci: 'setRest', label: 'Istirahat antarset', nilai: ubahan.setRest ?? jedaSet(e.timer) }];
  }
  const c = { ...cfgTahan(e, d), ...ubahan };
  const ulangan = !!bacaDosis(d)?.some((a) => a.jenis === 'ulang'); // "3 x 30 detik": yang berulang adalah setnya
  return [
    c.cycles > 1 && { kunci: 'rest', label: ulangan ? 'Istirahat antarulangan' : 'Istirahat antarset', nilai: c.rest },
    c.sets > 1 && { kunci: 'setRest', label: 'Istirahat antarset', nilai: c.setRest },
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
  const beban = /\d+(?:[.,]\d+)?\s*(?:kg|lbs?)(?![a-z])/i.exec(String(dosis || ''))?.[0];
  return (tahan ? ['10 kali x tahan 5 detik', '3 x 30 detik', '10 menit'] : ['3 x 10', '3 x 12', '2 x 15']).map((d) => (beban ? tulisBeban(d, beban) : d));
};
