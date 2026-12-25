// Tampilan "Daftar" untuk isian template S dan O: kalimat template dipecah menjadi baris
// "label pendek + jawaban". Hanya untuk layar; teks yang masuk ke SOAP tetap dirangkai
// oleh renderTemplate dari kalimat aslinya.
//
// Setiap kata tetap dari template harus tampil di label, keterangan, atau di samping isian,
// karena kata itu ikut tertulis di rekam medis. Penghubung ("dan", "berupa") boleh dilepas.

const isSlot = (t) => t.t !== 'text' && t.t !== 'gopen' && t.t !== 'gclose';
const isSep = (t) => t.t === 'text' && (t.sep || t.v === ' : ');

const UNIT_RE = /^\s*(%(?:\s*TBSA)?|\/\d{1,3}(?!\d)|°|(?:x\/menit|L\/menit|L\/mnt|m\/detik|mmHg|bungkus-tahun|bpm|jam per hari|jam|menit|detik|hari|minggu|bulan|tahun|kali|bantal|gram|kg|cm|mm|ml|meter|m|C|derajat|repetisi|titik|jari|anak tangga|jenis obat per hari|per hari)(?:\s+per\s+(?:hari|minggu|bulan))?(?![\p{L}/]))/u;
const LINK_RE = /^(?:dan|serta|atau|dengan|yang|disertai|lalu|secara|pada|di|ke|saat|sampai|hingga|x|\/)$/i;

const tidy = (s) => s.replace(/^[\s,;|.:]+/, '').replace(/[\s,;|:]+$/, '').replace(/\s*\.$/, '').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1');
const upper = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const lower = (s) => s.trim().toLowerCase();

/** Pasangan "X / tidak X": positifnya selalu satu, jadi labelnya objek kalimat dan jawabannya Ada/Tidak ada. */
const polarOf = (tok) => {
  if (tok.t !== 'choice' || tok.options.length !== 2) return null;
  const [a, b] = tok.options.map(lower);
  if (['ada', 'ya'].includes(a) || ['ada', 'ya'].includes(b)) return null;
  const neg = (x, y) => y === `tidak ${x}` || y === `belum ${x}` || (x === 'sudah' && y === 'belum') || (/^masih /.test(x) && y === x.replace(/^masih /, 'tidak '));
  if (neg(a, b)) return tok.options[0];
  if (neg(b, a)) return tok.options[1];
  return null;
};

const ADA = new Set(['terdapat', 'ditemukan', 'memiliki']);
const YA = new Set(['merasakan', 'mengalami', 'terasa', 'dirasakan']);
const PERNAH = new Set(['pernah', 'sudah']);

/** Tulisan di tombol. Nilai yang disimpan tetap kata asli template. */
const optionText = (tok, polar) => {
  if (PERNAH.has(lower(polar))) return null;
  const pair = ADA.has(lower(polar)) ? ['Ada', 'Tidak ada'] : ['Ya', 'Tidak'];
  return Object.fromEntries(tok.options.map((o) => [o, o === polar ? pair[0] : pair[1]]));
};

// Label yang lebih enak dibaca untuk kalimat yang berulang di hampir semua diagnosa.
const NICE = [
  [/^keluhan timbul$/i, 'Timbul'],
  [/^sejak itu$/i, 'Perkembangan'],
  [/^nyeri terasa$/i, 'Rasa nyeri'],
  [/^(?:keluhan )?terutama terasa pada$/i, 'Paling terasa'],
  [/^bekerja$/i, 'Pekerjaan'],
  [/^(?:rutin )?melakukan olahraga$/i, 'Olahraga rutin'],
  [/^pengobatan atau terapi sebelumnya$/i, 'Terapi sebelumnya'],
  [/^(?:pasien )?berharap$/i, 'Harapan pasien'],
  [/^merasa kesulitan saat$/i, 'Sulit saat'],
  [/^keluhan ini menyebabkan (?:pasien )?(?:mengalami )?kesulitan dalam$/i, 'Kesulitan dalam'],
  [/^kekakuan terutama dirasakan pada pagi hari selama$/i, 'Kaku pagi hari'],
  [/^(?:dirasakan )?sejak$/i, 'Sejak'],
  [/^selama$/i, 'Lama'],
  [/^(?:pada )?tanggal$/i, 'Tanggal'],
  [/^usia saat ini$/i, 'Usia'],
];

