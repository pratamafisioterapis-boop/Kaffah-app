// Mesin program latihan otomatis (sesi pasca-operasi). Murni (tanpa akses database) supaya mudah diuji.
// Sumber data: latihan fase aktif (pool), rekam sesi sebelumnya (plan_data.exercises + exDose) sebagai riwayat,
// dan pengukuran NPRS / lingkar bengkak sebagai syarat klinis naik level.

export const PAIN_MAX_FOR_PROGRESSION = 3; // NPRS terakhir harus <= angka ini
export const SWELLING_TOLERANCE_CM = 0.5; // lingkar sendi boleh naik sampai angka ini dibanding ukuran sebelumnya
export const SESSIONS_FOR_PROGRESSION = 3; // sesi berturut-turut di dosis yang sama sebelum naik level

const GENERIC_STEP = 'Tambah beban atau tahanan bertahap';

const fixTimes = (d) => String(d || '').replace(/(\d)\s*[x×]\s*(\d)/gi, '$1×$2');
export const normDose = (d) => fixTimes(d).toLowerCase().replace(/\s+/g, '');

// Tangga dosis dari dosis awal: [dosis awal, ..., langkah lebih sulit]. Dipakai bila kolom progression_ladder kosong.
export const buildLadder = (dose, progression = '', allowGeneric = true) => {
  const d = fixTimes(dose).trim();
  const steps = [d];
  let m;
  if ((m = d.match(/^(\d+)×tahan\s*(\d+)\s*dtk$/i))) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    [b + 3, b + 5].forEach((s) => steps.push(`${a}×tahan ${s} dtk`));
  } else if ((m = d.match(/^(\d+)×(\d+)\s*dtk(.*)$/i))) {
    const [a, b, rest] = [m[1], Number(m[2]), m[3] || ''];
    [b + 15, b + 30].forEach((s) => steps.push(`${a}×${s} dtk${rest}`));
  } else if ((m = d.match(/^(\d+)×(\d+)(\s*(?:per sisi|langkah))?$/i))) {
    const [a, r, rest] = [m[1], Number(m[2]), m[3] || ''];
    const next = r < 10 ? [r + 2, r + 4] : r === 10 ? [12, 15] : r <= 12 ? [r + 3] : [];
    next.forEach((s) => steps.push(`${a}×${s}${rest}`));
  } else if ((m = d.match(/^(\d+)\s*mnt$/i))) {
    const t = Number(m[1]);
    (t < 5 ? [t + 1, t + 2] : [t + 5, t + 10]).filter((s) => s <= 30).forEach((s) => steps.push(`${s} mnt`));
  }
  const prog = String(progression || '').trim();
  if (prog) steps.push(`Variasi lebih sulit: ${prog}`);
  else if (allowGeneric) steps.push(GENERIC_STEP);
  return [...new Set(steps.filter(Boolean))];
};

export const doseIndex = (ladder, dose) => {
  const n = normDose(dose);
  return n ? ladder.findIndex((s) => normDose(s) === n) : -1;
};

// Pool latihan: items = [{id, dose}] dari template fase; info = {id: {n, g, mp, ms, ladder, progression}} dari katalog.
export const buildPool = (items, info = {}) => (items || []).filter((it, i, all) => it && it.id && info[it.id] && all.findIndex((o) => o?.id === it.id) === i).map((it) => {
  const x = info[it.id];
  // Tangga dari database (usulan terapis) ditutup langkah lebih sulit; bila kosong dihitung dari dosis template.
  // Latihan mobilitas/peregangan tidak diberi langkah generik "tambah beban".
  const allowGeneric = !/mobilitas|peregangan/i.test(x.g || '');
  const tail = x.progression ? `Variasi lebih sulit: ${String(x.progression).trim()}` : (allowGeneric ? GENERIC_STEP : null);
  const start = it.dose || '';
  let ladder = Array.isArray(x.ladder) && x.ladder.length ? [...new Set([...x.ladder, tail].filter(Boolean))] : buildLadder(it.dose || x.d, x.progression, allowGeneric);
  // Dosis awal template yang belum ada di tangga (mis. 2×12 vs tangga 3×12...) dijadikan langkah pertama.
  if (start && doseIndex(ladder, start) < 0) ladder = [start, ...ladder];
  return { id: it.id, name: x.n, type: x.g || '', mus: [...(x.mp || []), ...(x.ms || [])], ladder, startDose: it.dose || ladder[0] };
});

// Ringkas riwayat per latihan dari rekam sesi (terbaru dulu). Hanya rekam yang berisi latihan yang dihitung sebagai sesi.
export const summarizeHistory = (records, ids) => {
  const sessions = (records || []).filter((r) => r?.plan_data?.exercises && Object.values(r.plan_data.exercises).some(Boolean));
  const out = {};
  ids.forEach((id) => {
    let total = 0; let since = 0; let lastDose = null; let lastRank = null; let streak = true;
    sessions.forEach((r, i) => {
      if (!r.plan_data.exercises[id]) return;
      const dose = r.plan_data.exDose?.[id] || '';
      total += 1;
      if (lastDose === null) { lastDose = dose; lastRank = i + 1; }
      if (streak && normDose(dose) === normDose(lastDose)) since += 1; else streak = false;
    });
    out[id] = { total, since, lastDose, lastRank };
  });
  return { byId: out, sessionCount: sessions.length };
};

