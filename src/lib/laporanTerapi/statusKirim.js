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

/**
 * baris: hasil laporan_pdf_status, undefined = SOAP belum ada. kosong: ukuran setelah terapi yang belum diisi (kosongSetelah).
 * Hasil: { kunci: 'belum' | 'ditahan' | 'siap' | 'mengirim' | 'menunggu' | 'terkirim' | 'gagal', judul }. 'belum' dan 'ditahan' tidak bisa dikirim.
 */
export const keadaanLaporan = ({ recap, kosong = [], baris }) => {
  if (!baris) return { kunci: 'belum', judul: 'SOAP belum diisi' };
  if (baris.ditahan) return { kunci: 'ditahan', judul: `Perlu diperbaiki: ${baris.ditahan}` };
  if (STATUS[baris.status]) {
    const [kunci, judul] = STATUS[baris.status];
    return { kunci, judul };
  }
  if (!recap?.end_time) return { kunci: 'belum', judul: 'Sesi belum selesai' };
  if (kosong.length) return { kunci: 'belum', judul: `Setelah terapi belum diisi: ${new Intl.ListFormat('id').format(kosong)}` };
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
