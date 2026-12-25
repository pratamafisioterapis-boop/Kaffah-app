// Riwayat nyeri di layar sesi lanjutan (SesiLanjutan.jsx) dan pengingat saat nyeri tidak turun.
import { getClinicTimezone } from './clinicTime.js';

const tgl = (v) => new Date(v).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: getClinicTimezone() });
/**
 * Nyeri selama diagnosa ini. riwayat: [{ nyeri, tanggal }] terbaru dulu, hanya yang tercatat.
 * -> { deret: [{ nyeri, tgl }] terlama dulu (yang pertama dan tiga terakhir), lompat, macet, banding }
 * lengkap false: catatan paling awal tidak ikut terambil, jadi yang pertama tidak disebut "awal".
 * macet: nyeri hari ini tidak lebih rendah dari tiga catatan sebelumnya, jadi Plan layak ditinjau.
 */
export const perjalananNyeri = (riwayat, kini, lengkap = true) => {
  const semua = (riwayat || []).filter((r) => r.nyeri !== null && r.nyeri !== undefined);
  const urut = semua.map((r) => ({ nyeri: r.nyeri, tgl: tgl(r.tanggal) })).reverse();
  const lompat = urut.length > 4;
  const deret = lompat ? [urut[0], ...urut.slice(-3)] : urut;
  const acuan = semua[2];
  const macet = kini > 0 && acuan && kini >= acuan.nyeri ? { sejak: tgl(acuan.tanggal), angka: [...semua.slice(0, 3).map((r) => r.nyeri).reverse(), kini] } : null;
  const awal = urut[0];
  const dasar = awal && (lengkap ? `awal (${awal.tgl})` : awal.tgl);
  const banding = kini === null || kini === undefined || urut.length < 2 ? '' : kini === awal.nyeri ? `Sama dengan ${dasar}` : `${kini < awal.nyeri ? 'Turun' : 'Naik'} ${Math.abs(kini - awal.nyeri)} dari ${dasar}`;
  return { deret, lompat, macet, banding };
};
