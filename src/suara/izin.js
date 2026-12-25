// Izin terapis milik owner lewat suara: catat dan batalkan. Tanpa AI. Libur terapis lain dicatat di ubah.js; membatalkannya di sini (r.untuk).
// Aturannya sama dengan /izin di Telegram (tg_izin_apply): satu baris per jam praktik, atau satu baris seharian bila semua jam dipilih.
// Slot kalender diperbarui trigger database. Booking yang sudah ada tidak ikut pindah, jadi selalu disebutkan.
import { supabase } from '@/lib/customSupabaseClient';
import { clearSlotsByDateCache } from '@/lib/slotsByDate';
import { hariIni, jamKini, geser, daftarTerapis, slots, booking, izinTerapis } from './data';
import { tglUcap, hariUcap, daftar, jamUcap, terapisPemilik, diri } from './lokal';
import { bacaJam, jawabYa, tanggal, intiTanya, kenaliBooking, PILIH } from './aksi';
import { catatUbah } from './terakhir';

const BLN = 'januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember';
const SEHARI = /\b(seharian|sehari( penuh)?|1 hari( penuh)?|full( day)?|sepanjang hari|semua (jam|jadwal|slot)(nya)?|semuanya|keduanya|2-duanya)\b/;
const HAL = /\b(izin|cuti|libur|off|tidak (masuk|praktek|praktik)|(kosongkan|tutup|blokir) (jadwal|slot|jam))\b/;
const pecah = (n) => n.toLowerCase().split(/[^a-z]+/).filter((x) => x.length > 2);
const orangLain = (q, aku) => daftarTerapis().find((t) => t.id !== aku?.id && pecah(t.nama).some((x) => !pecah(aku?.nama || '').includes(x) && q.includes(` ${x} `)));

// 'izin' = catat, 'batalIzin' = batalkan, null = bukan perintah izin.
const kenali = (q, aku) => {
  if (!HAL.test(q) && !/\bsaya (sakit|berhalangan)\b/.test(q.replace(/\baku\b/g, 'saya'))) return null;
  if (/\b(berapa|siapa|kapan|apakah|apa|ada|daftar|lihat|cek|sebutkan|bacakan|bagaimana|kenapa|yang (izin|cuti|libur|off)|klinik|hari libur)\b/.test(q)) return null;
  if (/\b(batal|batalkan|cancel|hapus|hapuskan|tidak jadi|urungkan)\b/.test(q)) return 'batalIzin';
  const milik = /\b(saya|aku)\b/.test(q) || pecah(aku?.nama || '').some((x) => q.includes(` ${x} `));
  return /\bizin\b/.test(q) || milik || /\b(catat|buat|buatkan|ajukan|tambah|tambahkan|minta|masukkan|selama \d+ hari|\d+ hari (mulai|dari))\b/.test(q) || orangLain(q, aku) ? 'izin' : null;
};

