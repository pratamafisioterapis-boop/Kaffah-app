// Ringkasan pasien di beranda terapis: dibaca dari SOAP yang sudah ada, tidak menyimpan apa pun.
// Kalimat ditampilkan apa adanya; yang tidak dikenali tidak ditebak.
import { bacaTemuan, keadaanLalu, masihBermasalah, nilaiPerubahan, rangkaianBerjalan, ringkasTemuan } from './temuanSoap.js';
import { cm, labelLingkar, susunLingkar } from './lingkarTungkai.js';

const JEDA_MAKS = 60 * 86400000;
const KOSONG = /\.{4,}|…/;
const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kalimat = (teks) => String(teks || '').split(/(?<=[.!?])\s+|\n+/).map((k) => k.trim()).filter((k) => k && !KOSONG.test(k));
const titik = (k) => (/[.!?]$/.test(k) ? k : `${k}.`);

/** SOAP keluhan yang sedang berjalan, terbaru dulu. Berhenti di diagnosa lain atau jeda lebih dari 60 hari, kecuali terapis menjawab "diagnosa sama". */
export const seriSekarang = (records) => {
  const urut = rangkaianBerjalan(records);
  const putus = urut.findIndex((r, i) => {
    const baru = urut[i - 1];
    if (!baru || baru.soap_continuation === 'same') return false;
    const beda = baru.diagnosis?.length && r.diagnosis?.length && !r.diagnosis.some((d) => baru.diagnosis.includes(d));
    return beda || new Date(baru.created_at) - new Date(r.created_at) > JEDA_MAKS;
  });
  return putus < 0 ? urut : urut.slice(0, putus);
};

// ── Keluhan ──
const BARIS_LAIN = /^\s*(?:\*\*)?(?:skala nyeri|skrining red flag|red flag|lokasi nyeri|update perkembangan|aktivitas:|catatan terapis)\b/i;
const PEMBUKA = /^(?:\*\*)?(?:keluhan utama\s*:\s*(?:\*\*)?\s*)?(?:(?:pasien|px)\.? (?:datang dengan keluhan(?: utama)?|mengeluhkan|mengeluh|merasakan)\s+|mengeluhkan\s+)?/i;
const SEJAK = /,?\s*(?:dan )?(?:yang )?dirasakan sejak (\d+ (?:hari|minggu|bulan|tahun)) yang lalu/gi;
const DAMPAK = /kesulitan (?:saat|ketika)|bertambah (?:saat|ketika)|berkurang (?:saat|ketika)/i;
const isiKeluhan = (subjective) => kalimat(String(subjective || '').split('\n').filter((b) => !BARIS_LAIN.test(b)).join('\n').replace(/(keluhan utama:(?:\*\*)?)\s*\n/gi, '$1 '));
const ADA_KELUHAN = /datang dengan|datang untuk|mengeluh|keluhan utama/i;

/** { utama, rinci: [kalimat], sejak } dari satu teks Subjective, atau null bila kosong. */
export const bacaKeluhan = (subjective) => {
  const semua = isiKeluhan(subjective);
  if (!semua.length) return null;
  const i = Math.max(semua.findIndex((k) => ADA_KELUHAN.test(k)), 0);
  const lama = [...new Set([...semua[i].matchAll(SEJAK)].map((m) => m[1].toLowerCase()))];
  // Dua keluhan dengan lama yang berbeda: kalimatnya dibiarkan utuh.
  const teks = lama.length === 1 ? semua[i].replace(SEJAK, '') : semua[i];
  const inti = teks.replace(PEMBUKA, '').trim();
  // Bagian tubuhnya belum diisi ("keluhan , terutama saat ..."): tampilkan kalimat aslinya.
  const utama = titik(besar(!inti || /^(?:,|terutama\b)/i.test(inti) ? teks : inti));
  return { utama, rinci: semua.filter((k, j) => j !== i && DAMPAK.test(k)).slice(0, 2).map((k) => titik(besar(k.replace(/^pasien (?:merasa |merasakan )?/i, '')))), sejak: lama.length === 1 ? lama[0] : '' };
};
const PERKEMBANGAN = /(?:^|\n)Update Perkembangan:\s*([^\n]+)/i;

// ── Riwayat kesehatan ──
const PENYAKIT = /hipertensi|darah tinggi|diabet|kencing manis|jantung|stroke|kanker|tumor|osteoporosis|pacemaker|alat pacu|epilepsi|asma\b|cuci darah|gagal ginjal|pengencer darah|koagulan|alergi|hamil\b/i;
const PANTANGAN = /\bpantangan berupa\b|\bprecaution\b/i;
const DISANGKAL = /tidak (?:memiliki|ada|terdapat|sedang|mempunyai)|menyangkal|disangkal|tidak\.?$/i;
const KELUARGA = /\b(?:ibu|ayah|bapak|orang tua|keluarga|suami|istri)(?:nya)?\b/i;
/** Kalimat riwayat kesehatan dan pantangan yang benar-benar tercatat ada. */
export const bacaPerhatian = (subjective) => kalimat(subjective).filter((k) => {
  if (BARIS_LAIN.test(k) || KELUARGA.test(k)) return false;
  if (PANTANGAN.test(k)) return !/tidak (?:ada|memberikan|terdapat)[^,.]*(?:pantangan|precaution)|berupa (?:tidak ada|-)/i.test(k);
  return /riwayat|menderita|penyakit penyerta|sedang hamil/i.test(k) && PENYAKIT.test(k) && !DISANGKAL.test(k.replace(/tidak merokok/gi, ''));
}).map((k) => titik(besar(k
  .replace(/^.*penyakit penyerta berupa\s+(?:riwayat\s+)?/i, 'Riwayat ')
  .replace(/,? dan pasien tidak mengalami komplikasi.*$/i, '')
  .replace(/^pasien\s+/i, '').replace(/^(?:memiliki|mempunyai)\s+/i, ''))));
