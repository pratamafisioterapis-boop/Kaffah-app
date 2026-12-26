// Pilihan naik untuk latihan sesi lanjutan (BarisResep.jsx). Batasnya disetujui pemilik klinik; jangan diubah tanpa persetujuannya.
// Hanya menawarkan: tidak ada dosis yang berubah sendiri. Fungsi murni.
import { bacaDosis, ubahDosis } from './dosis.js';
import { bisaFaseNyeri, menungguDokter } from './saranSesi.js';

// Keluhan saraf tepi yang latihannya seperti otot dan sendi. Saraf pusat, paru, dan lesi saraf tidak diberi saran.
const SARAF_TEPI = ['ischialgia', 'lumbal disc bulging', 'nerve root compression', 'cervical radiculopathy', 'cervical spondylosis', 'carpal tunnel syndrome', 'cubital tunnel syndrome', 'sciatic neuropathy', 'spinal stenosis lumbar region'];
/** Boleh diberi pilihan naik. rencana: baris diagnosis_exercise_plans semua diagnosanya; satu saja yang tidak boleh = tidak ada saran. */
export const bolehNaik = (labels, rencana) => {
  const plan = (rencana || []).filter(Boolean);
  return plan.length > 0 && !(labels || []).some(menungguDokter) && plan.every((p) => bisaFaseNyeri(p) || SARAF_TEPI.includes(p.diagnosis_key));
};

/**
 * Seberapa jauh boleh naik hari ini. nyeri dan lalu: 0-10 atau null.
 * tingkat: 'semua', 'satu' (langkah pertama saja), 'tidak'.
 */
export const izinNaik = ({ nyeri = null, lalu = null, boleh = true, redFlag = false }) => {
  if (redFlag) return { tingkat: 'tidak', sebab: 'redflag', pesan: 'Ada red flag, pilihan naik tidak ditampilkan.' };
  if (!boleh) return { tingkat: 'tidak', sebab: 'diagnosa', pesan: 'Tidak ada saran naik untuk diagnosa ini.' };
  if (nyeri === null) return { tingkat: 'tidak', sebab: 'kosong', pesan: 'Isi nyeri hari ini untuk melihat pilihan naik.' };
  const naik = lalu === null ? 0 : nyeri - lalu;
  if (naik >= 2) return { tingkat: 'tidak', sebab: 'nyeri', pesan: `Nyeri naik dari ${lalu} ke ${nyeri}. Teruskan atau turunkan dosisnya.` };
  if (nyeri >= 7) return { tingkat: 'tidak', sebab: 'nyeri', pesan: `Nyeri ${nyeri}/10. Teruskan atau turunkan dosisnya.` };
  if (naik === 1) return { tingkat: 'tidak', sebab: 'nyeri', pesan: `Nyeri naik dari ${lalu} ke ${nyeri}. Sebaiknya dosis diteruskan.` };
  return nyeri >= 4 ? { tingkat: 'satu', sebab: null, pesan: '' } : { tingkat: 'semua', sebab: null, pesan: '' };
};

// Gerak pasif, posisi, dan peregangan spastik: dosisnya memang tetap.
const PASIF = ['NR01', 'NR10', 'SX01', 'SX02', 'SX03', 'AM02', 'BN01'];
const PENGUATAN = ['Penguatan', 'Penguatan fungsional', 'Mobilitas/penguatan', 'Stabilisasi', 'Stabilisasi/mobilitas', 'Fungsional'];
/** Kelompok aturan sebuah latihan; null bila tidak punya saran naik (pernapasan, vestibular, lompat, dan lainnya). */
export const jenisNaik = (id, grup, dosis) => {
  if (PASIF.includes(id)) return null;
  const ada = (j) => !!bacaDosis(dosis)?.some((a) => a.jenis === j);
  if (id === 'NR06' || /^Aerobik/.test(grup || '')) return 'aerobik';
  if (PENGUATAN.includes(grup)) return ada('menit') ? null : ada('detik') ? 'tahan' : 'ulangan';
  if (grup === 'Peregangan') return 'regang';
  if (['Mobilitas', 'Mobilisasi'].includes(grup)) return ada('detik') && ada('ulang') ? 'regang' : 'gerak';
  if (grup === 'Neurodinamik') return 'saraf';
  if (['Keseimbangan', 'Propriosepsi'].includes(grup)) return 'imbang';
  return null;
};
/** Pengingat "dosis sama" tidak berlaku untuk peregangan dan gerak pasif. */
export const perluDiingatkan = (id, grup, dosis) => !PASIF.includes(id) && jenisNaik(id, grup, dosis) !== 'regang';
/** Latihan yang bisa ditambah beban. */
export const bisaBeban = (jenis) => jenis === 'ulangan' || jenis === 'tahan';

// [angka, tambahan, batas atas, langkah ke-]. Yang sudah di batasnya tidak ditawarkan.
const SET = ['set', 1, 3, 2];
const ATURAN = {
  ulangan: () => [['ulang', 2, 15, 1], SET],
  tahan: () => [['detik', 5, 10, 1], SET],
  regang: (detik) => [detik < 30 ? ['detik', 5, 30, 1] : ['detik', 15, 60, 1]],
  gerak: () => [['ulang', 5, 15, 1], ['detik', 15, 60, 1], SET],
  saraf: () => [['ulang', 2, 15, 1]],
  aerobik: () => [['menit', 5, 30, 1]],
  imbang: () => [['detik', 15, 60, 1], SET],
};
const SATUAN = { set: 'set', ulang: 'ulangan', detik: 'detik', menit: 'menit' };

/** Pilihan naik satu langkah dari dosis sesi lalu: [{ label: '+2 ulangan', dosis: '3 x 12' }]. */
export const pilihanNaik = (jenis, dosisLalu, tingkat) => {
  const angka = bacaDosis(dosisLalu);
  if (!ATURAN[jenis] || !angka || tingkat === 'tidak') return [];
  const nilai = Object.fromEntries(angka.map((a) => [a.jenis, a.nilai]));
  return ATURAN[jenis](nilai.detik).filter(([j, , batas, ke]) => nilai[j] !== undefined && nilai[j] < batas && (tingkat === 'semua' || ke === 1))
    .map(([j, tambah, batas]) => { const n = Math.min(batas, nilai[j] + tambah); return { label: `+${n - nilai[j]} ${SATUAN[j]}`, dosis: ubahDosis(dosisLalu, j, n) }; });
};