const satuTgl = (q) => { const d = tanggal(q); if (d?.tgl) return d.tgl; return !d && /\b(pagi|siang|sore|malam) ini\b/.test(q) ? hariIni() : null; };
// "besok", "tanggal 5 sampai 7 januari", "3 hari mulai senin". Rentang jam ("jam 5 sampai 7") bukan rentang tanggal.
export const bacaTgl = (q) => {
  const m = q.match(/^(.*?) (?:sampai|hingga|sampe)(?: dengan)? (.*)$/);
  if (m && !/\b(jam|pukul)\b|\d:\d/.test(q) && !/\d (pagi|siang|sore|malam)\b/.test(q)) {
    const bl = m[2].match(new RegExp(`\\b(${BLN})\\b`))?.[1]; const a = satuTgl(` ${bl ? m[1].replace(/(\d{1,2})\s*$/, `$1 ${bl}`) : m[1]} `); let b = satuTgl(` ${m[2].replace(/^(\d{1,2})(?= *$)/, 'tanggal $1')} `);
    if (a && b && b < a && !bl && /^(tanggal )?\d{1,2} *$/.test(m[2])) b = satuTgl(` ${+m[2].match(/\d+/)[0]} ${BLN.split('|')[+a.slice(5, 7) - 1]} `);
    return a && b && a <= b ? { tgl: a, akhir: b } : { salah: true };
  }
  const n = +(q.match(/\bselama (\d{1,2}) hari\b/) || q.match(/\b(\d{1,2}) hari (?:mulai|dari)\b/) || [])[1]; const sisa = n ? q.replace(/\b(selama )?\d{1,2} hari\b/, ' ') : q; const t = satuTgl(sisa);
  if (t) return { tgl: t, akhir: n > 1 ? geser(t, n - 1) : t }; return tanggal(sisa) ? { salah: true } : null;
};
// Mengembalikan 'semua', saringan slot, atau null bila jamnya belum disebut.
export const bacaWaktu = (q) => {
  if (SEHARI.test(q)) return 'semua';
  const jam = (t) => bacaJam(t) || bacaJam(`jam ${t.trim()}`); const irisan = (a, b) => (s) => s.jam < b && s.akhir > a; const adaJam = /\b(jam|pukul)\b|\d:\d|\d (pagi|siang|sore|malam)\b/.test(q);
  if (adaJam) {
    const r = q.match(/((?:jam |pukul )?(?:setengah )?\d{1,2}(?::\d\d)?(?: (?:pagi|siang|sore|malam))?) (?:sampai|hingga|sampe|-) ((?:jam |pukul )?(?:setengah )?\d{1,2}(?::\d\d)?(?: (?:pagi|siang|sore|malam))?)/);
    if (r) { const a = jam(r[1]), b = jam(r[2]); return a && b && a < b ? irisan(a, b) : null; }
    const x = bacaJam(q); if (!x) return null; if (/\b(sebelum|sampai|hingga) (jam|pukul)\b/.test(q)) return irisan('00:00', x); if (/\b(mulai|dari|setelah|sesudah|habis|sejak|di atas) (jam|pukul)\b/.test(q)) return irisan(x, '24:00');
    const semua = q.split(/ dan | sama /).map((t) => (/\d/.test(t) ? jam(t.replace(/^.*?(?=(jam|pukul|setengah) )/, '')) : null)).filter(Boolean); const J = semua.length > 1 ? semua : [x]; return (s) => J.some((j) => s.jam <= j && s.akhir > j);
  }
  const w = q.match(/\b(pagi|siang|sore|malam)\b/)?.[1]; const [a, b] = { pagi: ['00:00', '11:00'], siang: ['11:00', '15:00'], sore: ['15:00', '18:00'], malam: ['18:00', '24:00'] }[w] || []; return a ? (s) => s.jam >= a && s.jam < b : null;
};

export const hari = (a, b = a) => (a === b ? `${hariUcap(a)} ${tglUcap(a)}` : `${tglUcap(a)} sampai ${tglUcap(b)}`);
export const tanya = (r, ucap, pilihan = []) => ({ ucap, rencana: { ...r, tahap: 'isi', nomor: pilihan.length > 0 }, pilihan, nomor: pilihan.length > 0 });
export const selesai = (ucap, galat) => ({ ucap, rencana: null, galat });
const pasien = (b, r) => daftar(b.map((x) => `${x.nama}${r.akhir === r.tgl ? '' : ` ${tglUcap(x.tgl)}`} jam ${jamUcap(x.jam)}`), 4);

