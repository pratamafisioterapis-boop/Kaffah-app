// Keadaan tombol PDF di Daily Recaps dan pesan WhatsApp-nya. Aturan murni; datanya dari laporan_pdf_status.
const STATUS = {
  mengirim: ['mengirim', 'PDF sedang dikirim'],
  mengirim_dokumen: ['mengirim', 'PDF sedang dikirim'],
  menunggu_tombol: ['menunggu', 'Menunggu pasien menekan tombol Kirim Laporan'],
  terkirim: ['terkirim', 'PDF sudah dikirim'],
  terkirim_manual: ['terkirim', 'WhatsApp sudah dibuka untuk kirim manual'],
  gagal: ['gagal', 'PDF gagal dikirim'],
  kedaluwarsa: ['gagal', 'Pasien tidak menekan tombol dalam 7 hari'],
};

export const MULAI_OKE = '2026-12-26'; // sesi sebelum grup review tersambung tidak punya kartu, jadi tidak dikunci
export const perluOke = (recap) => String(recap?.recap_date || '').slice(0, 10) >= MULAI_OKE;

/** Alasan Portal dan PDF satu sesi belum boleh dikirim, atau null. baris: undefined = belum termuat, null = SOAP belum ada. */
export const kunciOke = ({ recap, baris }) => {
  if (baris) return baris.ditahan ? `Perlu diperbaiki: ${baris.ditahan}` : baris.menunggu_oke ? 'Menunggu Oke Pak Adi di Telegram' : null;
  if (!perluOke(recap)) return null;
  return baris === null ? 'Menunggu SOAP, lalu Oke Pak Adi di Telegram' : 'Memuat status review';
};

/**
 * baris: hasil laporan_pdf_status, kosong = SOAP belum ada. kosong: ukuran setelah terapi yang belum diisi (kosongSetelah).
 * Hasil: { kunci: 'belum' | 'ditahan' | 'kunci' | 'siap' | 'mengirim' | 'menunggu' | 'terkirim' | 'gagal', judul }. 'belum', 'ditahan', dan 'kunci' tidak bisa dikirim.
 */
export const keadaanLaporan = ({ recap, kosong = [], baris }) => {
  if (!baris) return { kunci: 'belum', judul: 'SOAP belum diisi' };
  const [kunci, judul] = STATUS[baris.status] || [];
  const tunggu = kunciOke({ recap, baris });
  if (kunci && !(kunci === 'gagal' && tunggu)) return { kunci, judul }; // yang sudah dikirim tetap bisa dibuka
  if (baris.ditahan) return { kunci: 'ditahan', judul: tunggu };
  if (!recap?.end_time) return { kunci: 'belum', judul: 'Sesi belum selesai' };
  if (kosong.length) return { kunci: 'belum', judul: `Setelah terapi belum diisi: ${new Intl.ListFormat('id').format(kosong)}` };
  if (tunggu) return { kunci: 'kunci', judul: tunggu };
  return { kunci: 'siap', judul: 'PDF belum dikirim' };
};

/** Pesan kirim manual; isinya sama dengan keterangan PDF otomatis (clinical_doc_caption) ditambah tanggal dan tautan. */
export const pesanLaporan = ({ tanggal, url, klinik }) => [
  `Berikut *Laporan Terapi* Anda tanggal ${tanggal}.`,
  '',
  'Isinya hasil pemeriksaan, saran, dan latihan di rumah.',
  '',
  'Lihat/unduh laporan:',
  url,
  '',
  `Terima kasih telah mempercayakan pemulihan di *${klinik}*.`,
  'Semoga lekas membaik dan sehat selalu.',
  '',
  '*Salam Sehat,*',
  klinik,
].join('\n');
