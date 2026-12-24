// Mengubah teks dosis terapis ("3×10", "10×tahan 5 dtk", "3×30 dtk", "10 mnt") menjadi pengaturan timer
// bergaya Tabata, lalu menyusun urutan tahapnya. Murni fungsi, mudah diuji.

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

export const parseDose = (text) => {
  const t = String(text || '').toLowerCase().replace(/\b(kali|repetisi|rep|set)\b/g, ' ').replace(/[x×*]/g, '×').replace(/\s+/g, ' ').trim();
  let m;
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
    const reps = clamp(+m[2], 1, 100);
    return { ...DEFAULT_CFG, cycles: 1, sets: clamp(+m[1], 1, 20), reps, work: reps * SEC_PER_REP, rest: 0, setRest: 45 };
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

// Pengaturan timer dari terapis (JSON dari server): ambil hanya angka wajar, sisanya pakai bawaan.
const LIMITS = { prepare: [0, 60], work: [1, 3600], rest: [0, 300], cycles: [1, 99], sets: [1, 20], setRest: [0, 300], cooldown: [0, 300], reps: [0, 100] };
export const sanitizeTimerCfg = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const out = { ...DEFAULT_CFG };
  let any = false;
  Object.entries(LIMITS).forEach(([k, [lo, hi]]) => {
    const n = Number(raw[k]);
    if (raw[k] != null && Number.isFinite(n)) { out[k] = clamp(Math.round(n), lo, hi); any = true; }
  });
  return any ? out : null;
};
