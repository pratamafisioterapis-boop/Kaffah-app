import {
  LM, angleAt, tiltDeg, fromVerticalDeg, dist, mid,
  mean, median, percentile, sd, smooth,
} from './geometry';

// Analisis latihan: hitung repetisi dan nilai kualitas tiap repetisi dari deretan pose.
// Sinyal utama dibuat selalu "makin besar = makin dalam/tinggi" supaya satu pendeteksi repetisi cukup.

const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const up = (v, warn, high) => (!Number.isFinite(v) ? 'info' : v >= high ? 'high' : v >= warn ? 'warn' : 'ok');

const SIDE = {
  L: { sh: LM.shL, hip: LM.hipL, kn: LM.knL, an: LM.anL, he: LM.heL, to: LM.toL },
  R: { sh: LM.shR, hip: LM.hipR, kn: LM.knR, an: LM.anR, he: LM.heR, to: LM.toR },
};
const flex = (lm, k) => 180 - angleAt(lm[SIDE[k].hip], lm[SIDE[k].kn], lm[SIDE[k].an]);

export const EXERCISES = {
  squat: {
    label: 'Squat', views: ['side', 'front'], target: 90, targetLabel: 'Fleksi lutut puncak', unit: '°', minRange: 30,
    liveUp: 20, liveDown: 55, words: ['Siap', 'Turun', 'Bawah', 'Naik'], bilateral: true, valgus: 'both',
    guide: 'Samping untuk kedalaman dan condong badan; depan untuk lutut masuk (valgus). Seluruh badan dan kedua kaki terlihat.',
    signal: (lm) => mean([flex(lm, 'L'), flex(lm, 'R')]),
  },
  sit_to_stand: {
    label: 'Duduk-berdiri (sit to stand)', views: ['side', 'front'], target: 75, targetLabel: 'Fleksi lutut puncak', unit: '°', minRange: 35,
    liveUp: 25, liveDown: 55, words: ['Berdiri', 'Duduk', 'Duduk', 'Berdiri'], bilateral: true, valgus: 'both', timed: true,
    guide: 'Kursi standar, lengan disilang di dada. Kamera dari samping; seluruh badan terlihat.',
    signal: (lm) => mean([flex(lm, 'L'), flex(lm, 'R')]),
  },
  lunge: {
    label: 'Lunge', views: ['side', 'front'], target: 80, targetLabel: 'Fleksi lutut depan', unit: '°', minRange: 30,
    liveUp: 25, liveDown: 55, words: ['Siap', 'Turun', 'Bawah', 'Naik'], valgus: 'both',
    guide: 'Samping agar kedalaman lutut depan terlihat. Satu repetisi = turun dan naik kembali.',
    signal: (lm) => Math.max(flex(lm, 'L'), flex(lm, 'R')),
  },
  step_down: {
    label: 'Step-down satu kaki', views: ['front', 'side'], target: 45, targetLabel: 'Fleksi lutut kaki tumpu', unit: '°', minRange: 20,
    liveUp: 12, liveDown: 30, words: ['Siap', 'Turun', 'Bawah', 'Naik'], single: true, valgus: 'side', pelvis: true,
    guide: 'Dari depan untuk menilai lutut masuk dan panggul jatuh. Pilih kaki yang menapak di step.',
    signal: (lm, side) => flex(lm, side),
  },
  sl_squat: {
    label: 'Squat satu kaki', views: ['front', 'side'], target: 45, targetLabel: 'Fleksi lutut kaki tumpu', unit: '°', minRange: 20,
    liveUp: 12, liveDown: 30, words: ['Siap', 'Turun', 'Bawah', 'Naik'], single: true, valgus: 'side', pelvis: true,
    guide: 'Dari depan untuk menilai lutut masuk dan panggul jatuh. Pilih kaki yang menapak.',
    signal: (lm, side) => flex(lm, side),
  },
  hinge: {
    label: 'Hip hinge / RDL', views: ['side'], target: 50, targetLabel: 'Fleksi panggul puncak', unit: '°', minRange: 25,
    liveUp: 15, liveDown: 35, words: ['Tegak', 'Condong', 'Bawah', 'Naik'], lean: false,
    guide: 'Dari samping, seluruh badan terlihat. Lutut ditekuk ringan, punggung lurus.',
    signal: (lm) => {
      const f = (k) => 180 - angleAt(lm[SIDE[k].sh], lm[SIDE[k].hip], lm[SIDE[k].kn]);
      const vis = (k) => lm[SIDE[k].sh].v + lm[SIDE[k].hip].v + lm[SIDE[k].kn].v;
      return vis('L') >= vis('R') ? f('L') : f('R');
    },
  },
  calf_raise: {
    label: 'Heel raise (jinjit)', views: ['side', 'back'], target: 8, targetLabel: 'Tinggi tumit', unit: '% panjang tungkai', minRange: 3,
    liveUp: 1.5, liveDown: 4, words: ['Bawah', 'Naik', 'Atas', 'Turun'], single: 'optional', concentric: 'toBottom',
    guide: 'Dari samping atau belakang, tumit dan lantai terlihat. Pilih satu kaki atau kedua kaki.',
    signal: (lm, side, ctx) => {
      const ys = (side === 'both' ? ['L', 'R'] : [side]).map((k) => lm[SIDE[k].he].y);
      const y = mean(ys);
      ctx.base = Math.max(ctx.base ?? y, y);
      const leg = dist(lm[LM.hipL], lm[LM.anL]) || 1;
      return ((ctx.base - y) / leg) * 100;
    },
  },
};

