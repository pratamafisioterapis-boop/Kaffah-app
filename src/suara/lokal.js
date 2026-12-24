// Penjawab tanpa AI: mengenali maksud dari kata kunci, lalu menghitung langsung dari data. Tidak memakai kredit apa pun.
// Mengembalikan null bila tidak paham, supaya tidak pernah menebak.
import { bacaJam } from './aksi';
import { bakukan, betulkan, jarak } from './bahasa';
import { dariBank, contohAcak, CONTOH_UTAMA } from './bank';
import { tanyaHariIni } from './tanya';
import { muatDasar, daftarTerapis, daftarPasien, awalRekap, uangPeriode, pengeluaranKategori, sesiPeriode, pendapatanPerTerapis, pasienBaru, riwayat, booking, slotKosong, paket, stokTipis, cuti, ulasan, utilisasi, kosongPada, bertugas, ulangTahun, antre, jamRamai, dibatalkan, hariIni, jamKini, geser } from './data';

const BLN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const HARI = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
export const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const tglUcap = (d) => { const [, m, h] = d.split('-').map(Number); return `${h} ${besar(BLN[m - 1])}`; };
export const hariUcap = (d) => besar(HARI[new Date(`${d}T00:00:00Z`).getUTCDay()]);
export const koma = (n, d = 1) => n.toFixed(d).replace(/\.0+$/, '').replace('.', ',');
export const uang = (n) => { const a = Math.abs(n), m = n < 0 ? 'minus ' : ''; return m + (a >= 1e9 ? `${koma(a / 1e9)} miliar rupiah` : a >= 1e6 ? `${koma(a / 1e6)} juta rupiah` : a >= 1e3 ? `${koma(a / 1e3, 0)} ribu rupiah` : `${Math.round(a)} rupiah`); };
export const daftar = (a, n = 4) => { const x = a.slice(0, n), sisa = a.length - x.length; if (sisa > 0) return `${x.join(', ')}, dan ${sisa} lainnya`; return x.length > 1 ? `${x.slice(0, -1).join(', ')} dan ${x.at(-1)}` : x[0] || ''; };
const jam = (j) => j.replace(':', '.');
export const jamUcap = jam;
export const ada = (q, ...k) => k.some((x) => new RegExp(`(^|[^a-z])(${x})([^a-z]|$)`).test(q));