const LEAD_IN = /^(?:pasien datang dengan keluhan|dalam aktivitas sehari-hari,?)\s+/i;

const cleanLabel = (raw) => {
  let s = tidy(raw).replace(/^\/\s*/, '').replace(LEAD_IN, '').replace(/^dalam aktivitas sehari-hari$/i, '');
  let prev;
  do {
    prev = s;
    s = s.replace(/^(?:dan|serta|yang|disertai|dengan|pasien)(?:\s+|$)/i, '');
  } while (s !== prev);
  const short = s.replace(/\s+(?:berupa|adalah|sebagai|secara|tampak|sekitar|seperti|sebesar|yang)$/i, '');
  s = short || s;
  const hit = NICE.find(([re]) => re.test(s));
  return hit ? hit[1] : upper(s);
};

// Pisahkan keterangan ("terutama saat naik turun tangga, yang dirasakan sejak") dari label klausa terakhir.
const splitLead = (raw, keepAll) => {
  const s = tidy(raw);
  const since = s.match(/^(.+?),?\s+(?:dan\s+)?(?:yang\s+)?(?:dirasakan\s+)?sejak$/i);
  if (since && !/^(?:nyeri|keluhan)$/i.test(since[1])) return { hint: tidy(since[1]).replace(LEAD_IN, '').replace(/^(?:dan|yang)(?:\s+|$)/i, ''), label: 'Sejak' };
  if (keepAll) return { hint: '', label: cleanLabel(s) };
  const m = s.match(/^(.*),\s+((?:dan|serta|dengan|disertai|yang)\s+.+)$/i);
  const before = m ? tidy(m[1]).replace(/^dalam aktivitas sehari-hari$/i, '') : '';
  return before ? { hint: before, label: cleanLabel(m[2]) } : { hint: '', label: cleanLabel(s) };
};

const NEXT_CLAUSE = '(?:mengonsumsi|menggunakan|mampu|rutin|tidur|memiliki|nyeri|pasien|lokasi|riwayat keluarga)';
// Teks di antara jawaban "ada/tidak" dan isian berikutnya: bagian depan milik jawaban, bagian belakang milik isian.
const splitAfterPolar = (gap) => {
  const s = gap.replace(/\s+$/, '');
  if (/^(?:ke|berupa)$/i.test(tidy(s))) return ['', tidy(s), true];
  if (LINK_RE.test(tidy(s))) return ['', s];
  let m = s.match(/^(.*\S)\s*,\s+(menggunakan .*|(?!dan berjalan$)(?:dan(?! ke toilet)|serta(?! otot)|dengan|disertai)(?:\s+.*)?)$/i);
  if (m) return [m[1], m[2]];
  m = s.match(new RegExp(`^(.*\\S)\\s+((?:dan|serta)(?:\\s+${NEXT_CLAUSE}.*)?)$`, 'i'));
  if (m) return [m[1], m[2]];
  m = s.match(/^(|.*\S)\s*\b((?:dengan hasil|dengan jumlah|berupa|sebanyak|ke))$/i);
  if (m) return [m[1], m[2], true];
  return [s, ''];
};

