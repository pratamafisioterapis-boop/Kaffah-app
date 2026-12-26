// Hasil setelah terapi (tabel soap_setelah_terapi): satu per SOAP, bisa diisi setelah invoice terbit tanpa revisi.
// Ukuran utama diagnosanya wajib (ukuranUtama.js), selain itu opsional. Ukuran selain nyeri di kolom utama:
// [{ kunci, dx, nilai }]. Nyeri SEBELUM terapi tetap di Objective (nyeriSoap.js);
// yang di sini tidak pernah ditulis ke Objective, supaya grafik nyeri dan aturan NPRS tidak tertukar.
import { bacaTemuan, barisTemuan, nilaiPerubahan, ringkasTemuan } from './temuanSoap.js';
import { kunciUkuran, namaUkuran, susunUkuran, terisiUkuran, ukuranDari } from './ukuranUtama.js';
import { soapDurationMin } from './soapDurasi.js';

export const MULAI_SETELAH = '2026-12-26'; // sesi sebelum tanggal ini tidak ditagih
export const MENIT_SEBELUM_AKHIR = 20;

/** Kapan kartunya mulai menagih: 20 menit sebelum sesi berakhir, atau begitu sesi diakhiri. */
export const waktuSetelah = (s) => {
  if (s.endedAt) return new Date(s.endedAt).getTime();
  const mulai = new Date(s.recapRef?.appointment?.appointment_date || s.startedAt || NaN).getTime();
  return Number.isNaN(mulai) ? 0 : mulai + (soapDurationMin(s.recapRef?.appointment?.duration_minutes) - MENIT_SEBELUM_AKHIR) * 60000;
};
/** 'isi' = sudah waktunya dan kosong, 'nanti' = sesi masih jauh dari selesai, 'sudah', atau null (SOAP belum ditulis). */
export const statusSetelah = (s, now) => (!s.soapWritten || !s.recordId ? null : s.setelah && !kurangSetelah(s.diagnosa, s.setelah).length ? 'sudah' : now >= waktuSetelah(s) ? 'isi' : 'nanti');

/** Nama ukuran utama yang sudah waktunya diisi tetapi masih kosong, untuk peringatan; [] = aman. */
export const tagihanSetelah = (s, now) => (statusSetelah(s, now) === 'isi' ? kurangSetelah(s.diagnosa, s.setelah) : []);

export const tensi = (x) => (x?.sistolik && x?.diastolik ? `${x.sistolik}/${x.diastolik}` : '');

/** Pesan salah untuk isian, atau null. */
export const periksaSetelah = ({ ukuran = ukuranDari([]), nilai = {}, nyeri, sistolik, diastolik }) => {
  const kosong = ukuran.find((u) => (u.kunci === 'nyeri' ? nyeri == null : !terisiUkuran(u, nilai[kunciUkuran(u)])));
  if (kosong) return `${namaUkuran(kosong)} setelah terapi belum ${kosong.jenis === 'wajah' ? 'lengkap' : 'diisi'}`;
  const ada = [sistolik, diastolik].map((v) => String(v ?? '').trim() !== '');
  if (ada[0] !== ada[1]) return 'Tensi harus diisi atas dan bawah';
  if (!ada[0]) return null;
  const [s, d] = [Number(sistolik), Number(diastolik)];
  if (!Number.isInteger(s) || s < 30 || s > 300) return 'Tensi atas harus antara 30 dan 300';
  if (!Number.isInteger(d) || d < 20 || d > 200) return 'Tensi bawah harus antara 20 dan 200';
  return s <= d ? 'Tensi atas harus lebih besar dari tensi bawah' : null;
};

/**
 * Nama ukuran utama yang belum terisi setelah terapi; [] = lengkap. Satu-satunya pemeriksa "sudah lengkap", juga untuk admin.
 * diagnosa: [label]; setelah: baris tabelnya atau null. Baris tanpa kolom utama diisi dari versi lama yang hanya menanyakan nyeri.
 */
export const kurangSetelah = (diagnosa, setelah) => {
  if (setelah && setelah.utama == null && setelah.nyeri != null) return [];
  const isi = Object.fromEntries((Array.isArray(setelah?.utama) ? setelah.utama : []).map((x) => [kunciUkuran({ ...x, jenis: x.kunci }), x.nilai]));
  return ukuranDari(diagnosa).filter((u) => (u.kunci === 'nyeri' ? setelah?.nyeri == null : !terisiUkuran(u, isi[kunciUkuran(u)]))).map(namaUkuran);
};

/** Untuk admin: ukuran utama yang kosong di sesi yang sudah selesai; [] = tidak ditagih. labels: nama diagnosa recap. */
export const kosongSetelah = (recap, labels, setelah) => (recap?.end_time && recap.special_type !== 'konsultasi'
  && String(recap.recap_date || '').slice(0, 10) >= MULAI_SETELAH ? kurangSetelah(labels, setelah) : []);

/** Teks temuan untuk disimpan: [{ kini, awal }] -> baris "- Label : nilai (sebelumnya ...)". */
export const tulisSetelah = (pasangan) => pasangan.map(({ kini, awal }) => barisTemuan(kini, awal)).filter(Boolean).join('\n');

/**
 * Baris sebelum dan sesudah untuk layar, portal, dan PDF: [{ label, awal, kini, arah }].
 * setelah: baris tabel; soap: { nyeri, objective, sistolik, diastolik } nilai sebelum terapi,
 * ditambah utama (bentuk yang sama dengan kolomnya) untuk ukuran utama selain nyeri.
 */
export const susunSetelah = (setelah, soap = {}) => {
  if (!setelah) return [];
  const dulu = Object.fromEntries(bacaTemuan(soap.objective).map((t) => [t.key, t]));
  const n = setelah.nyeri, a = soap.nyeri ?? null;
  const td = tensi(setelah);
  return [
    ...(Array.isArray(setelah.utama) ? setelah.utama : []).flatMap((x) => susunUkuran(x, (soap.utama || []).find((y) => y.kunci === x.kunci && y.dx === x.dx))),
    ...(n == null ? [] : [{ label: 'Nyeri', awal: a === null ? '' : `${a}/10`, kini: `${n}/10`, arah: a === null ? '' : n < a ? 'baik' : n > a ? 'buruk' : 'tetap' }]),
    ...(td ? [{ label: 'Tekanan darah', awal: tensi(soap), kini: `${td} mmHg`, arah: '' }] : []),
    ...bacaTemuan(setelah.temuan).map((t) => ({ label: t.label, awal: dulu[t.key] ? ringkasTemuan(dulu[t.key]) : sebelumnya(setelah.temuan, t.baris), kini: ringkasTemuan(t), arah: nilaiPerubahan(t, dulu[t.key])?.arah || '' })),
  ];
};
// Portal hanya menerima barisnya, tanpa Objective: nilai awalnya dibaca dari "(sebelumnya ...)".
const sebelumnya = (teks, baris) => {
  const m = /^(.*?)\s*:\s.*\(sebelumnya ([^()]*)\)\s*$/.exec(String(teks || '').split('\n')[baris] || '');
  return m ? ringkasTemuan(bacaTemuan(`${m[1]} : ${m[2]}`)[0]) || m[2] : '';
};
