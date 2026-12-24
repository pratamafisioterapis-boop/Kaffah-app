// Pertanyaan yang biasa dilontarkan pemilik ke Claude: keadaan hari ini, tutup hari, slot, kas, chat, dan pasien. Tanpa AI.
// Bentuknya sama dengan BANK di bank.js dan diperiksa lebih dulu. rinci = baris yang hanya tampil di layar, tidak dibacakan.
import { ada, periode, uang, koma, besar, daftar, tglUcap, hariUcap, jamUcap, terapisPemilik, cariPasien, POLA_WAKTU, TANGGAL_BINGUNG, PER_HARI } from './lokal';
import { waktu } from './bank';
import { bacaWaktu } from './izin';
import { hariIni, jamKini, geser, awalRekap, daftarTerapis, booking, slots, slotKosong, cuti, uangPeriode, sisaKerja, tunaiAdmin, asalTunai, setoranMenunggu, kasKecil, chatBelumDibalas, chatPasien, balasanChat, absen, sekaliDatang, kembaliLagi, kelompokUsia, pasienBaru, pasienBaruNama, sesiPeriode, sesiRinci, paketHangus } from './data';

const j = (ucap, rinci) => ({ ucap, ...(rinci?.length ? { rinci } : {}) });
const adaWaktu = (q) => !!q.match(POLA_WAKTU); const coba = (p) => p.catch(() => null); // bagian pelengkap boleh gagal tanpa menggagalkan jawaban
const jumlahkan = (a) => a.reduce((s, x) => s + x[1], 0);
const LIBUR = ['libur', 'cuti', 'izin', 'off', 'sakit', 'tidak masuk']; const UANG = ['pendapatan', 'pemasukan', 'penghasilan', 'uang', 'income'];
const bagian = (q) => q.match(/\b(pagi|siang|sore|malam)\b/)?.[1];
const kelamin = (q) => (ada(q, 'pria', 'laki-laki', 'laki laki', 'laki', 'lelaki', 'cowok', 'cowo') ? 'pria' : ada(q, 'wanita', 'perempuan', 'cewek', 'cewe') ? 'wanita' : null);
const sejenis = (g) => { const L = g === 'pria' ? /^(male|laki|l$|pria)/i : /^(female|perempuan|p$|wanita)/i; return new Set(daftarTerapis().filter((t) => L.test(t.gender || '')).map((t) => t.id)); };
const saat = (p, q) => { const w = bagian(q); return !w ? p.nama : p.nama === 'hari ini' ? `${w} ini` : `${p.nama} ${w}`; };
const tanpaJam = (q) => q.replace(/\b(jam|pukul) \d+( \d\d)?\b/g, ' ').replace(/\b\d{1,2}(?= (pagi|siang|sore|malam)\b)/g, ' ');
const hariSingkat = (d) => (d === hariIni() ? 'hari ini' : d === geser(hariIni(), 1) ? 'besok' : `${hariUcap(d)} ${tglUcap(d)}`);
const tunai = async () => { const a = await tunaiAdmin(); return a.map((x) => [x.nama, x.saldo]); };
const sebutUang = (a, n = 4) => daftar(a.map(([k, v]) => `${k} ${uang(v)}`), n);

