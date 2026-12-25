// Ringkasan lama pengisian SOAP untuk owner. Sumber: soap_fill_times (dicatat lamaSoap.js).
import { clinicYmd } from './clinicTime.js';

export const JENIS_LAMA = [
  { key: 'lanjutan', label: 'Lanjutan' }, { key: 'tambah', label: 'Sama + keluhan baru' }, { key: 'kambuh', label: 'Keluhan lama kambuh' },
  { key: 'baru', label: 'Keluhan baru' }, { key: 'pasien_baru', label: 'Pasien baru' },
];

/** Nilai tengah, supaya satu form yang terbuka sangat lama tidak menggeser hasilnya. */
export const nilaiTengah = (angka) => {
  const a = [...angka].sort((x, y) => x - y), t = a.length >> 1;
  return !a.length ? null : a.length % 2 ? a[t] : (a[t - 1] + a[t]) / 2;
};

/** 45 -> "45 detik", 372 -> "6,2 menit" */
export const teksLama = (detik) => (detik === null ? '-' : detik < 60 ? `${Math.round(detik)} detik` : `${String(Math.round(detik / 6) / 10).replace('.', ',')} menit`);

const senin = (ymd) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d; };
const tgl = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const kelompok = (rows, kunci) => {
  const m = new Map();
  rows.forEach((r) => { const k = kunci(r); if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(r.detik); });
  return [...m].map(([key, a]) => ({ key, jumlah: a.length, tengah: nilaiTengah(a) }));
};

/**
 * rows: [{ jenis, detik, disimpan, terapisId, terapis }]. jenis '' = semua kunjungan.
 * -> { jumlah, tengah, perJenis, perMinggu (terlama dulu), perTerapis (menurut nama) }
 * perJenis selalu dari semua kunjungan; yang lain mengikuti jenis yang dipilih, karena pasien baru wajar lebih lama.
 */
export const ringkasLama = (rows, jenis = '') => {
  const isi = jenis ? rows.filter((r) => r.jenis === jenis) : rows;
  const nama = new Map(rows.map((r) => [r.terapisId, r.terapis]));
  const jenisAda = new Map(kelompok(rows, (r) => r.jenis).map((x) => [x.key, x]));
  return {
    jumlah: isi.length,
    tengah: nilaiTengah(isi.map((r) => r.detik)),
    perJenis: JENIS_LAMA.filter((j) => jenisAda.has(j.key)).map((j) => ({ ...jenisAda.get(j.key), label: j.label })),
    perMinggu: kelompok(isi, (r) => senin(clinicYmd(r.disimpan)).toISOString().slice(0, 10)).sort((a, b) => a.key.localeCompare(b.key))
      .map((m) => { const a = new Date(`${m.key}T00:00:00Z`), b = new Date(a); b.setUTCDate(b.getUTCDate() + 6); return { ...m, label: `${tgl(a)} - ${tgl(b)}` }; }),
    perTerapis: kelompok(isi, (r) => r.terapisId).map((t) => ({ ...t, label: nama.get(t.key) || 'Tanpa nama' })).sort((a, b) => a.label.localeCompare(b.label)),
  };
};