const RED_FLAG = /(?:^|\n)\*\*Skrining red flag:\*\*\s*([^\n]+)/i;

// ── Tindakan ──
const pisah = (teks, tanda) => {
  const out = ['']; let dalam = 0;
  for (const c of teks) {
    if (c === '(') dalam += 1; else if (c === ')') dalam = Math.max(0, dalam - 1);
    if (c === tanda && !dalam) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim().replace(/\.$/, '')).filter(Boolean);
};
/** Plan tersusun -> [{ judul, isi: [nama] }]; Plan yang diketik bebas -> { teks }. */
export const bacaTindakan = (plan) => {
  const teks = String(plan || '').trim();
  if (!teks) return null;
  const grup = [], latihan = [], lain = [];
  let diLatihan = false;
  teks.split('\n').map((b) => b.trim()).filter(Boolean).forEach((b) => {
    const m = /^(Modalitas elektrofisis|Manual therapy)\s*:\s*(.+)$/i.exec(b);
    if (m) { diLatihan = false; grup.push({ judul: /^modal/i.test(m[1]) ? 'Modalitas' : 'Manual therapy', isi: pisah(m[2], ',') }); return; }
    if (/^Exercise\s*:?$/i.test(b)) { diLatihan = true; return; }
    const f = diLatihan && /^(?:Fase \d[^:]*|Tambahan)\s*:\s*(.+)$/i.exec(b);
    if (f) latihan.push(...pisah(f[1], ';')); else lain.push(b);
  });
  if (latihan.length) grup.push({ judul: 'Latihan', isi: latihan });
  return grup.length ? { grup, lain: lain.join('\n') } : { grup, lain: teks };
};

// ── Pemeriksaan ──
const KUALITATIF = {
  tenderness: ['Nyeri tekan', { berkurang: 'baik', tetap: 'tetap', meningkat: 'buruk' }],
  spasm: ['Spasme otot', { berkurang: 'baik', tetap: 'tetap', meningkat: 'buruk' }],
  swelling: ['Bengkak', { berkurang: 'baik', tetap: 'tetap', bertambah: 'buruk' }],
  neuro: ['Kesemutan / baal', { berkurang: 'baik', tetap: 'tetap', bertambah: 'buruk' }],
};
// Tanda vital punya baris sendiri; satu huruf adalah sisa singkatan, bukan nama pemeriksaan.
const BUKAN_PEMERIKSAAN = /^(?:\S{1,2}$|spo|hr\b|rr\b|td\b|nadi|suhu|tekanan darah|respira)/i;
const TEKS_ARAH = { baik: 'Membaik', tetap: 'Tetap', buruk: 'Memburuk' };

/** Baris pemeriksaan: [{ key, label, awal, kini, arah: { arah, teks } | null, masalah }], yang masih bermasalah dulu. */
export const susunPemeriksaan = (seri) => {
  const { temuan, kualitatif } = keadaanLalu(seri);
  const pertama = new Map();
  [...seri].reverse().forEach((r) => bacaTemuan(r.objective).forEach((t) => { if (!pertama.has(t.key)) pertama.set(t.key, { t, r }); }));
  const angka = temuan.filter((t) => !BUKAN_PEMERIKSAAN.test(t.label) && !labelLingkar(t.label)).map((t) => {
    const a = pertama.get(t.key);
    const lama = a && a.r.created_at !== t.tanggal ? a.t : null;
    const kini = ringkasTemuan(t);
    return { key: t.key, label: t.label.replace(/^MMT\b/, 'Kekuatan otot'), awal: lama ? ringkasTemuan(lama) : '', kini, arah: lama ? nilaiPerubahan(t, lama) : null, masalah: masihBermasalah(t), derajat: t.unit === 'derajat', polos: t.jenis === 'angka' && !t.unit && !t.skala5, tanggal: t.tanggal, usang: t.usang };
  });
  // Tujuh titik lingkar tungkai diringkas menjadi lutut, paha, dan betis.
  const lingkar = susunLingkar(seri).flatMap((k) => k.zona.map((z) => ({
    key: `lingkar:${k.sisi}:${z.jarak}`, label: `Lingkar ${z.nama.toLowerCase()} ${k.sisi}${z.jarak ? ` (${z.titik})` : ''}`, awal: z.awal ? cm(z.awal.nilai) : '', kini: cm(z.kini.nilai), arah: z.ubah,
    masalah: z.keadaan !== 'seimbang', lingkar: true, tanggal: z.kini.tanggal, usang: z.kini.tanggal !== seri[0]?.created_at,
  })));
  const kata = Object.entries(KUALITATIF).filter(([k]) => kualitatif[k]?.ada || kualitatif[k]?.lalu).map(([k, [label, arah]]) => {
    const q = kualitatif[k];
    return { key: k, label, singkat: `${label} ${q.lalu || 'ada'}`, awal: '', kini: q.lokasi ? besar(q.lokasi) : q.ada ? 'Ada' : 'Tidak ada', arah: q.lalu ? { arah: arah[q.lalu], teks: TEKS_ARAH[arah[q.lalu]] } : null, masalah: q.ada !== false };
  });
  const nilai = (b) => (b.masalah ? 0 : 2) + (b.derajat ? 0 : 1) - (b.arah && b.arah.arah !== 'tetap' ? 0.5 : 0);
  return [...angka, ...lingkar, ...kata].sort((x, y) => nilai(x) - nilai(y));
};

