// Perintah yang mengubah data selain booking dan izin pemilik: jam kerja terapis, libur terapis lain, hentikan follow-up,
// panggilan pasien, dan membatalkan perubahan yang barusan. Tanpa AI. Semua memakai fungsi atau aturan yang sama dengan menunya,
// dan semuanya ditanya dulu: setuju, ubah, atau batal.
import { supabase } from '@/lib/customSupabaseClient';
import { upsertTherapistScheduleOverride, deleteTherapistScheduleOverride, updatePatient } from '@/lib/api';
import { hariIni, jamKini, geser, daftarTerapis, daftarPasien, slots, booking, liburPenuh, jamGanti, followMenunggu, lupakan } from './data';
import { ada, daftar, tglUcap, jamUcap, terapisPemilik, diri, kapanTanya } from './lokal';
import { jawabYa, bacaJam, saringNama, PILIH, intiTanya, siapkan } from './aksi';
import { bacaTgl, bacaWaktu, hari, tanya, selesai, segarkan } from './izin';
import { catatUbah, ubahAkhir } from './terakhir';

const pecah = (n) => n.toLowerCase().split(/[^a-z]+/).filter((x) => x.length > 2);
const SEMUA_T = /\b((semua|seluruh) (terapis|fisio|orang|tim)|klinik|semuanya libur)\b/;
// Semua terapis yang disebut. "Saya" = pemilik.
const terapisDi = (q, akuJuga = true) => {
  if (SEMUA_T.test(q)) return daftarTerapis(); const aku = terapisPemilik(); const w = q.trim().split(/\s+/);
  return daftarTerapis().filter((t) => pecah(t.nama).some((x) => w.some((y) => y === x || (y.length > 3 && x.length > 5 && (x.startsWith(y) || x.endsWith(y))))) || (akuJuga && t.id === aku?.id && /\b(saya|aku)\b/.test(q)));
};
const nama = (a) => (a.length > 3 && a.length === daftarTerapis().length ? 'semua terapis' : daftar(a.map((t) => t.nama), 6));
const Awal = (t) => t[0].toUpperCase() + t.slice(1);
const TANYA_SAJA = /\b(berapa|siapa|kapan|apakah|apa|bagaimana|kenapa|kalau|kalo|jika|misal|misalnya|kena|lihat|cek|sebutkan|bacakan|daftar)\b/;
const LIBUR = /\b(libur|cuti|izin|off|sakit|tidak (masuk|praktek|praktik))\b/; const JAM_KERJA = /\b(masuk|jam kerja|jadwal kerja|kerja|praktek|praktik|mulai|pulang|shift|dimajukan|pasien terakhir|pasiennya terakhir)\b/;
const angkaJam = (q) => /\b(jam|pukul)\b|\d:\d|\d (pagi|siang|sore|malam)\b/.test(q);

const kenali = (q) => {
  if (/\b(hentikan|stop|setop|matikan|batalkan|hapus|jangan)\b.*\bfollow up\b/.test(q) || /\bjangan (di ?)?follow up\b/.test(q)) return 'follow';
  if (/\b(ganti|ubah|gantikan|perbaiki|betulkan|koreksi)\b.*\b(panggilan|sapaan)(nya)?\b/.test(q) || /\bpanggil(an|lah)? .+ (jadi|menjadi|dengan sebutan|dengan) /.test(q)) return 'panggilan';
  if (/^ *(tolong |coba )?(ubah|ganti|atur) (jam|jadwal) kerja\b/.test(q)) return 'jam';
  if (/^ *(tolong |coba )?(catat|tambah|buat|buatkan)(kan)? (libur|izin|cuti)(nya)? terapis *$/.test(q)) return 'libur';
  if (TANYA_SAJA.test(q) || /\b(booking|jadwalkan|bookingkan)\b/.test(q)) return null; const t = terapisDi(q); if (!t.length) return null;
  if (/\b(kembalikan|normalkan|batalkan|hapus)\b.*\b(jam kerja|jadwal kerja|jam masuk|jadwal pengganti)\b/.test(q) || /\bkembalikan\b.*\b(jam|jadwal)\b.*\b(biasa|semula|normal)\b/.test(q)) return 'pulih';
  const lain = SEMUA_T.test(q) || t.some((x) => x.id !== terapisPemilik()?.id);
  if (LIBUR.test(q)) return lain && !/\b(batal|batalkan|cancel|hapus|hapuskan|tidak jadi|urungkan|yang (izin|cuti|libur|off))\b/.test(q) ? 'libur' : null;
  return JAM_KERJA.test(q) && (angkaJam(q) || /\b(ubah|ganti|atur|dimajukan|jam kerja|jadwal kerja)\b/.test(q)) ? 'jam' : null;
};

