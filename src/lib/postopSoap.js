// SOAP pasien pasca operasi: logika murni (tanpa akses database).
import { adalahEkstensi, kataEkstensi, selisihEkstensi, ubahEkstensi } from './romEkstensi.js';

// Diagnosa pasca operasi memicu template khusus: data operasi diisi sekali (tabel postop_episodes)
// dan Objective berupa daftar pengukuran (tabel postop_measurements), bukan template teks.

// Diagnosa operasional_options yang menandakan pasca operasi. Dicocokkan dari label supaya tidak
// perlu kolom baru; "Post-COVID", "Posterior ...", "Postural ..." sengaja tidak ikut.
const POSTOP_LABEL_RE = /^(post[\s-]?op\b|post[\s-]amputation|post[\s-]arthroscopy|post[\s-]joint[\s-]replacement|pasca[\s-]?op)/i;
export const isPostopLabel = (label) => POSTOP_LABEL_RE.test(String(label || '').trim());

// Tebakan regio dari nama diagnosa, untuk menyaring daftar pengukuran. Salah tebak tidak fatal:
// terapis tetap bisa menambah pengukuran dari regio lain.
const REGION_RULES = [
  ['knee', /acl|pcl|menisc|menisk|knee|lutut|tka|patell/i],
  ['hip', /hip|panggul|femur|pelvis|tha\b|paha|bokong/i],
  ['shoulder', /shoulder|bahu|rotator|bankart|humerus|klavikula|skapula|lengan atas/i],
  ['ankle_foot', /atfl|ankle|achilles|akhiles|foot|kaki|tibia|fibula|kalkaneus|tumit|tungkai bawah/i],
  ['spine', /lumbar|spine|disk|disc|vertebra|laminect|punggung|tulang ekor/i],
  ['elbow_hand', /elbow|siku|ulna|radius|wrist|hand|tangan|karpal|tendon|lengan bawah/i],
];
export const guessRegion = (labels) => {
  const text = (labels || []).join(' ');
  return REGION_RULES.find(([, re]) => re.test(text))?.[0] || 'other';
};

export const SIDE_CHOICES = [
  { value: 'right', label: 'Kanan' },
  { value: 'left', label: 'Kiri' },
  { value: 'bilateral', label: 'Kedua sisi' },
];

// Pengukuran awal yang disarankan menurut minggu pasca operasi (hanya pintasan, bisa diubah).
const PACKS = [
  { upTo: 6, label: 'Fase awal', codes: ['nprs', 'swelling_girth', 'rom_flex', 'rom_ext', 'mmt'] },
  { upTo: 12, label: 'Penguatan', codes: ['nprs', 'swelling_girth', 'thigh_girth', 'rom_flex', 'mmt', 'quad_strength', 'tug'] },
  { upTo: Infinity, label: 'Kembali aktivitas', codes: ['nprs', 'thigh_girth', 'quad_strength', 'hop_single', 'chair_stand_30s', 'tug'] },
];
export const packForWeek = (weeks) => PACKS.find((p) => (weeks ?? 0) < p.upTo) || PACKS[0];

// ---- teks Objective -------------------------------------------------------------------------
// Blok pengukuran memakai satu header dan baris berawalan "• ", dan diganti utuh tiap ada perubahan.
export const MEASURE_HEADER = 'Pengukuran:';
const BLOCK_RE = /(?:^|\n)Pengukuran(?: pasca operasi)?:\n(?:• [^\n]*(?:\n|$))+/;

export const stripMeasureBlock = (text) => String(text || '').replace(BLOCK_RE, '').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n').trimEnd();

export const applyMeasureBlock = (text, lines) => {
  const base = stripMeasureBlock(text);
  if (!lines || lines.length === 0) return base;
  const block = `${MEASURE_HEADER}\n${lines.map((l) => `• ${l}`).join('\n')}`;
  return base ? `${block}\n\n${base}` : block;
};

const num = (v) => {
  if (v === '' || v == null) return NaN;
  return Number(String(v).replace(',', '.'));
};
export const fmtNum = (n) => (Number.isFinite(n) ? String(Math.round(n * 100) / 100).replace('.', ',') : '-');

