// Diagnosa yang pernah dicatat untuk satu pasien, dengan SOAP terakhirnya. Dipakai pilihan "Keluhan lama kambuh".
import { supabase } from '@/lib/customSupabaseClient';

const daftar = (raw) => {
  let d = raw || [];
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = [d]; } }
  return Array.isArray(d) ? d.filter(Boolean) : [d].filter(Boolean);
};

/** soap: [{ id, daily_recap_id, created_at }], recaps: [{ id, diagnosis }] -> [{ diagnosa, recordId, tanggal, sesi }], terbaru dulu. */
export const susunRiwayat = (soap, recaps) => {
  const dx = new Map((recaps || []).map((r) => [r.id, daftar(r.diagnosis)]));
  const out = new Map();
  [...(soap || [])].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).forEach((s) => {
    (dx.get(s.daily_recap_id) || []).forEach((d) => {
      if (out.has(d)) out.get(d).sesi += 1;
      else out.set(d, { diagnosa: d, recordId: s.id, tanggal: s.created_at, sesi: 1 });
    });
  });
  return [...out.values()];
};

export const ambilRiwayat = async (patientId) => {
  const { data: soap } = await supabase.from('medical_records').select('id, daily_recap_id, created_at')
    .eq('patient_id', patientId).not('daily_recap_id', 'is', null).order('created_at', { ascending: false }).limit(150);
  if (!soap?.length) return [];
  const { data: recaps } = await supabase.from('daily_recaps').select('id, diagnosis').in('id', soap.map((s) => s.daily_recap_id));
  return susunRiwayat(soap, recaps);
};

const HARI = 86400000;
/**
 * Yang ditawarkan sebagai keluhan kambuh: semua diagnosa lama selain diagnosa kunjungan terakhir.
 * Diagnosa kunjungan terakhir ikut bila kunjungannya sudah lewat 30 hari, karena bisa juga itu yang kambuh.
 */
export const bisaKambuh = (riwayat, terakhir, kini = Date.now()) => (riwayat || [])
  .filter((r) => !(terakhir || []).includes(r.diagnosa) || kini - new Date(r.tanggal) > 30 * HARI);