// ---- Jam kerja satu hari (sama dengan Tambah Jadwal Pengganti) ----
const menit = (j) => +j.slice(0, 2) * 60 + +j.slice(3, 5); const jamDari = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const bacaRentang = (q) => {
  const JJ = '((?:jam |pukul )?(?:setengah )?\\d{1,2}(?::\\d\\d)?(?: (?:pagi|siang|sore|malam))?)'; const jam = (t) => t && (bacaJam(t) || bacaJam(`jam ${t.trim()}`)); if (!angkaJam(q)) return null;
  const terakhir = jam(q.match(new RegExp(`\\bpasien(?:nya)? terakhir(?: di| masuk)? ${JJ}`))?.[1]) || jam(q.match(new RegExp(`\\bterakhir(?: pasien)? ${JJ}`))?.[1]);
  const s = q.replace(new RegExp(`\\b(pasien(nya)? )?terakhir( pasien| di| masuk)? ${JJ}`), ' '); const r = s.match(new RegExp(`${JJ} (?:sampai|hingga|sampe|-)(?: dengan)? ${JJ}`)); const o = { terakhir };
  if (r) return { ...o, mulai: jam(r[1]), akhir: jam(r[2]) }; const satu = s.match(new RegExp(`\\b(?:hanya|cuma|cukup)(?: ada| masuk| slot| di)* ${JJ}`)) || s.match(new RegExp(`${JJ} saja\\b`)); if (satu) return { mulai: jam(satu[1]), terakhir: jam(satu[1]) };
  const p = s.match(new RegExp(`\\b(?:pulang|selesai|sampai|hingga)(?: di)? ${JJ}`)); const a = s.replace(p?.[0] || '~', ' ').match(new RegExp(`${JJ.replace('(?:jam |pukul )?', '(?:jam |pukul )')}|(\\d{1,2}:\\d\\d)`)); return { ...o, mulai: a ? jam(a[1] || a[2]) : null, akhir: p ? jam(p[1]) : null };
};
const susunJam = async (r) => {
  if (!r.t?.length) return tanya(r, 'Terapis siapa?', daftarTerapis().map((t) => ({ label: t.nama, isi: { t: [t] } }))); if (r.salah) return tanya({ ...r, salah: false }, 'Jam kerja diubah untuk satu hari. Tanggal berapa?'); if (!r.tgl) return tanya(r, 'Untuk hari apa?');
  if (r.tgl < hariIni()) return tanya({ ...r, tgl: null }, 'Tanggal itu sudah lewat. Hari apa?'); if (r.tgl > geser(hariIni(), 120)) return tanya({ ...r, tgl: null }, 'Paling jauh 4 bulan ke depan. Hari apa?');
  const S = await slots(r.tgl); for (const t of r.t) if (await liburPenuh(t.id, r.tgl)) return selesai(`${t.nama} tercatat libur ${hari(r.tgl)}. Batalkan dulu liburnya.`);
  if (!r.mulai && !r.akhir && !r.terakhir) return tanya(r, `Jam kerja ${nama(r.t)} ${hari(r.tgl)}, dari jam berapa sampai jam berapa?`); if (!r.mulai) return tanya(r, 'Mulai jam berapa?'); if (!r.akhir && !r.terakhir) return tanya({ ...r, mintaAkhir: true }, `Mulai jam ${jamUcap(r.mulai)}. Pasien terakhir jam berapa?`);
  const isi = r.t.map((t) => { const m = S.filter((s) => s.id === t.id && s.menit).map((s) => s.menit); const lama = m.length ? m.sort((a, b) => m.filter((x) => x === b).length - m.filter((x) => x === a).length)[0] : 90; const akhir = r.terakhir ? jamDari(Math.min(menit(r.terakhir) + lama, 1439)) : r.akhir; const jam = []; for (let x = menit(r.mulai); x + lama <= menit(akhir); x += lama) jam.push(jamDari(x)); return { id: t.id, nama: t.nama, lama, akhir, jam }; });
  if (isi.some((x) => !x.jam.length)) return tanya({ ...r, akhir: null, terakhir: null, mintaAkhir: true }, `Dari jam ${jamUcap(r.mulai)} tidak cukup untuk satu sesi. Pasien terakhir jam berapa?`);
  const geserAkhir = r.terakhir && isi.some((x) => x.jam.at(-1) !== r.terakhir); // jam terakhir tidak pas dengan panjang sesi
  const kena = (await booking(r.tgl, r.tgl)).filter((b) => !['cancelled', 'completed'].includes(b.status) && isi.some((x) => x.id === b.therapist_id && !x.jam.includes(b.jam))); const sama = new Set(isi.map((x) => x.jam.join())).size === 1;
  const jamnya = sama ? `pasien jam ${daftar(isi[0].jam.map(jamUcap), 10)}` : isi.map((x) => `${x.nama} jam ${daftar(x.jam.map(jamUcap), 10)}`).join('; ');
  return { ucap: `Ubah jam kerja *${nama(r.t)}*, *${hari(r.tgl)}*: ${jamnya}?${geserAkhir ? ` Jam ${jamUcap(r.terakhir)} tidak pas dengan sesi ${isi[0].lama} menit, jadi yang terakhir jam ${jamUcap(isi[0].jam.at(-1))}.` : ''}${kena.length ? ` Ada *${kena.length} booking* yang jamnya tidak pas lagi: ${daftar(kena.map((b) => `${b.nama} jam ${jamUcap(b.jam)}`), 4)}. Bookingnya tidak ikut pindah.` : ''}`, rencana: { ...r, tahap: 'yakin', isi, kena } };
};
const barisJam = (o) => ({ therapist_id: o.therapist_id, override_date: o.override_date, start_time: o.start_time, end_time: o.end_time, capacity: o.capacity, slot_duration_minutes: o.slot_duration_minutes, gap_minutes: o.gap_minutes, note: o.note });
const simpanJam = async (r) => {
  const ok = []; const balik = []; for (const x of r.isi) { const lama = await jamGanti(x.id, r.tgl); const { error } = await upsertTherapistScheduleOverride({ therapist_id: x.id, override_date: r.tgl, start_time: `${r.mulai}:00`, end_time: `${x.akhir}:00`, capacity: lama?.capacity || 1, slot_duration_minutes: x.lama, gap_minutes: 0, note: 'Diubah lewat suara' }); if (error) break; ok.push(x); balik.push({ id: x.id, lama }); }
  if (!ok.length) return selesai('Jam kerja gagal disimpan. Coba lagi.', true); segarkan(); catatUbah({ jenis: 'jam', r: { ...r, isi: null }, tgl: r.tgl, balik, label: `jam kerja ${nama(ok)} ${hari(r.tgl)}` });
  if (ok.length < r.isi.length) return selesai(`Baru ${nama(ok)} yang tersimpan. ${nama(r.isi.slice(ok.length))} gagal, coba lagi.`, true);
  return selesai(`Sudah. Jam kerja ${nama(ok)} ${hari(r.tgl)} diubah.${r.kena.length ? ` Masih ada *${r.kena.length} booking* yang perlu dipindah.` : ''}`);
};
// Jam kerja kembali ke jadwal mingguan, atau ke jadwal pengganti sebelumnya bila membatalkan yang barusan.
const susunPulih = async (r) => {
  if (!r.balik) { if (!r.t?.length) return tanya(r, 'Terapis siapa?', daftarTerapis().map((t) => ({ label: t.nama, isi: { t: [t] } }))); if (!r.tgl) return tanya(r, 'Untuk hari apa?'); const a = []; for (const t of r.t) if (await jamGanti(t.id, r.tgl)) a.push({ id: t.id, lama: null }); if (!a.length) return selesai(`Jam kerja ${nama(r.t)} ${hari(r.tgl)} memang sudah jadwal biasa.`); r = { ...r, balik: a, label: `jam kerja ${nama(r.t)} ${hari(r.tgl)}` }; }
  return { ucap: `Kembalikan *${r.label}* ke jadwal ${r.balik.some((x) => x.lama) ? 'sebelumnya' : 'biasa'}?`, rencana: { ...r, tahap: 'yakin' } };
};
const simpanPulih = async (r) => {
  for (const x of r.balik) { const kini = await jamGanti(x.id, r.tgl); const { error } = x.lama ? await upsertTherapistScheduleOverride(barisJam(x.lama)) : kini ? await deleteTherapistScheduleOverride(kini.id) : {}; if (error) return selesai('Jam kerja gagal dikembalikan. Coba lagi.', true); }
  segarkan(); return selesai(`Sudah. ${Awal(r.label)} dikembalikan.`);
};

