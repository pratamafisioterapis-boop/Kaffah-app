// Penjawab tanpa AI: mengenali maksud dari kata kunci, lalu menghitung langsung dari data. Tidak memakai kredit apa pun.
// Mengembalikan null bila tidak paham, supaya tidak pernah menebak.
import { bacaJam } from './aksi';
import { muatDasar, daftarTerapis, daftarPasien, awalRekap, uangPeriode, pengeluaranKategori, sesiPeriode, pendapatanPerTerapis, pasienBaru, riwayat, booking, slotKosong, paket, stokTipis, cuti, ulasan, utilisasi, kosongPada, bertugas, ulangTahun, antre, jamRamai, dibatalkan, hariIni, geser } from './data';

const BLN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const HARI = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const tglUcap = (d) => { const [, m, h] = d.split('-').map(Number); return `${h} ${besar(BLN[m - 1])}`; };
export const hariUcap = (d) => besar(HARI[new Date(`${d}T00:00:00Z`).getUTCDay()]);
const koma = (n, d = 1) => n.toFixed(d).replace(/\.?0+$/, '').replace('.', ',');
export const uang = (n) => { const a = Math.abs(n), m = n < 0 ? 'minus ' : ''; return m + (a >= 1e9 ? `${koma(a / 1e9)} miliar rupiah` : a >= 1e6 ? `${koma(a / 1e6)} juta rupiah` : a >= 1e3 ? `${koma(a / 1e3, 0)} ribu rupiah` : `${Math.round(a)} rupiah`); };
export const daftar = (a, n = 4) => { const x = a.slice(0, n), sisa = a.length - x.length; if (sisa > 0) return `${x.join(', ')}, dan ${sisa} lainnya`; return x.length > 1 ? `${x.slice(0, -1).join(', ')} dan ${x.at(-1)}` : x[0] || ''; };
const jam = (j) => j.replace(':', '.');
export const jamUcap = jam;
const ada = (q, ...k) => k.some((x) => new RegExp(`(^|[^a-z])(${x})([^a-z]|$)`).test(q));