// entry: { operated, contralateral, single } (string/angka). prev: nilai sesi lalu bentuk sama (angka) atau null.
export const measureLine = (def, entry, prev) => {
  const unit = def.unit && !/skor|grade/i.test(def.unit) ? ` ${def.unit}` : '';
  const o = num(entry?.operated);
  const c = num(entry?.contralateral);
  const s = num(entry?.single);
  if (adalahEkstensi(def)) {
    const isi = [['operasi', o], ['sehat', c]].filter(([, n]) => Number.isFinite(n)).map(([sisi, n]) => `${sisi} ${kataEkstensi(n)}`);
    if (!isi.length) return null;
    if (isi.length === 2) isi.push(`selisih ${fmtNum(selisihEkstensi(o, c))} derajat`);
    return `${def.name}: ${isi.join(', ')}${Number.isFinite(prev?.operated) ? ` (sebelumnya ${kataEkstensi(prev.operated)})` : ''}`;
  }
  let line;
  if (def.bilateral) {
    if (!Number.isFinite(o) && !Number.isFinite(c)) return null;
    line = `${def.name}: ${fmtNum(o)} / ${fmtNum(c)}${unit} (operasi / sehat)`;
    if (Number.isFinite(o) && Number.isFinite(c)) {
      if (def.category === 'swelling') line += `, selisih ${fmtNum(Math.abs(o - c))} cm`;
      else if (c !== 0 && o !== 0 && def.higher_is_better != null) {
        const lsi = def.higher_is_better ? (o / c) * 100 : (c / o) * 100;
        line += `, LSI ${Math.round(lsi)}%`;
      }
    }
  } else {
    if (!Number.isFinite(s)) return null;
    line = `${def.name}: ${fmtNum(s)}${def.code === 'nprs' ? '/10' : unit}`;
  }
  const p = def.bilateral ? prev?.operated : prev?.single;
  if (Number.isFinite(p)) line += ` (sebelumnya ${fmtNum(p)})`;
  return line;
};

// Perubahan terhadap nilai sebelumnya: { diff, better } atau null. sehat hanya dipakai ROM ekstensi.
export const measureDelta = (def, current, previous, sehat) => {
  if (adalahEkstensi(def)) return ubahEkstensi(current, previous, sehat);
  const c = num(current);
  if (!Number.isFinite(c) || !Number.isFinite(previous)) return null;
  const diff = Math.round((c - previous) * 100) / 100;
  if (diff === 0) return { diff: 0, better: null };
  const hib = def.higher_is_better;
  return { diff, better: hib == null ? null : (hib ? diff > 0 : diff < 0) };
};

// Entri yang akan disimpan ke postop_measurements.
export const entriesToRows = (defs, values) => {
  const rows = [];
  Object.entries(values || {}).forEach(([code, v]) => {
    const def = defs.find((d) => d.code === code);
    if (!def) return;
    if (def.bilateral) {
      const o = num(v.operated); const c = num(v.contralateral);
      if (Number.isFinite(o)) rows.push({ measure_code: code, side: 'operated', value: o });
      if (Number.isFinite(c)) rows.push({ measure_code: code, side: 'contralateral', value: c });
    } else {
      const s = num(v.single);
      if (Number.isFinite(s)) rows.push({ measure_code: code, side: 'na', value: s });
    }
  });
  return rows;
};

// Nilai terakhir per (kode, sisi) dari riwayat pengukuran episode, tanpa sesi `exceptRecapId`.
export const latestByMeasure = (measurements, exceptRecapId) => {
  const out = {};
  [...(measurements || [])]
    .filter((m) => !(exceptRecapId && m.value_json?.recap_id === exceptRecapId))
    .sort((a, b) => String(b.measured_at).localeCompare(String(a.measured_at)) || String(b.created_at).localeCompare(String(a.created_at)))
    .forEach((m) => {
      const e = (out[m.measure_code] = out[m.measure_code] || {});
      const key = m.side === 'operated' ? 'operated' : m.side === 'contralateral' ? 'contralateral' : 'single';
      if (e[key] == null) { e[key] = Number(m.value); e.date = e.date || m.measured_at; }
    });
  return out;
};