// "Hari ini gimana?": pasien, slot kosong, siapa libur, dan yang perlu diputuskan.
const KABAR = /\b(bagaimana|ringkasan|rangkuman|kondisi|situasi|keadaan|kabar|laporan|rekap|ada apa|update)\b/;
const HARI_INI = /\b(hari ini|sekarang|(pagi|siang|sore|malam) ini|klinik|pagi|kaffah)\b/;
const PENGISI = /\b(bagaimana|ringkasan|rangkuman|kondisi|situasi|keadaan|kabar|laporan|rekap|ada|apa|update|hari|ini|sekarang|pagi|siang|sore|malam|klinik|kaffah|kita|kami|saja|tolong|coba|kasih|beri|minta|bacakan|sebutkan|saya|dulu|untuk|di|yang|dan|selamat|harian|perkembangan)\b/g;
export const tanyaHariIni = (q) => KABAR.test(q) && HARI_INI.test(q) && !q.replace(PENGISI, ' ').trim();
const kabarHariIni = async () => {
  const h = hariIni(); const [b, k, c, u, s, t, w] = await Promise.all([booking(h, h), slotKosong(h), cuti(h, h), uangPeriode(h, h), sisaKerja(geser(h, -7), h), coba(tunai()), coba(chatBelumDibalas())]);
  const a = b.filter((x) => x.status !== 'cancelled'); const lagi = a.filter((x) => x.jam > jamKini()); const soap = jumlahkan(s.soap); const cash = t ? jumlahkan(t) : 0; const chat = w ? w.filter(butuhBalas) : [];
  const o = [a.length ? `Hari ini ada *${a.length} pasien*, ${lagi.length ? `*${lagi.length}* belum datang` : 'semua jadwalnya sudah lewat'}.` : 'Hari ini belum ada pasien.']; if (u.masuk) o.push(`Pendapatan sementara *${uang(u.masuk)}*.`);
  const dekat = [...k].sort((x, y) => (x.jam < y.jam ? -1 : 1))[0]; if (dekat) o.push(`Slot kosong *${k.length}*, paling dekat jam ${jamUcap(dekat.jam)} di ${dekat.terapis}.`); else if (a.length) o.push('Tidak ada slot kosong lagi.'); if (c.length) o.push(`Yang libur atau izin ${daftar(c, 5)}.`);
  const urus = [[chat.length, 'chat belum dibalas'], [s.invoice.length, 'sesi belum ada invoice'], [soap, 'SOAP belum diisi']].filter((x) => x[0]).map(([n, x]) => `*${n}* ${x}`); if (cash) urus.push(`tunai *${uang(cash)}* belum disetor`);
  o.push(urus.length ? `Perlu diurus: ${daftar(urus, 5)}.` : 'Tidak ada yang perlu diurus.');
  const per = {}; for (const x of a) (per[x.terapis] ||= { n: 0, k: [] }).n += 1; for (const x of k) (per[x.terapis] ||= { n: 0, k: [] }).k.push(jamUcap(x.jam));
  return j(o.join(' '), [...Object.entries(per).map(([n, x]) => `*${n}*: ${x.n} pasien${x.k.length ? `, kosong jam ${daftar(x.k, 6)}` : ', penuh'}`), ...sisaBaris(s, '7 hari terakhir'), chat.length && `*Chat belum dibalas*: ${daftar(chat.map((x) => x.nama), 6)}`, cash && `*Tunai belum disetor*: ${sebutUang(t, 5)}`, !w && 'Data chat gagal dimuat.', !t && 'Data tunai gagal dimuat.'].filter(Boolean));
};
const sisaBaris = (s, kapan) => [s.invoice.length && `*Belum ada invoice* (${kapan}): ${daftar(s.invoice, 6)}`, s.soap.length && `*SOAP belum diisi* (${kapan}): ${daftar(s.soap.map(([n, v]) => `${n} ${v}`), 6)}`].filter(Boolean);
const tutupHari = async () => {
  const h = hariIni(); const [b, u, s, t, w, bs] = await Promise.all([booking(h, h), uangPeriode(h, h), sisaKerja(h, h), coba(tunai()), coba(chatBelumDibalas()), booking(geser(h, 1), geser(h, 1))]);
  const lagi = b.filter((x) => x.status !== 'cancelled' && x.jam > jamKini()).length; const chat = w ? w.filter(butuhBalas) : []; const cash = t ? jumlahkan(t) : 0; const soap = jumlahkan(s.soap); const besok = bs.filter((x) => x.status !== 'cancelled').length;
  const o = [`Hari ini *${s.selesai} sesi* selesai, pendapatan *${uang(u.masuk)}*.`]; if (lagi) o.push(`Masih ada *${lagi} pasien* lagi.`);
  if (!s.invoice.length && !soap) o.push('Invoice dan SOAP sudah beres.'); else { if (s.invoice.length) o.push(`Belum ada invoice *${s.invoice.length}*: ${daftar(s.invoice, 3)}.`); if (soap) o.push(`SOAP belum diisi *${soap}*: ${daftar(s.soap.map(([n, v]) => `${n} ${v}`), 4)}.`); }
  o.push(!t ? 'Data tunai gagal dimuat.' : cash ? `Tunai belum disetor *${uang(cash)}*: ${sebutUang(t)}.` : 'Tunai sudah disetor semua.');
  return j(o.join(' '), [...sisaBaris(s, 'hari ini'), chat.length && `*Chat belum dibalas*: ${daftar(chat.map((x) => x.nama), 6)}`, `*Besok*: ${besok} pasien`].filter(Boolean));
};