// ---- Libur terapis lain, atau semua terapis ----
const susunLibur = async (r) => {
  if (!r.t?.length) return tanya(r, 'Terapis siapa yang libur?', daftarTerapis().map((t) => ({ label: t.nama, isi: { t: [t] } })));
  if (!r.tgl) return tanya(r, r.salah ? 'Tanggalnya belum jelas. Libur hari apa?' : 'Libur hari apa?'); if (r.tgl < hariIni()) return tanya({ ...r, tgl: null }, 'Tanggal itu sudah lewat. Libur hari apa?'); if (r.akhir > geser(r.tgl, 13)) return selesai('Libur lebih dari 14 hari diisi lewat menu izin terapis.');
  if (typeof r.waktu === 'function' && r.akhir !== r.tgl) return selesai('Libur beberapa hari hanya bisa seharian. Untuk jam tertentu, sebut satu per satu.');
  const isi = []; const sudah = []; const S = r.akhir === r.tgl ? await slots(r.tgl) : [];
  for (const t of r.t) {
    if (r.akhir === r.tgl && await liburPenuh(t.id, r.tgl)) { sudah.push(t); continue; } const a = S.filter((s) => s.id === t.id && s.status !== 'cuti' && (r.tgl > hariIni() || s.akhir > jamKini())); const x = typeof r.waktu === 'function' ? a.filter(r.waktu) : null; if (x && !x.length) { sudah.push(t); continue; }
    isi.push({ id: t.id, nama: t.nama, pilih: x && x.length < S.filter((s) => s.id === t.id).length ? x.map((s) => ({ jam: s.jam, akhir: s.akhir })) : null });
  }
  if (!isi.length) return selesai(typeof r.waktu === 'function' ? `${nama(r.t)} tidak punya jadwal di jam itu.` : `${nama(r.t)} memang sudah libur ${hari(r.tgl)}.`);
  const kena = (await booking(r.tgl, r.akhir)).filter((b) => !['cancelled', 'completed'].includes(b.status) && isi.some((x) => x.id === b.therapist_id && (!x.pilih || x.pilih.some((s) => b.jam >= s.jam && b.jam < s.akhir)))); const jam = isi.find((x) => x.pilih)?.pilih;
  const kapan = `${hari(r.tgl, r.akhir)} ${jam ? `jam ${daftar(jam.map((s) => jamUcap(s.jam)), 8)}` : 'seharian'}`; const jenis = { sick: 'sakit', personal: 'izin', other: 'libur' }[r.jenis];
  return { ucap: `Catat ${jenis} *${isi.length > 3 && isi.length + sudah.length === daftarTerapis().length ? `semua terapis (${isi.length} orang)` : nama(isi)}*, *${kapan}*?${r.cuti ? ' Dicatat sebagai izin pribadi, bukan cuti tahunan.' : ''}${sudah.length ? ` ${nama(sudah)} ${typeof r.waktu === 'function' ? 'tidak punya jadwal di jam itu' : 'sudah libur'}.` : ''}${kena.length ? ` Ada *${kena.length} booking* di waktu itu: ${daftar(kena.map((b) => `${b.nama}${r.akhir === r.tgl ? '' : ` ${tglUcap(b.tgl)}`} jam ${jamUcap(b.jam)}`), 4)}. Bookingnya tidak ikut pindah.` : ''}`, rencana: { ...r, tahap: 'yakin', isi, kena, kapan } };
};
const simpanLibur = async (r, siapa) => {
  const alasan = { sick: 'Sakit', personal: 'Izin Pribadi', other: 'Libur' }[r.jenis]; const baris = r.isi.flatMap((x) => (x.pilih || [null]).map((s) => ({ therapist_id: x.id, start_date: r.tgl, end_date: r.akhir, start_time: s ? `${s.jam}:00` : null, end_time: s ? `${s.akhir}:00` : null, reason: `${alasan} - via Suara`, leave_type: r.jenis, created_by: siapa?.id || null })));
  const { data, error } = await supabase.from('therapist_time_off').insert(baris).select('id'); if (error) return selesai('Libur gagal dicatat. Coba lagi.', true); segarkan(); catatUbah({ jenis: 'libur', r: { ...r, isi: null }, ids: (data || []).map((x) => x.id), label: `libur ${nama(r.isi)} ${r.kapan}` });
  return selesai(`Sudah. ${Awal(nama(r.isi))} ${{ sick: 'sakit', personal: 'izin', other: 'libur' }[r.jenis]} ${r.kapan}.${r.kena.length ? ` Masih ada *${r.kena.length} booking* yang perlu dipindah.` : ''}`);
};
const susunHapusLibur = async (r) => ({ ucap: `Batalkan *${r.label}*? Jadwalnya akan dibuka lagi untuk booking.`, rencana: { ...r, tahap: 'yakin' } });
const simpanHapusLibur = async (r) => { const { data, error } = await supabase.from('therapist_time_off').delete().in('id', r.ids).select('id'); if (error) return selesai('Libur gagal dibatalkan. Coba lagi.', true); segarkan(); return selesai(data?.length ? `Sudah. ${Awal(r.label)} dibatalkan.` : 'Libur itu sudah tidak ada.'); };

