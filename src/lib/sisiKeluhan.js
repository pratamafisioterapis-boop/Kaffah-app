// Sisi keluhan: dijawab sekali di awal SOAP, lalu menjadi isian awal pilihan "(kanan/kiri)" di template.
// Terapis tetap bisa menggantinya di tiap baris, mis. nyeri alih.
// Uji: node scripts/test-sisi-keluhan.mjs

export const SISI_KELUHAN = { kanan: ['kanan'], kiri: ['kiri'], keduanya: ['kanan', 'kiri'] };

// Bukan sisi keluhannya: tangan dominan, tidur miring ke ..., pergeseran ke arah ...
const BUKAN_SISI = /(?:menggunakan tangan|dominan|\bke|\barah|\bmiring)\s*$/i;
const duaSisi = (options) => options?.length === 2 && options.map((o) => String(o).trim().toLowerCase()).sort().join() === 'kanan,kiri';

/** Id pilihan kanan/kiri dalam satu kalimat template yang menanyakan sisi keluhannya. */
export const tokenSisi = (tokens) => (tokens || []).filter((t, i, a) => t.t === 'choice' && duaSisi(t.options) && !BUKAN_SISI.test(a[i - 1]?.t === 'text' ? a[i - 1].v : '')).map((t) => t.id);

/** Apakah template menanyakan sisi keluhan sama sekali. */
export const tanyaSisi = (template) => {
  const teks = String(template || '');
  for (const m of teks.matchAll(/\((?:kanan\/kiri|kiri\/kanan)\)/gi)) if (!BUKAN_SISI.test(teks.slice(0, m.index))) return true;
  return false;
};

const satu = (daftar) => { const isi = [...new Set(daftar)]; return isi.length === 1 ? isi[0] : null; };
/** Sisi dari bagian tubuh diagnosa: hanya bila semuanya sama. daftar: [{ sisi }] */
export const sisiBagian = (daftar) => satu((daftar || []).map((x) => x.sisi).filter(Boolean));
/** Sisi dari tanda di gambar tubuh. Tanda di kedua sisi berarti keduanya; tanda di tengah diabaikan. */
export const sisiTitik = (titik) => {
  const s = new Set((titik || []).flatMap((t) => /\b(kanan|kiri)\b/i.exec(t.nama || '')?.[1]?.toLowerCase() || []));
  return s.size === 2 ? 'keduanya' : s.size === 1 ? [...s][0] : null;
};
