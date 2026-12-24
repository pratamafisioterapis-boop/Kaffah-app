// Bank pertanyaan owner Kaffah: pertanyaan di luar yang paling dasar (lokal.js), semuanya dihitung dari data, tanpa AI.
// Menambah pertanyaan: tulis pola dan jawabannya di BANK, lalu contohnya di DAFTAR supaya muncul di aplikasi.
import { ada, periode, uang, koma, besar, daftar, tglUcap, hariUcap, jamUcap, terapisPemilik, POLA_WAKTU, TANGGAL_BINGUNG } from './lokal';
import { awalRekap, uangPeriode, sesiPeriode, pasienBaru, booking, slotKosong, paket, stokTipis, cuti, antre, dibatalkan, ulangTahun, masukHarian, caraBayar, titikImpas, sesiRinci, namaRekap, belumInvoice, piutang, target, paketTerjual, lamaTidakDatang, kembali, bookingMasuk, izinTerapis, hariIni, jamKini, geser } from './data';
import { labelIzin } from './izin';
import { TANYA } from './tanya';

// Yang tampil di aplikasi. Tiap kalimat di sini harus bisa dijawab.
export const DAFTAR = [
  ['Hari ini', ['Hari ini bagaimana?', 'Apa yang perlu saya perhatikan?', 'Jadwal hari ini', 'Persiapan besok', 'Tutup hari']],
  ['Uang', ['Pendapatan hari ini', 'Pendapatan bulan ini dibanding bulan lalu', 'Kenapa pendapatan turun?', 'Perkiraan pendapatan akhir bulan', 'Sudah balik modal belum?', 'Laba bulan ini', 'Pengeluaran terbesar bulan ini', 'Rata-rata pendapatan per hari', 'Pembayaran QRIS bulan ini', 'Siapa yang belum bayar?', 'Piutang berapa?', 'Pendapatan setahun', 'Uang tunai yang belum disetor', 'Kas kecil sisa berapa?']],
  ['Pasien', ['Sisa pasien hari ini berapa?', 'Kunjungan bulan ini dibanding bulan lalu', 'Pasien baru bulan ini', 'Rata-rata pasien baru per bulan', 'Pasien baru yang datang lagi', 'Pasien lama yang kembali', 'Siapa yang baru datang sekali dan belum kembali?', 'Siapa yang lama tidak datang?', 'Pasien yang 60 hari tidak datang', 'Pasien paling sering datang', 'Layanan paling banyak bulan ini', 'Kelompok usia terbanyak', 'Siapa yang ulang tahun hari ini?']],
  ['Terapis', ['Siapa yang masuk hari ini?', 'Target terapis sudah tercapai belum?', 'Pendapatan per terapis', 'Sesi terbanyak bulan ini', 'Terapis paling sepi bulan ini', 'Insentif terapis bulan ini', 'SOAP yang belum diisi']],
  ['Jadwal', ['Slot kosong besok', 'Siapa yang kosong besok sore?', 'Slot terapis wanita terdekat', 'Utilisasi hari ini', 'Hari apa yang paling ramai?', 'Jam paling ramai', 'Persentase booking batal', 'Booking dari WhatsApp bulan ini']],
  ['Chat WhatsApp', ['Chat yang belum dibalas', 'Siapa yang membalas chat hari ini?']],
  ['Booking dan izin', ['Buat booking', 'Pindahkan booking', 'Batalkan booking', 'Hapus booking', 'Saya mau izin', 'Batalkan izin saya', 'Kapan saya izin?']],
  ['Perintah lain', ['Ubah jam kerja', 'Catat libur terapis', 'Ganti panggilan pasien', 'Hentikan follow-up', 'Batalkan yang barusan']],
  ['Paket dan stok', ['Paket yang hampir habis', 'Paket yang kedaluwarsa', 'Paket terjual bulan ini', 'Stok yang menipis', 'Daftar tunggu']],
];
export const CONTOH_UTAMA = DAFTAR.map(([grup, isi]) => ({ grup, isi }));
export const CONTOH_TANYA = CONTOH_UTAMA.filter((x) => !['Booking dan izin', 'Perintah lain'].includes(x.grup)); // tanpa mikrofon: perintah perlu dijawab dengan suara
export const contohAcak = () => { const s = CONTOH_TANYA.flatMap((x) => x.isi); const o = []; while (o.length < 3) { const x = s[Math.floor(Math.random() * s.length)]; if (!o.includes(x)) o.push(x); } return [{ isi: o }]; };

