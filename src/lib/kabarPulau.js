// Kabar di pulau sesi terapis ("dynamic island", src/gaya/Pulau.jsx). Murni, tanpa React: antrean kabar dan aturan kapan sebuah kabar muncul.
// Warna: hijau = berhasil, biru = kabar baru, oranye = perlu perhatian, merah = gagal atau belum diisi. Yang merah (tetap) tinggal sampai dicabut.
import { namaUkuran, ukuranDari } from './ukuranUtama.js';
import { statusSetelah, tagihanSetelah } from './setelahTerapi.js';

export const LAMA_KABAR = 4000;
export const MENIT_PERINGATAN = 10;

// ── Antrean ──
let isi = { antre: [], merah: [] };
let pulau = 0;
const pendengar = new Set();
const pasang = (baru) => { isi = baru; pendengar.forEach((f) => f()); };
export const bacaKabar = () => isi;
export const dengarKabar = (f) => { pendengar.add(f); return () => pendengar.delete(f); };
/** Dipanggil pulau saat terpasang di layar; mengembalikan pelepasnya. */
export const pasangPulau = () => { pulau += 1; return () => { pulau -= 1; if (!pulau) pasang({ antre: [], merah: [] }); }; };

/**
 * Tampilkan satu kabar. false = layar ini tidak punya pulau (mis. akun admin), pemanggil memakai toast.
 * k: { id, nada, ikon, judul, isi, sesi?, ke?, ketuk?, tetap?, ringkas?, depan? }
 * depan = hasil perbuatan terapis sendiri, mendahului kabar lain. ringkas = tulisan saat mengecil (hanya yang tetap).
 */
export const kabari = (k) => {
  if (!pulau) return false;
  const lain = isi.antre.filter((x) => x.id !== k.id);
  pasang({ antre: k.depan ? [k, ...lain] : [...lain, k], merah: k.tetap ? [...isi.merah.filter((x) => x.id !== k.id), k] : isi.merah });
  return true;
};
export const cabutKabar = (id) => {
  if (![...isi.antre, ...isi.merah].some((x) => x.id === id)) return;
  pasang({ antre: isi.antre.filter((x) => x.id !== id), merah: isi.merah.filter((x) => x.id !== id) });
};
/** Kabar yang mulai tampil keluar dari antrean; yang merah tetap tercatat. */
export const ambilKabar = (id) => pasang({ ...isi, antre: isi.antre.filter((x) => x.id !== id) });

// ── Hasil setelah terapi yang belum diisi ──
export const letak = (s, now) => (!s.slot ? 'lepas' : now < s.slot.start ? 'nanti' : now <= s.slot.end ? 'jalan' : 'lewat');
/** Sesinya sudah selesai dan ukuran utamanya masih kosong: pil merah. */
export const belumHasil = (s, now) => statusSetelah(s, now) === 'isi' && (!!s.endedAt || !s.slot || now > s.slot.end);
/** Tulisan pendek di pil: "isi gerak wajah"; lebih dari satu atau terlalu panjang diringkas (rinciannya di pil besar). */
export const labelHasil = (s, now) => {
  const l = tagihanSetelah(s, now);
  if (l.length > 1) return `isi ${l.length} hasil`;
  return l[0] && l[0].length <= 18 ? `isi ${l[0].toLowerCase()}` : 'isi hasil';
};
/** Indeks sesi yang tampil di pil kecil: berjalan, belum diisi hasilnya, berikutnya, lalu SOAP yang tertinggal. -1 = semua selesai. */
export const sesiUtama = (rows, now, soapActive) => {
  const cari = (f) => rows.findIndex(f);
  return [
    cari((s) => letak(s, now) === 'jalan' && !belumHasil(s, now)),
    cari((s) => belumHasil(s, now)),
    cari((s) => letak(s, now) === 'nanti'),
    cari((s) => letak(s, now) === 'lewat' && soapActive && !s.soapDone),
  ].find((i) => i >= 0) ?? -1;
};

// ── Kalimat hasil setelah terapi ──
/** baris: hasil susunSetelah. Yang disebut ukuran utama pertama: "Nyeri 6 jadi 3". -> { judul, ikon } */
export const kalimatHasil = (baris, diagnosa) => {
  const u = ukuranDari(diagnosa)[0], angka = (t) => String(t).replace('/10', '');
  const b = u.jenis === 'wajah' ? null : u.jenis === 'aktivitas' ? baris[0] : baris.find((x) => x.label === namaUkuran(u));
  if (u.jenis === 'wajah') {
    const naik = baris.filter((x) => x.arah === 'baik' && x.label !== 'Nyeri').length;
    return { judul: naik ? `${naik} gerakan wajah membaik` : 'Hasil gerak wajah tersimpan', ikon: 'cek' };
  }
  if (!b) return { judul: 'Hasil setelah terapi tersimpan', ikon: 'cek' };
  if (u.jenis === 'aktivitas') return { judul: `${b.label}: ${b.kini.replace(/ \(.*\)$/, '').toLowerCase()}`, ikon: 'cek' };
  if (!b.awal) return { judul: `${b.label} ${angka(b.kini)}`, ikon: 'cek' };
  return { judul: b.arah === 'tetap' ? `${b.label} tetap ${angka(b.kini)}` : `${b.label} ${angka(b.awal)} jadi ${angka(b.kini)}`, ikon: b.arah === 'baik' ? 'turun' : 'cek' };
};

