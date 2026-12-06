import {
  LM, angleAt, tiltDeg, fromVerticalDeg, dist, mid,
  mean, median, percentile, sd, smooth, findPeaks,
} from './geometry';

// Analisis jalan dan lari (treadmill) dari deretan pose per frame. Hasil berupa ukuran skrining, bukan diagnosis.

const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const band = (v, okLo, okHi, warnLo, warnHi) => {
  if (!Number.isFinite(v)) return 'info';
  if (v >= okLo && v <= okHi) return 'ok';
  if (v >= warnLo && v <= warnHi) return 'warn';
  return 'high';
};
const upTo = (v, warn, high) => (!Number.isFinite(v) ? 'info' : v >= high ? 'high' : v >= warn ? 'warn' : 'ok');
// Kadensi dari selisih waktu antar langkah (bukan jumlah per durasi) agar tepi rekaman tidak mengurangi hitungan.
const legRate = (idx, T) => (idx.length >= 2 ? ((idx.length - 1) / (T[idx[idx.length - 1]] - T[idx[0]])) * 60 : NaN);
const cadenceOf = (L, R, T) => {
  const a = legRate(L, T), b = legRate(R, T);
  if (!Number.isFinite(a) && !Number.isFinite(b)) return { value: NaN, farLeg: false };
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { value: 2 * (Number.isFinite(a) ? a : b), farLeg: true };
  const far = Math.min(L.length, R.length) < 0.6 * Math.max(L.length, R.length);
  return { value: far ? 2 * Math.max(a, b) : a + b, farLeg: far };
};
const si = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && a + b > 0 ? (Math.abs(a - b) / ((a + b) / 2)) * 100 : NaN);

const SIDE = {
  L: { hip: LM.hipL, kn: LM.knL, an: LM.anL, he: LM.heL, to: LM.toL },
  R: { hip: LM.hipR, kn: LM.knR, an: LM.anR, he: LM.heR, to: LM.toR },
};

const levelTilt = (p, q) => { const a = p.x <= q.x ? p : q; const b = a === p ? q : p; return tiltDeg(a, b); };

// Jalan vs lari dari fase melayang: lari punya saat kedua kaki sama-sama tidak menapak, jalan selalu punya
// minimal satu kaki di lantai. Tinggi kaki = jarak titik terendah kaki (tumit/ujung/pergelangan) dari lantai,
// lantai = persentil tinggi posisi terendah itu (kamera diam, pelari di treadmill tetap di tempat).
const detectKind = (good, T, fps, legLen, win) => {
  const low = (lm, k) => Math.max(lm[SIDE[k].an].y, lm[SIDE[k].he].y, lm[SIDE[k].to].y);
  const lowL = smooth(good.map((lm) => (lm ? low(lm, 'L') : NaN)), win);
  const lowR = smooth(good.map((lm) => (lm ? low(lm, 'R') : NaN)), win);
  const ground = percentile([...lowL, ...lowR], 0.97);
  const thr = 0.05 * legLen;
  const minRun = fps >= 45 ? 2 : 1; // pada 30 fps fase melayang hanya 2–3 frame
  const air = lowL.map((v, i) => ground - v > thr && ground - lowR[i] > thr);
  let episodes = 0, run = 0, flightFrames = 0;
  air.forEach((a, i) => {
    if (a) { run += 1; flightFrames += 1; }
    if ((!a || i === air.length - 1) && run >= minRun) episodes += 1;
    if (!a) run = 0;
  });
  const dur = T[T.length - 1] || 1;
  const flightPct = (flightFrames / air.length) * 100;
  if (fps < 15) return { kind: null, flightPct, episodes, lowFps: true };
  // Lari 160 spm menghasilkan ~2,7 fase melayang per detik; jalan hampir nol.
  return { kind: episodes / dur >= 0.8 && flightPct >= 2 ? 'run' : 'walk', flightPct, episodes };
};

