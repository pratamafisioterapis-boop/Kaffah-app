// Perintah booking lewat suara: buat, batalkan, pindahkan, hapus. Tanpa AI.
// Semuanya lewat suara, termasuk setuju atau tidak. Hapus perlu ucapan lengkap "ya, hapus". Memakai fungsi yang sama dengan kalender.
// Pesan WhatsApp, rekap, dan kalender Google dijalankan trigger database, jadi sama persis dengan booking dari kalender.
import { supabase } from '@/lib/customSupabaseClient';
import { createAppointment, updateAppointment, deleteAppointment, checkFollowUpQueueExists, deleteFollowUpQueueEntry } from '@/lib/api';
import { clearSlotsByDateCache } from '@/lib/slotsByDate';
import { clinicWallToDate } from '@/lib/clinicTime';
import { hariIni, muatDasar, daftarTerapis, daftarPasien, namaTerapis as namaT, booking, slotKosong, sudahJalan, satuBooking } from './data';
import { periode, tglUcap, hariUcap, daftar, jamUcap } from './lokal';
import { bakukan, jarak } from './bahasa';
import { izin, lanjutIzin } from './izin';
import { ubah, lanjutUbah, PERTANYAAN_UBAH } from './ubah';
import { catatUbah } from './terakhir';

const rapi = (t) => ` ${bakukan(t)} `;
export const bacaJam = (t) => {
  const q = rapi(t); let h, m = 0, w; let x = q.match(/setengah (\d{1,2})( (pagi|siang|sore|malam))?/);
  if (x) { h = +x[1] - 1; m = 30; w = x[3]; } else { x = q.match(/(\d{1,2}):(\d\d)( (pagi|siang|sore|malam))?/) || q.match(/(?:jam|pukul) (\d{1,2}) (00|15|30|45)( (pagi|siang|sore|malam))?/); if (x) { h = +x[1]; m = +x[2]; w = x[4]; } else { x = q.match(/(?:jam|pukul) (\d{1,2})( (pagi|siang|sore|malam))?/) || q.match(/ (\d{1,2}) (pagi|siang|sore|malam)/); if (!x) return null; h = +x[1]; w = x[3] || (/pagi|siang|sore|malam/.test(x[2] || '') ? x[2].trim() : ''); } }
  if (h < 12 && (/sore|malam/.test(w || '') || (w === 'siang' && h < 6) || (!w && h < 8))) h += 12; if (h > 23 || m > 59) return null; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};