/**
 * records: SOAP satu pasien [{ subjective, objective, plan, soap_continuation, created_at, tanggal: 'yyyy-mm-dd', diagnosis: [label], nyeri, terapis }]
 * hariIni: 'yyyy-mm-dd'. null bila pasien belum punya SOAP.
 */
export const ringkasPasien = (records, hariIni) => {
  const semua = (records || []).map((r) => ({ ...r, created_at: r.tanggal ? `${r.tanggal}T12:00:00` : r.created_at, dibuat: r.created_at }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || new Date(b.dibuat) - new Date(a.dibuat));
  const seri = seriSekarang(semua);
  if (!seri.length) return null;
  const akhir = seri[0];

  const sumber = seri.find((r) => isiKeluhan(r.subjective).some((k) => ADA_KELUHAN.test(k))) || seri.find((r) => isiKeluhan(r.subjective).length);
  const keluhan = sumber ? { ...bacaKeluhan(sumber.subjective), tanggal: sumber.created_at } : null;
  const kabar = PERKEMBANGAN.exec(akhir.subjective || '')?.[1]?.trim() || '';

  const riwayat = seri.map((r) => ({ nyeri: r.nyeri ?? null, tanggal: r.created_at }));
  const ada = riwayat.filter((r) => r.nyeri !== null);
  // Belum membaik: tiga sesi terakhir tanpa penurunan. Sama dengan pengingat di form SOAP, yang menghitung hari ini sebagai sesi berikutnya.
  const macet = ada[2] && ada[0].nyeri > 0 && ada[0].nyeri >= ada[2].nyeri ? { sejak: ada[2].tanggal, angka: ada.slice(0, 3).map((r) => r.nyeri).reverse() } : null;
  const nyeri = ada.length ? { deret: [...ada].reverse(), awal: ada[ada.length - 1].nyeri, kini: ada[0].nyeri, macet } : null;

  const catatan = semua.find((r) => bacaPerhatian(r.subjective).length);
  const flag = RED_FLAG.exec(akhir.subjective || '')?.[1] || '';
  const perhatian = [
    ...(flag && !/^tidak/i.test(flag) ? [`Red flag: ${titik(flag)}`] : []),
    ...(catatan ? [...new Set(bacaPerhatian(catatan.subjective))].slice(0, 3) : []),
  ];
  const sebelum = seri.find((r) => r.tanggal !== hariIni && String(r.plan || '').trim());
  return {
    seri, redFlag: flag && !/^tidak/i.test(flag) ? flag.trim() : '', terakhir: akhir.created_at, keluhan, kabar, nyeri, perhatian,
    pemeriksaan: susunPemeriksaan(seri),
    lalu: sebelum ? { tanggal: sebelum.created_at, terapis: sebelum.terapis || '', ...bacaTindakan(sebelum.plan) } : null,
  };
};

/** Tanda singkat untuk kartu di beranda: [{ teks, arah }]. */
export const tandaSingkat = (r) => {
  if (!r) return [];
  const out = [];
  const n = r.nyeri;
  if (n) {
    if (n.macet) out.push({ teks: `Nyeri belum turun, ${n.kini}/10`, arah: 'buruk' });
    else if (n.deret.length > 1) out.push({ teks: n.awal === n.kini ? `Nyeri tetap ${n.kini}/10` : `Nyeri ${n.awal} → ${n.kini}`, arah: n.kini < n.awal || !n.kini ? 'baik' : n.kini > n.awal ? 'buruk' : 'tetap' });
    else out.push({ teks: `Nyeri ${n.kini}/10`, arah: 'tetap' });
  }
  const t = r.pemeriksaan.find((p) => p.derajat && p.masalah) || r.pemeriksaan.find((p) => p.masalah && !p.polos);
  if (t) out.push({ teks: t.singkat || `${t.label} ${t.awal && t.awal !== t.kini ? `${t.awal} → ` : ''}${t.kini}`, arah: t.arah?.arah || 'tetap' });
  return out;
};
