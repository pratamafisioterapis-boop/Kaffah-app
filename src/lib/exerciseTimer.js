// Mengubah teks dosis terapis ("3×10", "10×tahan 5 dtk", "3×30 dtk", "10 mnt") menjadi pengaturan timer
// bergaya Tabata, lalu menyusun urutan tahapnya. Murni fungsi, mudah diuji.

import { bacaDosis } from './dosis.js';

export const DEFAULT_CFG = { prepare: 5, work: 30, rest: 15, cycles: 3, sets: 1, setRest: 30, cooldown: 0, reps: 0 };
const SEC_PER_REP = 3;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Tipe latihan (dipilih terapis di resep = plan_data.exType, bawaannya plan_exercises.exercise_type): 'isometric' = posisi tahan / durasi, memakai timer;
// 'isotonic' = repetisi saja, tanpa timer. Dosis hanya dipakai sebagai cadangan bila tipe belum terkirim.
export const EXERCISE_TYPES = [
  { value: 'isotonic', label: 'Isotonik (repetisi)' },
  { value: 'isometric', label: 'Isometrik (tahan / timer)' },
];
export const guessExerciseType = (dose) =>
  (/\b(tahan|detik|dtk|menit|mnt|min)\b|\d\s*s\b/i.test(String(dose || '')) ? 'isometric' : 'isotonic');
export const isHoldExercise = (type, dose, timerCfg) => {
  if (type === 'isometric') return true;
  if (type === 'isotonic') return false;
  return !!sanitizeTimerCfg(timerCfg) || guessExerciseType(dose) === 'isometric';
};

// Dosis repetisi untuk mode hitung set. Klinik menulisnya bolak-balik: "3 x 10", "10x3 set", "10 repetisi x 3 set", "1,5 kg 10x2 set".
// Bagian yang tidak tertulis bernilai null (mis. "With band"); jangan ditebak, karena ini dosis.
export const parseReps = (text) => {
  let t = ` ${String(text || '').toLowerCase()} `
    .replace(/\d+(?:[.,]\d+)?\s*(?:kg|lbs?|cm|derajat|°|%)(?![a-z])/g, ' ') // beban dan sudut
    .replace(/\b(?:tiap|setiap|per)\s*\d+\s*(?:hari|jam|menit|minggu)\b/g, ' ')
    .replace(/\d+\s*(?:x|×|kali)\s*(?:sehari|seminggu|(?:per|\/)\s*(?:hari|minggu))\b/g, ' ') // frekuensi
    .replace(/(^|[\s\d)])[x×*]\s*(?=\d|tahan)/g, '$1 × ');
  const ambil = (re) => { const m = t.match(re); if (m) t = t.replace(m[0], ' '); return m; };
  const batas = (n, maks) => (n == null ? null : clamp(+n, 1, maks));
  const s = ambil(/(\d+)\s*(?:sets?|st|seri)\b/), w = ambil(/(\d+)\s*(detik|dtk|menit|mnt)\b/);
  let sets = s ? s[1] : null, reps = null, m;
  if (s) reps = t.match(/\d+/)?.[0] ?? null;
  else if ((m = t.match(/(\d+)([^×\d]*)×\s*(\d+)/))) {
    const repsDulu = /kali|rep/.test(m[2]) || (+m[1] >= 8 && +m[3] <= 5); // "10 kali x 3", "10 x 3"
    [sets, reps] = repsDulu ? [m[3], m[1]] : [m[1], m[3]];
  } else if (w && (m = t.match(/(\d+)\s*×|×\s*(\d+)/))) sets = m[1] || m[2]; // "3 x 45 detik"
  else if ((m = t.match(/\d+/))) { sets = 1; reps = m[0]; } else if (w) sets = 1;
  const per = t.match(/\b(?:per|tiap)\s+(sisi|arah|sendi|gerak|huruf|area|urutan|kaki|tangan)\b(?:\s+per\s+(sisi|arah))?/);
  return {
    sets: batas(sets, 20), reps: batas(reps, 200), satuan: t.match(/\b(napas|langkah|lintasan|meter|siklus)\b/)?.[1] || 'repetisi',
    waktu: w ? { n: +w[1], satuan: /^m/.test(w[2]) ? 'menit' : 'detik' } : null,
    per: per ? `per ${per[1]}${per[2] ? ` per ${per[2]}` : ''}` : '',
  };
};

