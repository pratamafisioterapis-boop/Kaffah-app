// Pencarian diagnosa yang toleran salah ketik, diurutkan dari yang paling sesuai.
// Dalam satu tingkat kecocokan, diagnosa yang paling sering dipakai tampil lebih dulu.
// Istilah lain ("OA genu", "bahu beku") diarahkan ke diagnosa yang ada lewat namaLainDiagnosa.js.
import { KATA_ABAIKAN, KATA_SAMA, NAMA_LAIN } from './namaLainDiagnosa.js';
import { TANPA_PENGGANTI } from './bagianDiagnosa.js';

const normalize = (value) =>
  String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const tokenize = (value) => normalize(value).split(' ').filter(Boolean);

// Jarak edit Damerau-Levenshtein (transposisi huruf dihitung 1 kesalahan)
const editDistance = (a, b, max) => {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2.length = 0;
    prev2.push(...prev);
    prev = cur;
  }
  return prev[b.length];
};

const maxTypos = (len) => (len >= 8 ? 2 : len >= 4 ? 1 : 0);

// Skor satu kata pencarian terhadap kata-kata label (0 = tidak cocok)
const scoreToken = (token, words) => {
  let best = 0;
  for (const word of words) {
    if (word === token) best = Math.max(best, 100);
    else if (word.startsWith(token)) best = Math.max(best, 85);
    else if (word.includes(token)) best = Math.max(best, 60);
    else {
      const allowed = maxTypos(token.length);
      if (allowed > 0) {
        const head = word.slice(0, token.length + allowed);
        const d = Math.min(editDistance(token, word, allowed), editDistance(token, head, allowed));
        if (d <= allowed) best = Math.max(best, 45 - d * 5);
      }
    }
  }
  return best;
};

const usageBonus = (usage) => Math.min(Math.log2(1 + (Number(usage) || 0)) * 3, 19);

// Skor relevansi teks terhadap kata pencarian, tanpa bonus. Keduanya sudah dinormalkan.
// ketat: untuk nama lain, tanpa tebakan singkatan dan salah ketik pada kata pendek ("ITBS" bukan "CTS").
const scoreTeks = (label, q, ketat = false) => {
  if (!label || !q) return 0;
  if (label === q) return 1000;
  if (label.startsWith(q)) return 800;

  const words = label.split(' ');
  const tokens = q.split(' ');

  // Singkatan, mis. "lbp" -> Low Back Pain, "hnp" -> Hernia Nucleus Pulposus
  if (!ketat && tokens.length === 1 && q.length >= 2 && words.length >= 2) {
    const initials = words.map((w) => w[0]).join('');
    if (initials === q) return 550;
    if (q.length >= 3 && initials.startsWith(q)) return 500;
  }
  const tokenScores = tokens.map((t) => {
    const s = scoreToken(t, words);
    return ketat && t.length < 6 && s < 85 ? 0 : s;
  });
  if (tokenScores.some((s) => s === 0)) {
    if (ketat) return 0;
    // Salah ketik pada frasa utuh (mis. spasi hilang/berlebih)
    const allowed = maxTypos(q.length);
    const compactQ = q.replace(/ /g, '');
    const compactL = label.replace(/ /g, '');
    if (allowed > 0 && editDistance(compactQ, compactL.slice(0, compactQ.length + allowed), allowed) <= allowed) return 150;
    return 0;
  }

  if (label.includes(q)) return 600;
  const avg = tokenScores.reduce((a, b) => a + b, 0) / tokenScores.length;
  // 200-499: semua kata cocok (awalan/bagian kata), lalu 100-199: ada salah ketik
  return avg >= 60 ? 300 + avg : 100 + avg;
};

// ── Nama lain ("supraspinatus tear" -> Rotator cuff syndrome) ──
const PADANAN = KATA_SAMA.flatMap(([utama, ...lain]) => lain.map((k) => [normalize(k), normalize(utama)]))
  .sort((a, b) => b[0].length - a[0].length);
const ABAIKAN = new Set(KATA_ABAIKAN);
/** "ruptur hamstring kanan" -> "tear hamstring": kata yang artinya sama disamakan, sisi tubuh dibuang. */
const samakan = (teks) => {
  const hasil = PADANAN.reduce((t, [k, utama]) => t.split(` ${k} `).join(` ${utama} `), ` ${teks} `);
  return hasil.split(' ').filter((w) => w && !ABAIKAN.has(w)).join(' ');
};