export const analyzeGait = (rawFrames, { kind: kindIn = 'auto', view = 'side' } = {}) => {
  const frames = rawFrames.filter((f) => f.t != null);
  const good = frames.map((f) => (f.lm && [LM.hipL, LM.hipR, LM.knL, LM.knR, LM.anL, LM.anR].every((i) => f.lm[i].v > 0.3) ? f.lm : null));
  const used = good.filter(Boolean).length;
  const n = frames.length;
  const notes = [];
  if (n < 20 || used < 15) return { metrics: [], series: null, notes: ['Terlalu sedikit frame yang terbaca. Rekam ulang dengan seluruh badan terlihat dan pencahayaan cukup.'], quality: { total: n, used } };
  if (used / n < 0.6) notes.push(`Hanya ${Math.round((used / n) * 100)}% frame terbaca baik; hasil kurang andal. Perbaiki posisi kamera dan cahaya.`);

  const t0 = frames[0].t;
  const T = frames.map((f) => f.t - t0);
  const dur = T[n - 1] || 1;
  const fps = (n - 1) / dur;
  const win = Math.max(3, Math.round(fps * 0.08) | 1);
  const col = (fn) => smooth(good.map((lm) => (lm ? fn(lm) : NaN)), win);

  const legLenOf = (k) => median(good.map((lm) => (lm ? dist(lm[SIDE[k].hip], lm[SIDE[k].kn]) + dist(lm[SIDE[k].kn], lm[SIDE[k].an]) : NaN)));
  const legLen = mean([legLenOf('L'), legLenOf('R')]);
  const torso = median(good.map((lm) => (lm ? dist(mid(lm[LM.shL], lm[LM.shR]), mid(lm[LM.hipL], lm[LM.hipR])) : NaN)));
  const kneeAng = (k) => col((lm) => angleAt(lm[SIDE[k].hip], lm[SIDE[k].kn], lm[SIDE[k].an]));
  const kneeL = kneeAng('L'), kneeR = kneeAng('R');
  const minGap = Math.max(3, Math.round(fps * 0.35));

  let kind = kindIn;
  let detected = null;
  if (kindIn === 'auto') {
    detected = detectKind(good, T, fps, legLen, win);
    kind = detected.kind;
  }

  const metrics = [];
  let strikes = { L: [], R: [] };

  if (view === 'side') {
    // Arah hadap: ujung kaki terhadap tumit, cadangan hidung terhadap panggul.
    const votes = [];
    good.forEach((lm) => { if (lm) { votes.push(Math.sign(lm[LM.toL].x - lm[LM.heL].x), Math.sign(lm[LM.toR].x - lm[LM.heR].x), Math.sign(lm[LM.nose].x - mid(lm[LM.hipL], lm[LM.hipR]).x)); } });
    const dir = Math.sign(votes.reduce((a, b) => a + b, 0)) || 1;
    const fwd = (k) => col((lm) => (dir * (lm[SIDE[k].an].x - lm[SIDE[k].hip].x)) / legLen);
    const fwdS = { L: fwd('L'), R: fwd('R') };
    ['L', 'R'].forEach((k) => {
      const range = percentile(fwdS[k], 0.95) - percentile(fwdS[k], 0.05);
      strikes[k] = findPeaks(fwdS[k], minGap, Math.max(0.08, range * 0.3));
    });

    // Per langkah
    const slopeAt = (k, i) => {
      const vals = [];
      for (let d = -1; d <= 1; d += 1) {
        const lm = good[i + d];
        if (lm) vals.push(Math.atan2(lm[SIDE[k].he].y - lm[SIDE[k].to].y, Math.abs(lm[SIDE[k].to].x - lm[SIDE[k].he].x) || 1e-6) * 180 / Math.PI);
      }
      return mean(vals);
    };
    const kneeS = { L: kneeL, R: kneeR };
    const over = [], kneeStrike = [], slopes = [];
    ['L', 'R'].forEach((k) => strikes[k].forEach((i) => { over.push(fwdS[k][i] * 100); kneeStrike.push(180 - kneeS[k][i]); slopes.push(slopeAt(k, i)); }));
    const rear = slopes.filter((s) => s > 8).length, fore = slopes.filter((s) => s < -4).length, midf = slopes.length - rear - fore;
    const dominant = slopes.length ? (rear >= fore && rear >= midf ? 'tumit' : fore >= midf ? 'ujung kaki' : 'tengah kaki') : '-';

    // Fleksi lutut puncak saat mengayun dan ekstensi panggul, per langkah ganda tiap kaki.
    const swing = { L: [], R: [] }, ext = { L: [], R: [] };
    ['L', 'R'].forEach((k) => {
      const thigh = col((lm) => dir * fromVerticalDeg(lm[SIDE[k].hip], lm[SIDE[k].kn]));
      for (let j = 0; j + 1 < strikes[k].length; j += 1) {
        const a = strikes[k][j], b = strikes[k][j + 1];
        swing[k].push(180 - Math.min(...kneeS[k].slice(a, b + 1)));
        ext[k].push(-Math.min(...thigh.slice(a, b + 1)));
      }
    });

    const lean = col((lm) => dir * fromVerticalDeg(mid(lm[LM.hipL], lm[LM.hipR]), mid(lm[LM.shL], lm[LM.shR])));
    const hipY = col((lm) => mid(lm[LM.hipL], lm[LM.hipR]).y);
    const vosc = ((percentile(hipY, 0.95) - percentile(hipY, 0.05)) / torso) * 100;

    // Kadensi dan kesimetrian waktu langkah.
    const nL = strikes.L.length, nR = strikes.R.length;
    const cd = cadenceOf(strikes.L, strikes.R, T);
    const cadence = cd.value;
    if (cd.farLeg) notes.push('Kaki yang jauh dari kamera kurang terbaca; kadensi dihitung dari kaki yang dekat.');
    const ev = [...strikes.L.map((i) => ({ i, k: 'L' })), ...strikes.R.map((i) => ({ i, k: 'R' }))].sort((a, b) => a.i - b.i);
    const stepT = { LR: [], RL: [] };
    for (let j = 0; j + 1 < ev.length; j += 1) if (ev[j].k !== ev[j + 1].k) stepT[`${ev[j].k}${ev[j + 1].k}`].push(T[ev[j + 1].i] - T[ev[j].i]);
    const stepSI = si(mean(stepT.LR), mean(stepT.RL));
    const swingSI = si(mean(swing.L), mean(swing.R));

    if (detected && kind === 'run' && cadence < 120) kind = 'walk'; // fase melayang palsu akibat noise
    if (!kind) { kind = cadence >= 150 ? 'run' : 'walk'; notes.push('Frame rate rekaman terlalu rendah untuk melihat fase melayang; jenis gerak ditebak dari kadensi.'); }
    const run = kind === 'run';
    metrics.push({ key: 'cadence', label: 'Kadensi', value: r1(cadence), unit: 'langkah/menit', status: run ? band(cadence, 165, 190, 150, 205) : band(cadence, 95, 130, 80, 145), hint: run ? 'Rentang lazim lari rekreasi 165–190.' : 'Rentang lazim jalan 95–130.' });
    metrics.push({ key: 'step_sym', label: 'Asimetri waktu langkah', value: r1(stepSI), unit: '%', status: upTo(stepSI, 8, 15), hint: 'Selisih waktu kiri→kanan vs kanan→kiri. Di bawah 8% umumnya wajar.' });
    metrics.push({ key: 'lean', label: 'Condong badan', value: r1(mean(lean)), unit: '°', status: run ? band(mean(lean), 3, 12, 0, 18) : band(mean(lean), -3, 8, -8, 14), hint: 'Positif = condong ke depan, diukur dari bahu terhadap panggul.' });
    metrics.push({ key: 'overstride', label: 'Jarak kaki di depan panggul saat menapak', value: r1(mean(over)), unit: '% panjang tungkai', status: 'info', hint: 'Makin besar = langkah makin jauh di depan tubuh (overstride). Bandingkan antar sesi.' });
    metrics.push({ key: 'knee_contact', label: 'Fleksi lutut saat menapak', value: r1(mean(kneeStrike)), unit: '°', status: 'info', hint: 'Lutut yang hampir lurus saat menapak membuat beban benturan lebih besar.' });
    metrics.push({ key: 'swing_L', label: 'Fleksi lutut puncak (kiri)', value: r1(mean(swing.L)), unit: '°', status: 'info', hint: '' });
    metrics.push({ key: 'swing_R', label: 'Fleksi lutut puncak (kanan)', value: r1(mean(swing.R)), unit: '°', status: 'info', hint: '' });
    metrics.push({ key: 'swing_sym', label: 'Asimetri fleksi lutut', value: r1(swingSI), unit: '%', status: upTo(swingSI, 10, 20), hint: '' });
    metrics.push({ key: 'hip_ext', label: 'Ekstensi panggul puncak', value: r1(mean([...ext.L, ...ext.R])), unit: '°', status: 'info', hint: 'Sudut paha ke belakang dari garis tegak.' });
    metrics.push({ key: 'vosc', label: 'Gerak naik-turun panggul', value: r1(vosc), unit: '% panjang badan', status: 'info', hint: 'Bandingkan antar sesi; tanpa skala nyata tidak bisa dikonversi ke cm.' });
    metrics.push({ key: 'foot', label: 'Pola mendarat', value: dominant, unit: '', status: 'info', hint: `Tumit ${rear}, tengah ${midf}, ujung kaki ${fore} dari ${slopes.length} langkah. Bukan kesalahan sendiri; nilai bila ada nyeri atau perubahan.` });

    // Pergeseran bentuk (kelelahan): sepertiga awal vs akhir.
    if (nL + nR >= 12) {
      const part = (lo, hi) => {
        const idx = (arr) => arr.filter((i) => T[i] >= lo && T[i] < hi);
        const o = []; const ks = [];
        ['L', 'R'].forEach((k) => idx(strikes[k]).forEach((i) => { o.push(fwdS[k][i] * 100); ks.push(180 - kneeS[k][i]); }));
        const ln = lean.filter((_, i) => T[i] >= lo && T[i] < hi);
        return { cad: cadenceOf(idx(strikes.L), idx(strikes.R), T).value, over: mean(o), knee: mean(ks), lean: mean(ln) };
      };
      const a = part(0, dur / 3), b = part((2 * dur) / 3, dur + 1);
      const dc = ((b.cad - a.cad) / a.cad) * 100, dov = b.over - a.over, dk = b.knee - a.knee, dl = b.lean - a.lean;
      metrics.push({ key: 'drift_cad', label: 'Perubahan kadensi (akhir vs awal)', value: r1(dc), unit: '%', status: upTo(Math.abs(dc), 5, 10), hint: 'Kadensi turun di akhir sering tanda bentuk mulai menurun.' });
      metrics.push({ key: 'drift_over', label: 'Perubahan jarak kaki di depan panggul', value: r1(dov), unit: 'poin %', status: upTo(Math.abs(dov), 4, 8), hint: 'Positif = langkah makin memanjang di depan tubuh.' });
      metrics.push({ key: 'drift_knee', label: 'Perubahan fleksi lutut saat menapak', value: r1(dk), unit: '°', status: upTo(Math.abs(dk), 4, 8), hint: '' });
      metrics.push({ key: 'drift_lean', label: 'Perubahan condong badan', value: r1(dl), unit: '°', status: upTo(Math.abs(dl), 3, 6), hint: '' });
    } else {
      notes.push('Rekaman terlalu pendek untuk menilai perubahan bentuk dari awal ke akhir (butuh sekitar 12 langkah atau lebih).');
    }
    if (kind === 'run') notes.push('Rekam dari samping dengan kamera setinggi pinggul dan seluruh badan terlihat, termasuk kaki dan tapak.');
  } else {
    // Tampak depan / belakang.
    const ankY = (k) => col((lm) => lm[SIDE[k].an].y);
    const yS = { L: ankY('L'), R: ankY('R') };
    ['L', 'R'].forEach((k) => {
      const range = percentile(yS[k], 0.95) - percentile(yS[k], 0.05);
      strikes[k] = findPeaks(yS[k], minGap, Math.max(legLen * 0.03, range * 0.25));
    });
    const pelvis = col((lm) => levelTilt(lm[LM.hipL], lm[LM.hipR]));
    const shoulder = col((lm) => levelTilt(lm[LM.shL], lm[LM.shR]));
    const lat = col((lm) => fromVerticalDeg(mid(lm[LM.hipL], lm[LM.hipR]), mid(lm[LM.shL], lm[LM.shR])));
    const valgus = (k) => col((lm) => {
      const s = SIDE[k];
      const t = (lm[s.kn].y - lm[s.hip].y) / ((lm[s.an].y - lm[s.hip].y) || 1);
      const lineX = lm[s.hip].x + (lm[s.an].x - lm[s.hip].x) * t;
      const medial = Math.sign(mid(lm[LM.hipL], lm[LM.hipR]).x - lm[s.hip].x) || 1;
      return (medial * (lm[s.kn].x - lineX) / legLen) * 100;
    });
    const vL = valgus('L'), vR = valgus('R');
    const cadence = cadenceOf(strikes.L, strikes.R, T).value;
    const ev = [...strikes.L.map((i) => ({ i, k: 'L' })), ...strikes.R.map((i) => ({ i, k: 'R' }))].sort((a, b) => a.i - b.i);
    const stepT = { LR: [], RL: [] };
    for (let j = 0; j + 1 < ev.length; j += 1) if (ev[j].k !== ev[j + 1].k) stepT[`${ev[j].k}${ev[j + 1].k}`].push(T[ev[j + 1].i] - T[ev[j].i]);
    if (detected && kind === 'run' && cadence < 120) kind = 'walk'; // fase melayang palsu akibat noise
    if (!kind) { kind = cadence >= 150 ? 'run' : 'walk'; notes.push('Frame rate rekaman terlalu rendah untuk melihat fase melayang; jenis gerak ditebak dari kadensi.'); }
    const run = kind === 'run';
    const drop = percentile(pelvis, 0.95) - percentile(pelvis, 0.05);
    const shR = percentile(shoulder, 0.95) - percentile(shoulder, 0.05);
    metrics.push({ key: 'cadence', label: 'Kadensi', value: r1(cadence), unit: 'langkah/menit', status: run ? band(cadence, 165, 190, 150, 205) : band(cadence, 95, 130, 80, 145), hint: '' });
    metrics.push({ key: 'step_sym', label: 'Asimetri waktu langkah', value: r1(si(mean(stepT.LR), mean(stepT.RL))), unit: '%', status: upTo(si(mean(stepT.LR), mean(stepT.RL)), 8, 15), hint: '' });
    metrics.push({ key: 'pelvic_drop', label: 'Gerak miring panggul (rentang)', value: r1(drop), unit: '°', status: run ? upTo(drop, 7, 10) : upTo(drop, 5, 8), hint: 'Panggul yang jatuh ke sisi kaki ayun sering terkait kelemahan otot panggul-gluteus.' });
    metrics.push({ key: 'shoulder_range', label: 'Gerak miring bahu (rentang)', value: r1(shR), unit: '°', status: 'info', hint: '' });
    metrics.push({ key: 'lat_lean', label: 'Condong badan ke samping (rata-rata)', value: r1(mean(lat)), unit: '°', status: upTo(Math.abs(mean(lat)), 2, 4), hint: 'Positif = bahu bergeser ke kanan gambar terhadap panggul.' });
    metrics.push({ key: 'lat_range', label: 'Goyang badan ke samping (rentang)', value: r1(percentile(lat, 0.95) - percentile(lat, 0.05)), unit: '°', status: upTo(percentile(lat, 0.95) - percentile(lat, 0.05), 6, 10), hint: '' });
    metrics.push({ key: 'valgus_L', label: 'Lutut kiri: valgus puncak', value: r1(percentile(vL, 0.9)), unit: '% panjang tungkai', status: upTo(percentile(vL, 0.9), 6, 12), hint: 'Positif = lutut ke arah dalam saat bergerak.' });
    metrics.push({ key: 'valgus_R', label: 'Lutut kanan: valgus puncak', value: r1(percentile(vR, 0.9)), unit: '% panjang tungkai', status: upTo(percentile(vR, 0.9), 6, 12), hint: '' });
    notes.push('Rekam dari depan atau belakang dengan kamera setinggi pinggul. Untuk treadmill, taruh kamera 2–3 m di belakang atau depan pelari.');
    if (view === 'back') notes.push('Tampak belakang: "kiri/kanan gambar" = kanan/kiri pasien.');
  }

  if (detected) {
    metrics.unshift({
      key: 'kind', label: 'Jenis gerak terdeteksi', value: kind === 'run' ? 'Lari' : 'Jalan', unit: '', status: 'info',
      hint: detected.lowFps ? 'Ditebak dari kadensi (frame rate rendah).'
        : kind === 'run' ? `Ada fase melayang (kedua kaki lepas) ${detected.episodes} kali, ±${Math.round(detected.flightPct)}% waktu.`
          : 'Selalu ada satu kaki di lantai, tidak ada fase melayang.',
    });
  }

  // Deret untuk grafik (maksimal 240 titik).
  const step = Math.max(1, Math.floor(n / 240));
  const pick = (arr) => arr.filter((_, i) => i % step === 0).map((v) => r1(v));
  const series = {
    t: T.filter((_, i) => i % step === 0).map((v) => Math.round(v * 100) / 100),
    kneeL: pick(kneeL), kneeR: pick(kneeR),
    strikesL: strikes.L.map((i) => Math.round(T[i] * 100) / 100), strikesR: strikes.R.map((i) => Math.round(T[i] * 100) / 100),
  };
  return { kind, metrics, series, notes, quality: { total: n, used, fps: Math.round(fps), duration: Math.round(dur * 10) / 10 } };
};