export const parseDose = (text) => {
  const t = String(text || '').toLowerCase().replace(/\b(kali|repetisi|rep|set)\b/g, ' ').replace(/[x×*]/g, '×').replace(/\s+/g, ' ').trim();
  let m;
  // Set, ulangan, dan lama tahan menurut satuannya, apa pun urutan tulisannya ("10 kali x tahan 5 detik, 3 set", "45 detik x 3").
  const isi = Object.fromEntries((bacaDosis(text) || []).map((a) => [a.jenis, a.nilai]));
  if (isi.detik && isi.ulang) return { ...DEFAULT_CFG, sets: clamp(isi.set, 1, 20), cycles: clamp(isi.ulang, 1, 99), work: clamp(isi.detik, 1, 600), rest: 3 };
  if (!/×\s*(tahan\s*)?\d+\s*(dtk|detik|s|mnt|menit|min)\b/.test(t)) {
    if (isi.detik) return { ...DEFAULT_CFG, cycles: isi.set || 1, work: clamp(isi.detik, 1, 600), rest: clamp(Math.round(isi.detik / 2), 10, 60) };
    if (isi.menit && isi.set) return { ...DEFAULT_CFG, cycles: isi.set, work: clamp(isi.menit, 1, 90) * 60, rest: 60 };
  }
  // "2 set x 5 repetisi 15 detik", "3 x 10 x tahan 5 detik": set, ulangan, lama tahan.
  if ((m = t.match(/(\d+)(?:\s*×\s*|\s+)(\d+)(?:\s*×\s*|\s+)(?:tahan\s*)?(\d+)\s*(?:dtk|detik|s)\b/))) {
    return { ...DEFAULT_CFG, sets: clamp(+m[1], 1, 20), cycles: clamp(+m[2], 1, 99), work: clamp(+m[3], 1, 600), rest: 3 };
  }
  if ((m = t.match(/(\d+)\s*×\s*tahan\s*(\d+)\s*(?:dtk|detik|s)\b/))) {
    return { ...DEFAULT_CFG, cycles: clamp(+m[1], 1, 99), work: clamp(+m[2], 1, 600), rest: 3 };
  }
  if ((m = t.match(/(\d+)\s*×\s*(\d+)\s*(?:dtk|detik|s)\b/))) {
    const work = clamp(+m[2], 1, 600);
    return { ...DEFAULT_CFG, cycles: clamp(+m[1], 1, 99), work, rest: clamp(Math.round(work / 2), 10, 60) };
  }
  if ((m = t.match(/(\d+)\s*×\s*(?:tahan\s*)?(\d+)\s*(?:mnt|menit|min)\b/))) {
    return { ...DEFAULT_CFG, cycles: clamp(+m[1], 1, 99), work: clamp(+m[2], 1, 60) * 60, rest: 60 };
  }
  if ((m = t.match(/(\d+)\s*×\s*(\d+)/))) {
    const r = parseReps(text), reps = clamp(r.reps ?? +m[2], 1, 100);
    return { ...DEFAULT_CFG, cycles: 1, sets: r.sets ?? clamp(+m[1], 1, 20), reps, work: reps * SEC_PER_REP, rest: 0, setRest: 45 };
  }
  if ((m = t.match(/(\d+)\s*(?:mnt|menit|min)\b/))) {
    return { ...DEFAULT_CFG, cycles: 1, work: clamp(+m[1], 1, 90) * 60, rest: 0, setRest: 0 };
  }
  return { ...DEFAULT_CFG };
};

// Urutan tahap: Bersiap, lalu per set: (Kerja, Istirahat) × siklus, istirahat antar set, terakhir Pendinginan.
export const buildSteps = (c) => {
  const steps = [];
  if (c.prepare > 0) steps.push({ kind: 'prepare', secs: c.prepare, label: 'Prepare' });
  for (let s = 1; s <= c.sets; s += 1) {
    for (let k = 1; k <= c.cycles; k += 1) {
      steps.push({ kind: 'work', secs: c.work, set: s, cycle: k,
        label: c.reps ? `${c.reps} repetisi` : 'Work' });
      const lastCycle = k === c.cycles;
      if (!lastCycle && c.rest > 0) steps.push({ kind: 'rest', secs: c.rest, set: s, cycle: k, label: 'Rest' });
    }
    if (s < c.sets && c.setRest > 0) steps.push({ kind: 'setrest', secs: c.setRest, set: s, label: 'Rest between sets' });
  }
  if (c.cooldown > 0) steps.push({ kind: 'cooldown', secs: c.cooldown, label: 'Cool down' });
  return steps;
};

export const totalSeconds = (c) => buildSteps(c).reduce((a, s) => a + s.secs, 0);
export const fmtClock = (sec) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

// Istirahat antar set latihan repetisi. Terapis bisa mengubahnya; tersimpan sebagai { setRest } saja di pengaturan timer latihan itu.
// Pengaturan yang berisi `work` milik latihan tahan (sebagian resep pernah berganti tipe), jadi tidak dipakai di sini.
export const JEDA_SET = 45;
export const jedaSet = (timerCfg) => {
  const n = Number(timerCfg?.setRest);
  return timerCfg?.setRest != null && timerCfg.work == null && Number.isFinite(n) ? clamp(Math.round(n), 0, 300) : JEDA_SET;
};

// Pengaturan timer dari terapis (JSON dari server): ambil hanya angka wajar, sisanya pakai bawaan. Tanpa `work` bukan pengaturan timer.
const LIMITS = { prepare: [0, 60], work: [1, 3600], rest: [0, 300], cycles: [1, 99], sets: [1, 20], setRest: [0, 300], cooldown: [0, 300], reps: [0, 100] };
export const sanitizeTimerCfg = (raw) => {
  if (!raw || typeof raw !== 'object' || raw.work == null) return null;
  const out = { ...DEFAULT_CFG };
  let any = false;
  Object.entries(LIMITS).forEach(([k, [lo, hi]]) => {
    const n = Number(raw[k]);
    if (raw[k] != null && Number.isFinite(n)) { out[k] = clamp(Math.round(n), lo, hi); any = true; }
  });
  return any ? out : null;
};
