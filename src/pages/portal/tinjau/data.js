import { supabaseUrl } from '@/lib/customSupabaseClient';
import { unduhGambarLatihan } from '@/lib/exerciseImages';
import { petakanEdukasi, petakanLatihan, petakanPenjelasan } from '@/lib/laporanTerapi/petakan';
import { apiCoba } from '../air/data';

// Semua data halaman review lewat Edge Function portal-tinjau: hanya baca, dan sesinya diperiksa di setiap panggilan.
export const panggil = async (aksi, isi = {}) => {
  const r = await fetch(`${supabaseUrl}/functions/v1/portal-tinjau`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aksi, ...isi }) });
  const hasil = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(hasil.alasan || 'gagal'), { alasan: hasil.alasan || 'gagal', sessionInvalid: hasil.alasan === 'berakhir' });
  return hasil;
};
const data = (aksi, isi) => panggil(aksi, isi).then((r) => r.data);

/** Bentuknya sama dengan portalApi, jadi layar pasien dipakai apa adanya. Aksi tulis tidak dikirim (apiCoba). */
export const apiTinjau = (sesi) => {
  // Satu panggilan untuk semua tab; yang gagal boleh diminta lagi.
  const ingat = {}, sekali = (aksi) => (ingat[aksi] ||= data(aksi, { sesi }).catch((e) => { delete ingat[aksi]; throw e; }));
  const dari = (kunci) => () => sekali('portal').then((d) => d[kunci]);
  return {
    ...apiCoba({
      home: dari('home'), features: dari('features'), program: dari('program'), goals: dari('goals'), progress: dari('progress'),
      postop: dari('postop'), phase: dari('phase'), listFeedback: dari('feedback'), listMessages: dari('messages'),
      bookingOptions: () => sekali('booking').then((d) => d.opsi), bookingSlots: () => sekali('booking').then((d) => d.slot),
      videoUrls: (_s, ids) => data('media', { sesi, ids }), videoUrl: (_s, id) => data('media', { sesi, ids: [id] }).then((d) => { if (!d[id]?.url) throw new Error('tidak ada'); return d[id].url; }),
    }),
    tinjau: true,
  };
};

const rapi = (daftar) => [...new Set(daftar.map((x) => String(x).trim().toLowerCase()).filter(Boolean))];
/** Sumber data PDF untuk buatPdfPasien; barisnya sama dengan yang dibaca tombol PDF Pasien. */
export const sumberTinjau = (sesi, d) => {
  // Edukasi, penjelasan, dan latihan diminta berurutan dalam satu putaran: digabung jadi satu panggilan.
  const minta = {}; let janji = null;
  const acuan = (isi) => { Object.assign(minta, isi); janji ||= Promise.resolve().then(() => data('acuan', { sesi, ...minta })); return janji; };
  return {
    pasien: async () => d.pasien, recap: async () => d.recap, opsiDiagnosa: async () => d.opsi, terapis: async () => d.terapis,
    edukasi: (kunci) => acuan({ kunci: rapi(kunci) }).then((a) => petakanEdukasi(a.edukasi, a.daftar)),
    penjelasan: (diagnosa) => acuan({ diagnosa: rapi(diagnosa) }).then((a) => petakanPenjelasan(a.penjelasan)),
    latihan: (ids) => acuan({ latihan: ids }).then((a) => petakanLatihan(a.latihan)),
    gambarLatihan: (ids) => acuan({ latihan: ids }).then((a) => unduhGambarLatihan(a.gambar)),
    riwayat: async () => ({ soap: d.riwayat, kunjungan: d.kunjungan }), setelah: async () => d.setelah, vital: async () => d.vital,
  };
};
export const muatPdf = (sesi) => data('pdf', { sesi });
export const kirimHasil = (sesi, isi) => data('tandai', { sesi, ...isi });
