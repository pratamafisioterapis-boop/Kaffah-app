// Jadwal latihan di rumah: plan_data.exFreq[kode] = { week: 1..7 kali seminggu, days?: [1..7] (1 = Senin), day: 1..6 kali sehari }.
// Aturan "dijadwalkan hari ini" di server: patient_exercise_due (supabase/migrations/20261224140000_home_program.sql).
export const HARI_LATIHAN = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
export const DEFAULT_FREQ = { week: 7, day: 1 };
export const MAX_PER_DAY = 6;

export const cleanFreq = (f) => {
  if (!f || typeof f !== 'object') return null;
  const days = [...new Set((Array.isArray(f.days) ? f.days : []).map(Number).filter((d) => d >= 1 && d <= 7))].sort((a, b) => a - b);
  const week = days.length || Math.min(7, Math.max(1, Math.round(Number(f.week)) || 7));
  const day = Math.min(MAX_PER_DAY, Math.max(1, Math.round(Number(f.day)) || 1));
  return { week, day, ...(days.length && days.length < 7 ? { days } : {}) };
};

export const sameFreq = (a, b) => JSON.stringify(cleanFreq(a)) === JSON.stringify(cleanFreq(b));

// Jadwal bawaan perpustakaan (plan_exercises.default_freq) untuk latihan yang BARU dipilih; jadwal yang sudah diatur tidak ditimpa.
export const denganJadwal = (exFreq, id, bawaan) => {
  const f = !exFreq?.[id] && cleanFreq(bawaan);
  return f ? { ...(exFreq || {}), [id]: f } : (exFreq || {});
};

// "3× seminggu", "Sen, Rab, Jum · 2× sehari", "Setiap hari". Kosong bila belum diatur.
export const freqLabel = (f) => {
  const c = cleanFreq(f);
  if (!c) return '';
  const week = c.days ? c.days.map((d) => HARI_LATIHAN[d - 1]).join(', ') : c.week === 7 ? 'Setiap hari' : `${c.week}× seminggu`;
  return c.day > 1 ? `${week} · ${c.day}× sehari` : week;
};

// Dijadwalkan pada tanggal itu? true / false bila harinya ditentukan, null bila harinya bebas dipilih pasien.
export const dueOnDate = (f, iso) => {
  const c = cleanFreq(f);
  if (!c || (!c.days && c.week === 7)) return true;
  if (!c.days) return null;
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return c.days.includes(((new Date(y, m - 1, d).getDay() + 6) % 7) + 1);
};