// Periode dari kalimat. ke: arah bila hari disebut tanpa keterangan (jadwal = ke depan, laporan = ke belakang)
export const periode = (q, ke, baku) => {
  const h = hariIni(); const awal = `${h.slice(0, 8)}01`; const akhirBulan = (d) => geser(`${geser(`${d.slice(0, 8)}01`, 32).slice(0, 8)}01`, -1); const satu = (d, n) => ({ dari: d, sampai: d, nama: n });
  const n = new Date(`${h}T00:00:00Z`).getUTCDay(); const senin = geser(h, -((n + 6) % 7)); const lalu = `${geser(awal, -1).slice(0, 8)}01`;
  const th = +(q.match(/\b(20\d\d)\b/)?.[1] || (ada(q, 'tahun (lalu|kemarin)') ? +h.slice(0, 4) - 1 : 0)); // tahun yang disebut
  if (/(tanggal )?\d{1,2} (sampai|hingga|sampe) (tanggal )?\d{1,2}\b/.test(q)) return { salah: true };
  const t = q.match(new RegExp(`(\\d{1,2})\\s+(${BLN.join('|')})`)) || q.match(/tanggal\s+(\d{1,2})/); if (t) { let m = t[2] ? BLN.indexOf(t[2]) + 1 : +h.slice(5, 7); let y = th || +h.slice(0, 4); if (!th && t[2] && ke > 0 && m < +h.slice(5, 7) - 6) y += 1; if (!t[2]) { const k = +h.slice(8); if (ada(q, 'bulan (lalu|kemarin)')) m -= 1; else if (ada(q, 'bulan depan')) m += 1; else if (ada(q, 'bulan ini')) { /* tetap */ } else if (ke > 0 && +t[1] < k) m += 1; else if (ke < 0 && +t[1] > k) m -= 1; if (m > 12) { m = 1; y += 1; } if (m < 1) { m = 12; y -= 1; } } const d = `${y}-${String(m).padStart(2, '0')}-${String(+t[1]).padStart(2, '0')}`; if (Number.isNaN(Date.parse(d)) || +t[1] < 1 || new Date(`${d}T00:00:00Z`).getUTCDate() !== +t[1]) return { salah: true }; return satu(d, `${tglUcap(d)}${y === +h.slice(0, 4) ? '' : ` ${y}`}`); }
  const mundur = q.match(/\b(\d{1,3}) (hari|minggu) (yang )?(lalu|terakhir|ke depan|lagi)/) || q.match(/\bse(hari|minggu|bulan) ()()(terakhir|ke depan)/);
  if (mundur) { const [, a, b, , c] = mundur; const x = b ? +a * (b === 'minggu' ? 7 : 1) : { hari: 1, minggu: 7, bulan: 30 }[a]; if (c === 'lalu' && b === 'minggu') return { dari: geser(senin, -x), sampai: geser(senin, 6 - x), nama: `${a} minggu lalu` }; if (c === 'lalu') return satu(geser(h, -x), tglUcap(geser(h, -x))); if (c === 'lagi') return satu(geser(h, x), tglUcap(geser(h, x))); return c === 'terakhir' ? { dari: geser(h, -x + 1), sampai: h, nama: `${x} hari terakhir` } : { dari: h, sampai: geser(h, x), nama: `${x} hari ke depan` }; }
  if (/\b(setahun|1 tahun)( (terakhir|ini|penuh))?\b/.test(q)) return { dari: geser(h, -364), sampai: h, nama: '12 bulan terakhir' };
  const bl = q.match(/\b(\d{1,2}) bulan (yang )?(lalu|terakhir)/); if (bl) { const x = new Date(`${awal}T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() - bl[1] + (bl[3] === 'lalu' ? 0 : 1)); const d = x.toISOString().slice(0, 10); return bl[3] === 'lalu' ? { dari: d, sampai: akhirBulan(d), nama: `${besar(BLN[+d.slice(5, 7) - 1])} ${d.slice(0, 4)}`, bulan: true } : { dari: d, sampai: h, nama: `${bl[1]} bulan terakhir` }; }
  if (/\b\d+ (bulan|tahun) (yang )?(lalu|terakhir|lagi)/.test(q)) return { salah: true };
  // "bulan kemarin" dan "senin kemarin" diperiksa sebelum "kemarin", "kemarin lusa" sebelum "lusa".
  if (ada(q, '(minggu|pekan) (lalu|kemarin)')) return { dari: geser(senin, -7), sampai: geser(senin, -1), nama: 'minggu lalu' }; if (ada(q, '(minggu|pekan) depan')) return { dari: geser(senin, 7), sampai: geser(senin, 13), nama: 'minggu depan' }; if (ada(q, '(minggu|pekan) ini')) return { dari: senin, sampai: geser(senin, 6), nama: 'minggu ini' };
  if (ada(q, 'bulan (lalu|kemarin)')) return { dari: lalu, sampai: akhirBulan(lalu), nama: 'bulan lalu', bulan: true }; if (ada(q, 'bulan ini')) return { dari: awal, sampai: h, nama: 'bulan ini', bulan: true };
  if (ada(q, 'seminggu')) return { dari: senin, sampai: geser(senin, 6), nama: 'minggu ini' };
  const hk = q.match(new RegExp(`\\b(${HARI.join('|')}) (lalu|kemarin|depan)\\b`)); if (hk) { const w = HARI.indexOf(hk[1]); const d = geser(h, hk[2] === 'depan' ? ((w - n + 7) % 7 || 7) : -((n - w + 7) % 7 || 7)); return satu(d, `hari ${besar(hk[1])}, ${tglUcap(d)}`); }
  if (ada(q, 'kemarin lusa', 'lusa kemarin')) return satu(geser(h, -2), 'kemarin lusa'); if (ada(q, 'lusa')) return satu(geser(h, 2), 'lusa'); if (ada(q, 'besok')) return satu(geser(h, 1), 'besok'); if (ada(q, 'kemarin')) return satu(geser(h, -1), 'kemarin'); if (ada(q, 'hari ini', 'sekarang', 'tadi', 'nanti', '(pagi|siang|sore|malam) ini')) return satu(h, 'hari ini');
  const b = BLN.findIndex((x) => ada(q, x)); if (b >= 0) { let y = th || +h.slice(0, 4); if (!th && b + 1 > +h.slice(5, 7) && ke < 0) y -= 1; const d = `${y}-${String(b + 1).padStart(2, '0')}-01`; return d === awal ? { dari: awal, sampai: h, nama: 'bulan ini', bulan: true } : { dari: d, sampai: akhirBulan(d), nama: `${besar(BLN[b])} ${y}`, bulan: true }; }
  const w = HARI.findIndex((x) => ada(q, `(hari )?${x}`)); if (w >= 0) { const g = ke > 0 ? (w - n + 7) % 7 : -((n - w + 7) % 7); const d = geser(h, g); return satu(d, `hari ${besar(HARI[w])}, ${tglUcap(d)}`); }
  if (th || ada(q, 'tahun ini')) { const y = th || +h.slice(0, 4); const kini = y === +h.slice(0, 4); return { dari: `${y}-01-01`, sampai: kini ? h : `${y}-12-31`, nama: kini ? 'tahun ini' : `tahun ${y}` }; }
  if (ada(q, 'selama ini', 'sejak awal', 'semua waktu')) return { dari: awalRekap() || h, sampai: h, nama: 'sejak awal' };
  if (ada(q, 'tahun')) return { salah: true };
  return baku === 'hari' ? satu(h, 'hari ini') : { dari: awal, sampai: h, nama: 'bulan ini', bulan: true };
};
const pecahNama = (n) => String(n || '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
const namaSemua = () => new Set([...daftarTerapis().map((t) => t.nama), ...daftarPasien().map((p) => p.full_name)].flatMap(pecahNama));
// Pemilik Kaffah juga terapis, jadi "jadwal saya" berarti jadwalnya sendiri.
let pemilik = ''; export const setPemilik = (n) => { pemilik = String(n || ''); };
// Sapaan yang diminta pemilik. Nama lain tetap "Anda".
const SAPAAN = { adi: 'Pak' }; const depan = () => pecahNama(pemilik)[0] || '';
export const panggilan = () => (SAPAAN[depan()] ? `${SAPAAN[depan()]} ${depan()[0].toUpperCase()}${depan().slice(1)}` : '');
export const sapa = (t) => { const n = panggilan(); return n ? t.replace(/\bAnda\b/g, 'Bapak').replace(/^Baik, tidak jadi\./, `Baik ${n}, tidak jadi.`).replace(/^(Sudah|Sama-sama|Halo)\./, `$1, ${n}.`) : t; };
// "Jadwal bapak hari ini", "izin Pak Adi": yang dimaksud pemilik sendiri.
export const diri = (q) => { if (!panggilan()) return q; const t = q.replace(/\b(bapak|pak)\b(?=\s*$| (hari|besok|lusa|kemarin|minggu|bulan|tanggal|jam|pagi|siang|sore|malam|senin|selasa|rabu|kamis|jumat|sabtu|seharian|izin|cuti|libur|sakit|tidak|mau|kapan|apa|berapa)\b)/g, 'saya'); return ada(t, 'izin', 'cuti', 'libur') ? t.replace(new RegExp(`\\b(pak |bapak |fisio |terapis )*${depan()}\\b`, 'g'), 'saya') : t; };
export const terapisPemilik = () => { const p = pecahNama(pemilik).filter((x) => x.length > 2); const n = (t) => pecahNama(t.nama).filter((x) => p.includes(x)).length; const a = daftarTerapis().filter(n).sort((x, y) => n(y) - n(x)); return a.length && (a.length === 1 || n(a[0]) > n(a[1])) ? a[0] : null; };
// Panggilan sehari-hari terapis. Diganti hanya bila tidak ada pasien bernama persis itu.
const PENDEK = { dila: 'nurfadilah', dil: 'nurfadilah', nis: 'annisa', pras: 'prasetyo', pra: 'prasetyo' };
export const samakan = (t) => { const nama = namaSemua(); const T = new Set(daftarTerapis().flatMap((x) => pecahNama(x.nama))); return bakukan(t).split(' ').map((w) => (PENDEK[w] && !nama.has(w) && T.has(PENDEK[w]) ? PENDEK[w] : w)).join(' '); };
const cariTerapis = (q, nama) => {
  const T = daftarTerapis().map((t) => t.nama); const w = q.split(' '); const cari = (f) => T.find((n) => pecahNama(n).some((x) => x.length > 2 && f(x)));
  const tegas = cari((x) => w.includes(x)); if (tegas) return tegas;
  // "Fadilah" untuk Nurfadilah, "Anisa" untuk Annisa. Bila ada pasien bernama sama, terapis didahulukan hanya pada kalimat tentang jadwal atau kinerja.
  const topik = ada(q, 'jadwal', 'slot', 'pendapatan', 'target', 'utilisasi', 'kosong', 'terapis', 'insentif'); const mirip = cari((x) => w.some((y) => y.length > 4 && !DIKENAL.has(y) && (topik || !nama.has(y)) && (jarak(x, y) === 1 || x.endsWith(y) || x.startsWith(y)))); if (mirip) return mirip;
  if (ada(q, '(jadwal|pasien|sesi|slot|target|booking|insentif) (saya|aku|ku)')) return terapisPemilik()?.nama;
  return undefined;
};
export const cariPasien = (nama) => {
  const w = pecahNama(nama); if (!w.length) return []; const saring = (f) => daftarPasien().filter((o) => { const x = pecahNama(o.full_name); return w.every((y) => x.some((z) => z === y || (y.length > 3 && z.startsWith(y)) || f(y, z))); });
  const pas = saring(() => false); return pas.length ? pas : saring((y, z) => y.length > 4 && z.length > 4 && jarak(y, z) === 1);
};
const ambil = (o, n) => Object.entries(o).find(([k]) => k === n)?.[1] || 0;

const HALAMAN = [['dashboard', /^(beranda|dashboard|home|halaman depan)$/, 'Beranda'], ['accounting', /^(finance|keuangan|accounting|laporan keuangan)$/, 'Keuangan'], ['daily-recap', /^(rekap harian|daily recap|rekap hari ini|rekap)$/, 'Rekap harian'], ['appointments', /^(kalender|kalender booking|booking|appointment|jadwal)$/, 'Kalender booking'], ['database-patients', /^(database pasien|data pasien|daftar pasien|pasien)$/, 'Database pasien'], ['package-recaps', /^(rekap paket|paket)$/, 'Rekap paket'], ['inventory', /^(stok|stok barang|inventory|inventaris|gudang)$/, 'Stok barang'], ['medical-records', /^(rekam medis)$/, 'Rekam medis'], ['waiting-list', /^(daftar tunggu|waiting list)$/, 'Daftar tunggu'], ['settings', /^(pengaturan|setelan|settings)$/, 'Pengaturan']];
// Kata pelengkap yang aman diabaikan. Kata lain yang tidak dikenal tetap membuat pertanyaan ditolak, supaya tidak menebak.
const ISIAN = 'tolong|coba|mohon|cek|sebut|sebutkan|bacakan|kasih|beri|beritahu|tahu|tau|tanya|lihat|liat|lihatkan|tampilkan|tunjukkan|info|infokan|cari|carikan|bagaimana|apa|apakah|berapa|kapan|siapa|mana|saja|yang|ada|adakah|saya|aku|kita|kami|klinik|mau|ingin|bisa|dan|atau|kalau|kalo|terus|untuk|buat|dengan|sama|dari|di|ke|pada|itu|ini|sudah|udah|masih|akan|banyak|banyaknya|kira-kira|kira|lagi|dulu|ya|oke|halo|hai|semua|seluruh|total|jumlah|daftar|list|isi|isinya|lengkap|detail|sekarang|sampai|hari|minggu|bulan|tahun|tanggal|jam|besok|lusa|kemarin|nanti|tadi|pagi|siang|sore|malam|depan|lalu|terakhir|datang|dateng|berobat|berkunjung';
const TOPIK = 'paket|terapi|kunjungan|pasien|bapak|ibu|pak|bu|kak|nama|atas|kali|sisa|riwayat|jadwal|booking|appointment|data|berikut|berikutnya|selanjutnya|punya|sesi|tentang|terdaftar|hadir|janji';
const BUANG = new RegExp(`(?<![a-z-])(${ISIAN}|${TOPIK})(?![a-z-])`, 'g');
const DIKENAL = new Set([...ISIAN.split('|'), ...TOPIK.split('|'), ...BLN, ...HARI, 'terapis', 'kosong', 'masuk', 'libur', 'ramai', 'pendapatan', 'untung', 'penuh', 'habis', 'stok', 'barang']);
export const TANGGAL_BINGUNG = { ucap: 'Tanggalnya belum jelas. Sebut misalnya *hari ini* atau *bulan lalu*.' };
export const PER_HARI = { ucap: 'Itu hanya bisa ditanya per hari, misalnya *hari ini* atau *besok*.' };
// Dibacakan bila tidak paham: ulangi yang terdengar, supaya jelas salah dengar atau memang belum bisa dijawab.
export const belumPaham = (t) => ({ ucap: `Saya dengar "${t.length > 60 ? `${t.slice(0, 60).trim()}...` : t}", tapi belum bisa menjawabnya. Coba salah satu ini.`, contoh: contohAcak(), takPaham: true });

// Pertanyaan lanjutan: "kalau besok?" atau "kalau Rina?" memakai topik pertanyaan sebelumnya.
export const POLA_WAKTU = new RegExp(`\\b(${[`\\d{1,2} (${BLN.join('|')})( 20\\d\\d)?`, 'tanggal \\d{1,2}', '(minggu|pekan|bulan|tahun) (ini|lalu|kemarin|depan)', '\\d{1,3} (hari|minggu|bulan) (yang )?(lalu|terakhir|lagi|ke depan)', 'se(minggu|bulan) terakhir', '(setahun|1 tahun)( (terakhir|penuh))?', `(hari )?(${HARI.join('|')})( (lalu|kemarin|depan|ini))?`, 'hari ini', 'kemarin lusa', 'besok', 'lusa', 'kemarin', 'sekarang', 'tadi', 'nanti', `(bulan )?(${BLN.join('|')})( 20\\d\\d)?`, '(tahun )?20\\d\\d'].join('|')})\\b`, 'g');
const BAGIAN = /\b(pagi|siang|sore|malam)\b/g; const JENIS = /\b(terapis )?(pria|wanita|laki-laki|laki|perempuan|cowok|cewek)( saja)?\b/g;
let ingat = null; export const kapanTanya = () => ingat?.pada || 0;
export const lupaTopik = () => { ingat = null; };
export const jawabLokal = async (tanya) => {
  await muatDasar(); const nama = namaSemua(); const q = betulkan(diri(samakan(tanya)).replace(/:/g, ' '), nama);
  // "Hari ini bagaimana?" selalu berarti ringkasan, bukan sambungan pertanyaan sebelumnya.
  const lama = ingat && Date.now() - ingat.pada < 120000 && !tanyaHariIni(q) ? ingat.q : null; const inti = q.replace(/^(terus |lalu |dan )?(kalau |kalo |bagaimana dengan |bagaimana kalau |untuk |yang )?/, '').replace(/ (bagaimana|berapa|juga|saja)$/, '').trim();
  let tanyaPenuh = q;
  if (lama && inti) {
    const kenapa = inti.match(/^(?:kok |jadi )?(?:kenapa|mengapa|penyebabnya|sebabnya)(?: (?:bisa |jadi |kok )?(naik|turun|menurun|meningkat|begitu|segitu|sepi|ramai|sedikit))?(?: apa)?$/);
    const potong = inti.replace(POLA_WAKTU, ' ').replace(BAGIAN, ' ').replace(JENIS, ' ').replace(/\s+/g, ' ').trim(); const T = !potong.includes(' ') && cariTerapis(potong, nama); const w = inti.replace(potong, ' ');
    // kata yang disebut lagi menggantikan yang lama: waktu dengan waktu, pagi dengan sore, pria dengan wanita
    const dasar = [POLA_WAKTU, BAGIAN, JENIS].reduce((t, re) => (w.match(re) ? t.replace(re, ' ') : t), lama);
    if (kenapa) tanyaPenuh = `kenapa ${/naik|meningkat|ramai/.test(kenapa[1] || '') ? 'naik' : 'turun'} ${lama}`;
    else if (!potong) tanyaPenuh = `${dasar} ${inti}`;
    else if (T && (/^(terus |lalu |dan )?(kalau|kalo|bagaimana dengan)/.test(q) || / (juga|saja)$/.test(q))) { const buang = daftarTerapis().flatMap((t) => pecahNama(t.nama)); tanyaPenuh = `${dasar.split(' ').filter((x) => !buang.includes(x)).join(' ')} ${inti}`; }
  }
  tanyaPenuh = tanyaPenuh.replace(/\s+/g, ' ').trim(); const h = await jawab(tanyaPenuh, nama);
  if (h?.orang) ingat = null; else if (h && !h.nav && !h.umum) ingat = { q: tanyaPenuh, pada: Date.now() }; return h;
};
const pakaiTerapis = (q, nama) => {
  let T = cariTerapis(q, nama); // "Budi Santoso" adalah pasien walau ada terapis bernama Santoso
  if (T) { const w = q.replace(BUANG, ' ').trim().split(/\s+/); const t = pecahNama(T); if (w.length > 1 && !w.every((x) => t.includes(x)) && daftarPasien().some((o) => { const n = pecahNama(o.full_name); return w.every((x) => n.some((z) => z === x || (x.length > 4 && jarak(x, z) === 1))); })) T = undefined; }
  return T;
};
const jawab = async (q, nama) => {
  const j = (ucap) => ({ ucap }); const umum = (ucap) => ({ ucap, umum: true }); const orang = (ucap) => ({ ucap, orang: true });
  if (/^(halo|hai|hei|hey|hallo|kaffah|pagi|siang|sore|malam|selamat (pagi|siang|sore|malam)|assalamualaikum|oke|tes|test|ok|halo halo)?$/.test(q)) return umum('Halo. Mau tanya apa?');
  if (ada(q, 'bantuan', 'tolong bantu', 'cara pakai', 'contoh', '(daftar|list) pertanyaan') || /\b(bisa|dapat) (di)?(tanya|tanyakan|bantu)?( )?(apa|apa saja)\b|apa( saja)? yang bisa/.test(q)) return { ...umum('Ini contohnya. Bisa juga buat, pindah, atau batalkan booking.'), contoh: CONTOH_UTAMA };
  const jb = await dariBank(q, pakaiTerapis(q, nama)); if (jb) return jb;
  if (ada(q, 'kenapa', 'mengapa', 'saran', 'sebaiknya', 'analisa', 'analisis', 'prediksi')) return umum('Saya bisa menyebut data, tapi belum bisa memberi saran. Coba tanya *apa yang perlu diperhatikan*.');
  if (/^(tolong |coba )?(kirim|kirimkan|kirimin|wa|telepon|telpon|hubungi)\b/.test(q)) return umum('Mengirim pesan atau menelepon belum bisa lewat suara.');
  // buka halaman
  const bk = q.match(/^(?:tolong |coba |mau )?(?:buka|bukakan|tampilkan|lihat|masuk ke|pergi ke|pindah ke|pindahkan ke|kembali ke|balik ke|ke) (?:ke )?(?:halaman |menu |bagian |tab )?(.+?)(?: saja| ya)?$/); if (bk) { const h = HALAMAN.find(([, re]) => re.test(bk[1].trim())); if (h) return { ...j(`${h[2]}.`), nav: `/owner/${h[0]}` }; if (/^(tolong |coba )?(buka|bukakan) /.test(q)) return umum('Halaman itu belum bisa dibuka lewat suara.'); }
  const uangT = ada(q, 'pendapatan', 'omset', 'omzet', 'pemasukan', 'penghasilan', 'income', 'transaksi', 'dapat berapa', 'dapat uang berapa', 'berapa dapat'), labaT = ada(q, 'laporan keuangan', 'laba', 'untung', 'keuntungan', 'profit', 'rugi'), keluarT = ada(q, 'pengeluaran', 'biaya', 'belanja');
  const akhirData = hariIni(), awalData = awalRekap() || akhirData; const luar = (p) => p.sampai < awalData || p.dari > akhirData; const kosongData = (p) => j(p.dari > akhirData ? `Data ${p.nama} belum ada.` : `Data ${p.nama} tidak ada. Rekap dimulai ${tglUcap(awalData)} ${awalData.slice(0, 4)}.`);
  const T = pakaiTerapis(q, nama);

  // hari, tanggal, dan jam sekarang
  if (/^(sekarang |hari ini )?(hari apa|tanggal berapa|jam berapa)( (ini|sekarang|hari ini|ya|sekarang ya))?$/.test(q)) return umum(q.includes('jam') ? `Sekarang jam *${jam(jamKini())}*.` : `Hari ini *${hariUcap(akhirData)}, ${tglUcap(akhirData)}*.`);
  if (uangT || labaT || keluarT) {
    const p = periode(q.replace(/(di)?banding(kan)?.*$|daripada.*$/, ''), -1); if (p.salah) return TANGGAL_BINGUNG; if (luar(p)) return kosongData(p); const N = besar(p.nama);
    if (T && uangT) { const [a, b] = await Promise.all([pendapatanPerTerapis(p.dari, p.sampai), sesiPeriode(p.dari, p.sampai)]); const v = ambil(a, T); return j(`Pendapatan ${T} ${p.nama} *${uang(v)}*, dari ${ambil(b.perTerapis, T)} sesi.`); }
    if (T) return j('Per terapis baru bisa ditanya pendapatannya.');
    if (ada(q, 'per terapis', '(tiap|setiap|semua|seluruh) terapis', 'masing-masing', 'tertinggi', 'terbesar') && uangT) { const e = Object.entries(await pendapatanPerTerapis(p.dari, p.sampai)); if (!e.length) return j(`Belum ada pendapatan ${p.nama}.`); return j(`${N}, pendapatan terbesar dari *${e[0][0]}*, ${uang(e[0][1])}.${e.length > 1 ? ` Lalu ${daftar(e.slice(1).map(([n, v]) => `${n} ${uang(v)}`), 4)}.` : ''}`); }
    const r = await uangPeriode(p.dari, p.sampai); const tanpaBanding = ada(q, 'banding', 'dibanding', 'dibandingkan', 'daripada', 'naik', 'turun') ? ' Yang bisa dibandingkan baru pendapatan dan kunjungan.' : '';
    if (keluarT && !uangT && !labaT) { const e = ada(q, 'terbesar', 'terbanyak', 'paling (besar|banyak)', 'apa saja') && Object.entries(await pengeluaranKategori(p.dari, p.sampai)); if (e?.length) return j(`Pengeluaran terbesar ${p.nama} *${e[0][0]}*, ${uang(e[0][1])}.${e.length > 1 ? ` Lalu ${daftar(e.slice(1).map(([n, v]) => `${n} ${uang(v)}`), 3)}.` : ''}`); return j(`Pengeluaran ${p.nama} *${uang(r.keluar)}*${p.nama === 'bulan ini' ? ', termasuk biaya tetap, transport, dan insentif' : ''}.${tanpaBanding}`); }
    const laba = r.masuk - r.keluar;
    if (labaT) return j(`${laba < 0 ? 'Rugi' : 'Laba'} ${p.nama} *${uang(Math.abs(laba))}*. Pendapatannya ${uang(r.masuk)}, pengeluarannya ${uang(r.keluar)}.${tanpaBanding}`);
    return j(`Pendapatan ${p.nama} *${uang(r.masuk)}*, dari ${(await sesiPeriode(p.dari, p.sampai)).sesi} sesi.`);
  }
  // ringkasan satu hari atau periode
  const RINGKAS = /\b(ringkasan|rekap|laporan|rangkuman|kondisi|situasi|keadaan|perkembangan|kabar)\b/g;
  if ((q.match(RINGKAS) || /^bagaimana (klinik|kita|hari ini|kemarin|bulan|minggu)/.test(q) && !ada(q, TOPIK)) && !T && !ada(q, 'paket') && !q.replace(RINGKAS, ' ').replace(BUANG, ' ').replace(new RegExp(BLN.concat(HARI, 'harian', 'bulanan').join('|'), 'g'), ' ').replace(/\d+/g, ' ').trim()) {
    const p = periode(q, -1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (luar(p)) return kosongData(p); const s = p.sampai > akhirData ? akhirData : p.sampai; const [a, b] = await Promise.all([sesiPeriode(p.dari, s), uangPeriode(p.dari, s)]);
    return j(`${besar(p.nama)} ada *${a.sesi} sesi* dari ${a.pasien} pasien. Pendapatan *${uang(b.masuk)}*, pengeluaran ${uang(b.keluar)}.`);
  }
  if (ada(q, 'utilisasi', 'utilization', 'keterisian', 'seberapa penuh', 'penuh', 'padat')) { const p = periode(q, 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (p.dari !== p.sampai) return PER_HARI; const u = await utilisasi(p.dari); if (u.persen == null) return j(`Tidak ada slot ${p.nama}.`); const o = T && u.per.find((x) => x.nama === T); if (T) return j(o ? `Utilisasi ${T} ${p.nama} *${o.persen} persen*, ${o.terisi} slot terisi dan ${o.kosong} kosong.` : `${T} tidak punya slot ${p.nama}.`); return j(`Utilisasi ${p.nama} *${u.persen} persen*, ${u.terisi} slot terisi dan ${u.kosong} kosong. ${daftar(u.per.map((x) => `${x.nama} ${x.persen} persen`), 5)}.`); }
  if (ada(q, 'terapis', 'siapa', 'fisio') && ada(q, 'kosong', 'nganggur', 'luang', 'available') && bacaJam(q)) { const w = bacaJam(q); const p = periode(q.replace(/(jam|pukul) \d+( \d\d)?/, ''), 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (p.dari !== p.sampai) return PER_HARI; const n = await kosongPada(p.dari, w); return j(n.length ? `${besar(p.nama)} jam ${jam(w)} yang kosong *${daftar(n, 5)}*.` : `Tidak ada terapis yang kosong ${p.nama} jam ${jam(w)}.`); }
  if (ada(q, 'ulang tahun', 'ultah')) { const p = periode(q, 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (p.dari !== p.sampai) return PER_HARI; const n = ulangTahun(p.dari); return j(n.length ? `Pasien yang ulang tahun ${p.nama} ada *${n.length}*: ${daftar(n, 4)}.` : `Tidak ada pasien yang ulang tahun ${p.nama}.`); }
  if (ada(q, 'daftar tunggu', 'waiting list', 'antrean', 'antrian', 'ngantri', 'antri', 'antre', 'mengantre', 'mengantri', 'menunggu', 'nunggu')) { const n = await antre(); return j(n.length ? `Daftar tunggu ada *${n.length} orang*: ${daftar(n, 4)}.` : 'Daftar tunggu kosong.'); }
  if (ada(q, 'jam ramai', 'jam sibuk', 'paling ramai', 'jam tersibuk', 'jam berapa.*ramai')) { const p = periode(q, -1); if (p.salah) return TANGGAL_BINGUNG; const m = await jamRamai(p.dari, p.sampai); return m.length ? j(`Jam paling ramai ${p.nama} *jam ${+m[0][0]}*, ${m[0][1]} booking.${m[1] ? ` Lalu jam ${+m[1][0]} dengan ${m[1][1]}.` : ''}`) : null; }
  if (ada(q, 'dibatalkan', 'batal', 'cancel', 'canceled', 'cancelled', 'pindah', 'reschedule')) { const p = periode(q, -1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; const d = await dibatalkan(p.dari, p.sampai); if (!d.total) return j(`Tidak ada data booking ${p.nama}.`); return j(d.batal.length ? `Booking yang dibatalkan ${p.nama} ada *${d.batal.length}*: ${daftar(d.batal, 4)}. Yang dipindah ${d.pindah}.` : `Tidak ada booking yang dibatalkan ${p.nama}. Yang dipindah ${d.pindah}.`); }
  if (/^(ada )?(berapa|jumlah|total|daftar|siapa saja)( (jumlah|total|banyak|saja|semua|nama))* terapis( (kita|kami|klinik|di|yang|ada|aktif|berapa|saja|semua|siapa))*$/.test(q) || /^terapis (kita |kami |klinik )?(ada |aktif )*(berapa|siapa saja)$/.test(q)) { const t = daftarTerapis().map((x) => x.nama); return j(t.length ? `Terapis aktif ada *${t.length} orang*: ${daftar(t, 6)}.` : 'Belum ada terapis aktif.'); }
  if (!T && (ada(q, 'terapis', 'siapa') && ada(q, 'masuk', 'bertugas', 'tugas', 'jaga', 'kerja', 'praktek', 'praktik') || ada(q, 'terapis') && ada(q, 'siapa', 'siapa saja') && !ada(q, 'pasien', 'sesi', 'cuti', 'libur', 'izin', 'off', 'slot', 'kosong', 'luang', 'nganggur') && !q.replace(BUANG, ' ').replace(/\bterapis\b/, ' ').trim())) { const p = periode(q, 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (p.dari !== p.sampai) return PER_HARI; const n = await bertugas(p.dari); return j(n.length ? `Yang bertugas ${p.nama} *${daftar(n, 6)}*.` : `Tidak ada terapis yang bertugas ${p.nama}.`); }
  if (ada(q, 'slot', 'kosong', 'luang', 'nganggur') && !ada(q, 'stok', 'stock', 'barang')) { const p = periode(q, 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (p.dari !== p.sampai) { // rentang pendek: jumlah per hari, mulai hari ini
      const h = hariIni(); const hr = []; for (let d = p.dari < h ? h : p.dari; d <= p.sampai && hr.length < 14; d = geser(d, 1)) hr.push(d); if (p.bulan || p.sampai < h || geser(p.dari, 14) < p.sampai) return PER_HARI;
      const n = (await Promise.all(hr.map(async (d) => [d, (await slotKosong(d)).filter((x) => !T || x.terapis === T).length]))).filter((x) => x[1]); const t = n.reduce((a, x) => a + x[1], 0); return j(t ? `${besar(p.nama)} masih ada *${t} slot kosong*${T ? ` untuk ${T}` : ''}: ${daftar(n.map(([d, x]) => `${hariUcap(d)} ${x}`), 7)}.` : `Tidak ada slot kosong ${p.nama}${T ? ` untuk ${T}` : ''}.`);
    } const k = {}; for (const z of await slotKosong(p.dari)) (k[z.terapis] ||= []).push(z.jam); const e = Object.entries(k).filter(([n]) => !T || n === T); const n = e.reduce((s, [, v]) => s + v.length, 0); return n ? j(`${besar(p.nama)} masih ada *${n} slot kosong*. ${daftar(e.map(([t, v]) => `${t} jam ${daftar(v.map(jam), 3)}`), 3)}.`) : j(`Tidak ada slot kosong ${p.nama}${T ? ` untuk ${T}` : ''}.`); }
  if (ada(q, 'cuti', 'libur', 'izin', 'off')) { const p = periode(q, 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; const n = await cuti(p.dari, p.sampai); return j(n.length ? `${besar(p.nama)} yang libur *${daftar(n, 5)}*.` : `Tidak ada terapis yang libur ${p.nama}.`); }
  const sebutPasien = () => { const w = q.split(' ').filter((x) => x.length > 3); return daftarPasien().some((o) => o.full_name.toLowerCase().split(/[^a-z]+/).some((x) => w.includes(x))); };
  if (ada(q, 'paket') && !sebutPasien()) { if (T || ada(q, 'terjual', 'laris', 'beli', 'harga', 'tarif', 'biaya', 'promo')) return null; const a = await paket(); const batas = geser(hariIni(), 7); const h = a.filter((x) => x.sisa <= 1 || x.berakhir <= batas); if (ada(q, 'habis', 'berakhir', 'sisa', 'expired', 'kedaluwarsa')) return j(h.length ? `Ada *${h.length} paket* yang hampir habis: ${daftar(h.map((x) => `${x.pasien} sisa ${x.sisa} sesi`), 4)}.` : 'Tidak ada paket yang hampir habis.'); return j(`Ada *${a.length} paket aktif*, ${h.length} di antaranya hampir habis.`); }
  if (ada(q, 'stok', 'stock', 'barang', '(harus|perlu) (di)?beli')) { const s = await stokTipis(); if (!ada(q, 'habis', 'tipis', 'menipis', 'kurang', 'kosong', 'stok', 'stock', 'beli', 'dibeli')) return null; const n = s.filter((x) => !x.stok); return j(s.length ? `Ada *${s.length} barang* yang perlu dibeli, ${n.length} sudah habis: ${daftar((n.length ? n : s).map((x) => x.nama), 4)}.` : 'Semua stok aman.'); }
  if (ada(q, 'soap')) { const p = periode(q, -1); if (p.salah) return TANGGAL_BINGUNG; if (luar(p)) return kosongData(p); const e = Object.entries((await sesiPeriode(p.dari, p.sampai)).soapKosong); const n = e.reduce((s, x) => s + x[1], 0); return j(n ? `SOAP yang belum diisi ${p.nama} ada *${n}*: ${daftar(e.map(([t, v]) => `${t} ${v}`), 5)}.` : `Semua SOAP ${p.nama} sudah diisi.`); }
  if (ada(q, 'ulasan', 'rating', 'review', 'kepuasan', 'penilaian', 'testimoni', 'bintang', 'feedback')) { const p = periode(q, -1); if (p.salah) return TANGGAL_BINGUNG; const u = await ulasan(p.dari, p.sampai); return j(u.jumlah ? `Rata-rata ulasan ${p.nama} *${koma(u.rata)} dari 5*, dari ${u.jumlah} pasien.${u.rendah ? ` Ada ${u.rendah} yang memberi 3 atau kurang.` : ''}` : `Belum ada ulasan ${p.nama}.`); }
  // jumlah pasien terdaftar: hanya bila tidak menyebut waktu
  if (ada(q, 'pasien') && ada(q, 'total', 'jumlah', 'terdaftar', 'semua', 'seluruh', 'database') && !T && !ada(q, 'baru', 'datang', 'jadwal', 'booking') && !q.match(POLA_WAKTU) && !q.replace(BUANG, ' ').trim()) return j(`Pasien terdaftar ada *${daftarPasien().length} orang*.`);
  if (ada(q, 'pasien baru')) { const p = periode(q, -1); if (p.salah) return TANGGAL_BINGUNG; if (luar(p)) return kosongData(p); const n = await pasienBaru(p.dari, p.sampai); return j(`Pasien baru ${p.nama} ada *${n} orang*.`); }
  if (ada(q, 'terapis', 'sesi') && ada(q, 'terbanyak', 'paling banyak', 'tersibuk', 'ramai', 'per terapis', 'paling (rajin|sibuk|laris)', 'terlaris', 'terbaik')) { const p = periode(q, -1); if (p.salah) return TANGGAL_BINGUNG; if (luar(p)) return kosongData(p); const e = Object.entries((await sesiPeriode(p.dari, p.sampai)).perTerapis); if (!e.length) return j(`Belum ada sesi ${p.nama}.`); return j(`Sesi terbanyak ${p.nama} *${e[0][0]}*, ${e[0][1]} sesi.${e.length > 1 ? ` Lalu ${daftar(e.slice(1).map(([n, v]) => `${n} ${v}`), 4)}.` : ''}`); }

  // pasien pertama, berikutnya, dan terakhir hari itu
  const urut = ada(q, 'pasien (berikut|berikutnya|selanjutnya|setelah ini|habis ini)') ? 'berikutnya' : ada(q, 'pasien pertama') ? 'pertama' : ada(q, 'pasien (terakhir|terakhir siapa)') ? 'terakhir' : null;
  if (urut && !sebutPasien()) { const p = periode(q, 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (p.dari !== p.sampai) return PER_HARI; const b = (await booking(p.dari, p.dari)).filter((y) => y.status !== 'cancelled' && (!T || y.terapis === T) && (urut !== 'berikutnya' || p.dari !== hariIni() || y.jam > jamKini())); const x = urut === 'terakhir' ? b.at(-1) : b[0]; return j(x ? `Pasien ${urut} ${p.nama} *${x.nama}*, jam ${jam(x.jam)} dengan ${x.terapis}.` : `Tidak ada pasien ${urut === 'berikutnya' ? 'berikutnya ' : ''}${p.nama}.`); }
  // nama pasien: hanya bila katanya cocok dengan nama yang ada, boleh beda satu huruf ("Santoso" dan "Santosa")
  const sisa = q.replace(BUANG, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (sisa.length >= 3 && !T && !BLN.some((b) => sisa.includes(b)) && !/^\d+$/.test(sisa) && !HARI.includes(sisa)) {
    const cocok = cariPasien(sisa); if (!cocok.length) return null;
    if (cocok.length > 1) return orang(`Ada *${cocok.length} pasien* dengan nama itu: ${daftar(cocok.map((o) => o.full_name), 4)}. Sebut nama lengkapnya.`);
    const a = await riwayat(cocok[0]); const b = a.berikut;
    return orang(`${cocok[0].full_name} ${a.jumlah ? `sudah *${a.jumlah} kali* terapi, terakhir ${tglUcap(a.akhir.tgl)}${a.akhir.terapis ? ` dengan ${a.akhir.terapis}` : ''}` : 'belum pernah terapi'}.${a.sisa != null ? ` Paketnya sisa ${a.sisa} sesi.` : ''}${b ? ` Booking berikutnya ${tglUcap(b.tgl)} jam ${jam(b.jam)}.` : ' Belum ada booking berikutnya.'}`);
  }
  if (sisa && w0(sisa.split(' ').filter((x) => !T || !pecahNama(T).some((y) => jarak(x, y) < 2)).join(' '))) return null;
  if (ada(q, 'jadwal', 'booking', 'appointment', 'pasien', 'sesi', 'kunjungan', 'siapa saja', 'terapi')) {
    const p = periode(q, /besok|lusa|depan|jadwal|booking/.test(q) ? 1 : -1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; const h = hariIni();
    if (ada(q, 'sesi', 'kunjungan', 'terapi') && p.dari <= h && !ada(q, 'jadwal', 'booking')) { if (luar(p)) return kosongData(p); const r = await sesiPeriode(p.dari, p.sampai > h ? h : p.sampai); const n = T ? ambil(r.perTerapis, T) : r.sesi; return j(`${T ? `Sesi ${T}` : 'Sesi'} ${p.nama} *${n}*${T ? '' : `, dari ${r.pasien} pasien`}.`); }
    if (p.dari !== p.sampai) {
      if (ada(q, 'pasien') && !ada(q, 'jadwal', 'booking') && p.dari <= h && !T) { if (luar(p)) return kosongData(p); const r = await sesiPeriode(p.dari, p.sampai > h ? h : p.sampai); return j(`Pasien yang datang ${p.nama} *${r.pasien} orang*, total ${r.sesi} sesi.`); }
      const b = (await booking(p.dari, p.sampai)).filter((y) => !T || y.terapis === T); return j(`Booking ${T ? `${T} ` : ''}${p.nama} *${b.length}*, ${b.filter((y) => y.status === 'cancelled').length} dibatalkan.`);
    }
    const x = await booking(p.dari, p.dari); const b = x.filter((y) => y.status !== 'cancelled' && (!T || y.terapis === T)); const batal = x.length - x.filter((y) => y.status !== 'cancelled').length;
    return b.length ? j(`${besar(p.nama)} ada *${b.length} booking*${T ? ` untuk ${T}` : ''}: ${daftar(b.map((y) => `${y.nama} jam ${jam(y.jam)}`), 4)}.`) : j(`Tidak ada booking ${p.nama}${T ? ` untuk ${T}` : ''}.`);
  }
  return null;
};
// sisa kata yang tidak dikenal = jangan menebak
const w0 = (s) => s.split(' ').some((x) => x.length > 3 && !/^\d+$/.test(x) && !DIKENAL.has(x) && !/^(kaffah|terapis)$/.test(x));