// Jam praktik yang masih bisa diliburkan (yang sudah izin atau sudah lewat tidak dihitung).
const jadwalku = async (r, aku) => {
  const semua = (await slots(r.tgl)).filter((s) => s.id === aku.id); const sisa = semua.filter((s) => s.status !== 'cuti' && (r.tgl > hariIni() || s.akhir > jamKini())); return { semua, sisa: sisa.sort((a, b) => (a.jam < b.jam ? -1 : 1)) };
};
const susun = async (r, aku) => {
  if (!r.tgl) return tanya(r, r.salah ? 'Tanggalnya belum jelas. Izin hari apa?' : 'Izin hari apa?');
  if (r.tgl < hariIni()) return tanya({ ...r, tgl: null }, 'Tanggal itu sudah lewat. Izin hari apa?');
  if (r.akhir > geser(r.tgl, 13)) return selesai('Izin lebih dari 14 hari diisi lewat menu izin terapis.');
  const jenis = r.sakit ? 'izin sakit' : 'izin'; const cat = r.cuti ? ' Dicatat sebagai izin pribadi, bukan cuti tahunan.' : ''; let pilih = [], penuh = true;
  const jauh = r.tgl > geser(hariIni(), 28); // jadwal praktik baru dibuka sekitar sebulan ke depan
  if (r.akhir === r.tgl && !(jauh && !(await jadwalku(r, aku)).semua.length)) {
    const { semua, sisa } = await jadwalku(r, aku); if (!semua.length) return selesai(`Tidak ada jadwal praktik Anda yang terbuka ${hari(r.tgl)}.`); if (!sisa.length) return selesai(`Jadwal Anda ${hari(r.tgl)} ${semua.every((s) => s.status === 'cuti') ? 'sudah libur atau izin' : 'sudah selesai'}.`);
    const isi = daftar([...new Set(sisa.map((s) => jamUcap(s.jam)))], 8); if (!r.waktu) return tanya(r, `${hari(r.tgl)} jadwal Anda jam ${isi}. Izin seharian atau jam berapa?`);
    pilih = r.waktu === 'semua' ? sisa : sisa.filter(r.waktu); if (!pilih.length) return tanya({ ...r, waktu: null }, `Tidak ada jadwal di jam itu. ${hari(r.tgl)} jadwal Anda jam ${isi}. Izin jam berapa?`); penuh = pilih.length === semua.length;
  } else if (r.waktu && r.waktu !== 'semua') return selesai(r.akhir === r.tgl ? `Jadwal ${hari(r.tgl)} belum dibuka, jadi izinnya baru bisa seharian.` : 'Izin beberapa hari hanya bisa seharian. Untuk jam tertentu, sebut satu per satu.');
  const kena = (await booking(r.tgl, r.akhir)).filter((x) => x.therapist_id === aku.id && !['cancelled', 'completed'].includes(x.status) && (r.akhir !== r.tgl || pilih.some((s) => x.jam >= s.jam && x.jam < s.akhir)));
  const kapan = `${hari(r.tgl, r.akhir)} ${penuh ? 'seharian' : `jam ${daftar(pilih.map((s) => jamUcap(s.jam)), 8)}`}`;
  return { ucap: `Catat ${jenis} *${aku.nama}*, *${kapan}*?${cat}${kena.length ? ` Ada *${kena.length} booking* di waktu itu: ${pasien(kena, r)}. Bookingnya tidak ikut pindah.` : ''}`, rencana: { ...r, tahap: 'yakin', pilih: penuh ? null : pilih.map((s) => ({ jam: s.jam, akhir: s.akhir })), kena, kapan } };
};
const catat = async (r, aku, siapa) => {
  const dasar = { therapist_id: aku.id, start_date: r.tgl, end_date: r.akhir, reason: `${r.sakit ? 'Sakit' : 'Izin Pribadi'} - via Suara`, leave_type: r.sakit ? 'sick' : 'personal', created_by: siapa?.id || null };
  const { data, error } = await supabase.from('therapist_time_off').insert((r.pilih || [null]).map((s) => ({ ...dasar, start_time: s ? `${s.jam}:00` : null, end_time: s ? `${s.akhir}:00` : null }))).select('id');
  if (error) return selesai('Izin gagal dicatat. Coba lagi.', true); segarkan();
  const baris = (r.pilih || [null]).map((x, i) => ({ id: data?.[i]?.id, dari: r.tgl, sampai: r.akhir, jam: x?.jam || null, akhir: x?.akhir || null })); if (baris.every((x) => x.id)) catatUbah({ jenis: 'izin', balikkan: () => pilihBatal({ izin: true, aksi: 'batalIzin', baris }, aku) });
  return selesai(`Sudah. Izin ${r.kapan} dicatat.${r.kena.length ? ` Masih ada *${r.kena.length} booking* yang perlu dipindah: ${pasien(r.kena, r)}.` : ''}`);
};
export const segarkan = () => { clearSlotsByDateCache(); window.dispatchEvent(new CustomEvent('k-jadwal-berubah')); };

// Izin yang sama tanggalnya dianggap satu, kecuali jamnya disebut.
const pilihBatal = async (r, aku) => {
  let a = r.baris; if (!a) {
    a = (await izinTerapis(aku.id, hariIni())).filter((x) => ['personal', 'sick', ...(r.untuk ? ['other'] : [])].includes(x.jenis)); if (!a.length) return selesai(`Tidak ada izin${r.untuk ? ` ${r.untuk.nama}` : ''} yang bisa dibatalkan.`);
    if (r.tgl) { const b = a.filter((x) => x.dari <= r.akhir && x.sampai >= r.tgl); if (!b.length) return selesai(`Tidak ada izin ${hari(r.tgl, r.akhir)}. Yang ada: ${daftar([...new Set(a.map((x) => hari(x.dari, x.sampai)))], 3)}.`); a = b; }
    if (typeof r.waktu === 'function') { const b = a.filter((x) => x.jam && r.waktu(x)); if (!b.length) return selesai('Tidak ada izin di jam itu.'); a = b; }
    const g = {}; for (const x of a) (g[`${x.dari} ${x.sampai}`] ||= []).push(x); const k = Object.values(g); if (k.length > 6) return tanya(r, `Ada *${k.length} izin*. Sebut tanggalnya.`); if (k.length > 1) return tanya(r, `Ada *${k.length} izin*. Sebut nomornya.`, k.map((b) => ({ label: labelIzin(b), isi: { baris: b } }))); a = k[0];
  }
  return { ucap: `Batalkan izin${r.untuk ? ` ${r.untuk.nama}` : ''} *${labelIzin(a)}*? Jadwalnya akan dibuka lagi untuk booking.`, rencana: { ...r, baris: a, tahap: 'yakin' } };
};
export const labelIzin = (b) => `${hari(b[0].dari, b[0].sampai)} ${b.some((x) => !x.jam) ? 'seharian' : `jam ${daftar(b.map((x) => jamUcap(x.jam)), 6)}`}`;
const batalkan = async (r) => {
  const { data, error } = await supabase.from('therapist_time_off').delete().in('id', r.baris.map((x) => x.id)).select('id'); if (error) return selesai('Izin gagal dibatalkan. Coba lagi.', true); if (!data?.length) return selesai('Izin itu sudah tidak ada.');
  segarkan(); const b = r.baris; if (!r.untuk) catatUbah({ jenis: 'batalIzin', balikkan: () => susun({ izin: true, aksi: 'izin', tahap: 'isi', tgl: b[0].dari, akhir: b[0].sampai, sakit: b[0].jenis === 'sick', waktu: b.some((x) => !x.jam) ? 'semua' : (s) => b.some((x) => x.jam === s.jam) }, terapisPemilik()) });
  return selesai(`Sudah. Izin${r.untuk ? ` ${r.untuk.nama}` : ''} ${labelIzin(b)} dibatalkan.`);
};