const levelTilt = (p, q) => { const a = p.x <= q.x ? p : q; const b = a === p ? q : p; return tiltDeg(a, b); };
const valgusAt = (lm, k) => {
  const s = SIDE[k];
  const leg = dist(lm[s.hip], lm[s.kn]) + dist(lm[s.kn], lm[s.an]);
  const t = (lm[s.kn].y - lm[s.hip].y) / ((lm[s.an].y - lm[s.hip].y) || 1);
  const lineX = lm[s.hip].x + (lm[s.an].x - lm[s.hip].x) * t;
  const medial = Math.sign(mid(lm[LM.hipL], lm[LM.hipR]).x - lm[s.hip].x) || 1;
  return ((medial * (lm[s.kn].x - lineX)) / leg) * 100;
};

/** Penghitung repetisi langsung (ambang tetap, hysteresis). push(lm, t) -> {value, reps, phase} */
export const createRepCounter = (key, side = 'R') => {
  const ex = EXERCISES[key];
  const ctx = {};
  let state = 'top', reps = 0, ema = null, prev = null, lastRepT = -9, peak = 0;
  return {
    push: (lm, t) => {
      if (!lm) return { value: ema ?? 0, reps, phase: ex.words[0] };
      const raw = ex.signal(lm, side, ctx);
      ema = ema == null ? raw : ema * 0.6 + raw * 0.4;
      const rising = prev != null && ema > prev + 0.15;
      const falling = prev != null && ema < prev - 0.15;
      prev = ema;
      if (state === 'top') {
        if (ema > ex.liveDown) { state = 'bottom'; peak = ema; }
      } else {
        peak = Math.max(peak, ema);
        if (ema < ex.liveUp && t - lastRepT > 0.8) { state = 'top'; reps += 1; lastRepT = t; }
      }
      let phase;
      if (state === 'top') phase = rising ? ex.words[1] : ex.words[0];
      else phase = falling ? ex.words[3] : (ema >= peak - 3 ? ex.words[2] : ex.words[1]);
      return { value: ema, reps, phase };
    },
  };
};

const detectReps = (s, T, ex) => {
  const lo = percentile(s, 0.1), hi = percentile(s, 0.95), range = hi - lo;
  if (!(range >= ex.minRange)) return { reps: [], lo, hi };
  const upT = lo + 0.25 * range, downT = lo + 0.6 * range;
  const reps = [];
  let state = 'top', start = 0, bottom = 0;
  for (let i = 0; i < s.length; i += 1) {
    if (state === 'top') {
      if (s[i] < upT) start = i;
      if (s[i] > downT) { state = 'bottom'; bottom = i; }
    } else {
      if (s[i] > s[bottom]) bottom = i;
      if (s[i] < upT) {
        if (T[i] - T[start] >= 0.7) reps.push({ start, bottom, end: i });
        state = 'top'; start = i;
      }
    }
  }
  return { reps, lo, hi };
};