// ── Kabar dari orang lain: beda dua pembacaan jadwal hari ini ──
/**
 * lama, baru: sesi hari ini (useTherapistToday). oleh: id akun terapis; perbuatannya sendiri tidak dikabarkan lagi.
 * -> { kabar, hilang }; hilang = sesi yang keluar dari jadwal, alasannya dicari pemanggil (kabarHilang).
 */
export const bedaJadwal = (lama, baru, { oleh, jam }) => {
  const dulu = new Map(lama.map((s) => [s.id, s])), kini = new Set(baru.map((s) => s.id));
  const sendiri = (s) => !!oleh && s.oleh === oleh;
  const kabar = [], booking = [];
  baru.forEach((s) => {
    const d = dulu.get(s.id), pukul = s.slot ? jam(s.slot.start) : '';
    if (!d) {
      if (sendiri(s)) return;
      if (s.pindahan) kabar.push({ id: `pindah:${s.id}:${pukul}`, nada: 'oranye', ikon: 'pindah', judul: `${s.name} pindah ke ${pukul}`, isi: 'Masuk jadwal hari ini', sesi: s.id });
      else booking.push({ id: `booking:${s.id}`, nada: 'biru', ikon: 'booking', judul: `Booking baru ${pukul}`.trim(), isi: `${s.name}, ${s.homecare ? 'home care hari ini' : 'hari ini'}`, sesi: s.id, pukul });
      return;
    }
    if (s.slot && d.slot && s.slot.start !== d.slot.start && !sendiri(s)) kabar.push({ id: `pindah:${s.id}:${pukul}`, nada: 'oranye', ikon: 'pindah', judul: `${s.name} pindah ke ${pukul}`, isi: `Sebelumnya ${jam(d.slot.start)}`, sesi: s.id });
    if (s.hasTtv && !d.hasTtv && !(oleh && s.vitals?.recorded_by === oleh)) kabar.push({ id: `ttv:${s.id}`, nada: 'biru', ikon: 'tensi', judul: 'Tensi sudah diisi admin', isi: [s.name, s.vitals?.systolic && s.vitals?.diastolic && `${s.vitals.systolic}/${s.vitals.diastolic}`].filter(Boolean).join(', '), sesi: s.id });
  });
  if (booking.length > 2) kabar.push({ id: `booking:${booking.map((b) => b.sesi).join()}`, nada: 'biru', ikon: 'booking', judul: `${booking.length} booking baru hari ini`, isi: booking.map((b) => b.pukul).filter(Boolean).join(', '), sesi: booking[0].sesi });
  else kabar.push(...booking);
  return { kabar, hilang: lama.filter((s) => !kini.has(s.id)) };
};

/**
 * Kabar untuk sesi yang keluar dari jadwal. a: baris appointment-nya sekarang, null bila sudah dihapus.
 * null = tidak perlu dikabarkan (dilakukan terapis sendiri, atau ternyata masih di jadwalnya hari ini).
 */
export const kabarHilang = (s, a, { oleh, therapistId, hari, now, ymd, hariJam, jam }) => {
  if (a && oleh && a.action_by === oleh) return null;
  const pukul = s.slot ? jam(s.slot.start) : '', dasar = { id: `hilang:${s.id}`, nada: 'oranye', ikon: 'batal' };
  if (a && ['confirmed', 'rescheduled'].includes(a.status)) {
    if (ymd(a.appointment_date) !== hari) return { ...dasar, ikon: 'pindah', judul: `${s.name} pindah hari`, isi: `Jadi ${hariJam(a.appointment_date)}` };
    if (a.therapist_id !== therapistId) return { ...dasar, ikon: 'pindah', judul: `${s.name} pindah terapis`, isi: `Sesi ${pukul} ditangani terapis lain` };
    return null;
  }
  return { ...dasar, judul: `${s.name} batal ${pukul}`.trim(), isi: s.slot && s.slot.end > now ? 'Slotnya kosong lagi' : 'Sesi hari ini' };
};

/** Peringatan sesi hampir habis padahal SOAP belum lengkap. sudah: Set id yang sudah diingatkan (ditambah di sini). */
export const kabarSisa = (rows, now, sudah) => rows.flatMap((s) => {
  if (letak(s, now) !== 'jalan' || s.soapDone || !s.apptOpen || s.endedAt || sudah.has(s.id)) return [];
  const sisa = Math.ceil((s.slot.end - now) / 60000);
  if (sisa > MENIT_PERINGATAN || sisa < 1) return [];
  sudah.add(s.id);
  const soap = !s.soapMissingParts?.length || s.soapMissingParts.includes('SOAP');
  return [{ id: `sisa:${s.id}`, nada: 'oranye', ikon: 'waktu', judul: `Sisa ${sisa} menit`, isi: soap ? `SOAP ${s.name} belum selesai` : `${s.soapMissing} ${s.name} belum diisi`, sesi: s.id, ke: soap ? 'soap' : undefined }];
});
