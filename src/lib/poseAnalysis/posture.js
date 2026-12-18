import { LM, angleAt, tiltDeg, mid, dist, median, fromVerticalDeg } from './geometry';

// Skrining postur dari foto atau video diam. Hasil adalah ukuran, bukan diagnosis.

const st = (abs, warn, high) => (abs >= high ? 'high' : abs >= warn ? 'warn' : 'ok');
const r1 = (v) => Math.round(v * 10) / 10;

/** Tilt garis kiri-kanan terhadap horizontal. Positif = sisi kanan pasien lebih tinggi? Kita pakai sisi gambar kiri/kanan agar mudah dibaca. */
const levelTilt = (leftImg, rightImg) => {
  // Titik "kiri gambar" ke "kanan gambar", positif bila sisi kanan gambar lebih rendah.
  const a = leftImg.x <= rightImg.x ? leftImg : rightImg;
  const b = a === leftImg ? rightImg : leftImg;
  return tiltDeg(a, b);
};

const legLen = (lm, s) => dist(lm[s.hip], lm[s.kn]) + dist(lm[s.kn], lm[s.an]);
const SIDES = {
  L: { hip: LM.hipL, kn: LM.knL, an: LM.anL, ear: LM.earL, sh: LM.shL, he: LM.heL, to: LM.toL },
  R: { hip: LM.hipR, kn: LM.knR, an: LM.anR, ear: LM.earR, sh: LM.shR, he: LM.heR, to: LM.toR },
};

/** Median koordinat tiap titik dari banyak frame (postur diam lewat video). */
export const medianPose = (frames) => {
  const ok = frames.filter((f) => f.lm);
  if (!ok.length) return null;
  return Array.from({ length: 33 }, (_, i) => ({
    x: median(ok.map((f) => f.lm[i].x)), y: median(ok.map((f) => f.lm[i].y)), v: median(ok.map((f) => f.lm[i].v)),
  }));
};

/** Garis-garis pengukuran untuk digambar di atas foto. */
export const postureGuides = (lm, view) => {
  if (!lm) return [];
  const g = [];
  const ankleMid = mid(lm[LM.anL], lm[LM.anR]);
  if (view === 'side') {
    const s = pickSide(lm);
    g.push({ type: 'plumb', x: lm[s.an].x });
    g.push({ type: 'line', a: lm[s.ear], b: lm[s.sh], color: '#F4B63F' });
    g.push({ type: 'line', a: lm[s.sh], b: lm[s.hip], color: '#F4B63F' });
    g.push({ type: 'line', a: lm[s.hip], b: lm[s.kn], color: '#F4B63F' });
    g.push({ type: 'line', a: lm[s.kn], b: lm[s.an], color: '#F4B63F' });
  } else {
    g.push({ type: 'plumb', x: ankleMid.x });
    g.push({ type: 'line', a: lm[LM.shL], b: lm[LM.shR], color: '#F4B63F' });
    g.push({ type: 'line', a: lm[LM.hipL], b: lm[LM.hipR], color: '#F4B63F' });
    g.push({ type: 'line', a: lm[LM.earL], b: lm[LM.earR], color: '#F4B63F' });
    g.push({ type: 'line', a: lm[LM.hipL], b: lm[LM.anL], color: '#9FD3EA' });
    g.push({ type: 'line', a: lm[LM.hipR], b: lm[LM.anR], color: '#9FD3EA' });
  }
  return g;
};

const pickSide = (lm) => {
  const vis = (s) => [s.ear, s.sh, s.hip, s.kn, s.an].reduce((a, i) => a + (lm[i].v || 0), 0);
  return vis(SIDES.L) >= vis(SIDES.R) ? SIDES.L : SIDES.R;
};