// ---- Pasien: panggilan dan follow-up ----
const cariP = (r, tanyaan) => {
  if (r.pasien) return null; if (!r.cari?.length) return tanya(r, tanyaan); const c = saringNama(r.cari, daftarPasien(), (p) => p.full_name); if (!c.length) return tanya({ ...r, cari: null }, `Tidak ada pasien bernama ${r.cari.map(Awal).join(' ')}. Sebut namanya lagi.`);
  if (c.length > 1) return c.length > 6 ? tanya({ ...r, cari: null }, `Ada *${c.length} pasien* dengan nama itu. Sebut nama lengkapnya.`) : tanya(r, `Ada *${c.length} pasien* dengan nama itu. Sebut nomornya.`, c.map((p) => ({ label: `${p.full_name}, ${p.medical_record_number}`, isi: { pasien: p } }))); r.pasien = c[0]; return null;
};
const kataP = (t) => t.replace(/\b(pasien|bapak|ibu|pak|bu|kak|mas|mbak|mba|atas|nama|untuk|dari|si|ke|jadi|menjadi|lagi|ya|dong|yang|dengan|sebutan|panggilan|panggilannya|sapaan|tolong|coba|saya|mau)\b/g, ' ').replace(/[^a-z' ]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
const SAPA = { pak: 'Bapak', bapak: 'Bapak', bu: 'Ibu', ibu: 'Ibu', mbak: 'Mba', mba: 'Mba', mas: 'Mas', kak: 'Ka', kakak: 'Ka', ka: 'Ka', adik: 'An.', dik: 'An.', ananda: 'An.', anak: 'An.' };
const rapikan = (t) => t.trim().split(/\s+/).map((w, i, a) => (i === 0 && a.length > 1 && SAPA[w]) || Awal(w)).join(' ');
const susunPanggilan = async (r) => {
  r = { ...r }; const t = cariP(r, 'Panggilan pasien siapa?'); if (t) return t; const lama = String(r.pasien.nickname || '').trim(); if (!r.baru) return tanya(r, `Panggilan ${r.pasien.full_name} sekarang ${lama ? `*${lama}*` : 'belum ada'}. Diganti jadi apa?`);
  return r.baru === lama ? selesai(`Panggilan ${r.pasien.full_name} memang sudah ${lama}.`) : { ucap: `Ganti panggilan *${r.pasien.full_name}*${lama ? ` dari ${lama}` : ''} menjadi *${r.baru}*? Dipakai di pesan WhatsApp untuk pasien.`, rencana: { ...r, tahap: 'yakin', lama } };
};
const simpanPanggilan = async (r) => { const { error } = await updatePatient(r.pasien.id, { nickname: r.baru, nickname_custom: true }); if (error) return selesai('Panggilan gagal disimpan. Coba lagi.', true); lupakan(); catatUbah({ jenis: 'panggilan', pasien: { ...r.pasien, nickname: r.baru }, lama: r.lama }); return selesai(`Sudah. ${r.pasien.full_name} sekarang dipanggil *${r.baru}*.`); };
const JENIS_FU = { follow_up: 'follow-up setelah terapi', package_manual: 'follow-up paket', package_expiry: 'pengingat paket' };
const susunFollow = async (r) => {
  r = { ...r }; const t = cariP(r, 'Follow-up pasien siapa yang dihentikan?'); if (t) return t; const a = await followMenunggu(r.pasien.id); if (!a.length) return selesai(`Tidak ada follow-up yang menunggu untuk ${r.pasien.full_name}.`);
  return { ucap: `Hentikan *${a.length} pesan* untuk *${r.pasien.full_name}*: ${daftar(a.map((x) => `${JENIS_FU[x.follow_up_type]} ${tglUcap(x.scheduled_date)}`), 4)}? Pengingat jadwal terapi tetap dikirim.`, rencana: { ...r, tahap: 'yakin', ids: a.map((x) => x.id) } };
};
const simpanFollow = async (r) => { const { data, error } = await supabase.from('follow_up_queue').update({ status: 'cancelled', failed_reason: 'Dihentikan pemilik lewat suara' }).in('id', r.ids).eq('status', 'pending').select('id'); if (error) return selesai('Follow-up gagal dihentikan. Coba lagi.', true); catatUbah({ jenis: 'follow' }); return selesai(data?.length ? `Sudah. Follow-up *${r.pasien.full_name}* dihentikan. Setelah kunjungan berikutnya, follow-up baru bisa terkirim lagi.` : 'Pesannya sudah terkirim atau sudah dihentikan.'); };

const KERJA = { jam: [susunJam, simpanJam], pulih: [susunPulih, simpanPulih], libur: [susunLibur, simpanLibur], hapusLibur: [susunHapusLibur, simpanHapusLibur], panggilan: [susunPanggilan, simpanPanggilan], follow: [susunFollow, simpanFollow] };
export const lanjutUbah = (r) => KERJA[r.aksi][0](r);
export const PERTANYAAN_UBAH = { jam: 'terapis, hari, atau jam', libur: 'terapis, hari, atau jam', panggilan: 'nama pasien atau panggilannya', pulih: 'terapis atau hari', follow: 'nama pasien', hapusLibur: 'hari' };

const isiDari = (q, r) => {
  const n = { ...r };
  if (r.aksi === 'panggilan') { const m = q.match(/^(.*?)\b(?:jadi|menjadi|dengan sebutan|dengan)\s+(.+?)\s*$/); if (m) { n.baru = rapikan(m[2]); const k = kataP(m[1].replace(/\b(ganti|ubah|gantikan|perbaiki|betulkan|koreksi|panggil|panggilan|panggilannya|sapaan|sapaannya|panggillah)\b/g, ' ')); if (k.length && !n.pasien) n.cari = k; } else { const k = kataP(q.replace(/\b(ganti|ubah|gantikan|perbaiki|betulkan|koreksi|panggil|panggilannya|sapaannya)\b/g, ' ')); if (n.pasien) { if (q.trim()) n.baru = rapikan(q.replace(/\b(panggilan|panggilannya|ubah|ganti)\b/g, ' ')); } else if (k.length) n.cari = k; } return n; }
  if (r.aksi === 'follow') { const k = kataP(q.replace(/\b(hentikan|stop|setop|matikan|batalkan|hapus|jangan|di|follow|up|pesan|semua|kirim|ubah|ganti)\b/g, ' ')); if (k.length) { n.cari = k; n.pasien = null; } return n; }
  const t = terapisDi(q); if (t.length) n.t = r.t?.length && /\b(juga|tambah|sekalian|dan)\b/.test(q) && r.tahap !== 'baru' ? [...new Map([...r.t, ...t].map((x) => [x.id, x])).values()] : t;
  const d = bacaTgl(r.aksi === 'libur' ? q : q.replace(/\b(sampai|hingga|sampe)\b(?= *(jam|pukul|\d{1,2}(:\d\d|\s*$)))/g, ' ~ ')); if (d?.salah) n.salah = true; else if (d) { n.tgl = d.tgl; n.akhirTgl = d.akhir; n.salah = false; if (r.aksi === 'jam' && d.akhir !== d.tgl) { n.salah = true; n.tgl = null; } }
  if (r.aksi === 'libur') { if (d && !d.salah) n.akhir = d.akhir; const w = bacaWaktu(q); if (w) n.waktu = w; if (/\bsakit\b/.test(q)) n.jenis = 'sick'; else if (/\b(izin|cuti)\b/.test(q)) n.jenis = 'personal'; else if (/\b(libur|off)\b/.test(q) || !n.jenis) n.jenis = n.jenis || 'other'; if (/\bcuti\b/.test(q)) n.cuti = true; return n; }
  if (r.aksi === 'jam') {
    let s = q; if (/^ *(jam |pukul )?(setengah )?\d{1,2}( (pagi|siang|sore|malam))? *$/.test(s) && !/jam|pukul/.test(s)) s = ` jam ${s.trim()} `; const j = bacaRentang(s);
    if (j) { if (r.mintaAkhir && j.mulai && !j.akhir && !j.terakhir) { n.terakhir = j.mulai; n.akhir = null; } else { if (j.mulai) n.mulai = j.mulai; if (j.akhir) { n.akhir = j.akhir; n.terakhir = null; } if (j.terakhir) { n.terakhir = j.terakhir; n.akhir = null; } } n.mintaAkhir = false; }
  } return n;
};
const kunci = (n) => JSON.stringify([n.t?.map((x) => x.id), n.tgl, n.akhirTgl, n.mulai, n.akhir, n.terakhir, n.jenis, n.cari, n.baru, n.pasien?.id]) + String(n.waktu);

// Dipanggil dari perintah(). null = bukan urusan di sini.
export const ubah = async (teks, r, siapa) => {
  const q = ` ${diri(teks).trim()} `; const lama = r?.lain ? r : null;
  if (lama) {
    const y = jawabYa(q); if ((y === false && !/\d/.test(q)) || (/^ (ya |oke )*(batal|batalkan|cancel|tidak jadi)( saja)? $/.test(q) && !(lama.tahap === 'yakin' && lama.aksi === 'hapusLibur'))) return selesai('Baik, tidak jadi.');
    if (lama.tahap === 'yakin' && (y || /^ (ya |oke )*(simpan|catat|ubah saja|hentikan|kembalikan)( saja)? $/.test(q))) return KERJA[lama.aksi][1](lama, siapa);
    const no = lama.nomor && q.replace(/\b(pertama|kedua|ketiga|keempat)\b/, (x) => ({ pertama: 1, kedua: 2, ketiga: 3, keempat: 4 })[x]).match(/^ (?:yang |yang nomor |nomor |pilih |pilih nomor |pilihan )?(\d) $/); if (no && lama.pilihan?.[no[1] - 1]) return lanjutUbah({ ...lama, ...lama.pilihan[no[1] - 1].isi, pilihan: null, nomor: false });
    const baru = kenali(q); if (!baru || baru === lama.aksi) {
      if (!baru && !['panggilan'].includes(lama.aksi) && /\b(berapa|siapa|kapan|apa|bagaimana|kenapa|pendapatan|booking|jadwalkan)\b/.test(q)) return null;
      const n = isiDari(q, lama); if (kunci(n) !== kunci(lama)) return lanjutUbah({ ...n, tahap: 'isi', pilihan: null, nomor: false }); const h = await lanjutUbah({ ...lama }); return { ...h, ucap: lama.tahap === 'yakin' ? PILIH(lama) : `Belum jelas. ${intiTanya(h.ucap)}` };
    }
  } else { const s = susulan(q); if (s) return lanjutUbah(s); }
  const aksi = kenali(q); if (!aksi) return null; const d = isiDari(q, { lain: true, aksi, tahap: 'baru', t: [] }); return lanjutUbah({ ...d, waktu: aksi === 'libur' ? d.waktu || 'semua' : undefined, tahap: 'isi' });
};
// "Adi juga, hanya jam 17.00" sesudah mengubah jam kerja atau libur: hari dan jamnya sama kecuali disebut lagi.
const susulan = (q) => { const u = ubahAkhir(); if (!u || !['jam', 'libur'].includes(u.jenis) || !/\bjuga\b/.test(q) || kapanTanya() > u.pada || ada(q, 'siapa', 'berapa', 'apa')) return null; const t = terapisDi(q); return t.length ? { ...isiDari(q.replace(/\bjuga\b/, ' '), { ...u.r, tahap: 'baru', t: [] }), t, tahap: 'isi', pilihan: null } : null; };

export const BARUSAN = /^(?:tolong |coba |eh |salah |maaf )*(?:(?:batalkan|batal|urungkan|kembalikan|hapus|undo)(?: lagi)? (?:perubahan |perintah |booking |izin |libur |jam kerja |panggilan )?(?:yang )?(?:barusan|tadi|terakhir|baru saja)(?: itu| tadi)?|(?:yang )?(?:barusan|tadi)(?: itu)? (?:batalkan|dibatalkan|batal|tidak jadi|salah)|undo|kembalikan seperti (?:semula|tadi|sebelumnya))$/;
// "Batalkan yang barusan": kebalikan dari perubahan terakhir lewat suara. Tetap ditanya dulu.
export const batalkanTerakhir = async (q) => {
  if (!BARUSAN.test(q)) return null; const u = ubahAkhir(); if (!u) return { ucap: 'Belum ada perubahan lewat suara dalam 15 menit terakhir.' }; const D = { lain: true, tahap: 'isi' };
  if (u.jenis === 'jam') return siapkan(await susunPulih({ ...D, aksi: 'pulih', balik: u.balik, tgl: u.tgl, label: u.label })); if (u.jenis === 'libur') return siapkan(await susunHapusLibur({ ...D, aksi: 'hapusLibur', ids: u.ids, label: u.label }));
  if (u.jenis === 'panggilan') return u.lama ? siapkan(await susunPanggilan({ ...D, aksi: 'panggilan', pasien: u.pasien, baru: u.lama })) : { ucap: `Panggilan ${u.pasien.full_name} sebelumnya kosong. Sebut panggilan yang benar.`, rencana: { ...D, aksi: 'panggilan', pasien: u.pasien } };
  return u.balikkan ? siapkan(await u.balikkan()) : { ucap: 'Perubahan itu tidak bisa dibatalkan lewat suara.' };
};