// Pesan terakhir yang hanya penutup ("oke, terima kasih") tidak dihitung belum dibalas.
const butuhBalas = (x) => !/^[\s\W]*((ok(e+|ay|ey|i|elah)?|stiker|reaksi|sama2|baik|siap|sip|noted|ya|iya|iy[ae]h|y|terima ?kasih|trima kasih|makasih|makasi|mksh|thank(s| you)|thx|tq|amin|aamiin|sama[- ]sama|kak|ka|min|pak|bu|mbak|mba|mas|banyak|atas|infonya|informasinya|dok|sudah|juga)[\s\W]*)+$/i.test(x.isi || '') && !!String(x.isi || '').replace(/[\s\W]/g, '');
const KATA_CHAT = /\b(chat|chatnya|wa|whatsapp|pesan|percakapan|riwayat|terakhir|terbaru|balas|balasan|dibalas|membalas|jawab|dijawab|menjawab|admin|ai|bot|robot|tadi|barusan|atau|siapa|yang|cek|lihat|bacakan|dari|pasien|isi|apa|saja|ibu|bapak|pak|bu|kak|mbak|mas|sama|dengan|ke|hari|ini|kemarin|itu|oleh|coba|tolong|saya|sudah|belum|di|untuk|bagaimana|a|i)\b/g;
const pasienDi = (q) => { const s = q.replace(KATA_CHAT, ' ').replace(/\s+/g, ' ').trim(); return s.length > 2 ? cariPasien(s) : []; };
const kapanChat = (m) => `${m.tgl === hariIni() ? '' : `${tglUcap(m.tgl)} `}jam ${jamUcap(m.jam)}`;
const sebutOrang = (a, n = 4) => daftar(a.map((x) => `${x.nama} ${tglUcap(x.tgl)}`), n);
const barisOrang = (a) => a.slice(0, 30).map((x) => `${x.nama}, ${tglUcap(x.tgl)} ${x.tgl.slice(0, 4)}`);