export const lanjutIzin = (r) => (r.aksi === 'izin' ? susun : pilihBatal)(r, r.untuk || terapisPemilik());
const isiDari = (q, r) => {
  const n = { ...r }; const d = bacaTgl(q); if (d?.salah) n.salah = true; else if (d) { n.tgl = d.tgl; n.akhir = d.akhir; n.salah = false; } const w = bacaWaktu(q); if (w) n.waktu = w;
  if (/\b(sakit|berobat)\b/.test(q)) n.sakit = true; if (/\bcuti\b/.test(q)) n.cuti = true; return n;
};
// Dipanggil dari perintah(). null = bukan urusan izin.
export const izin = async (teks, r, siapa) => {
  const q = ` ${diri(teks).trim()} `; const aku = terapisPemilik(); const lama = r?.izin ? r : null; const baru = kenali(q, aku); if (!baru && !lama) return null; const lanjut = lanjutIzin;
  if (lama && (!baru || baru === lama.aksi || jawabYa(q) !== null || lama.aksi === 'izin' && /^ (tidak jadi|batal|batalkan)( izin)?( saja)? $/.test(q))) {
    if (jawabYa(q) === false || lama.aksi === 'izin' && /^ (ya |oke )?(batal|batalkan|cancel|tidak jadi)( izin(nya)?)?( saja)? $/.test(q)) return selesai('Baik, tidak jadi.');
    if (lama.tahap === 'yakin' && (jawabYa(q) || (lama.aksi === 'izin' ? /^ (ya |oke )*(catat|simpan)( saja)? $/ : /^ (ya |oke )*(batal|batalkan)( saja)? $/).test(q))) return lama.aksi === 'izin' ? catat(lama, aku, siapa) : batalkan(lama);
    const no = lama.nomor && q.replace(/\b(pertama|kedua|ketiga|keempat)\b/, (x) => ({ pertama: 1, kedua: 2, ketiga: 3, keempat: 4 })[x]).match(/^ (?:yang |yang nomor |nomor |pilih |pilih nomor |pilihan )?(\d) $/); if (no && lama.pilihan?.[no[1] - 1]) return lanjut({ ...lama, ...lama.pilihan[no[1] - 1].isi, pilihan: null, nomor: false });
    // pertanyaan lain atau perintah booking di tengah jalan bukan jawaban untuk izin
    if (!baru && (/\b(berapa|siapa|kapan|apa|bagaimana|kenapa|pendapatan|pasien|booking)\b/.test(q) || kenaliBooking(q) === 'buat')) return null;
    const n = isiDari(/^ \d{1,2} $/.test(q) && lama.tgl ? ` jam${q}` : q, lama); if (n.tgl !== lama.tgl || n.akhir !== lama.akhir || n.waktu !== lama.waktu || n.sakit !== lama.sakit) return lanjut({ ...n, baris: null, pilihan: null });
    const h = await lanjut({ ...lama }); return { ...h, ucap: lama.tahap === 'yakin' ? PILIH(lama) : `Belum jelas. ${intiTanya(h.ucap)}` };
  }
  if (!baru) return null; const untuk = orangLain(q, aku); if (untuk && baru !== 'batalIzin') return null; if (!aku && !untuk) return selesai('Profil terapis Anda tidak ditemukan.');
  return lanjut(isiDari(q, { izin: true, aksi: baru, tahap: 'isi', untuk }));
};