export const analyzePosture = (lm, view) => {
  if (!lm) return { metrics: [], notes: ['Tubuh tidak terdeteksi. Pastikan seluruh badan terlihat dan pencahayaan cukup.'] };
  // Seluruh badan harus terbaca: telinga/bahu/panggul/lutut/pergelangan kaki dengan keyakinan memadai.
  const need = view === 'side' ? [pickSide(lm)] : [SIDES.L, SIDES.R];
  const lowVis = need.some((s) => [s.sh, s.hip, s.kn, s.an].some((i) => lm[i].v < 0.5));
  const tall = Math.abs(mid(lm[LM.anL], lm[LM.anR]).y - lm[LM.nose].y);
  if (lowVis || !(tall > 0)) return { metrics: [], notes: ['Seluruh badan belum terbaca jelas (kepala sampai pergelangan kaki). Mundurkan kamera, pastikan kaki ikut terlihat, lalu ulangi.'] };
  const metrics = [];
  const notes = [];

  if (view === 'side') {
    const s = pickSide(lm);
    const heightPx = Math.abs(lm[s.an].y - lm[s.ear].y) || 1;
    // Arah hadap dari ujung kaki terhadap tumit.
    const dir = Math.sign(lm[s.to].x - lm[s.he].x) || (lm[LM.nose].x > lm[s.hip].x ? 1 : -1);
    const fwd = (p) => (dir * (p.x - lm[s.an].x) / heightPx) * 100; // % tinggi badan, positif = di depan garis tegak
    const headFwd = fwd({ x: lm[s.ear].x }) - fwd({ x: lm[s.sh].x });
    metrics.push({ key: 'head_fwd', label: 'Kepala ke depan (telinga terhadap bahu)', value: r1(headFwd), unit: '% tinggi', status: st(Math.max(headFwd, 0), 3, 5), hint: 'Positif = telinga di depan bahu. Sekitar 0–2% umumnya wajar.' });
    metrics.push({ key: 'ear_off', label: 'Telinga terhadap garis tegak', value: r1(fwd(lm[s.ear])), unit: '% tinggi', status: st(Math.abs(fwd(lm[s.ear])), 4, 8), hint: 'Garis tegak dari mata kaki. Positif = di depan garis.' });
    metrics.push({ key: 'sh_off', label: 'Bahu terhadap garis tegak', value: r1(fwd(lm[s.sh])), unit: '% tinggi', status: st(Math.abs(fwd(lm[s.sh])), 3, 6), hint: 'Bahu yang jauh di depan garis tegak sering menyertai postur membungkuk.' });
    metrics.push({ key: 'hip_off', label: 'Panggul terhadap garis tegak', value: r1(fwd(lm[s.hip])), unit: '% tinggi', status: st(Math.abs(fwd(lm[s.hip])), 3, 6), hint: '' });
    const trunk = dir * fromVerticalDeg(lm[s.hip], lm[s.sh]);
    metrics.push({ key: 'trunk', label: 'Kemiringan badan (bahu terhadap panggul)', value: r1(trunk), unit: '°', status: st(Math.abs(trunk), 5, 10), hint: 'Positif = condong ke depan.' });
    // Lutut terhadap garis panggul-mata kaki: negatif = di belakang garis (kecenderungan hiperekstensi).
    const t = (lm[s.kn].y - lm[s.hip].y) / ((lm[s.an].y - lm[s.hip].y) || 1);
    const lineX = lm[s.hip].x + (lm[s.an].x - lm[s.hip].x) * t;
    const knOff = (dir * (lm[s.kn].x - lineX) / legLen(lm, s)) * 100;
    metrics.push({ key: 'knee_off', label: 'Lutut terhadap garis panggul-mata kaki', value: r1(knOff), unit: '% panjang tungkai', status: knOff < -3 ? 'warn' : Math.abs(knOff) > 8 ? 'warn' : 'ok', hint: 'Negatif = lutut di belakang garis (kecenderungan hiperekstensi). Positif = lutut menekuk.' });
    notes.push(`Sisi yang terlihat: ${s === SIDES.L ? 'kiri' : 'kanan'} pasien.`);
  } else {
    const shT = levelTilt(lm[LM.shL], lm[LM.shR]);
    const hipT = levelTilt(lm[LM.hipL], lm[LM.hipR]);
    const earT = levelTilt(lm[LM.earL], lm[LM.earR]);
    const side = (v) => (v > 0.5 ? 'sisi kanan gambar lebih rendah' : v < -0.5 ? 'sisi kiri gambar lebih rendah' : 'rata');
    metrics.push({ key: 'sh_tilt', label: 'Kemiringan bahu', value: r1(shT), unit: '°', status: st(Math.abs(shT), 2, 4), hint: side(shT) });
    metrics.push({ key: 'hip_tilt', label: 'Kemiringan panggul', value: r1(hipT), unit: '°', status: st(Math.abs(hipT), 2, 4), hint: side(hipT) });
    metrics.push({ key: 'head_tilt', label: 'Kemiringan kepala (telinga)', value: r1(earT), unit: '°', status: st(Math.abs(earT), 3, 6), hint: side(earT) });
    const shMid = mid(lm[LM.shL], lm[LM.shR]), hipMid = mid(lm[LM.hipL], lm[LM.hipR]), anMid = mid(lm[LM.anL], lm[LM.anR]);
    const trunkLen = dist(shMid, hipMid) || 1;
    const shift = ((shMid.x - hipMid.x) / trunkLen) * 100;
    metrics.push({ key: 'trunk_shift', label: 'Pergeseran bahu terhadap panggul', value: r1(shift), unit: '% panjang badan', status: st(Math.abs(shift), 6, 12), hint: 'Positif = bahu bergeser ke kanan gambar.' });
    const hipShift = ((hipMid.x - anMid.x) / trunkLen) * 100;
    metrics.push({ key: 'hip_shift', label: 'Pergeseran panggul terhadap kaki', value: r1(hipShift), unit: '% panjang badan', status: st(Math.abs(hipShift), 8, 15), hint: 'Positif = panggul bergeser ke kanan gambar.' });
    ['L', 'R'].forEach((k) => {
      const s = SIDES[k];
      const t = (lm[s.kn].y - lm[s.hip].y) / ((lm[s.an].y - lm[s.hip].y) || 1);
      const lineX = lm[s.hip].x + (lm[s.an].x - lm[s.hip].x) * t;
      const medial = Math.sign(hipMid.x - lm[s.hip].x) || 1;
      const off = (medial * (lm[s.kn].x - lineX) / legLen(lm, s)) * 100;
      metrics.push({ key: `valgus_${k}`, label: `Lutut ${k === 'L' ? 'kiri' : 'kanan'} (valgus + / varus −)`, value: r1(off), unit: '% panjang tungkai', status: st(Math.abs(off), 4, 8), hint: 'Positif = lutut ke arah dalam (valgus). Negatif = ke arah luar (varus).' });
    });
    const kneeAng = (k) => angleAt(lm[SIDES[k].hip], lm[SIDES[k].kn], lm[SIDES[k].an]);
    notes.push(`Sudut panggul-lutut-pergelangan: kiri ${r1(kneeAng('L'))}°, kanan ${r1(kneeAng('R'))}°.`);
    if (view === 'back') notes.push('Tampak belakang: "kiri/kanan gambar" = kanan/kiri pasien.');
  }
  notes.push('Ini skrining visual dua dimensi. Hasil dipengaruhi posisi kamera dan cara berdiri, jadi nilai di batas tipis perlu dikonfirmasi dengan pemeriksaan langsung.');
  return { metrics, notes };
};