export const TANYA = [
  [(q) => tanyaHariIni(q), kabarHariIni],
  [(q) => ada(q, '(tutup|menutup|penutupan) (hari|buku|kasir|klinik|kas)', 'closing', 'akhir hari', 'laporan malam', 'rekap malam'), tutupHari],
  // slot: jam tertentu, terapis pria atau wanita, dan yang paling dekat
  [(q) => ada(q, 'slot', 'kosong', 'luang', 'nganggur', 'available') && !ada(q, 'stok', 'stock', 'barang') && !!(bagian(q) || kelamin(q) || ada(q, 'terdekat', 'paling (dekat|cepat)', 'tercepat', 'secepatnya') || /\b(setelah|sesudah|di atas|mulai|sebelum) (jam|pukul) \d/.test(q)), async (q, T) => {
    const g = kelamin(q); const boleh = g && sejenis(g); const f = bacaWaktu(` ${q} `); const pas = (s) => (!T || s.terapis === T) && (!boleh || boleh.has(s.id)) && (typeof f !== 'function' || f(s)); const h = hariIni();
    const siapa = T ? ` ${T}` : g ? ` terapis ${g}` : ''; const urut = (a) => a.filter(pas).sort((x, y) => (x.jam < y.jam ? -1 : 1)); const dekat = ada(q, 'terdekat', 'paling (dekat|cepat)', 'tercepat', 'secepatnya');
    const p = dekat && !adaWaktu(q) ? { dari: h, sampai: geser(h, 13), nama: '2 minggu ke depan' } : periode(tanpaJam(q), 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG;
    if (dekat) { const dari = p.dari < h ? h : p.dari; for (let i = 0; i < 14; i += 7) { const hr = Array.from({ length: 7 }, (_, n) => geser(dari, i + n)).filter((d) => d <= p.sampai); const a = (await Promise.all(hr.map(async (d) => urut(await slotKosong(d)).map((s) => ({ ...s, tgl: d }))))).flat(); if (a.length) return j(`Slot${siapa} paling dekat *${T ? '' : `${a[0].terapis}, `}${hariSingkat(a[0].tgl)} jam ${jamUcap(a[0].jam)}*.${a[1] ? ` Berikutnya ${daftar(a.slice(1, 3).map((s) => `${T ? '' : `${s.terapis} `}${hariSingkat(s.tgl)} jam ${jamUcap(s.jam)}`), 2)}.` : ''}`, a.slice(0, 12).map((s) => `${besar(hariSingkat(s.tgl))} jam ${jamUcap(s.jam)}, ${s.terapis}`)); } return j(`Tidak ada slot kosong${siapa}${bagian(q) ? ` ${bagian(q)} hari` : ''} ${p.nama}.`); }
    const N = saat(p, q); if (p.sampai < h) return PER_HARI;
    if (p.dari !== p.sampai) { if (p.bulan || geser(p.dari, 14) < p.sampai) return PER_HARI; const hr = []; for (let d = p.dari < h ? h : p.dari; d <= p.sampai; d = geser(d, 1)) hr.push(d); const n = (await Promise.all(hr.map(async (d) => [hariUcap(d), urut(await slotKosong(d)).length]))).filter((x) => x[1]); return j(n.length ? `Slot kosong${siapa} ${N} ada *${jumlahkan(n)}*: ${daftar(n.map(([d, x]) => `${d} ${x}`), 7)}.` : `Tidak ada slot kosong${siapa} ${N}.`); }
    const k = {}; for (const s of urut(await slotKosong(p.dari))) (k[s.terapis] ||= []).push(jamUcap(s.jam)); const e = Object.entries(k); return j(e.length ? `${besar(N)} yang kosong${g ? ` terapis ${g}` : ''}: ${daftar(e.map(([n, a]) => `*${n}* jam ${daftar(a, 4)}`), 5)}.` : `Tidak ada slot kosong${siapa} ${N}.`);
  }],
  // "Kalau Alma libur Sabtu, pasien siapa yang kena?"
  [(q) => ada(q, ...LIBUR) && ada(q, 'kena', 'terkena', 'terdampak', 'terganggu', 'dampaknya', 'kalau', 'kalo', 'jika', 'misal', 'misalnya', 'seandainya', 'bila') && ada(q, 'siapa', 'pasien', 'booking', 'berapa', 'kena', 'apa', 'dampaknya', 'bagaimana'), async (q, T) => {
    const t = T || (ada(q, 'saya', 'aku') ? terapisPemilik()?.nama : null); const p = periode(tanpaJam(q), 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (!t) return j('Sebut nama terapisnya, misalnya *kalau Rina libur Sabtu, siapa yang kena*.');
    const f = bacaWaktu(` ${q} `); const semua = (await booking(p.dari, p.sampai)).filter((x) => !['cancelled', 'completed'].includes(x.status) && (p.dari !== hariIni() || x.tgl > hariIni() || x.jam > jamKini())); const a = semua.filter((x) => x.terapis === t && (typeof f !== 'function' || f({ jam: x.jam, akhir: `${x.jam}~` })));
    if (!a.length) return j(`Kalau ${t} libur ${saat(p, q)}, tidak ada pasien yang kena.`); const lain = p.dari === p.sampai ? (await slotKosong(p.dari)).filter((s) => s.terapis !== t).length : null; const hr = p.dari === p.sampai ? (x) => `${x.nama} jam ${jamUcap(x.jam)}` : (x) => `${x.nama} ${tglUcap(x.tgl)} jam ${jamUcap(x.jam)}`;
    return j(`Kalau ${t} libur ${saat(p, q)}, *${a.length} pasien* kena: ${daftar(a.map(hr), 5)}.${lain == null ? '' : lain ? ` Terapis lain masih punya ${lain} slot kosong.` : ' Terapis lain sudah penuh.'}`, a.length > 5 ? a.map(hr) : null);
  }],
  [(q, T) => !!T && ada(q, 'jam kerja', 'jadwal kerja', 'shift', '(masuk|mulai|pulang|selesai) jam berapa', 'jam berapa (masuk|mulai|pulang|selesai|kerja)', '(masuk|kerja|libur|bertugas) (tidak|atau tidak)', 'apakah .* masuk'), async (q, T) => {
    const p = periode(q, 1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (p.dari !== p.sampai) return PER_HARI; const a = (await slots(p.dari)).filter((s) => s.terapis === T).sort((x, y) => (x.jam < y.jam ? -1 : 1)); const b = a.filter((s) => s.status !== 'cuti');
    return j(!a.length ? `${T} tidak punya jadwal ${p.nama}.` : !b.length ? `${T} libur ${p.nama}.` : `${T} ${p.nama} masuk jam *${jamUcap(b[0].jam)}*, pasien terakhir jam *${jamUcap(b.at(-1).jam)}*.${b.length < a.length ? ' Sebagian jamnya izin.' : ''}`);
  }],
  // jadwal pada bagian hari: "pasien besok sore siapa saja"
  [(q) => !!bagian(q) && ada(q, 'jadwal', 'booking', 'pasien') && !ada(q, 'baru', 'lama', 'paket', 'ramai', 'batal', 'dibatalkan', 'dibanding', 'chat', 'kosong', 'terapis', 'terjual', ...UANG), async (q, T) => {
    const p = periode(tanpaJam(q), 1, 'hari'); if (p.salah || p.dari !== p.sampai) return null; const f = bacaWaktu(` ${bagian(q)} `); const a = (await booking(p.dari, p.dari)).filter((x) => x.status !== 'cancelled' && (!T || x.terapis === T) && f({ jam: x.jam, akhir: `${x.jam}~` })); const N = saat(p, q);
    return j(a.length ? `${besar(N)} ada *${a.length} pasien*${T ? ` untuk ${T}` : ''}: ${daftar(a.map((x) => `${x.nama} jam ${jamUcap(x.jam)}`), 4)}.` : `Tidak ada pasien ${N}${T ? ` untuk ${T}` : ''}.`, a.length > 4 ? a.map((x) => `${jamUcap(x.jam)} ${x.nama}, ${x.terapis}`) : null);
  }],
  // uang tunai di admin
  [(q) => ada(q, 'kas kecil', 'petty cash'), async () => { const x = await kasKecil(); return j(x ? `Kas kecil sisa *${uang(x.sisa)}* dari ${uang(x.plafon)}.` : 'Kas kecil belum diatur.'); }],
  [(q) => ada(q, 'tunai', 'cash', 'setor', 'nyetor', 'menyetor', 'disetor', 'disetorkan', 'setoran', 'uang') && (ada(q, 'setor', 'nyetor', 'menyetor', 'disetor', 'disetorkan', 'setoran', 'dipegang', 'pegang', 'memegang', 'di tangan', 'dari mana', 'asalnya', '(di|sama|dipegang) (siapa|admin)') || ada(q, 'tunai', 'cash')), async (q) => {
    const a = await tunaiAdmin(); const setor = ada(q, 'setor', 'nyetor', 'menyetor', 'disetor', 'disetorkan', 'setoran', 'dipegang', 'pegang', 'memegang', 'di tangan', 'dari mana', 'asalnya', '(di|sama|dipegang) (siapa|admin)');
    const x = a.find((y) => y.nama.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 2 && ada(q, w))); if (!x && !setor) return null; // "tunai bulan ini" dijawab pembayaran per cara bayar
    const total = a.reduce((s, y) => s + y.saldo, 0); const isi = `${a.length === 1 ? a[0].nama : daftar(a.map((y) => `${y.nama} ${uang(y.saldo)}`), 5)}`;
    if (/\b(catat|catatkan|input|masukkan|buat|buatkan|tambah|konfirmasi|setujui|terima)\b/.test(q)) return j(`Setoran harus dicatat admin yang memegang uangnya, karena wajib foto bukti.${total ? ` Yang belum disetor *${uang(total)}*, di ${isi}.` : ' Saat ini tidak ada tunai yang belum disetor.'}`);
    if (x && ada(q, 'dari mana', 'asalnya', 'rincian', 'rinciannya', 'dari siapa', 'apa saja')) { const r = await asalTunai(x); const L = (y) => `${y.nama} ${tglUcap(y.tgl)} ${uang(y.jumlah)}`; return j(`Tunai di *${x.nama} ${uang(x.saldo)}*, dari ${r.rinci.length} pembayaran terbaru: ${daftar(r.rinci.map(L), 4)}.${r.lain > 0 ? ` Sisanya ${uang(r.lain)} titipan admin lain.` : ''}`, r.rinci.map(L)); }
    if (x) return j(`Tunai di ${x.nama} yang belum disetor *${uang(x.saldo)}*.`); const m = await setoranMenunggu();
    return j(`${total ? `Tunai yang belum disetor *${uang(total)}*, di ${isi}.` : 'Tidak ada tunai yang belum disetor.'}${m.jumlah ? ` Ada ${m.jumlah} setoran menunggu konfirmasi, ${uang(m.total)}.` : ''}`);
  }],
  // chat WhatsApp
  [(q) => ada(q, 'chat', 'wa', 'whatsapp', 'pesan', 'inbox', 'pasien') && ada(q, '(belum|tidak) (di ?|ter)?(balas|jawab|respon|respons|tanggapi)', '(menunggu|nunggu) (balasan|jawaban|dibalas)', 'menggantung'), async (q) => {
    const hr = Math.min(+(q.match(/\b(\d{1,2}) hari/)?.[1] || 2), 14); const s = await chatBelumDibalas(hr); const a = s.filter(butuhBalas).filter((x) => !ada(q, 'hari ini') || x.tgl === hariIni()); const admin = a.filter((x) => x.admin).length; const kapan = ada(q, 'hari ini') ? 'hari ini' : `${hr} hari terakhir`;
    return j(a.length ? `Chat yang belum dibalas ${kapan} ada *${a.length}*: ${daftar(a.map((x) => `${x.nama} ${kapanChat(x)}`), 4)}.${admin ? ` ${admin} di antaranya menunggu admin.` : ''}` : `Semua chat ${kapan} sudah dibalas.`, a.slice(0, 20).map((x) => `*${x.nama}*, ${kapanChat(x)}: ${String(x.isi).slice(0, 80)}`));
  }],
  [(q) => ada(q, 'balas', 'membalas', 'dibalas', 'jawab', 'menjawab') && ada(q, 'admin', 'ai', 'a i', 'bot', 'robot', 'siapa'), async (q) => {
    const c = pasienDi(q); if (c.length > 1) return j(`Ada ${c.length} pasien dengan nama itu: ${daftar(c.map((x) => x.full_name), 4)}. Sebut nama lengkapnya.`);
    if (c.length) { const m = (await chatPasien(c[0].id)).find((x) => x.dari !== 'pasien'); return j(m ? `Chat ${c[0].full_name} terakhir dibalas *${m.dari}*, ${kapanChat(m)}.` : `Belum ada balasan untuk ${c[0].full_name}.`); }
    const p = periode(q, -1, 'hari'); if (p.salah) return TANGGAL_BINGUNG; if (p.bulan || geser(p.dari, 31) < p.sampai) return PER_HARI; const x = await balasanChat(p.dari, p.sampai); return j(x.admin + x.ai ? `Balasan ${p.nama}: *AI ${x.ai}*, *admin ${x.admin}*. Yang terakhir ${x.akhir.oleh}, jam ${jamUcap(x.akhir.jam)}.` : `Belum ada balasan chat ${p.nama}.`);
  }],
  [(q) => ada(q, 'chat', 'wa', 'whatsapp', 'percakapan', 'pesan') && !/\b(kirim|kirimkan|kirimin|balaskan|blast)\b/.test(q), async (q) => {
    const c = pasienDi(q); if (!c.length) return null; if (c.length > 1) return j(`Ada ${c.length} pasien dengan nama itu: ${daftar(c.map((x) => x.full_name), 4)}. Sebut nama lengkapnya.`); const m = await chatPasien(c[0].id); if (!m.length) return j(`Belum ada chat dengan ${c[0].full_name}.`);
    const N = { pasien: 'Pasien', admin: 'Admin', AI: 'AI' }; const z = m[0]; return j(`Chat terakhir ${c[0].full_name} dari *${z.dari}*, ${kapanChat(z)}: ${z.isi}`, m.slice(0, 8).reverse().map((x) => `*${N[x.dari]}* ${kapanChat(x)}: ${x.isi}`));
  }],
  // pasien
  [(q) => ada(q, 'panggilan', 'panggilannya', 'dipanggil', 'nama panggilan') && ada(q, 'apa', 'siapa', 'bagaimana'), async (q) => { const c = cariPasien(q.replace(/\b(apa|siapa|bagaimana|nama|panggilan|panggilannya|dipanggil|untuk|pasien|biasa|ya|dari)\b/g, ' ').replace(/\s+/g, ' ').trim()); if (!c.length) return null; return j(c.length > 1 ? `Ada ${c.length} pasien dengan nama itu: ${daftar(c.map((x) => x.full_name), 4)}. Sebut nama lengkapnya.` : c[0].nickname ? `Panggilan ${c[0].full_name} *${c[0].nickname}*.` : `${c[0].full_name} belum punya panggilan.`); }],
  [(q) => ada(q, 'usia', 'umur'), async (q) => { const p = adaWaktu(q) ? waktu(q) : null; if (p?.ucap) return p; const e = await kelompokUsia(p?.dari, p?.sampai); const t = jumlahkan(e); if (!t) return j(`Belum ada pasien ${p.nama}.`); const ps = (v) => `${koma((v / t) * 100, 0)} persen`; return j(`Kelompok usia terbanyak${p ? ` ${p.nama}` : ''} *${e[0][0]}*, ${e[0][1]} pasien atau ${ps(e[0][1])}.${e[1] ? ` Lalu ${daftar(e.slice(1, 3).map(([k, v]) => `${k} ${ps(v)}`), 2)}.` : ''}`, e.map(([k, v]) => `${besar(k)}: ${v} pasien, ${ps(v)}`)); }],
  [(q) => ada(q, '(baru |hanya |cuma )?(datang |terapi )?(1 kali|sekali)') && ada(q, 'belum', 'tidak') && ada(q, 'kembali', 'balik', 'datang lagi', 'lanjut', 'booking lagi', 'lagi'), async () => { const a = await sekaliDatang(); return j(a.length ? `Ada *${a.length} pasien* yang baru datang sekali dalam 3 bulan terakhir dan belum booking lagi. Yang terbaru ${sebutOrang(a)}.` : 'Tidak ada pasien yang baru datang sekali dan belum kembali.', barisOrang(a)); }],
  [(q) => /\b\d{1,3} (hari|bulan|minggu)\b/.test(q) && ada(q, '(tidak|belum) (pernah )?(datang|kembali|balik|terapi|berobat|kontrol|ke klinik)', 'absen', 'menghilang') && !ada(q, 'terapis'), async (q) => {
    const m = q.match(/\b(\d{1,3}) (hari|bulan|minggu)\b/); const n = +m[1] * { hari: 1, minggu: 7, bulan: 30 }[m[2]]; if (n < 7 || n > 330) return j('Sebut antara 7 hari sampai 11 bulan.'); const a = await absen(n);
    return j(a.length ? `Ada *${a.length} pasien* dalam setahun terakhir yang sudah lebih dari ${m[1]} ${m[2]} tidak datang dan belum booking lagi. Yang terbaru ${sebutOrang(a)}.` : `Tidak ada pasien yang lebih dari ${m[1]} ${m[2]} tidak datang.`, barisOrang(a));
  }],
  [(q) => ada(q, 'pasien (yang )?lama') && ada(q, 'kembali', 'balik', 'datang lagi', 'muncul lagi') && !ada(q, 'belum', 'tidak'), async (q) => { const p = waktu(q); if (p.ucap) return p; const a = await kembaliLagi(p.dari, p.sampai); return j(a.length ? `Pasien lama yang kembali ${p.nama} ada *${a.length}*, setelah 2 bulan lebih tidak datang. Yang terbaru ${sebutOrang(a)}.` : `Belum ada pasien lama yang kembali ${p.nama}.`, barisOrang(a)); }],
  [(q) => ada(q, 'pasien baru') && ada(q, 'siapa', 'nama', 'namanya', 'sebutkan', 'daftar') && !ada(q, 'kembali', 'balik', 'lagi'), async (q) => { const p = waktu(q); if (p.ucap) return p; const a = await pasienBaruNama(p.dari, p.sampai); return j(a.length ? `Pasien baru ${p.nama} ada *${a.length}*: ${daftar(a, 5)}.` : `Belum ada pasien baru ${p.nama}.`, a.length > 5 ? a.slice(0, 30) : null); }],
  // "rata-rata pasien baru per bulan": enam bulan penuh terakhir
  [(q, T) => !T && ada(q, 'rata-rata', 'rata rata', 'rerata') && ada(q, 'pasien baru', 'pasien', 'kunjungan', 'sesi') && ada(q, '(per|tiap|setiap|se) ?(hari|minggu|bulan)') && !ada(q, ...UANG), async (q) => {
    const baru = ada(q, 'pasien baru'); const hitung = async (a, b) => (baru ? pasienBaru(a, b) : (await sesiPeriode(a, b)).sesi); const N = baru ? 'pasien baru' : 'sesi'; const h = hariIni(); const awal = awalRekap() || h;
    if (ada(q, '(per|tiap|setiap|se) ?bulan')) {
      const b = []; let d = `${h.slice(0, 8)}01`; for (let i = 0; i < 6; i++) { const s = geser(d, -1); d = `${s.slice(0, 8)}01`; if (d < awal.slice(0, 8) + (awal.endsWith('-01') ? '01' : '99')) break; b.push([d, s]); } if (!b.length) return j('Belum ada satu bulan penuh untuk dihitung.');
      const n = await Promise.all(b.map(([x, y]) => hitung(x, y))); return j(`Rata-rata *${koma(n.reduce((x, y) => x + y, 0) / n.length, 0)} ${N}* per bulan, dari ${n.length} bulan terakhir. Bulan lalu ${n[0]}.`, b.map(([x], i) => `${tglUcap(x).slice(2)} ${x.slice(0, 4)}: ${n[i]}`));
    }
    if (ada(q, '(per|tiap|setiap|se) ?minggu')) { const s = geser(h, -((new Date(`${h}T00:00:00Z`).getUTCDay() + 6) % 7) - 1); const n = await hitung(geser(s, -55), s); return j(`Rata-rata *${koma(n / 8)} ${N}* per minggu, dari 8 minggu terakhir.`); }
    const p = waktu(q.replace(/(per|tiap|setiap|se) ?hari/, ' ')); if (p.ucap) return p; const hr = new Set((await sesiRinci(p.dari, p.sampai)).map((r) => r.recap_date)).size; if (!hr) return j(`Belum ada sesi ${p.nama}.`); return j(`Rata-rata *${koma(await hitung(p.dari, p.sampai) / hr)} ${N}* per hari ${p.nama}, dari ${hr} hari buka.`);
  }],
  [(q, T) => !T && ada(q, 'terapis', 'siapa') && ada(q, 'paling (sepi|sedikit|kosong|jarang)', 'tersepi', 'terendah', 'tersedikit'), async (q) => {
    if (ada(q, ...UANG) || (ada(q, 'pasien (yang )?paling') && !ada(q, 'terapis', 'yang pasien paling'))) return null; const p = waktu(q); if (p.ucap) return p; const m = (await sesiPeriode(p.dari, p.sampai)).perTerapis; const e = daftarTerapis().map((t) => [t.nama, m[t.nama] || 0]).sort((a, b) => a[1] - b[1]); if (!e.length) return null;
    return j(`Terapis paling sepi ${p.nama} *${e[0][0]}*, ${e[0][1]} sesi.${e[1] ? ` Lalu ${daftar(e.slice(1).map(([n, v]) => `${n} ${v}`), 5)}.` : ''}`);
  }],
  [(q) => ada(q, 'paket') && ada(q, 'kedaluwarsa', 'kadaluarsa', 'kadaluwarsa', 'kedaluarsa', 'expired', 'hangus', 'lewat (masa|tanggal|waktu)', '(sudah|telah) (berakhir|lewat|habis masa)', 'tidak aktif'), async () => {
    const a = await paketHangus(); return j(a.length ? `Paket yang kedaluwarsa padahal sesinya masih sisa ada *${a.length}*. Yang terbaru ${daftar(a.map((x) => `${x.pasien} sisa ${x.sisa} sesi`), 4)}.` : 'Tidak ada paket kedaluwarsa yang masih punya sisa sesi.', a.slice(0, 30).map((x) => `${x.pasien}: sisa ${x.sisa} sesi, berakhir ${tglUcap(x.berakhir)} ${x.berakhir.slice(0, 4)}`));
  }],
];