// Periode dari kalimat. ke: arah bila hari disebut tanpa keterangan (jadwal = ke depan, laporan = ke belakang)
export const periode = (q, ke, baku) => {
  const h = hariIni(); const awal = `${h.slice(0, 8)}01`; const akhirBulan = (d) => geser(`${geser(`${d.slice(0, 8)}01`, 32).slice(0, 8)}01`, -1); const satu = (d, n) => ({ dari: d, sampai: d, nama: n });
  if (ada(q, 'lusa')) return satu(geser(h, 2), 'lusa'); if (ada(q, 'besok')) return satu(geser(h, 1), 'besok'); if (ada(q, 'kemarin lusa')) return satu(geser(h, -2), 'kemarin lusa'); if (ada(q, 'kemarin')) return satu(geser(h, -1), 'kemarin'); if (ada(q, 'hari ini', 'sekarang', 'tadi', 'nanti')) return satu(h, 'hari ini');
  const n = new Date(`${h}T00:00:00Z`).getUTCDay(); const senin = geser(h, -((n + 6) % 7));
  if (ada(q, '(minggu|pekan) (lalu|kemarin)')) return { dari: geser(senin, -7), sampai: geser(senin, -1), nama: 'minggu lalu' }; if (ada(q, '(minggu|pekan) depan')) return { dari: geser(senin, 7), sampai: geser(senin, 13), nama: 'minggu depan' }; if (ada(q, '(minggu|pekan) ini', 'seminggu')) return { dari: senin, sampai: geser(senin, 6), nama: 'minggu ini' };
  const lalu = `${geser(awal, -1).slice(0, 8)}01`;
  if (ada(q, 'bulan (lalu|kemarin)')) return { dari: lalu, sampai: akhirBulan(lalu), nama: 'bulan lalu', bulan: true }; if (ada(q, 'bulan ini')) return { dari: awal, sampai: h, nama: 'bulan ini', bulan: true };
  const th = +(q.match(/\b(20\d\d)\b/)?.[1] || (ada(q, 'tahun (lalu|kemarin)') ? +h.slice(0, 4) - 1 : 0)); // tahun yang disebut
  const t = q.match(new RegExp(`(\\d{1,2})\\s+(${BLN.join('|')})`)) || q.match(/tanggal\s+(\d{1,2})/); if (t) { const m = t[2] ? BLN.indexOf(t[2]) + 1 : +h.slice(5, 7); let y = th || +h.slice(0, 4); if (!th && t[2] && ke > 0 && m < +h.slice(5, 7) - 6) y += 1; const d = `${y}-${String(m).padStart(2, '0')}-${String(+t[1]).padStart(2, '0')}`; if (Number.isNaN(Date.parse(d)) || +t[1] < 1 || new Date(`${d}T00:00:00Z`).getUTCDate() !== +t[1]) return { salah: true }; return satu(d, `${tglUcap(d)}${y === +h.slice(0, 4) ? '' : ` ${y}`}`); }
  const b = BLN.findIndex((x) => ada(q, x)); if (b >= 0) { let y = th || +h.slice(0, 4); if (!th && b + 1 > +h.slice(5, 7) && ke < 0) y -= 1; const d = `${y}-${String(b + 1).padStart(2, '0')}-01`; return d === awal ? { dari: awal, sampai: h, nama: 'bulan ini', bulan: true } : { dari: d, sampai: akhirBulan(d), nama: `${besar(BLN[b])} ${y}`, bulan: true }; }
  const w = HARI.findIndex((x) => ada(q, `(hari )?${x}`)); if (w >= 0) { const g = ke > 0 ? (w - n + 7) % 7 : -((n - w + 7) % 7); const d = geser(h, g); return satu(d, `hari ${besar(HARI[w])}, ${tglUcap(d)}`); }
  const kata = q.match(/(\d{1,3}) hari (terakhir|ke depan)/); if (kata) return kata[2] === 'terakhir' ? { dari: geser(h, -kata[1] + 1), sampai: h, nama: `${kata[1]} hari terakhir` } : { dari: h, sampai: geser(h, +kata[1]), nama: `${kata[1]} hari ke depan` };
  if (th || ada(q, 'tahun ini')) { const y = th || +h.slice(0, 4); const kini = y === +h.slice(0, 4); return { dari: `${y}-01-01`, sampai: kini ? h : `${y}-12-31`, nama: kini ? 'tahun ini' : `tahun ${y}` }; }
  if (ada(q, 'tahun', 'semua', 'selama ini')) return { salah: true };
  return baku === 'hari' ? satu(h, 'hari ini') : { dari: awal, sampai: h, nama: 'bulan ini', bulan: true };
};
const cariTerapis = (q) => daftarTerapis().map((t) => t.nama).find((n) => n.toLowerCase().split(/\s+/).some((w) => w.length > 3 && ada(q, w.replace(/[^a-z]/g, ''))));
const ambil = (o, n) => Object.entries(o).find(([k]) => k === n)?.[1] || 0;