export const analyzeExercise = (rawFrames, { exercise, view = 'side', side = 'R' } = {}) => {
  const ex = EXERCISES[exercise];
  const frames = rawFrames.filter((f) => f.t != null);
  const good = frames.map((f) => (f.lm && [LM.hipL, LM.hipR, LM.knL, LM.knR, LM.anL, LM.anR].every((i) => f.lm[i].v > 0.3) ? f.lm : null));
  const used = good.filter(Boolean).length;
  const n = frames.length;
  if (!ex || n < 20 || used < 15) return { kind: 'exercise', exercise, metrics: [], series: null, notes: ['Terlalu sedikit frame yang terbaca. Rekam ulang dengan seluruh badan terlihat dan pencahayaan cukup.'], quality: { total: n, used } };
  const notes = [];
  if (used / n < 0.6) notes.push(`Hanya ${Math.round((used / n) * 100)}% frame terbaca baik; hasil kurang andal.`);

  const t0 = frames[0].t;
  const T = frames.map((f) => f.t - t0);
  const dur = T[n - 1] || 1;
  const fps = (n - 1) / dur;
  const win = Math.max(3, Math.round(fps * 0.1) | 1);
  const col = (fn) => smooth(good.map((lm) => (lm ? fn(lm) : NaN)), win);

  const ctx = {};
  const sideKey = ex.single === 'optional' ? side : (ex.single ? side : 'both');
  const sig = col((lm) => ex.signal(lm, sideKey === 'both' ? 'both' : side, ctx));
  const { reps: found, lo, hi } = detectReps(sig, T, ex);

  const votes = [];
  good.forEach((lm) => { if (lm) votes.push(Math.sign(lm[LM.toL].x - lm[LM.heL].x), Math.sign(lm[LM.toR].x - lm[LM.heR].x), Math.sign(lm[LM.nose].x - mid(lm[LM.hipL], lm[LM.hipR]).x)); });
  const dir = Math.sign(votes.reduce((a, b) => a + b, 0)) || 1;

  const lean = col((lm) => dir * fromVerticalDeg(mid(lm[LM.hipL], lm[LM.hipR]), mid(lm[LM.shL], lm[LM.shR])));
  const vL = col((lm) => valgusAt(lm, 'L')), vR = col((lm) => valgusAt(lm, 'R'));
  const fL = col((lm) => flex(lm, 'L')), fR = col((lm) => flex(lm, 'R'));
  const pelvis = col((lm) => levelTilt(lm[LM.hipL], lm[LM.hipR]));
  const frontal = view === 'front' || view === 'back';

  const reps = found.map((r, i) => {
    const depth = sig[r.bottom];
    const down = T[r.bottom] - T[r.start], upT = T[r.end] - T[r.bottom];
    const conc = ex.concentric === 'toBottom' ? down : upT;
    const seg = (arr) => arr.slice(r.start, r.end + 1);
    const out = { n: i + 1, t: Math.round(T[r.bottom] * 100) / 100, depth: r1(depth), down: r1(down), up: r1(upT), vel: depth / Math.max(conc, 0.1), flags: [] };
    if (frontal && ex.valgus) {
      const arrs = ex.valgus === 'side' ? [side === 'L' ? vL : vR] : [vL, vR];
      out.valgus = r1(Math.max(...arrs.map((a) => Math.max(...seg(a)))));
      if (out.valgus >= 12) out.flags.push('lutut masuk (valgus) jelas'); else if (out.valgus >= 6) out.flags.push('lutut cenderung masuk');
    }
    if (!frontal) {
      out.lean = r1(lean[r.bottom]);
      if (exercise !== 'hinge' && exercise !== 'calf_raise' && out.lean > 55) out.flags.push('badan terlalu condong');
    }
    if (ex.bilateral) {
      const a = fL[r.bottom], b = fR[r.bottom];
      out.asym = r1((Math.abs(a - b) / ((a + b) / 2)) * 100);
      if (out.asym >= 15) out.flags.push('beban tidak seimbang kiri-kanan');
    }
    if (ex.pelvis && frontal) {
      const p = seg(pelvis);
      out.drop = r1(Math.max(...p) - Math.min(...p));
      if (out.drop >= 8) out.flags.push('panggul jatuh');
    }
    if (depth < ex.target * 0.85) out.flags.push(`kurang ${exercise === 'calf_raise' ? 'tinggi' : 'dalam'}`);
    if (down < 1 && !ex.timed && exercise !== 'calf_raise') out.flags.push('turun terlalu cepat');
    return out;
  });

  const metrics = [];
  if (reps.length === 0) {
    notes.unshift('Tidak ada repetisi yang terdeteksi. Pastikan gerakan cukup besar, seluruh badan terlihat, dan arah kamera sesuai.');
    return { kind: 'exercise', exercise, metrics: [], series: null, notes, quality: { total: n, used, fps: Math.round(fps), duration: Math.round(dur * 10) / 10 } };
  }
  const depths = reps.map((r) => r.depth);
  const meanDepth = mean(depths);
  const vels = reps.map((r) => r.vel);
  const bestVel = Math.max(...vels);
  const speedLoss = reps.length >= 3 ? ((bestVel - vels[vels.length - 1]) / bestVel) * 100 : NaN;
  metrics.push({ key: 'reps', label: 'Jumlah repetisi', value: reps.length, unit: 'rep', status: 'info', hint: `${ex.label}, ${Math.round(dur)} detik.` });
  metrics.push({ key: 'depth', label: `${ex.targetLabel} (rata-rata)`, value: r1(meanDepth), unit: ex.unit, status: meanDepth >= ex.target ? 'ok' : meanDepth >= ex.target * 0.85 ? 'warn' : 'high', hint: `Sasaran sekitar ${ex.target}${ex.unit === '°' ? '°' : '%'} atau lebih.` });
  metrics.push({ key: 'depth_sd', label: 'Konsistensi kedalaman (SD)', value: r1(sd(depths)), unit: ex.unit, status: up(sd(depths) / (meanDepth || 1) * 100, 10, 20), hint: 'Makin kecil makin konsisten.' });
  metrics.push({ key: 'tempo_down', label: ex.concentric === 'toBottom' ? 'Waktu naik (rata-rata)' : 'Waktu turun (rata-rata)', value: r1(mean(reps.map((r) => r.down))), unit: 'dtk', status: 'info', hint: '' });
  metrics.push({ key: 'tempo_up', label: ex.concentric === 'toBottom' ? 'Waktu turun (rata-rata)' : 'Waktu naik (rata-rata)', value: r1(mean(reps.map((r) => r.up))), unit: 'dtk', status: 'info', hint: '' });
  if (ex.timed && reps.length >= 5) {
    const t5 = T[found[4].end] - T[found[0].start];
    metrics.push({ key: 'sts5', label: 'Waktu 5 repetisi', value: r1(t5), unit: 'dtk', status: 'info', hint: 'Uji 5× sit-to-stand: di atas ±12 dtk pada lansia menandakan penurunan kekuatan tungkai. Nilai pembanding bergantung usia.' });
  }
  if (Number.isFinite(speedLoss)) metrics.push({ key: 'speed_loss', label: 'Penurunan kecepatan (rep terakhir vs terbaik)', value: r1(speedLoss), unit: '%', status: up(speedLoss, 20, 30), hint: 'Di atas 20–30% menandakan kelelahan; set biasanya dihentikan di kisaran itu.' });
  const tops = (k) => reps.map((r) => r[k]).filter((v) => v != null);
  if (tops('valgus').length) metrics.push({ key: 'valgus', label: 'Lutut masuk (valgus) puncak', value: r1(Math.max(...tops('valgus'))), unit: '% panjang tungkai', status: up(Math.max(...tops('valgus')), 6, 12), hint: 'Dari depan. Positif = lutut ke arah dalam.' });
  if (tops('lean').length) metrics.push({ key: 'lean', label: 'Condong badan di bawah (rata-rata)', value: r1(mean(tops('lean'))), unit: '°', status: exercise === 'hinge' ? 'info' : up(mean(tops('lean')), 45, 60), hint: 'Dari samping. Positif = condong ke depan.' });
  if (tops('asym').length) metrics.push({ key: 'asym', label: 'Asimetri fleksi lutut kiri-kanan', value: r1(mean(tops('asym'))), unit: '%', status: up(mean(tops('asym')), 10, 20), hint: 'Dihitung saat posisi terbawah.' });
  if (tops('drop').length) metrics.push({ key: 'drop', label: 'Panggul jatuh (rentang)', value: r1(Math.max(...tops('drop'))), unit: '°', status: up(Math.max(...tops('drop')), 5, 8), hint: 'Dari depan; panggul jatuh ke sisi kaki yang tidak menumpu.' });
  const flagged = reps.filter((r) => r.flags.length);
  if (flagged.length) notes.unshift(`Repetisi bermasalah: ${flagged.map((r) => `#${r.n} (${r.flags.join(', ')})`).join('; ')}.`);

  const step = Math.max(1, Math.floor(n / 240));
  const series = {
    label: ex.targetLabel, unit: ex.unit,
    t: T.filter((_, i) => i % step === 0).map((v) => Math.round(v * 100) / 100),
    signal: sig.filter((_, i) => i % step === 0).map(r1),
    bottoms: reps.map((r) => r.t),
    reps: reps.map(({ vel, ...rest }) => rest),
    exercise,
  };
  return { kind: 'exercise', exercise, metrics, series, notes, quality: { total: n, used, fps: Math.round(fps), duration: Math.round(dur * 10) / 10 } };
};
