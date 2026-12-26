// Mengirim PDF Laporan Terapi ke WhatsApp pasien (klinik Kaffah). Jalurnya dipilih server (laporan_pdf_kirim):
// PDF langsung dalam 24 jam, template Meta di luar itu, atau manual lewat tautan bila template belum aktif.
import { supabase } from '@/lib/customSupabaseClient';
import { kunciOke } from './statusKirim';

/** Mengunggah PDF dengan nama acak -> { fileUrl, shareUrl }. Alamat blob hanya hidup di perangkat pembuatnya; jangan dikirim ke pasien. */
export const unggahLaporan = async (blob) => {
  const kode = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
  const path = `resume-medis/${kode}.pdf`; // folder yang dibuka alamat pendek /r/<kode> (vercel.json)
  const { error } = await supabase.storage.from('invoices').upload(path, blob, { contentType: 'application/pdf', upsert: true });
  if (error) throw new Error(`Upload gagal: ${error.message}`);
  const fileUrl = supabase.storage.from('invoices').getPublicUrl(path).data.publicUrl;
  const { origin, hostname } = window.location;
  return { fileUrl, shareUrl: hostname === 'localhost' || hostname === '127.0.0.1' ? fileUrl : `${origin}/r/${kode}` };
};

export const unduhLaporan = ({ blob, fileName }) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/** Status per recap: { [recap_id]: { record_id, ditahan, status, via, dikirim_at, detail, jalur } }. Recap tanpa SOAP tidak ada di hasil. */
export const bacaStatusLaporan = async (recapIds) => {
  const { data, error } = await supabase.rpc('laporan_pdf_status', { p_recap_ids: recapIds });
  if (error) throw error;
  return Object.fromEntries((data || []).map((d) => [d.recap_id, d]));
};

/** Untuk tombol PDF di halaman SOAP: { [record_id]: alasan terkunci | null }. */
export const bacaKunciPdf = async (recordIds) => {
  const { data, error } = await supabase.rpc('laporan_pdf_kunci', { p_record_ids: recordIds });
  if (error) throw error;
  return Object.fromEntries((data || []).map((d) => [d.record_id, kunciOke({ baris: d })]));
};

const panggil = async ({ recordId, fileUrl, fileName }, manual) => {
  const { data, error } = await supabase.rpc('laporan_pdf_kirim', { p_record_id: recordId, p_file_url: fileUrl, p_filename: fileName, p_manual: manual });
  if (error) throw new Error(error.message);
  return data;
};

export const catatManual = (x) => panggil(x, true);

/** Mengirim lewat server lalu menunggu hasilnya paling lama 30 detik -> { status, detail }; 'mengirim' = belum ada kabar. */
export const kirimOtomatis = async (x) => {
  const { id } = await panggil(x, false);
  for (let i = 0; i < 15; i += 1) {
    await new Promise((lanjut) => { setTimeout(lanjut, 2000); });
    const { data } = await supabase.rpc('clinical_doc_resolve', { p_id: id });
    if (data?.status && data.status !== 'mengirim') return data;
  }
  return { status: 'mengirim' };
};