// Syarat klinis dari pengukuran: { pain, swellingUp, state: 'ok' | 'hold' | 'unknown', note }.
export const clinicalGate = (rows) => {
  const byDate = (a, b) => String(b.measured_at).localeCompare(String(a.measured_at)) || String(b.created_at || '').localeCompare(String(a.created_at || ''));
  const pain = (rows || []).filter((r) => r.measure_code === 'nprs' && r.value != null).sort(byDate)[0];
  const sw = (rows || []).filter((r) => r.measure_code === 'swelling_girth' && r.side === 'operated' && r.value != null).sort(byDate);
  const painVal = pain ? Number(pain.value) : null;
  const swellingUp = sw.length >= 2 ? Number(sw[0].value) - Number(sw[1].value) > SWELLING_TOLERANCE_CM : null;
  const reasons = [];
  if (painVal != null && painVal > PAIN_MAX_FOR_PROGRESSION) reasons.push(`nyeri terakhir ${painVal}/10 (batas ${PAIN_MAX_FOR_PROGRESSION})`);
  if (swellingUp) reasons.push('lingkar sendi bertambah dibanding ukuran sebelumnya');
  if (reasons.length) return { pain: painVal, swellingUp, state: 'hold', note: `Tahan dulu: ${reasons.join(' dan ')}.` };
  if (painVal == null && swellingUp == null) return { pain: null, swellingUp: null, state: 'unknown', note: 'Nyeri dan bengkak belum diukur; periksa dulu sebelum menaikkan.' };
  return { pain: painVal, swellingUp, state: 'ok', note: '' };
};

// Status latihan: baru | naik | tahan | ulang.
export const statusOf = (e, h, gate) => {
  if (!h || !h.total) return 'baru';
  const idx = doseIndex(e.ladder, h.lastDose);
  if (h.since >= SESSIONS_FOR_PROGRESSION && idx >= 0 && idx < e.ladder.length - 1) return gate.state === 'hold' ? 'tahan' : 'naik';
  return 'ulang';
};

export const currentDose = (e, h) => (h && h.lastDose ? h.lastDose : e.startDose);
// Teks dosis yang disimpan bila langkah naik diterima: langkah dosis dipakai apa adanya, langkah variasi ditulis ringkas.
export const stepToDose = (current, step) => {
  if (!step) return current;
  if (step.startsWith('Variasi lebih sulit: ')) return `${current} + ${step.slice('Variasi lebih sulit: '.length).toLowerCase()}`;
  if (step === GENERIC_STEP) return `${current} + tambah beban/tahanan bertahap`;
  return step;
};
export const nextDose = (e, h) => {
  const idx = doseIndex(e.ladder, currentDose(e, h));
  return idx >= 0 && idx < e.ladder.length - 1 ? e.ladder[idx + 1] : null;
};

const focusBonus = (focus, type) => {
  if (focus === 'Kekuatan' && /penguatan/i.test(type)) return 3;
  if (focus === 'Keseimbangan' && /keseimbangan|stabilisasi|propriosepsi/i.test(type)) return 3;
  return 0;
};

// Pilih latihan sampai berjumlah n: utamakan siap naik dan baru, jaga cakupan otot dan jenis, putar yang baru dilakukan.
export const generateProgram = ({ pool, hist, gate, n, focus = 'Seimbang', fixed = [], exclude = [] }) => {
  const byId = Object.fromEntries(pool.map((e) => [e.id, e]));
  const sel = fixed.filter((id) => byId[id]);
  const cov = new Set(); const types = new Set();
  sel.forEach((id) => { byId[id].mus.forEach((m) => cov.add(m)); types.add(byId[id].type); });
  while (sel.length < n) {
    let best = null; let bestScore = -Infinity;
    pool.forEach((e) => {
      if (sel.includes(e.id) || exclude.includes(e.id)) return;
      const h = hist[e.id]; const s = statusOf(e, h, gate);
      let sc = s === 'baru' ? 10 : s === 'naik' ? 12 : s === 'tahan' ? 4 : Math.max(1, 6 - (h?.total || 0));
      if ((s === 'ulang' || s === 'tahan') && h?.lastRank === 1) sc -= 2;
      sc += focusBonus(focus, e.type);
      e.mus.forEach((m) => { if (!cov.has(m)) sc += 1.5; });
      if (!types.has(e.type)) sc += 2;
      if (sc > bestScore) { bestScore = sc; best = e; }
    });
    if (!best) break;
    sel.push(best.id); best.mus.forEach((m) => cov.add(m)); types.add(best.type);
  }
  return sel;
};