const buildRows = (tokens, opening = false) => {
  const rows = [];
  let gap = '';
  let pending = null; // jawaban ada/tidak yang labelnya masih menunggu teks sesudahnya
  let last = null;
  const flat = tokens.filter((t) => t.t !== 'gopen' && t.t !== 'gclose');

  const closePolar = (text) => {
    const word = pending.polar ? lower(pending.polar) : '';
    const body = tidy(text);
    const silent = !word || PERNAH.has(word) || (body && (ADA.has(word) || YA.has(word)));
    // "dengan hasil (membaik/tidak membaik)": pertanyaannya sudah lengkap di depan.
    const asked = !body && pending.before;
    pending.row.label = upper([pending.before, silent || asked ? '' : word, body].filter(Boolean).join(' '));
    if (word && !asked) pending.row.items[0].labels = optionText(pending.row.items[0].tok, pending.polar);
    pending = null;
  };

  flat.forEach((tok) => {
    if (!isSlot(tok)) { gap += tok.v; return; }
    let lead = gap;
    gap = '';
    let when = null;

    if (pending) {
      const { row, polar } = pending;
      const [own, rest, dependent] = splitAfterPolar(lead);
      closePolar(own);
      lead = rest;
      if (dependent) {
        when = { id: row.items[0].tok.id, value: polar };
        if (/^ke$/i.test(rest)) lead = `${lower(polar)} ke`;
      }
    } else if (last) {
      const unit = ['free', 'scale'].includes(last.tok.t) ? lead.match(UNIT_RE) : null;
      if (unit) { last.unit = unit[1]; lead = lead.slice(unit[0].length); }
      const day = last.tok.t === 'choice' && last.tok.options.some((o) => /^(pagi|siang|malam)$/i.test(o)) ? lead.match(/^\s*hari\b/) : null;
      if (day) lead = lead.slice(day[0].length);
    }

    const item = { tok };
    last = item;
    const polar = polarOf(tok);
    const bare = tidy(lead);
    const row = rows[rows.length - 1];

    if (!tok.flag && (polar || (opening && !row && !splitLead(lead, true).label && tok.t === 'choice' && !tok.prefix && !tok.hint))) {
      const { hint, label } = splitLead(lead, false);
      const next = { label: '', hint, items: [item], when };
      rows.push(next);
      pending = { row: next, polar, before: label };
      return;
    }
    // Tanpa teks pengantar (atau hanya penghubung): satu baris dengan isian sebelumnya.
    if (row && (/^\p{L}$/u.test(bare) || !bare || LINK_RE.test(bare) || /^\W*$/.test(bare))) {
      const mark = bare || (/\//.test(lead) ? '/' : '');
      if (mark) row.items.push({ text: mark });
      row.items.push(item);
      return;
    }
    const own = tidy((tok.prefix && tok.t === 'choice' ? tok.prefix : tok.hint) || '');
    const { hint, label } = splitLead(lead, rows.length === 0);
    // Isian pertama tanpa sisi: "Nyeri di tulang ekor, sejak".
    const first = !row && hint && label === 'Sejak' ? `${upper(hint)}, sejak` : '';
    rows.push({ label: first || label || upper(own), hint: first ? '' : (label && own ? own : hint), items: [item], when });
  });

  if (pending) closePolar(gap.replace(/\.\s*$/, ''));
  else if (last) {
    let rest = gap;
    const unit = ['free', 'scale'].includes(last.tok.t) ? rest.match(UNIT_RE) : null;
    if (unit) { last.unit = unit[1]; rest = rest.slice(unit[0].length); }
    rest = tidy(rest).replace(/^(?:hari|yang lalu)$/i, '');
    if (/[\p{L}\d]/u.test(rest)) {
      const row = rows[rows.length - 1];
      if (row.items.length > 1) row.items.push({ text: rest });
      else row.hint = [row.hint, rest].filter(Boolean).join(', ');
    }
  }
  return rows;
};

const textOf = (toks) => toks.filter((t) => t.t === 'text').map((t) => t.v).join('');

/**
 * Baris tampilan untuk satu kalimat template.
 * { head, rows: [{ label, hint, items: [{ tok, unit, labels } | { text }], when: { id, value } }] }
 */
export const sentenceRows = (sentence) => {
  const tokens = sentence.tokens;
  const sep = tokens.findIndex(isSep);
  const slots = tokens.filter(isSlot);
  if (!slots.length) return { head: '', rows: [], note: tidy(textOf(tokens)) };
  if (slots.length === 1 && slots[0].t === 'toggle') return { head: '', rows: [{ label: '', hint: '', items: [{ tok: slots[0] }], when: null }] };

  if (sep > 0) {
    const labelToks = tokens.slice(0, sep);
    const label = upper(tidy(textOf(labelToks).replace(/\(\s*\)/g, '')));
    const inLabel = labelToks.filter(isSlot).map((tok) => ({ tok }));
    const body = buildRows(tokens.slice(sep + 1));
    if (!body.length) return { head: '', rows: [{ label, hint: '', items: inLabel, when: null }] };
    if (inLabel.length) body[0].items.unshift(...inLabel);
    // "Fleksi lutut : 110 derajat, nyeri Ada" -> satu baris.
    if (body.length === 2 && body[1].label === 'Nyeri' && !body[0].label && body[1].items.length === 1) {
      const [pain] = body[1].items;
      if (pain.tok.t === 'choice') pain.labels = Object.fromEntries(pain.tok.options.map((o) => [o, o === 'Tidak ada' ? 'Tidak' : o]));
      return { head: '', rows: [{ label, hint: body[0].hint, pain: true, items: [...body[0].items, { text: 'Nyeri' }, ...body[1].items], when: null }] };
    }
    if (body.length === 1) {
      const [row] = body;
      return { head: '', rows: [{ ...row, label: row.label && row.label !== label ? `${label}: ${row.label.charAt(0).toLowerCase()}${row.label.slice(1)}` : label }] };
    }
    return { head: label, rows: body };
  }

  const rows = buildRows(tokens, true);
  const colon = rows.length > 1 && rows[0].label.match(/^(.+?)\s*:\s*(.+)$/);
  if (colon) {
    rows[0].label = upper(colon[2]);
    return { head: colon[1], rows };
  }
  rows[0].label = rows[0].label.replace(/\s+:/, ':');
  return { head: '', rows };
};

export const isRowVisible = (row, values, isFilledTok) => {
  if (!row.when) return true;
  const v = values[row.when.id];
  if (v === row.when.value || (Array.isArray(v) && v.includes(row.when.value))) return true;
  // Isian lama tidak boleh tersembunyi, karena tetap ikut tertulis.
  return row.items.some((it) => it.tok && isFilledTok(it.tok, values[it.tok.id]));
};

// ───────────── Kelompok untuk template narasi (Subjective) ─────────────

const GROUPS = ['Keluhan utama', 'Gejala', 'Sifat nyeri', 'Riwayat dan kebiasaan'];
const groupOf = (text, isFirst) => {
  if (isFirst) return 0;
  if (/^(?:nyeri|keluhan (?:dirasakan )?(?:ber|terutama))/i.test(text)) return 2;
  if (/^(?:\W|terdapat|ditemukan)/i.test(text) && !/riwayat/i.test(text)) return 1;
  if (/aktivitas sehari-hari|bekerja|riwayat|terapi|pengobatan|berharap|harapan|penyakit|tinggal bersama|merokok|obat|olahraga|bersekolah|alat bantu|sebelum cedera|usia|dominan|rehabilitasi sebelumnya|kualitas tidur|serupa|dokter/i.test(text)) return 3;
  if (/keluhan timbul|kejadian|tindakan atau cedera|dipicu|sejak/i.test(text)) return 0;
  return 1;
};

/** Paragraf narasi tanpa judul dikelompokkan supaya mudah dicari. Urutan hasil di SOAP tidak berubah. */
export const groupSections = (sections) => {
  if (sections.some((s) => s.title || s.layout === 'lines')) return sections;
  const buckets = GROUPS.map((title) => ({ title, sentences: [] }));
  sections.forEach((s, si) => s.sentences.forEach((sentence, i) => {
    buckets[groupOf(textOf(sentence.tokens).trimStart(), si === 0 && i === 0)].sentences.push(sentence);
  }));
  return buckets.filter((b) => b.sentences.length);
};
