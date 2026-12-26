// Aturan tampilan Detail Recap Harian (DailyRecapDetailModal.jsx): langkah admin berikutnya dan rincian pembayaran.
// Murni tampilan. Kunci pembayaran, harga, dan persetujuan tetap ditegakkan di database.

const angka = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const bagi = (recap) => (Array.isArray(recap.payment_splits) && recap.payment_splits.length > 1 ? recap.payment_splits : []);

/** 'gratis' | 'paket' | 'dibayar' | 'terkunci' (menunggu SOAP) | 'belum'. quote: soap_first_quote, null bila klinik tidak memakainya. */
export const statusBayar = (recap, quote = null) => {
  if (recap.special_type === 'free') return 'gratis';
  if (recap.package_tracking_id && !recap.is_package_purchase && !angka(recap.amount)) return 'paket';
  if (recap.payment_method || bagi(recap).length) return 'dibayar';
  return quote?.needs_soap && !quote.soap_done ? 'terkunci' : 'belum';
};

/** Tombol utama: 'ttv' (isi TTV), 'bayar' (isi pembayaran), atau 'edit'. ttvKurang: TTV wajib, masih kosong, dan boleh diisi pengguna ini. */
export const langkahRecap = (recap, quote = null, ttvKurang = false) => {
  if (ttvKurang) return 'ttv';
  return statusBayar(recap, quote) === 'belum' && (quote || recap.end_time) ? 'bayar' : 'edit';
};

/** Angka di kartu Pembayaran. potongan 0 = tidak ada diskon yang mengurangi nominal. */
export const rincianBayar = (recap, quote = null) => {
  const status = statusBayar(recap, quote);
  const barang = angka(recap.goods_amount), tips = angka(recap.tips_amount), dibayar = angka(recap.amount);
  const tagihan = status === 'belum' && quote?.total != null ? angka(quote.total) : null;
  const awal = angka(recap.amount_original) || dibayar;
  const potongan = tagihan === null && angka(recap.discount_value) > 0 ? Math.max(0, awal - dibayar) : 0;
  return {
    status, barang, tips, tagihan, potongan, bagi: bagi(recap),
    nominal: tagihan ?? dibayar + potongan,
    total: (tagihan ?? dibayar) + barang + tips,
  };
};