// Kata yang tidak menambah arti: "bankart" sudah cukup untuk "Bankart lesion".
const PELENGKAP = new Set(['lesion', 'injury', 'palsy', 'sprain', 'tendinitis', 'bursitis']);
const jumlahKata = (k) => k.split(' ').length;
const bentuk = (teks, rinci) => {
  const n = normalize(teks), k = samakan(n);
  return { teks, rinci, n, k, perlu: Math.max(1, k.split(' ').filter((w) => !PELENGKAP.has(w)).length) };
};
const ISTILAH = new Map(NAMA_LAIN.map((d) => [d.diagnosa.trim().toLowerCase(), [
  ...d.sama.map((t) => bentuk(t, false)), ...d.rinci.map((t) => bentuk(t, true)),
]]));

/**
 * { skor, cocok }: cocok = { istilah, rinci, catat } bila diagnosanya ketemu lewat nama lain, bukan lewat namanya sendiri.
 * catat: istilahnya masuk SOAP. Hanya bila diketik lengkap: "supraspinatus" saja belum berarti "supraspinatus tear".
 */
const nilaiDiagnosa = (option, query) => {
  const bonus = usageBonus(option.usage);
  const q = normalize(query);
  if (!q) return { skor: bonus };
  const k = samakan(q);
  const label = normalize(option.label);
  let skor = Math.max(scoreTeks(label, q), scoreTeks(samakan(label), k) * 0.95);
  let cocok;
  for (const t of ISTILAH.get(String(option.label || '').trim().toLowerCase()) || []) {
    const s = Math.max(scoreTeks(t.n, q, true), scoreTeks(t.k, k, true));
    // Istilah yang ditulis persis mengalahkan tebakan lewat nama diagnosa lain ("FAI" bukan Respiratory failure).
    // Nilainya sama: istilah yang paling dekat panjangnya didahulukan.
    const nilai = !s ? 0 : s >= 1000 ? (t.n === q ? 965 : 960) : s * 0.7 + 10 * Math.min(1, q.length / t.n.length);
    if (nilai > skor) { skor = nilai; cocok = { istilah: t.teks, rinci: t.rinci, catat: t.rinci && jumlahKata(k) >= t.perlu }; }
  }
  return { skor: skor ? skor + bonus : 0, cocok };
};

// Skor relevansi + bonus frekuensi (bonus < 20 sehingga relevansi tetap dominan)
export const scoreDiagnosis = (option, query) => nilaiDiagnosa(option, query).skor;

// Urutkan opsi diagnosa. Query kosong: urut dari yang paling sering dipakai.
// Yang ketemu lewat nama lain membawa `cocok` untuk ditampilkan di bawah namanya.
export const rankDiagnosisOptions = (options, query, limit = 50) => {
  const list = Array.isArray(options) ? options : [];
  const q = normalize(query);
  const alpha = (a, b) => String(a.label || '').localeCompare(String(b.label || ''), 'id', { sensitivity: 'base' });

  if (!q) {
    return [...list]
      .sort((a, b) => (Number(b.usage) || 0) - (Number(a.usage) || 0) || alpha(a, b))
      .slice(0, limit);
  }

  return list
    .map((option) => ({ option, ...nilaiDiagnosa(option, query) }))
    .filter((r) => r.skor > 0)
    .sort((a, b) => b.skor - a.skor || alpha(a.option, b.option))
    .slice(0, limit)
    .map((r) => (r.cocok ? { ...r.option, cocok: r.cocok } : r.option));
};

// Pilihan untuk rekap dan SOAP: diagnosa yang sudah diganti (`diganti`, dari getDiagnosisOptions) tidak ditawarkan;
// mencari namanya ("fracture patella") menampilkan penggantinya.
export const rankDiagnosisAktif = (options, query, limit = 50) => {
  const list = (Array.isArray(options) ? options : []).filter((o) => o.diganti !== TANPA_PENGGANTI);
  if (!normalize(query)) return rankDiagnosisOptions(list.filter((o) => !o.diganti), query, limit);
  const hasil = new Map();
  rankDiagnosisOptions(list, query, limit).forEach((o) => {
    const p = o.diganti && list.find((x) => String(x.label || '').trim().toLowerCase() === o.diganti);
    const pilihan = p ? { ...p, cocok: { istilah: String(o.label).trim(), rinci: false, catat: false } } : o;
    if (!hasil.has(pilihan.value)) hasil.set(pilihan.value, pilihan);
  });
  return [...hasil.values()];
};
