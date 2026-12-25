// Menguji percakapan penuh di "Rekam anamnesis". Jalankan: node scripts/test-percakapan-anamnesis.mjs
// Tiap percakapan dibaca dengan empat cara, karena browser bisa menyatukan ucapan dua orang di satu baris.
// Fakta yang salah tertulis = gagal. Fakta yang belum tertulis hanya dihitung, dan tidak boleh turun dari batasnya.
import { buildAnamnesisStory, buildFollowUpStory } from '../src/lib/anamnesisStory.js';
import { BARU, LANJUT } from './percakapan-anamnesis.mjs';

const acak = (seed) => { let x = seed; return () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }; };
const satukan = (percakapan, peluang, seed) => {
  const r = acak(seed);
  return percakapan.replace(/,/g, '').split('\n').reduce((hasil, baris, i) => hasil + (i === 0 ? '' : r() < peluang ? ' ' : '\n') + baris, '');
};
const beragam = (peluang, kali) => (t) => [1, 2, 3, 4, 5, 6].map((s) => satukan(t, peluang, s * kali));
const CARA = [
  ['satu ucapan satu baris', (t) => [satukan(t, 0, 1)], 93],
  ['30% baris menyatu', beragam(0.3, 77), 83],
  ['60% baris menyatu', beragam(0.6, 91), 75],
  ['semua di satu baris', (t) => [satukan(t, 2, 1)], 63],
];

let gagal = 0;
CARA.forEach(([cara, ubah, batas]) => {
  let tertulis = 0;
  let semua = 0;
  const salah = new Set();
  const periksa = (nama, teks, wajib, terlarang) => {
    wajib.forEach((re) => { semua += 1; if (re.test(teks)) tertulis += 1; });
    terlarang.forEach((re) => { if (re.test(teks)) salah.add(`${nama}: ${re}`); });
  };
  BARU.forEach(([nama, percakapan, wajib, terlarang]) => ubah(percakapan).forEach((v) => periksa(nama, buildAnamnesisStory(v).text, wajib, terlarang)));
  LANJUT.forEach(([nama, percakapan, nilai, wajib, terlarang]) => ubah(percakapan).forEach((v) => {
    const r = buildFollowUpStory(v);
    periksa(nama, r.text, wajib, terlarang);
    Object.keys(nilai).filter((k) => nilai[k] != null).forEach((k) => {
      semua += 1;
      if (r[k] === nilai[k]) tertulis += 1;
      else if (r[k] != null) salah.add(`${nama}: ${k} = ${r[k]}, seharusnya ${nilai[k]}`);
    });
  }));
  const persen = Math.floor((tertulis / semua) * 100);
  const ok = !salah.size && persen >= batas;
  if (!ok) gagal += 1;
  console.log(`${ok ? 'ok   ' : 'GAGAL'} ${cara}: ${persen}% tertulis (batas ${batas}%), ${salah.size} fakta salah`);
  salah.forEach((s) => console.log(`       ${s}`));
});
console.log(`${BARU.length + LANJUT.length} percakapan`);
process.exit(gagal ? 1 : 0);
