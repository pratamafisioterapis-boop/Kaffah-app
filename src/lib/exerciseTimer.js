// Mengubah teks dosis terapis ("3×10", "10×tahan 5 dtk", "3×30 dtk", "10 mnt") menjadi pengaturan timer
// bergaya Tabata, lalu menyusun urutan tahapnya. Murni fungsi, mudah diuji.

export const DEFAULT_CFG = { prepare: 5, work: 30, rest: 15, cycles: 3, sets: 1, setRest: 30, cooldown: 0, reps: 0 };
const SEC_PER_REP = 3;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export const parseDose = (text) => {
  const t = String(text || '').toLowerCase().replace(/[x×*]/g, '×').replace(/\s+/g, ' ').trim();
  let m;
  if ((m = t.match(/(\d+)\s*×\s*tahan\s*(\d+)\s*(?:dtk|detik|s)\b/))) {
    return { ...DEFAULT_CFG, cycles: clamp(+m[1], 1, 99), work: clamp(+m[2], 1, 600), rest: 3 };
  }
  if ((m = t.match(/(\d+)\s*×\s*(\d+)\s*(?:dtk|detik|s)\b/))) {
    const work = clamp(+m[2], 1, 600);
    return { ...DEFAULT_CFG, cycles: clamp(+m[1], 1, 99), work, rest: clamp(Math.round(work / 2), 10, 60) };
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
  if (c.prepare > 0) steps.push({ kind: 'prepare', secs: c.prepare, label: 'Bersiap' });
  for (let s = 1; s <= c.sets; s += 1) {
    for (let k = 1; k <= c.cycles; k += 1) {
      steps.push({ kind: 'work', secs: c.work, set: s, cycle: k,
        label: c.reps ? `${c.reps} repetisi` : 'Kerjakan' });
      const lastCycle = k === c.cycles;
      if (!lastCycle && c.rest > 0) steps.push({ kind: 'rest', secs: c.rest, set: s, cycle: k, label: 'Istirahat' });
    }
    if (s < c.sets && c.setRest > 0) steps.push({ kind: 'setrest', secs: c.setRest, set: s, label: 'Istirahat antar set' });
  }
  if (c.cooldown > 0) steps.push({ kind: 'cooldown', secs: c.cooldown, label: 'Pendinginan' });
  return steps;
};

export const totalSeconds = (c) => buildSteps(c).reduce((a, s) => a + s.secs, 0);
export const fmtClock = (sec) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