const HALAMAN = [['dashboard', /^(beranda|dashboard|home|halaman depan)$/, 'Beranda'], ['accounting', /^(finance|keuangan|accounting|laporan keuangan)$/, 'Keuangan'], ['daily-recap', /^(rekap harian|daily recap|rekap hari ini|rekap)$/, 'Rekap harian'], ['appointments', /^(kalender|kalender booking|booking|appointment|jadwal)$/, 'Kalender booking'], ['database-patients', /^(database pasien|data pasien|daftar pasien|pasien)$/, 'Database pasien'], ['package-recaps', /^(rekap paket|paket)$/, 'Rekap paket'], ['inventory', /^(stok|stok barang|inventory|inventaris|gudang)$/, 'Stok barang'], ['medical-records', /^(rekam medis)$/, 'Rekam medis'], ['waiting-list', /^(daftar tunggu|waiting list)$/, 'Daftar tunggu'], ['settings', /^(pengaturan|setelan|settings)$/, 'Pengaturan']];
export const jawabLokal = async (tanya) => {
  const q = tanya.toLowerCase().replace(/[?!.,]/g, ' ').replace(/\s+/g, ' ').trim(); const j = (ucap) => ({ ucap });
  if (ada(q, 'kenapa', 'mengapa', 'saran', 'sebaiknya', 'analisa', 'analisis', 'prediksi', 'ubah', 'kirim')) return null;
  // buka halaman
  const bk = q.match(/^(?:tolong )?(?:buka|bukakan|tampilkan|lihat|masuk ke|pergi ke|ke) (?:halaman |menu |bagian )?(.+)$/); if (bk) { const h = HALAMAN.find(([, re]) => re.test(bk[1].trim())); if (h) return { ...j(`${h[2]}.`), nav: `/owner/${h[0]}` }; }
  const uangT = ada(q, 'pendapatan', 'omset', 'omzet', 'pemasukan', 'penghasilan', 'income'), labaT = ada(q, 'laba', 'untung', 'keuntungan', 'profit', 'rugi'), keluarT = ada(q, 'pengeluaran', 'biaya', 'belanja');
  await muatDasar(); const akhirData = hariIni(), awalData = awalRekap() || akhirData; const luar = (p) => p.sampai < awalData || p.dari > akhirData; const kosongData = (p) => j(p.dari > akhirData ? `Data ${p.nama} belum ada.` : `Data ${p.nama} tidak ada. Rekap dimulai ${tglUcap(awalData)} ${awalData.slice(0, 4)}.`);
  const T = cariTerapis(q);

  if (uangT || labaT || keluarT) {
    if (ada(q, 'banding', 'dibanding', 'dibandingkan', 'daripada') && ada(q, 'tahun')) return null;
    const p = periode(q.replace(/(di)?banding(kan)?.*$|daripada.*$/, ''), -1); if (p.salah) return null; if (luar(p)) return kosongData(p); const N = besar(p.nama);
    if (T && uangT) { const [a, b] = await Promise.all([pendapatanPerTerapis(p.dari, p.sampai), sesiPeriode(p.dari, p.sampai)]); const v = ambil(a, T); return j(`Pendapatan ${T} ${p.nama} *${uang(v)}*, dari ${ambil(b.perTerapis, T)} sesi.`); }
    if (T) return null;
    if (ada(q, 'per terapis', 'tiap terapis', 'masing-masing', 'tertinggi', 'terbesar') && uangT) { const e = Object.entries(await pendapatanPerTerapis(p.dari, p.sampai)); if (!e.length) return j(`Belum ada pendapatan ${p.nama}.`); return j(`${N}, pendapatan terbesar dari *${e[0][0]}*, ${uang(e[0][1])}.${e.length > 1 ? ` Lalu ${daftar(e.slice(1).map(([n, v]) => `${n} ${uang(v)}`), 4)}.` : ''}`); }
    const r = await uangPeriode(p.dari, p.sampai);
    if (keluarT && !uangT && !labaT) { const e = Object.entries(await pengeluaranKategori(p.dari, p.sampai))[0]; return j(`Pengeluaran ${p.nama} *${uang(r.keluar)}*${p.nama === 'bulan ini' ? ', termasuk biaya tetap, transport, dan insentif' : ''}.`); }
    let banding = ''; if (p.bulan && !labaT && ada(q, 'banding', 'dibanding', 'dibandingkan', 'naik', 'turun', 'daripada')) { const l = `${geser(p.dari, -1).slice(0, 8)}01`; const l2 = p.nama === 'bulan ini' ? `${l.slice(0, 8)}${String(Math.min(+p.sampai.slice(8), +geser(p.dari, -1).slice(8))).padStart(2, '0')}` : geser(p.dari, -1); if (l2 < awalData) return j('Data bulan sebelumnya tidak ada, jadi belum bisa dibandingkan.'); const x = await uangPeriode(l, l2); const a = r.masuk, b = x.masuk; if (b > 0) banding = ` ${a >= b ? 'Naik' : 'Turun'} ${koma(Math.abs(a / b - 1) * 100, 0)} persen dari periode yang sama bulan sebelumnya.`; }
    const laba = r.masuk - r.keluar;
    if (labaT) return j(`${laba < 0 ? 'Rugi' : 'Laba'} ${p.nama} *${uang(Math.abs(laba))}*. Pendapatannya ${uang(r.masuk)}, pengeluarannya ${uang(r.keluar)}.${banding}`);
    return j(`Pendapatan ${p.nama} *${uang(r.masuk)}*, dari ${(await sesiPeriode(p.dari, p.sampai)).sesi} sesi.${banding}`);
  }
  if (ada(q, 'utilisasi', 'utilization', 'okupansi', 'keterisian', 'seberapa penuh')) { const p = periode(q, 1, 'hari'); if (p.salah || p.dari !== p.sampai) return j('Utilisasi hanya bisa ditanya per hari, misalnya hari ini atau besok.'); const u = await utilisasi(p.dari); if (u.persen == null) return j(`Tidak ada slot ${p.nama}.`); const o = T && u.per.find((x) => x.nama === T); if (T) return j(o ? `Utilisasi ${T} ${p.nama} *${o.persen} persen*, ${o.terisi} slot terisi dan ${o.kosong} kosong.` : `${T} tidak punya slot ${p.nama}.`); return j(`Utilisasi ${p.nama} *${u.persen} persen*, ${u.terisi} slot terisi dan ${u.kosong} kosong. ${daftar(u.per.map((x) => `${x.nama} ${x.persen} persen`), 5)}.`); }
  if (ada(q, 'terapis', 'siapa', 'fisio') && ada(q, 'kosong', 'nganggur', 'luang', 'available') && bacaJam(tanya)) { const w = bacaJam(tanya); const p = periode(q.replace(/(jam|pukul) \d+( \d\d)?/, ''), 1, 'hari'); if (p.salah || p.dari !== p.sampai) return null; const n = await kosongPada(p.dari, w); return j(n.length ? `${besar(p.nama)} jam ${jam(w)} yang kosong *${daftar(n, 5)}*.` : `Tidak ada terapis yang kosong ${p.nama} jam ${jam(w)}.`); }
  if (ada(q, 'ulang tahun', 'ultah')) { const p = periode(q, 1, 'hari'); if (p.salah || p.dari !== p.sampai) return null; const n = ulangTahun(p.dari); return j(n.length ? `Pasien yang ulang tahun ${p.nama} ada *${n.length}*: ${daftar(n, 4)}.` : `Tidak ada pasien yang ulang tahun ${p.nama}.`); }
  if (ada(q, 'daftar tunggu', 'waiting list', 'antrean', 'antrian')) { const n = await antre(); return j(n.length ? `Daftar tunggu ada *${n.length} orang*: ${daftar(n, 4)}.` : 'Daftar tunggu kosong.'); }
  if (ada(q, 'jam ramai', 'jam sibuk', 'paling ramai', 'jam tersibuk', 'jam berapa.*ramai')) { const p = periode(q, -1); if (p.salah) return null; const m = await jamRamai(p.dari, p.sampai); return m.length ? j(`Jam paling ramai ${p.nama} *jam ${+m[0][0]}*, ${m[0][1]} booking.${m[1] ? ` Lalu jam ${+m[1][0]} dengan ${m[1][1]}.` : ''}`) : null; }
  if (ada(q, 'dibatalkan', 'batal', 'cancel', 'canceled', 'cancelled', 'pindah', 'reschedule')) { const p = periode(q, -1, 'hari'); if (p.salah) return null; const d = await dibatalkan(p.dari, p.sampai); if (!d.total) return j(`Tidak ada data booking ${p.nama}.`); return j(d.batal.length ? `Booking yang dibatalkan ${p.nama} ada *${d.batal.length}*: ${daftar(d.batal, 4)}. Yang dipindah ${d.pindah}.` : `Tidak ada booking yang dibatalkan ${p.nama}. Yang dipindah ${d.pindah}.`); }
  if (ada(q, 'terapis', 'siapa') && ada(q, 'masuk', 'bertugas', 'tugas', 'jaga', 'kerja')) { const p = periode(q, 1, 'hari'); if (p.salah || p.dari !== p.sampai) return null; const n = await bertugas(p.dari); return j(n.length ? `Yang bertugas ${p.nama} *${daftar(n, 6)}*.` : `Tidak ada terapis yang bertugas ${p.nama}.`); }
  if (ada(q, 'slot', 'kosong', 'luang', 'nganggur') && !ada(q, 'stok', 'stock', 'barang')) { const p = periode(q, 1, 'hari'); if (p.salah || p.dari !== p.sampai) return null; const k = {}; for (const z of await slotKosong(p.dari)) (k[z.terapis] ||= []).push(z.jam); const e = Object.entries(k).filter(([n]) => !T || n === T); const n = e.reduce((s, [, v]) => s + v.length, 0); return n ? j(`${besar(p.nama)} masih ada *${n} slot kosong*. ${daftar(e.map(([t, v]) => `${t} jam ${daftar(v.map(jam), 3)}`), 3)}.`) : j(`Tidak ada slot kosong ${p.nama}${T ? ` untuk ${T}` : ''}.`); }
  if (ada(q, 'cuti', 'libur', 'izin', 'off')) { const p = periode(q, 1, 'hari'); if (p.salah) return null; const n = await cuti(p.dari, p.sampai); return j(n.length ? `${besar(p.nama)} yang libur *${daftar(n, 5)}*.` : `Tidak ada terapis yang libur ${p.nama}.`); }
  const sebutPasien = () => { const w = q.split(' ').filter((x) => x.length > 3); return daftarPasien().some((o) => o.full_name.toLowerCase().split(/[^a-z]+/).some((x) => w.includes(x))); };
  if (ada(q, 'paket') && !sebutPasien()) { if (T || ada(q, 'terjual', 'laris', 'beli')) return null; const a = await paket(); const batas = geser(hariIni(), 7); const h = a.filter((x) => x.sisa <= 1 || x.berakhir <= batas); if (ada(q, 'habis', 'berakhir', 'sisa', 'expired', 'kedaluwarsa')) return j(h.length ? `Ada *${h.length} paket* yang hampir habis: ${daftar(h.map((x) => `${x.pasien} sisa ${x.sisa} sesi`), 4)}.` : 'Tidak ada paket yang hampir habis.'); return j(`Ada *${a.length} paket aktif*, ${h.length} di antaranya hampir habis.`); }
  if (ada(q, 'stok', 'stock', 'barang')) { const s = await stokTipis(); if (!ada(q, 'habis', 'tipis', 'menipis', 'kurang', 'kosong', 'stok', 'stock')) return null; const n = s.filter((x) => !x.stok); return j(s.length ? `Ada *${s.length} barang* yang perlu dibeli, ${n.length} sudah habis: ${daftar((n.length ? n : s).map((x) => x.nama), 4)}.` : 'Semua stok aman.'); }
  if (ada(q, 'soap')) { const p = periode(q, -1); if (p.salah || luar(p)) return null; const e = Object.entries((await sesiPeriode(p.dari, p.sampai)).soapKosong); const n = e.reduce((s, x) => s + x[1], 0); return j(n ? `SOAP yang belum diisi ${p.nama} ada *${n}*: ${daftar(e.map(([t, v]) => `${t} ${v}`), 5)}.` : `Semua SOAP ${p.nama} sudah diisi.`); }
  if (ada(q, 'ulasan', 'rating', 'review', 'kepuasan')) { const p = periode(q, -1); if (p.salah) return null; const u = await ulasan(p.dari, p.sampai); return j(u.jumlah ? `Rata-rata ulasan ${p.nama} *${koma(u.rata)} dari 5*, dari ${u.jumlah} pasien.${u.rendah ? ` Ada ${u.rendah} yang memberi 3 atau kurang.` : ''}` : `Belum ada ulasan ${p.nama}.`); }
  if (ada(q, 'pasien baru')) { const p = periode(q, -1); if (p.salah || luar(p)) return null; const n = await pasienBaru(p.dari, p.sampai); return j(`Pasien baru ${p.nama} ada *${n} orang*.`); }
  if (ada(q, 'terapis', 'sesi') && ada(q, 'terbanyak', 'paling banyak', 'tersibuk', 'ramai', 'per terapis')) { const p = periode(q, -1); if (p.salah || luar(p)) return null; const e = Object.entries((await sesiPeriode(p.dari, p.sampai)).perTerapis); if (!e.length) return j(`Belum ada sesi ${p.nama}.`); return j(`Sesi terbanyak ${p.nama} *${e[0][0]}*, ${e[0][1]} sesi.${e.length > 1 ? ` Lalu ${daftar(e.slice(1).map(([n, v]) => `${n} ${v}`), 4)}.` : ''}`); }

  // nama pasien: hanya bila katanya cocok dengan nama yang ada
  const sisa = q.replace(/\b(paket|paketnya|kapan|terakhir|terapi|datang|kunjungan|pasien|bapak|ibu|pak|bu|kak|nama|atas|berapa|kali|sisa|riwayat|jadwal|booking|cari|data|siapa|saja|yang|ada|hari|ini|besok|lusa|kemarin|bulan|minggu|tahun|di|ke|sudah|berikutnya|selanjutnya|punya|dengan|untuk|sesi|jam|info|tentang|tolong|lihat|apa|kapan|lagi|terdaftar|jumlah|total|depan|lalu)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (sisa.length >= 3 && !T && !BLN.some((b) => sisa.includes(b)) && !/^\d+$/.test(sisa) && !HARI.includes(sisa)) {
    const w = sisa.split(' '); const cocok = daftarPasien().filter((o) => { const x = o.full_name.toLowerCase().split(/[^a-z]+/); return w.every((y) => x.some((z) => z === y || (y.length > 3 && z.startsWith(y)))); }); if (!cocok.length) return null;
    if (cocok.length > 1) return j(`Ada *${cocok.length} pasien* dengan nama itu: ${daftar(cocok.map((o) => o.full_name), 4)}. Sebut nama lengkapnya.`);
    const a = await riwayat(cocok[0]); const b = a.berikut;
    return j(`${cocok[0].full_name} ${a.jumlah ? `sudah *${a.jumlah} kali* terapi, terakhir ${tglUcap(a.akhir.tgl)}${a.akhir.terapis ? ` dengan ${a.akhir.terapis}` : ''}` : 'belum pernah terapi'}.${a.sisa != null ? ` Paketnya sisa ${a.sisa} sesi.` : ''}${b ? ` Booking berikutnya ${tglUcap(b.tgl)} jam ${jam(b.jam)}.` : ' Belum ada booking berikutnya.'}`);
  }
  if (sisa && !T && w0(sisa)) return null;
  if (ada(q, 'jadwal', 'booking', 'appointment', 'pasien', 'sesi', 'kunjungan', 'siapa saja', 'terapi')) {
    const p = periode(q, /besok|lusa|depan|jadwal|booking/.test(q) ? 1 : -1, 'hari'); if (p.salah) return null; const h = hariIni();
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
const w0 = (s) => s.split(' ').some((x) => x.length > 3 && !/^\d+$/.test(x) && !BLN.includes(x) && !HARI.includes(x) && !/^(tanggal|banyak|semua|terakhir|tahun|jadwalnya|pasiennya|klinik|kaffah|masuk|totalnya|jumlahnya|terapis|nanti|sekarang|tadi)$/.test(x));