const POLA_TGL = /\b(hari ini|\d{1,2} (hari|minggu) lagi|besok|lusa|nanti|(minggu|pekan|bulan) (ini|depan)|(hari )?(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)( depan| ini)?|tanggal \d{1,2}( (januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember))?|\d{1,2} (januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember))\b/g;
const POLA_JAM = /\b((jam|pukul) )?(setengah \d{1,2}|\d{1,2}:\d\d|(jam|pukul) \d{1,2}( (00|15|30|45))?|\d{1,2}(?= (pagi|siang|sore|malam)))( (pagi|siang|sore|malam))?\b/g;
const ISI = /\b(tolong|coba|mohon|minta|saya|aku|mau|ingin|buat|buatkan|bikin|bikinkan|tambah|tambahkan|masukkan|jadwalkan|daftarkan|bookingkan|booking|book|bookingan|jadwal|jadwalnya|janji|appointment|terapi|sesi|pasien|atas|nama|untuk|buat|bapak|ibu|pak|bu|kak|mbak|mas|dengan|sama|oleh|terapis|fisio|di|ke|pada|dari|jadi|menjadi|yang|itu|ini|nya|batalkan|dibatalkan|batal|cancel|canceled|cancelled|cancelkan|hapus|hapuskan|delete|reschedule|rescheduled|pindah|pindahkan|dipindahkan|ganti|gantikan|ubah|geser|undur|undurkan|majukan|ulang|hari|jam|pukul|dong|ya|saja|aja|dan|lalu|kan|deh|nih|oke|halo|hai|bisa|minta|kita|kami|klinik|nanti|langsung|sekalian)\b/g;
const kataNama = (n) => String(n || '').toLowerCase().split(/[^a-z']+/).filter(Boolean);
const cocok = (kata, nama, longgar) => { const n = kataNama(nama); return kata.every((k) => n.some((x) => x === k || (k.length > 3 && x.startsWith(k)) || (longgar && k.length > 3 && x.length > 3 && jarak(k, x) <= (k.length > 6 ? 2 : 1)))); };
export const saringNama = (kata, a, f) => { if (!kata.length) return []; const p = a.filter((x) => cocok(kata, f(x), false)); return p.length ? p : a.filter((x) => cocok(kata, f(x), true)); };
const terapisDari = (q, wajibPenanda) => { const T = daftarTerapis(); const cari = (w) => T.find((t) => kataNama(t.nama).some((x) => x.length > 2 && (x === w || (w.length > 3 && x.length > 3 && jarak(w, x) <= 1)))); const m = q.match(/\b(?:dengan|sama|oleh|terapis)\s+(?:terapis |kak |mbak |mas |pak |bu )?([a-z]{3,})/); const a = m && cari(m[1]); if (a) return { id: a.id, kata: m[1] }; if (wajibPenanda) return null; for (const w of q.replace(ISI, ' ').split(' ')) if (w.length > 2) { // "jadi" bukan terapis Adi
    const t = cari(w); if (t) return { id: t.id, kata: w }; } return null; };
const janjiAktif = async () => (await booking(hariIni())).filter((a) => a.status !== 'cancelled');
const waktu = (t, j) => `${hariUcap(t)} ${tglUcap(t)} jam ${jamUcap(j)}`;
export const tanggal = (q) => { POLA_TGL.lastIndex = 0; if (!q.match(POLA_TGL)) return null; const p = periode(q.replace(/(\d{1,2}):(\d\d)/g, ' ').replace(/jum'at/g, 'jumat'), 1, 'hari'); if (p.salah) return { salah: true }; return p.dari === p.sampai ? { tgl: p.dari } : { rentang: true }; };
const kataSisa = (q, buang) => q.replace(POLA_TGL, ' ').replace(POLA_JAM, ' ').replace(ISI, ' ').replace(/[^a-z' ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && w !== buang);

const SETUJU = 'ya|iya|yoi|oke|ok|okay|betul|benar|setuju|lanjut|lanjutkan|yakin|silakan|boleh|sip'; const KERJA = { buat: 'jadwalkan|buat|booking', batal: 'batalkan|batal', pindah: 'pindahkan|pindah', hapus: 'hapus|hapuskan' };
// Setuju hanya bila seluruh ucapannya memang persetujuan; "ya tapi jam 4" adalah koreksi.
const ya = (q, aksi) => new RegExp(`^( (${SETUJU}${aksi ? `|${KERJA[aksi]}` : ''}|saja|aja|dong|deh|saya|sebagai tamu|sudah))+ $`).test(q) && new RegExp(` (${SETUJU}${aksi ? `|${KERJA[aksi]}` : ''}) `).test(q);
export const jawabYa = (t) => { const q = rapi(t); return ya(q) ? true : TIDAK.test(q) ? false : null; };
export const mauSelesai = (t) => /^ (sudah |oke |ya )?(selesai|cukup|tutup|makasih|terima kasih|itu saja|sudah|(tidak|nggak|enggak|gak|ga)( ada)?( lagi)?)( ya| dulu| kaffah| sudah)? $/.test(rapi(t));
const TIDAK = /^ (tidak|nggak|enggak|ngga|gak|ga|engga|jangan|stop|tidak jadi|urung)\b/;
const KE = { pertama: 0, 1: 0, kedua: 1, 2: 1, ketiga: 2, 3: 2, keempat: 3, 4: 3 };

const kenali = (q) => {
  if (/\b(halaman|menu)\b/.test(q) || /\b(tahu|lihat|cek|tanya|bacakan|sebutkan|tampilkan|kasih)\b/.test(q)) return null;
  if (/\b(berapa|siapa|kapan|apakah|apa saja|persen|persentase|tingkat|booking (masuk|baru)|dibanding|naik|turun|whatsapp|wa|ai)\b/.test(q)) return null;
  // "Booking yang dibatalkan bulan ini" adalah pertanyaan, bukan perintah.
  if (/\b(dibatalkan|dipindahkan|batal|canceled|cancelled|rescheduled)\b/.test(q) && /\b(ini|lalu|kemarin)\b/.test(q) && !kataSisa(q).length) return null;
  if (/\b(hapus|hapuskan|delete)\b/.test(q)) return 'hapus';
  if (/\b(reschedule|rescheduled|pindah|pindahkan|dipindahkan|undur|undurkan|majukan|geser|jadwal ulang)\b/.test(q) || /\b(ganti|ubah)\b.*\b(jadwal|jam|hari|booking)/.test(q)) return 'pindah';
  if (/\b(batalkan|dibatalkan|batal|cancel|canceled|cancelled|cancelkan)\b/.test(q)) return 'batal';
  if (/\b(jadwalkan|daftarkan|bookingkan)\b/.test(q) || /\b(buat|buatkan|bikin|bikinkan|tambah|tambahkan|book)\b.*\b(booking|jadwal|janji|appointment)\b/.test(q) || /\bmau (booking|janji)\b/.test(q)) return 'buat';
  if (/^ (tolong )?(booking|book|masukkan)\b/.test(q)) { const t = terapisDari(q, true); if (saringNama(kataSisa(q, t?.kata), daftarPasien(), (p) => p.full_name).length || (kataSisa(q, t?.kata).length && bacaJam(q) && tanggal(q)?.tgl)) return 'buat'; }
  // "Budi besok jam 10": nama yang terdaftar, tanggal, dan jam lengkap. Tetap ditanya setuju atau tidak.
  if (!/\bjadwal\b/.test(q) && bacaJam(q) && tanggal(q)?.tgl >= hariIni()) { const t = terapisDari(q, true); const w = kataSisa(q, t?.kata); if (w.length && daftarPasien().some((p) => cocok(w, p.full_name, false))) return 'buat'; }
  return null;
};
export { kenali as kenaliBooking };
// Kalimat terakhir saja, yaitu pertanyaannya.
export const intiTanya = (t) => t.split(/(?<=[.?]) (?=[A-Z])/).at(-1);
const NAMA = { buat: 'Booking', batal: 'Pembatalan', pindah: 'Pindah jadwal', hapus: 'Hapus booking' };
const tanyaLagi = (r, ucap, pilihan = [], nomor = false) => ({ ucap, rencana: { ...r, tahap: 'isi', nomor: nomor && pilihan.length > 0 }, pilihan: pilihan.slice(0, 6), nomor: nomor && pilihan.length > 0 });

// Melengkapi rencana; berhenti di hal pertama yang belum jelas.
const lengkapi = async (r) => {
  if (r.aksi === 'buat') {
    if (!r.pasien) { if (!r.cari?.length) return tanyaLagi(r, 'Untuk pasien siapa?'); const c = saringNama(r.cari, daftarPasien().filter((p) => p.status !== 'nonaktif'), (p) => p.full_name); if (!c.length) { const n = r.cari.map((w) => w[0].toUpperCase() + w.slice(1)).join(' '); return { ucap: `Pasien ${n} belum terdaftar. Jadwalkan sebagai tamu?`, rencana: { ...r, tahap: 'tamu', tamu: n } }; } if (c.length > 1) return { ...tanyaLagi(r, c.length > 6 ? `Ada *${c.length} pasien* dengan nama itu. Sebut nama lengkapnya.` : `Ada *${c.length} pasien* dengan nama itu. Sebut nomornya.`, c.length > 6 ? [] : c.map((p) => ({ label: `${p.full_name}, ${p.medical_record_number}`, isi: { pasien: { id: p.id, nama: p.full_name, rm: p.medical_record_number } } })), true) }; r.pasien = { id: c[0].id, nama: c[0].full_name, rm: c[0].medical_record_number }; }
  } else if (!r.janji) {
    let c = await janjiAktif(); if (r.cari?.length) c = saringNama(r.cari, c, (x) => x.nama); else if (!r.tglAsal) return tanyaLagi(r, r.aksi === 'pindah' ? 'Booking siapa yang dipindah?' : r.aksi === 'hapus' ? 'Booking siapa yang dihapus?' : 'Booking siapa yang dibatalkan?');
    if (!c.length) return { ucap: `Tidak ada booking aktif atas nama ${r.cari.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')}.`, rencana: null };
    if (r.tglAsal) { const d = c.filter((x) => x.tgl === r.tglAsal); if (!d.length) return { ...tanyaLagi({ ...r, tglAsal: null }, `Tidak ada di ${tglUcap(r.tglAsal)}. Yang ada: ${daftar(c.map((x) => `${tglUcap(x.tgl)} jam ${jamUcap(x.jam)}`), 3)}. Yang mana?`, c.map((x) => ({ label: `${x.nama}, ${waktu(x.tgl, x.jam)}`, isi: { janji: x } })), true) }; c = d; }
    if (c.length > 1 && r.jamAsal) c = c.filter((x) => x.jam === r.jamAsal).concat(c).filter((x, i, a) => i === 0 || a[0].jam !== r.jamAsal || x.jam === r.jamAsal).filter((x, i, a) => a.indexOf(x) === i);
    if (c.length > 1) return tanyaLagi(r, c.length > 6 ? `Ada *${c.length} booking*. Sebut nama pasiennya.` : `Ada *${c.length} booking*. Sebut nomornya.`, c.length > 6 ? [] : c.map((x) => ({ label: `${x.nama}, ${waktu(x.tgl, x.jam)}`, isi: { janji: x } })), true); r.janji = c[0];
  }
  if (r.janji && await sudahJalan(r.janji.id)) return { ucap: `Sesi *${r.janji.nama}* sudah berjalan atau sudah dibayar. Ubah lewat kalender booking.`, rencana: null };
  if (r.aksi === 'batal' || r.aksi === 'hapus') { const j = r.janji; const h = r.aksi === 'hapus'; return { ucap: `${h ? 'Hapus' : 'Batalkan'} booking *${j.nama}*, ${waktu(j.tgl, j.jam)} dengan ${j.terapis}?${h ? ' Rekap hariannya ikut terhapus dan tidak bisa dikembalikan.' : ''}`, rencana: { ...r, tahap: 'yakin' } }; }
  if (r.salahTgl) return tanyaLagi({ ...r, salahTgl: false }, 'Tanggalnya belum jelas. Hari apa?');
  if (!r.tgl) { if (r.aksi === 'pindah' && r.jam) r.tgl = r.janji.tgl; else return tanyaLagi(r, r.aksi === 'pindah' ? `${r.janji.nama} sekarang ${waktu(r.janji.tgl, r.janji.jam)}. Pindah ke hari apa?` : 'Untuk hari apa?'); }
  if (r.tgl < hariIni()) return tanyaLagi({ ...r, tgl: null }, 'Tanggal itu sudah lewat. Hari apa?');
  const S = await slotKosong(r.tgl); const hr = `${hariUcap(r.tgl)} ${tglUcap(r.tgl)}`; if (!S.length) return tanyaLagi({ ...r, tgl: null, jam: null }, `${hr} tidak ada slot kosong. Hari lain?`);
  const punya = r.terapis ? S.filter((s) => s.id === r.terapis) : S; const unik = [...new Set((punya.length ? punya : S).map((s) => s.jam))].sort();
  if (r.terapis && !punya.length) return tanyaLagi({ ...r, terapis: null }, `${namaT(r.terapis)} penuh ${hr}. Yang kosong: ${daftar([...new Set(S.map((s) => s.terapis))], 4)}. Dengan siapa?`, [...new Map(S.map((s) => [s.id, s.terapis]))].map(([id, n]) => ({ label: n, isi: { terapis: id } })));
  if (!r.jam) return tanyaLagi(r, `${hr} kosong jam ${daftar(unik.map(jamUcap), 5)}. Jam berapa?`, unik.map((j) => ({ label: jamUcap(j), isi: { jam: j } })));
  let di = punya.filter((s) => s.jam === r.jam); if (!di.length && r.terapis) { const lain = S.filter((s) => s.jam === r.jam); if (lain.length && !r.pilihT) return tanyaLagi({ ...r, terapis: null }, `${namaT(r.terapis)} tidak kosong jam ${jamUcap(r.jam)}. Yang kosong: ${daftar(lain.map((s) => s.terapis), 4)}. Dengan siapa?`, lain.map((s) => ({ label: s.terapis, isi: { terapis: s.id } }))); }
  if (!di.length) return tanyaLagi({ ...r, jam: null }, `Jam ${jamUcap(r.jam)} tidak kosong. ${hr} yang kosong jam ${daftar(unik.map(jamUcap), 5)}. Jam berapa?`, unik.map((j) => ({ label: jamUcap(j), isi: { jam: j } })));
  if (di.length > 1 && r.aksi === 'pindah') di = di.filter((s) => s.id === r.janji.therapist_id).concat(di).slice(0, di.some((s) => s.id === r.janji.therapist_id) ? 1 : di.length);
  if (di.length > 1) return tanyaLagi(r, `Jam ${jamUcap(r.jam)} yang kosong: ${daftar(di.map((s) => s.terapis), 5)}. Dengan siapa?`, di.map((s) => ({ label: s.terapis, isi: { terapis: s.id } })));
  const s = di[0]; const n = { ...r, tahap: 'yakin', terapis: s.id, menit: s.menit }; const pendek = s.jam === '14:30' && s.menit === 60 ? ' Jam ini hanya untuk satu keluhan.' : '';
  if (r.aksi === 'buat') return { ucap: `Jadwalkan *${r.pasien.nama}*, ${waktu(r.tgl, r.jam)} dengan ${s.terapis}?${pendek}`, rencana: n };
  return { ucap: `Pindahkan *${r.janji.nama}* dari ${tglUcap(r.janji.tgl)} jam ${jamUcap(r.janji.jam)} ke ${waktu(r.tgl, r.jam)}${s.id === r.janji.therapist_id ? `, tetap dengan ${s.terapis}` : `, terapisnya berganti ke ${s.terapis}`}?${pendek}`, rencana: n };
};

export const jalankan = async (r, siapa) => {
  const oleh = { action_by: siapa?.id, action_by_name: siapa?.nama, action_by_role: siapa?.peran }; let e; const iso = r.tgl && clinicWallToDate(r.tgl, r.jam).toISOString();
  if (r.janji) { const a = await satuBooking(r.janji.id); if (!a || a.status === 'cancelled' || Date.parse(a.appointment_date) !== Date.parse(r.janji.appointment_date) || a.therapist_id !== r.janji.therapist_id || await sudahJalan(a.id)) return { ucap: 'Booking itu sudah berubah. Coba ulangi.', rencana: null }; }
  if (r.tgl && !(await slotKosong(r.tgl)).some((s) => s.id === r.terapis && s.jam === r.jam)) return lengkapi({ ...r, jam: null, tahap: 'isi' });
  if (r.aksi === 'buat') {
    if (r.pasien.id) { const { data: lama } = await checkFollowUpQueueExists(r.pasien.id, r.tgl); if (lama?.id) await deleteFollowUpQueueEntry(lama.id); }
    const { data: wa } = await supabase.rpc('wa_settings_status');
    ({ error: e } = await createAppointment({ p_disable_whatsapp: !wa?.enabled, p_therapist_id: r.terapis, p_appointment_date: iso, p_duration_minutes: r.menit, p_patient_id: r.pasien.id, p_guest_name: r.pasien.id ? null : r.pasien.nama, p_status: 'confirmed', p_clinic_id: siapa?.klinik, ...oleh }));
  } else if (r.aksi === 'pindah') ({ error: e } = await updateAppointment(r.janji.id, { appointment_date: iso, therapist_id: r.terapis, status: 'rescheduled', ...oleh }));
  else if (r.aksi === 'batal') ({ error: e } = await updateAppointment(r.janji.id, { status: 'cancelled', ...oleh }));
  else ({ error: e } = await deleteAppointment(r.janji.id));
  if (e) return { ucap: `${NAMA[r.aksi]} gagal. ${/bentrok|overlap/i.test(e.message || '') ? 'Slotnya baru saja terisi.' : 'Coba lagi.'}`, rencana: null, galat: true };
  clearSlotsByDateCache(); window.dispatchEvent(new CustomEvent('k-jadwal-berubah'));
  const n = r.pasien?.nama || r.janji.nama; const L = r.janji; catatUbah({ jenis: r.aksi, balikkan: async () => { // kebalikannya, untuk "batalkan yang barusan"
    if (r.aksi === 'batal' || r.aksi === 'hapus') return lengkapi({ aksi: 'buat', tahap: 'isi', pasien: { id: L.patient_id || null, nama: L.nama }, tgl: L.tgl, jam: L.jam, terapis: L.therapist_id });
    const j = (await booking(r.tgl, r.tgl)).find((x) => x.status !== 'cancelled' && (L ? x.id === L.id : x.jam === r.jam && x.therapist_id === r.terapis && x.nama === n)); if (!j) return { ucap: 'Booking itu sudah tidak ada atau sudah berubah.', rencana: null };
    return lengkapi(L ? { aksi: 'pindah', tahap: 'isi', janji: j, tgl: L.tgl, jam: L.jam, terapis: L.therapist_id } : { aksi: 'batal', tahap: 'isi', janji: j }); } });
  if (r.aksi === 'buat') return { ucap: `Sudah. *${n}* dijadwalkan ${waktu(r.tgl, r.jam)}.${r.pasien.id ? '' : ' Nomor teleponnya belum ada, lengkapi di kalender.'}`, rencana: null };
  if (r.aksi === 'pindah') return { ucap: `Sudah. *${n}* pindah ke ${waktu(r.tgl, r.jam)}.`, rencana: null };
  return { ucap: r.aksi === 'batal' ? `Sudah. Booking *${n}* dibatalkan.` : `Sudah. Booking *${n}* dihapus.`, rencana: null };
};

const baca = (q, r) => { // isi rencana dari kalimat
  const n = { ...r }; let asal = q, tuju = q;
  if (n.aksi === 'pindah') { const i = Math.max(q.lastIndexOf(' ke '), q.lastIndexOf(' jadi '), q.lastIndexOf(' menjadi ')); if (i > 0) { asal = `${q.slice(0, i)} `; tuju = q.slice(i); } else if (!n.janji) { /* satu tanggal tanpa "ke" = tujuan */ asal = q.replace(POLA_TGL, ' ').replace(POLA_JAM, ' '); } }
  if (n.aksi !== 'buat' && !n.janji) { const d = tanggal(asal); if (d?.tgl) n.tglAsal = d.tgl; const j = bacaJam(asal); if (j) n.jamAsal = j; }
  if (n.aksi === 'buat' || n.aksi === 'pindah') { const d = tanggal(tuju); if (d?.tgl) n.tgl = d.tgl; else if (d) n.salahTgl = true; const j = bacaJam(tuju); if (j) n.jam = j; const t = terapisDari(tuju, !(n.pasien || n.janji)); if (t) { n.terapis = t.id; n.kataT = t.kata; } }
  if (!n.pasien && !n.janji) { const k = kataSisa(asal, n.kataT); if (k.length) n.cari = k; } return n;
};

const olah = async (q, r, siapa) => {
  const u = r?.izin ? null : await ubah(q, r, siapa); if (u) return u; const z = r?.lain ? null : await izin(q, r, siapa); if (z) return z; if (r?.izin || r?.lain) r = null;
  if (r) {
    const tolak = TIDAK.test(q); const ralat = tolak && baca(q, r); const adaRalat = ralat && ['tgl', 'jam', 'terapis'].some((x) => ralat[x] && ralat[x] !== r[x]);
    if ((tolak && !adaRalat) || / (tidak jadi|ga jadi|gak jadi|nggak jadi) /.test(q) || (r.aksi !== 'batal' && /^ (ya |oke )?(batal|batalkan|cancel)( saja| aja| dong| deh)? $/.test(q)) || mauSelesai(q)) return { ucap: 'Baik, tidak jadi.', rencana: null };
    if (r.tahap === 'tamu') { if (ya(q, r.aksi)) return lengkapi({ ...r, tahap: 'isi', pasien: { id: null, nama: r.tamu } }); }
    if (r.tahap === 'yakin') { if (ya(q, r.aksi)) { if (r.aksi === 'hapus' && !/ hapus(kan)? /.test(q)) return { ...(await lengkapi({ ...r })), ucap: PILIH(r) }; return jalankan(r, siapa); } }
    const baru = kenali(q); if (!baru || baru === r.aksi) {
      const u = q.match(/\b(?:yang |nomor |pilihan )?(pertama|kedua|ketiga|keempat)\b/); if (u && r.pilihan?.[KE[u[1]]]) return lengkapi({ ...r, ...r.pilihan[KE[u[1]]].isi, pilihan: null });
      const no = r.nomor && q.match(/^ (?:yang |yang nomor |nomor |pilih |pilih nomor |pilihan )?(\d) $/); if (no && r.pilihan?.[no[1] - 1]) return lengkapi({ ...r, ...r.pilihan[no[1] - 1].isi, pilihan: null, nomor: false });
      const n = baca(q, r); if (!n.jam && r.tahap === 'isi') { const x = q.match(/^ (\d{1,2}|setengah \d{1,2}) $/); if (x) n.jam = bacaJam(`jam ${x[1]}`); }
      const f = (x) => JSON.stringify([x.tgl, x.jam, x.terapis, x.cari, x.tglAsal, x.jamAsal]); if (f(n) !== f(r)) { if (n.pasien || n.janji || !kataTanya(q)) return lengkapi({ ...n, tahap: 'isi' }); }
      if (!kataTanya(q)) { const h = await lengkapi({ ...r }); return r.tahap === 'yakin' ? { ...h, ucap: PILIH(r) } : { ...h, ucap: `Belum jelas. ${intiTanya(h.ucap)}` }; }
    }
  }
  const aksi = kenali(q); if (!aksi) return null;
  if (aksi === 'hapus' && !/\b(booking|jadwal|janji|appointment)\b/.test(q) && !saringNama(kataSisa(q), await janjiAktif(), (x) => x.nama).length) return { ucap: 'Lewat suara hanya bisa menghapus booking.', rencana: null };
  if (aksi === 'hapus' && /\b(semua|seluruh|data pasien|rekam medis)\b/.test(q)) return { ucap: 'Lewat suara hanya bisa menghapus satu booking.', rencana: null };
  if (aksi === 'batal' && /\b(semua|seluruh)\b/.test(q)) return { ucap: 'Pembatalan harus satu per satu. Sebut nama pasiennya.', rencana: null };
  return lengkapi(baca(q, { aksi, tahap: 'isi' }));
};

// Setiap permintaan yang mengubah data berakhir dengan pertanyaan ini: disetujui, diubah, atau dibatalkan. Jawabannya bisa diucapkan atau diketuk.
const MEMBATALKAN = ['batal', 'batalIzin', 'hapusLibur', 'follow'];
export const PILIH = (r) => (r.aksi === 'hapus' ? 'Sebut "ya, hapus", "ubah", atau "tidak jadi".' : `Setuju, ubah, atau ${MEMBATALKAN.includes(r.aksi) ? 'tidak jadi' : 'batal'}?`);
export const siapkan = (h) => minta(h);
const minta = (h) => {
  const r = h?.rencana; if (!r || !['yakin', 'tamu'].includes(r.tahap)) return h; const t = PILIH(r);
  return { ...h, ucap: h.ucap.endsWith(t) ? h.ucap : `${h.ucap} ${t}`, tombol: [r.aksi === 'hapus' ? 'Ya, hapus' : 'Setuju', 'Ubah', r.aksi === 'hapus' || MEMBATALKAN.includes(r.aksi) ? 'Tidak jadi' : 'Batal'], bahaya: r.aksi === 'hapus' };
};
const UBAH = /^ (?:ya |oke |mau |saya |tolong |bukan |tidak )*(?:ubah|ganti|gantikan|koreksi|revisi|edit|ralat)(?: dulu| saja)*(?= )/;
const lanjut = (r) => (r.izin ? lanjutIzin(r) : r.lain ? lanjutUbah(r) : lengkapi(r));
const tanyaUbah = (r) => {
  if (r.tahap === 'tamu') return lengkapi({ ...r, tahap: 'isi', cari: null }); if (r.aksi === 'batal' || r.aksi === 'hapus') return lengkapi({ aksi: r.aksi, tahap: 'isi' }); if (r.aksi === 'batalIzin') return lanjutIzin({ izin: true, aksi: r.aksi, tahap: 'isi' });
  return { ucap: `Apa yang diubah: ${r.lain ? PERTANYAAN_UBAH[r.aksi] : r.izin ? 'hari atau jam' : r.aksi === 'buat' ? 'pasien, hari, jam, atau terapis' : 'hari, jam, atau terapis'}?`, rencana: { ...r, tahap: 'isi', nomor: false, ubah: true } };
};
// "ubah", "ubah jamnya", "ganti jadi jam 9", "ganti pasiennya jadi Siti". Mengembalikan { h } bila sudah terjawab, atau { q, r } untuk diteruskan.
const koreksi = async (q, r) => {
  const m = UBAH.test(q); if (!m && !r.ubah) return { q, r }; let s = ` ${q.replace(UBAH, '').trim()} `; if (!s.trim()) return { h: await tanyaUbah(r) };
  if (m && /\b(jadwal|booking)\b/.test(s) && kataSisa(s).length && !['batal', 'hapus'].includes(r.aksi)) return { q, r }; // perintah baru untuk pasien lain
  if (r.lain) return { q: s.replace(/^ (nama |nama pasien|pasien|terapis|fisio|hari|tanggal|waktu)(nya)? (jadi |menjadi |ke )?/, ' ').replace(/^ (jam|pukul)(nya)? (jadi|menjadi|ke) (?=\d|setengah)/, ' jam '), r: { ...r, ubah: false, tahap: 'isi' } };
  let n = { ...r, ubah: false, tahap: 'isi' }; if (m && ['batal', 'hapus'].includes(r.aksi)) n = { aksi: r.aksi, tahap: 'isi' }; if (m && r.aksi === 'batalIzin') n = { izin: true, aksi: r.aksi, tahap: 'isi' };
  s = s.replace(/^ (jam|pukul)(nya)? (jadi|menjadi|ke) (?=\d|setengah)/, ' jam ').replace(/^ (tanggal|hari)(nya)? (jadi|menjadi|ke) /, ' ').replace(/^ (terapis|fisio)(nya)? (jadi|menjadi|ke) /, ' terapis '); const b = s.match(/^ (pasien|nama|hari|tanggal|jam|pukul|waktu|terapis|fisio)(?:nya)?(?: (?:jadi|menjadi|ke))? (.*)$/);
  if (b && /pasien|nama/.test(b[1]) && !r.izin) { n = { ...n, pasien: null, janji: null, cari: null }; return b[2].trim() ? { q: ` ${b[2].trim()} `, r: n } : { h: await lengkapi(n) }; }
  if (b && !b[2].trim()) { if (/terapis|fisio/.test(b[1]) && !r.izin) return { h: { ucap: 'Dengan terapis siapa?', rencana: n } }; if (r.izin) return { h: await lanjut(/hari|tanggal/.test(b[1]) ? { ...n, tgl: null, akhir: null } : { ...n, waktu: null }) }; return { h: await lengkapi({ ...n, jam: null, tgl: /hari|tanggal/.test(b[1]) ? null : n.tgl }) }; }
  return { q: s, r: n };
};

// Mengembalikan null bila bukan perintah.
export const perintah = async (teks, r, siapa) => {
  let q = rapi(teks); await muatDasar(); if (!r) return minta(await olah(q, null, siapa));
  // "Batalkan" saat ditanya soal pembatalan bisa berarti dua hal, jadi ditanya lagi.
  if (r.tahap === 'yakin' && MEMBATALKAN.includes(r.aksi) && /^ (batal|batalkan|cancel)( saja| dong| deh)? $/.test(q)) return minta({ ucap: r.lain ? 'Lanjutkan?' : `${r.izin ? 'Izinnya' : 'Bookingnya'} dibatalkan?`, rencana: r });
  if (r.ubah || ['yakin', 'tamu'].includes(r.tahap)) { const k = await koreksi(q, r); if (k.h) return minta(k.h); q = k.q; r = k.r; }
  return minta(await olah(q, r, siapa));
};
const kataTanya = (q) => /\b(berapa|siapa|kapan|apa|apakah|bagaimana|pendapatan|laba|utilisasi|stok|paket)\b/.test(q);
