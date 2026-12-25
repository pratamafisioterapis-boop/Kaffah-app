// Satu pintu untuk setiap ucapan: sambungan obrolan dulu, lalu perintah, lalu pertanyaan.
// akhir = jawaban terakhir yang disampaikan, dipakai untuk "ulangi", "lebih singkat", dan "sebutkan semua".
import { muatDasar } from './data';
import { jawabLokal, samakan } from './lokal';
import { perintah } from './aksi';
import { batalkanTerakhir, BARUSAN } from './ubah';

const ULANGI = /^(tolong |coba |maaf |bisa )*(di ?)?(ulangi|ulang|ulangin|bacakan lagi|sebutkan lagi|sekali lagi|apa tadi|tadi apa|tadi bagaimana|apa|hah|gimana tadi|kurang jelas|(tidak|kurang|ga|gak|nggak) (dengar|kedengaran|jelas))( lagi| sekali lagi| jawabannya| yang tadi| tadi| ya)*$/;
const SINGKAT = /^(tolong |coba |bisa |yang )*(lebih |di ?)?(singkat|singkatnya|ringkas|pendek|persingkat|disingkat|intinya|kepanjangan|terlalu panjang)( lagi| saja| ya| dong| apa)*$/;
const RINCI = /^(tolong |coba |bisa |yang )*((sebutkan|bacakan|lihat|tampilkan) (semua|semuanya|lengkapnya|sisanya|yang lain|lainnya|namanya|daftarnya)|siapa saja( itu| namanya| mereka)?|lebih (lengkap|rinci|detail)|rinciannya|rincinya|detailnya|lengkapnya|sisanya( siapa)?|lainnya( siapa)?|yang lain(nya)? siapa)( saja| semua| ya)*$/;
const MAKSUD = /^(?:bukan |eh |salah |tidak |maaf |oh )*(?:maksud(?:ku|nya)?(?: (?:saya|aku))?|yang (?:saya|aku) maksud)(?: itu| adalah| tadi)? (.+)$/; const BUKAN = /^bukan (?:.+?) (?:tapi|melainkan|maksudnya) (.+)$/;
const bersih = ({ ucap, utama, rinci, contoh, rencana, pilihan, nomor, tombol, bahaya }) => ({ ucap, utama, rinci, contoh, rencana, pilihan, nomor, tombol, bahaya });
const singkat = (u) => { const k = u.split(/(?<=[.?]) (?=[A-Z0-9*])/); return `${k[0].replace(/:.*$/, '').replace(/[.]$/, '')}.`; };

export const tanggapi = async (teks, r, siapa, akhir) => {
  await muatDasar(); let q = samakan(teks);
  if (ULANGI.test(q) && akhir) return bersih(akhir);
  if (!r && akhir) {
    if (SINGKAT.test(q)) return { ...bersih(akhir), ucap: singkat(akhir.utama || akhir.ucap) };
    if (RINCI.test(q) && akhir.rinci) { const a = akhir.rinci.slice(0, 8); return { ucap: `${a.map((x) => x.replace(/[.]$/, '')).join('. ')}.${akhir.rinci.length > 8 ? ` Masih ada ${akhir.rinci.length - 8} lagi di layar.` : ''}`, rinci: akhir.rinci, utama: akhir.utama || akhir.ucap }; }
  }
  const m = q.match(MAKSUD) || q.match(BUKAN); if (m) q = r ? `ubah ${m[1]}` : m[1].split(' ').length < 5 ? `kalau ${m[1]}` : m[1];
  if (r && BARUSAN.test(q)) q = 'tidak jadi'; // yang dimaksud adalah permintaan yang sedang ditanyakan
  if (!r) { const u = await batalkanTerakhir(q, siapa); if (u) return u; }
  return (await perintah(q, r, siapa)) || jawabLokal(q);
};