const j = (ucap) => ({ ucap });
const BULAN_INI_SAJA = j('Itu baru bisa dihitung untuk bulan ini.');
const adaWaktu = (q) => !!q.match(POLA_WAKTU);
const UANG = ['pendapatan', 'pemasukan', 'penghasilan', 'income'];
const BANDING = ['banding', 'dibanding', 'dibandingkan', 'daripada', 'naik', 'turun', 'menurun', 'meningkat', 'sepi'];
const LAYANAN = { 'Musculoskeletal Treatment': 'otot dan sendi', 'Neurological Rehabilitation': 'saraf', 'Sport Injury Treatment': 'cedera olahraga', 'Pre-Post Operative Rehabilitation': 'sebelum dan sesudah operasi', 'Cardiorespiratory Physiotherapy': 'jantung dan paru' };

// Periode pertanyaan, dipotong sampai hari ini. Mengembalikan jawaban (punya ucap) bila tanggalnya tidak bisa dipakai.
export const waktu = (q, baku) => {
  const p = periode(q, -1, baku); const h = hariIni(), awal = awalRekap() || h; if (p.salah) return TANGGAL_BINGUNG;
  if (p.dari > h) return j(`Data ${p.nama} belum ada.`); if (p.sampai < awal) return j(`Data ${p.nama} tidak ada. Rekap dimulai ${tglUcap(awal)} ${awal.slice(0, 4)}.`);
  return { ...p, sampai: p.sampai > h ? h : p.sampai };
};
const PEMISAH = /(?:(?:di)?banding(?:kan)?(?: dengan| sama)?|daripada|(?:naik|turun) dari)\s+(.+)$/;
// Periode pembanding dengan panjang yang sama, supaya bulan berjalan tidak dibandingkan dengan satu bulan penuh.
const lawan = (q, p) => {
  const ekor = q.match(PEMISAH)?.[1] || ''; const tahunLalu = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`.replace(/-02-29$/, '-02-28');
  if (ada(ekor, 'tahun') || /^tahun/.test(p.nama)) return { dari: tahunLalu(p.dari), sampai: tahunLalu(p.sampai), nama: 'periode yang sama setahun sebelumnya' };
  const e = adaWaktu(ekor) ? periode(ekor, -1, 'hari') : null; if (e?.salah) return null;
  if (p.bulan) {
    const d = e?.bulan && e.dari !== p.dari ? e.dari : `${geser(p.dari, -1).slice(0, 8)}01`; const akhir = geser(`${geser(d, 32).slice(0, 8)}01`, -1); const nm = e?.bulan && e.dari !== p.dari ? e.nama : 'bulan sebelumnya';
    if (p.nama !== 'bulan ini') return { dari: d, sampai: akhir, nama: nm };
    return { dari: d, sampai: `${d.slice(0, 8)}${String(Math.min(+p.sampai.slice(8), +akhir.slice(8))).padStart(2, '0')}`, nama: `tanggal yang sama ${nm === 'bulan sebelumnya' ? 'bulan lalu' : nm}` };
  }
  if (p.dari === p.sampai) return e && e.dari === e.sampai && e.dari !== p.dari ? e : { dari: geser(p.dari, -7), sampai: geser(p.dari, -7), nama: 'hari yang sama minggu sebelumnya' };
  const n = p.nama === 'minggu ini' || p.nama === 'minggu lalu' ? 7 : Math.round((Date.parse(p.sampai) - Date.parse(p.dari)) / 864e5) + 1; return { dari: geser(p.dari, -n), sampai: geser(p.sampai, -n), nama: n === 7 ? 'hari yang sama minggu sebelumnya' : `${n} hari sebelumnya` };
};
// "naik 8 persen dari bulan lalu yang 5 juta rupiah"
const beda = (a, b, l, tulis = (n) => `${n}`) => { const n = b > 0 ? Math.round(Math.abs(a / b - 1) * 100) : 0; return b > 0 ? `${n ? `${a > b ? 'naik' : 'turun'} *${n} persen* dari` : 'hampir sama dengan'} ${l.nama} yang ${tulis(b)}` : `sedangkan ${l.nama} belum ada`; };
const duaPeriode = (q) => { const p = waktu(q.replace(PEMISAH, '')); if (p.ucap) return p; const l = lawan(q, p); if (!l) return TANGGAL_BINGUNG; return l.dari < (awalRekap() || '') ? j('Data periode sebelumnya tidak lengkap, jadi belum bisa dibandingkan.') : { p, l }; };
const belumUsai = (p) => (p.dari === hariIni() ? ' Hari ini belum selesai.' : '');

// [pola, jawaban]. Diperiksa dari atas; jawaban null berarti lanjut ke pola berikutnya.
const BANK = [
  // hari ini dan besok
  [(q) => ada(q, '(perlu|harus|mesti) (saya |aku |di)?(perhatikan|urus|kerjakan|cek|lakukan|tindak lanjuti|tahu|diperhatikan)', 'ada (yang )?(masalah|penting|mendesak|urgent)', '(yang|apa) (saja )?(penting|mendesak|belum beres)', 'prioritas', 'pekerjaan rumah'), async () => {
    const h = hariIni(); const [i, s, st, pk, w, sl] = await Promise.all([belumInvoice(geser(h, -7), h), sesiPeriode(geser(h, -7), h), stokTipis(), paket(), antre(), slotKosong(h)]);
    const soap = Object.values(s.soapKosong).reduce((a, x) => a + x, 0); const hb = pk.filter((x) => x.sisa <= 1 || x.berakhir <= geser(h, 7)).length;
    const o = [[i.length, 'sesi belum ada invoice'], [soap, 'SOAP belum diisi'], [st.length, 'barang perlu dibeli'], [hb, 'paket hampir habis'], [w.length, 'orang di daftar tunggu'], [sl.length, 'slot masih kosong hari ini']].filter((x) => x[0]).map(([n, t]) => `*${n}* ${t}`);
    return j(o.length ? `Yang perlu diperhatikan: ${daftar(o, 6)}.` : 'Tidak ada yang mendesak hari ini.');
  }],
  [(q) => ada(q, 'persiapan', 'gambaran', 'bagaimana besok', 'besok bagaimana') && !ada(q, UANG.join('|')), async (q) => {
    const p = periode(q, 1, 'hari'); if (p.salah || p.dari !== p.sampai) return null; if (p.dari < hariIni()) return null; const [b, s, c] = await Promise.all([booking(p.dari, p.dari), slotKosong(p.dari), cuti(p.dari, p.dari)]); const a = b.filter((x) => x.status !== 'cancelled'); const u = ulangTahun(p.dari);
    return j(`${besar(p.nama)} ada *${a.length} booking*${a.length ? `, mulai jam ${jamUcap(a[0].jam)} sampai ${jamUcap(a.at(-1).jam)}` : ''}. Slot kosong *${s.length}*.${c.length ? ` Yang libur ${daftar(c, 5)}.` : ''}${u.length ? ` Ulang tahun ${daftar(u, 3)}.` : ''}`);
  }],
  [(q) => ada(q, 'sisa (pasien|booking)', '(pasien|booking) (yang )?(belum datang|masih ada|tersisa)', '(berapa|ada) (pasien|booking) lagi', '(masih|tinggal) (ada )?berapa (pasien|booking)', '(pasien|booking) (tinggal|masih) berapa'), async (q, T) => {
    const p = periode(q, 1, 'hari'); if (p.dari !== hariIni() || p.sampai !== p.dari) return null;
    const a = (await booking(p.dari, p.dari)).filter((x) => x.status !== 'cancelled' && x.jam > jamKini() && (!T || x.terapis === T)); return j(a.length ? `Setelah jam ini masih ada *${a.length} booking*${T ? ` untuk ${T}` : ''}: ${daftar(a.map((x) => `${x.nama} jam ${jamUcap(x.jam)}`), 4)}.` : `Tidak ada booking lagi hari ini${T ? ` untuk ${T}` : ''}.`);
  }],
  // uang
  [(q, T) => !T && ada(q, ...UANG) && ada(q, 'perkiraan', 'proyeksi', 'prediksi', 'estimasi', 'akhir bulan', 'bakal', 'diperkirakan'), async (q) => {
    if (adaWaktu(q) && !ada(q, 'bulan ini')) return BULAN_INI_SAJA; const h = hariIni(); const n = +h.slice(8) - 1; if (n < 5) return j('Belum cukup data. Tanyakan lagi mulai tanggal 6.');
    const awal = `${h.slice(0, 8)}01`; const akhir = +geser(`${geser(awal, 32).slice(0, 8)}01`, -1).slice(8); const m = Object.values(await masukHarian(awal, geser(h, -1))).reduce((a, x) => a + x, 0);
    return j(`Kalau lajunya sama, pendapatan bulan ini sekitar *${uang((m / n) * akhir)}*. Sampai kemarin sudah ${uang(m)}. Ini hitungan kasar dari rata-rata harian.`);
  }],
  [(q, T) => !T && ada(q, 'kenapa', 'mengapa', 'penyebab', 'sebab') && ada(q, ...UANG, 'pasien', 'kunjungan', 'sesi', 'klinik', 'sepi', 'ramai') && ada(q, ...BANDING, 'ramai', 'sedikit', 'kecil', 'rendah'), async (q) => {
    const x = duaPeriode(q); if (x.ucap) return x; const { p, l } = x;
    const [a, b] = await Promise.all([p, l].map(async (r) => { const [u, s, n, d] = await Promise.all([uangPeriode(r.dari, r.sampai), sesiPeriode(r.dari, r.sampai), pasienBaru(r.dari, r.sampai), dibatalkan(r.dari, r.sampai)]); return { uang: u.masuk, sesi: s.sesi, baru: n, batal: d.batal.length, rata: s.sesi ? u.masuk / s.sesi : 0 }; }));
    if (!b.sesi || !b.uang) return j('Data periode sebelumnya kosong, jadi belum bisa dibandingkan.');
    const jual = (a.sesi - b.sesi) * b.rata, harga = (a.rata - b.rata) * a.sesi; // bagian selisih karena jumlah sesi, dan karena nilai tiap sesi
    const rinci = `Pasien baru ${a.baru}, sebelumnya ${b.baru}. Booking batal ${a.batal}, sebelumnya ${b.batal}.`;
    if (!ada(q, ...UANG)) return j(`Sesi ${p.nama} *${a.sesi}*, ${beda(a.sesi, b.sesi, l)}. ${rinci}${belumUsai(p)}`);
    const naik = a.uang >= b.uang; const utama = (naik ? jual >= harga : jual <= harga) ? 'jumlah sesi' : 'nilai rata-rata per sesi';
    return j(`Pendapatan ${p.nama} ${uang(a.uang)}, ${beda(a.uang, b.uang, l, uang)}.${Math.abs(a.uang / b.uang - 1) >= 0.01 ? ` Yang paling berpengaruh *${utama}*.` : ''} Sesi ${a.sesi}, sebelumnya ${b.sesi}. Rata-rata per sesi ${uang(a.rata)}, sebelumnya ${uang(b.rata)}. ${rinci}${belumUsai(p)}`);
  }],
  [(q, T) => !T && ada(q, 'rata-rata', 'rata rata', 'rerata', 'rataan') && ada(q, ...UANG, 'per sesi', 'per pasien', 'bayar'), async (q) => {
    const p = waktu(q); if (p.ucap) return p; const m = await masukHarian(p.dari, p.sampai); const v = Object.values(m).filter((x) => x > 0); const t = v.reduce((a, x) => a + x, 0); if (!t) return j(`Belum ada pendapatan ${p.nama}.`);
    if (ada(q, 'per sesi', 'per kunjungan', 'per pasien', '(tiap|setiap|satu) (pasien|sesi)')) { const s = await sesiPeriode(p.dari, p.sampai); const org = ada(q, 'pasien'); const n = org ? s.pasien : s.sesi; return j(n ? `Rata-rata pendapatan ${p.nama} *${uang(t / n)}* per ${org ? 'pasien' : 'sesi'}.` : `Belum ada sesi ${p.nama}.`); }
    return j(`Rata-rata pendapatan ${p.nama} *${uang(t / v.length)}* per hari, dari ${v.length} hari yang ada pemasukan.`);
  }],
  [(q, T) => !T && ada(q, ...UANG) && ada(q, 'hari apa', 'tanggal berapa', 'hari (yang )?(paling|ter)', 'kapan') && ada(q, 'tertinggi', 'terbesar', 'terbanyak', 'paling (tinggi|besar|banyak|bagus)'), async (q) => {
    const p = waktu(q); if (p.ucap) return p; const e = Object.entries(await masukHarian(p.dari, p.sampai)).sort((a, b) => b[1] - a[1])[0]; return j(e ? `Pendapatan tertinggi ${p.nama} di hari *${hariUcap(e[0])}, ${tglUcap(e[0])}*, ${uang(e[1])}.` : `Belum ada pendapatan ${p.nama}.`);
  }],
  [(q, T) => !T && ada(q, ...UANG) && ada(q, ...BANDING) && !ada(q, 'laba', 'untung', 'rugi', 'pengeluaran', 'paket'), async (q) => {
    const x = duaPeriode(q); if (x.ucap) return x; const { p, l } = x; const [a, b] = await Promise.all([uangPeriode(p.dari, p.sampai), uangPeriode(l.dari, l.sampai)]);
    return j(`Pendapatan ${p.nama} *${uang(a.masuk)}*, ${beda(a.masuk, b.masuk, l, uang)}.${belumUsai(p)}`);
  }],
  [(q) => ada(q, 'bep', 'b e p', 'titik impas', 'impas', 'balik modal', 'break even', 'breakeven', '(tutup|menutup|nutup|ketutup|tertutup) (biaya|modal)'), async (q) => {
    if (adaWaktu(q) && !ada(q, 'bulan ini', 'hari ini', 'sekarang')) return BULAN_INI_SAJA; const f = await titikImpas(); const k = f.biaya - f.masuk;
    return j(k > 0 ? `Bulan ini belum balik modal, kurang *${uang(k)}* lagi. Pendapatan ${uang(f.masuk)}, biaya ${uang(f.biaya)}.` : `Bulan ini *sudah balik modal*${f.tanggal ? ` sejak ${tglUcap(f.tanggal)}` : ''}, lebih ${uang(-k)}. Biayanya ${uang(f.biaya)}.`);
  }],
  [(q) => ada(q, 'piutang'), async () => { const x = await piutang(); return j(x.jumlah ? `Piutang yang belum lunas *${uang(x.total)}*, dari ${x.jumlah} catatan.` : 'Tidak ada piutang yang belum lunas.'); }],
  [(q) => ada(q, 'belum (di)?(bayar|lunas|ditagih|tagih|invoice)', 'belum (ada|punya|dibuatkan) invoice', 'nunggak', 'menunggak', 'tunggakan', 'tagihan'), async (q) => {
    const p = adaWaktu(q) ? waktu(q, 'hari') : { dari: geser(hariIni(), -7), sampai: hariIni(), nama: '7 hari terakhir' }; if (p.ucap) return p; const a = await belumInvoice(p.dari, p.sampai);
    return j(a.length ? `Sesi yang sudah lewat tapi belum ada invoice ${p.nama} ada *${a.length}*: ${daftar(a.map((x) => `${namaRekap(x)} ${tglUcap(x.recap_date)}`), 4)}.` : `Semua sesi ${p.nama} sudah ada invoicenya.`);
  }],
  [(q, T) => !T && (ada(q, '(metode|cara|jenis) (pem)?bayar(an)?') || ada(q, 'tunai', 'cash', 'q ?ris', 'qr', 'kris', 'kuris', 'transfer', 'debit') && ada(q, 'bayar', 'pembayaran', 'uang', 'berapa', 'total', 'masuk', ...UANG)), async (q) => {
    const p = waktu(q); if (p.ucap) return p; const m = await caraBayar(p.dari, p.sampai); const e = Object.entries(m); const S = { Cash: 'Tunai', Qris: 'QRIS' }; const nm = (k) => S[k] || k; if (!e.length) return j(`Belum ada pembayaran ${p.nama}.`);
    const k = ada(q, 'tunai', 'cash') ? 'Cash' : ada(q, 'q ?ris', 'qr', 'kris', 'kuris') ? 'Qris' : ada(q, 'transfer') ? 'Transfer' : ada(q, 'debit') ? 'Debit' : null; if (!k) return j(`Pembayaran ${p.nama}: ${daftar(e.map(([n, v]) => `${nm(n)} *${uang(v)}*`), 6)}.`);
    const v = e.find(([n]) => n.toLowerCase() === k.toLowerCase())?.[1] || 0; const t = e.reduce((a, x) => a + x[1], 0); return j(`Pembayaran ${nm(k)} dari pasien ${p.nama} *${uang(v)}*, ${koma((v / t) * 100, 0)} persen dari semua pembayaran.`);
  }],
  // terapis
  [(q) => ada(q, 'izin', 'cuti', 'libur', 'off') && ada(q, 'saya', 'aku', 'ku') && ada(q, 'kapan', 'apa', 'daftar', 'ada', 'berapa', 'tanggal berapa', 'lihat', 'cek'), async (q) => {
    const a = terapisPemilik(); if (!a) return null; const h = hariIni(); const p = adaWaktu(q) ? periode(q, 1, 'hari') : { dari: h, sampai: geser(h, 30), nama: '30 hari ke depan' }; if (p.salah) return TANGGAL_BINGUNG;
    const g = {}; for (const x of await izinTerapis(a.id, p.dari)) if (x.dari <= p.sampai) (g[`${x.dari} ${x.sampai}`] ||= []).push(x); const e = Object.values(g); return j(e.length ? `Izin dan libur Anda ${p.nama}: ${daftar(e.map((b) => `*${labelIzin(b)}*`), 5)}.` : `Anda tidak punya izin atau libur ${p.nama}.`);
  }],
  [(q) => ada(q, 'target'), async (q, T) => {
    if (ada(q, ...UANG, 'uang')) return j('Target yang tercatat hanya jumlah kunjungan terapis, bukan pendapatan.'); if (adaWaktu(q) && !ada(q, 'hari ini', 'bulan ini', 'sekarang')) return j('Target baru bisa ditanya untuk periode yang sedang berjalan.');
    const a = await target(); if (!a.length) return j('Belum ada target terapis yang berjalan.');
    if (T) { const x = a.find((y) => y.nama === T); return j(!x ? `${T} belum punya target yang berjalan.` : x.capai >= x.target ? `${T} *sudah mencapai target*, ${x.capai} dari ${x.target} kunjungan.` : `${T} baru *${x.capai} dari ${x.target}* kunjungan, ${x.persen} persen. Kurang ${x.target - x.capai} lagi sampai ${tglUcap(x.sampai)}.`); }
    const n = a.filter((x) => x.capai >= x.target).length; return j(`${n ? `*${n} dari ${a.length} terapis* sudah mencapai target.` : 'Belum ada terapis yang mencapai target.'} ${daftar(a.map((x) => `${x.nama} ${x.capai} dari ${x.target}`), 6)}.`);
  }],
  [(q) => ada(q, 'insentif', 'komisi'), async (q, T) => {
    if (adaWaktu(q) && !ada(q, 'bulan ini')) return BULAN_INI_SAJA; const f = await titikImpas(); if (T) { const x = f.insentif.find(([n]) => n === T); return j(x ? `Insentif ${T} bulan ini *${uang(x[1])}*.` : `${T} belum ada insentif bulan ini.`); }
    return j(f.insentif.length ? `Insentif terapis bulan ini *${uang(f.totalInsentif)}*. ${daftar(f.insentif.map(([n, v]) => `${n} ${uang(v)}`), 6)}.` : 'Belum ada insentif terapis bulan ini.');
  }],
  // pasien
  [(q) => ada(q, 'pasien baru') && ada(q, 'kembali', 'balik', 'datang lagi', 'lanjut', 'berlanjut', 'terapi lagi'), async (q) => { const p = waktu(q); if (p.ucap) return p; const x = await kembali(p.dari, p.sampai); return j(x.baru ? `Dari ${x.baru} pasien baru ${p.nama} yang sudah datang, *${x.balik} datang lagi*, ${koma((x.balik / x.baru) * 100, 0)} persen.` : `Belum ada pasien baru yang datang ${p.nama}.`); }],
  [(q, T) => !T && ada(q, 'lama (sudah )?(tidak|belum)', '(tidak|belum) (pernah )?(datang|kembali|balik|terapi) lagi', 'tidak (kembali|balik)', '(perlu|harus) (di ?)?follow ?up', 'pasien (yang )?hilang') && !ada(q, 'terapis'), async () => { const a = await lamaTidakDatang(); return j(a.length ? `Ada *${a.length} pasien* yang terakhir datang 1 sampai 3 bulan lalu dan belum booking lagi. Yang terbaru ${daftar(a.map((x) => `${x.nama} ${tglUcap(x.tgl)}`), 4)}.` : 'Tidak ada pasien yang lama tidak datang.'); }],
  [(q) => ada(q, 'pasien') && ada(q, 'paling (sering|rajin|loyal|setia)', 'tersering', 'terloyal') && !ada(q, 'terapis', 'batal'), async (q, T) => {
    const p = waktu(q); if (p.ucap) return p; const m = {}; for (const r of await sesiRinci(p.dari, p.sampai)) if (!T || String(r.therapist_name || '').startsWith(T)) { const k = r.patient_id || namaRekap(r); (m[k] ||= { nama: namaRekap(r), n: 0 }).n += 1; }
    const e = Object.values(m).sort((a, b) => b.n - a.n); return j(e.length ? `Pasien paling sering datang ${p.nama} *${e[0].nama}*, ${e[0].n} kali.${e[1] ? ` Lalu ${daftar(e.slice(1, 4).map((x) => `${x.nama} ${x.n} kali`), 3)}.` : ''}` : `Belum ada sesi ${p.nama}.`);
  }],
  [(q, T) => !T && ada(q, 'layanan', 'kasus', 'jenis (terapi|keluhan)', 'keluhan'), async (q) => {
    const p = waktu(q); if (p.ucap) return p; const m = {}; let n = 0; for (const r of await sesiRinci(p.dari, p.sampai)) if (r.service_type) { const k = LAYANAN[r.service_type] || r.service_type; m[k] = (m[k] || 0) + 1; n += 1; } const e = Object.entries(m).sort((a, b) => b[1] - a[1]);
    return j(e.length ? `Layanan paling banyak ${p.nama} *${e[0][0]}*, ${e[0][1]} sesi atau ${koma((e[0][1] / n) * 100, 0)} persen.${e[1] ? ` Lalu ${daftar(e.slice(1).map(([k, v]) => `${k} ${v}`), 4)}.` : ''}` : `Belum ada sesi ${p.nama}.`);
  }],
  [(q, T) => !T && ada(q, 'pasien', 'sesi', 'kunjungan', 'klinik') && ada(q, ...BANDING) && !ada(q, 'terapis', 'booking', 'paket', 'jam', 'hari apa', 'paling'), async (q) => {
    const x = duaPeriode(q); if (x.ucap) return x; const { p, l } = x; const [a, b] = await Promise.all([sesiPeriode(p.dari, p.sampai), sesiPeriode(l.dari, l.sampai)]);
    return j(`Kunjungan ${p.nama} *${a.sesi} sesi*, ${beda(a.sesi, b.sesi, l)}. Pasiennya ${a.pasien} orang, sebelumnya ${b.pasien}.${belumUsai(p)}`);
  }],
  // jadwal
  [(q, T) => !T && ada(q, 'hari apa', 'hari (yang )?(paling|ter)') && ada(q, 'ramai', 'sibuk', 'sepi', 'teramai', 'tersibuk', 'tersepi', 'penuh'), async (q) => {
    const p = waktu(q.replace(/hari apa/, '')); if (p.ucap) return p; const m = {}; for (const r of await sesiRinci(p.dari, p.sampai)) { const k = hariUcap(r.recap_date); const x = (m[k] ||= { n: 0, t: new Set() }); x.n += 1; x.t.add(r.recap_date); }
    const e = Object.entries(m).map(([k, x]) => [k, x.n / x.t.size]).sort((a, b) => b[1] - a[1]); if (e.length < 2) return j(`Data ${p.nama} belum cukup.`); const a = e[0], z = e.at(-1);
    return j(ada(q, 'sepi', 'tersepi') ? `Hari paling sepi ${p.nama} *${z[0]}*, rata-rata ${koma(z[1])} sesi. Paling ramai ${a[0]}, ${koma(a[1])} sesi.` : `Hari paling ramai ${p.nama} *${a[0]}*, rata-rata ${koma(a[1])} sesi. Paling sepi ${z[0]}, ${koma(z[1])} sesi.`);
  }],
  [(q, T) => !T && ada(q, 'batal', 'dibatalkan', 'cancel', 'pembatalan') && ada(q, 'persen', 'persentase', 'tingkat', 'rasio'), async (q) => { const p = waktu(q); if (p.ucap) return p; const d = await dibatalkan(p.dari, p.sampai); return j(d.total ? `Booking yang batal ${p.nama} *${koma((d.batal.length / d.total) * 100, 0)} persen*, ${d.batal.length} dari ${d.total} booking.` : `Tidak ada data booking ${p.nama}.`); }],
  [(q, T) => !T && ada(q, 'booking', 'jadwal', 'pasien') && !ada(q, 'kirim', 'kirimkan', 'balas') && ada(q, 'whatsapp', 'wa', 'ai', 'a i', 'booking (baru|masuk)', 'masuk lewat'), async (q) => { const p = waktu(q); if (p.ucap) return p; const x = await bookingMasuk(p.dari, p.sampai); return j(x.total ? `Booking yang dibuat ${p.nama} ada *${x.total}*. Dari AI WhatsApp *${x.ai}*, ${koma((x.ai / x.total) * 100, 0)} persen. Sisanya lewat admin.` : `Belum ada booking yang dibuat ${p.nama}.`); }],
  // paket
  [(q, T) => !T && ada(q, 'paket') && ada(q, 'terjual', 'laku', 'laris', 'terlaris', 'jual', ...UANG), async (q) => { const p = waktu(q); if (p.ucap) return p; const x = await paketTerjual(p.dari, p.sampai); return j(x.jumlah ? `Paket terjual ${p.nama} ada *${x.jumlah}*, nilainya ${uang(x.nilai)}. ${ada(q, 'laris', 'terlaris') ? 'Terlaris' : 'Paling banyak'} ${x.jenis[0][0]}, ${x.jenis[0][1]} paket.` : `Belum ada paket terjual ${p.nama}.`); }],
];

export const dariBank = async (tanya, T) => {
  const q = tanya.replace(/\b(nggak|enggak|engga|gak|ga|ngga|kagak|ndak)\b/g, 'tidak').replace(/^(?:coba |tolong )?bandingkan (.+?) (?:dengan|sama|dan|vs) (.+)$/, '$1 dibanding $2');
  for (const [cocok, jawab] of [...TANYA, ...BANK]) if (cocok(q, T)) { const h = await jawab(q, T); if (h) return h; }
  return null;
};
