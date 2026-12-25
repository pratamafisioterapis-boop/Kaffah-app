// Data untuk ringkasan pasien (src/lib/ringkasanPasien.js): SOAP semua terapis, digabung dengan kunjungannya.
import { supabase } from '@/lib/customSupabaseClient';
import { previousVas } from '@/components/therapist/ObjectiveProgressUpdate';
import { nrsFromSubjective } from '@/lib/soapDictation';
import { clinicYmd } from '@/lib/clinicTime';
import { ringkasPasien } from '@/lib/ringkasanPasien';

const diagnosaDari = (v) => (Array.isArray(v?.diagnosis) ? v.diagnosis : [v?.diagnosis]).filter(Boolean);

/** soap: baris medical_records; visits: hasil getPatientClinicalHistory pasien yang sama. */
export const ringkasDariKunjungan = (soap, visits, hariIni) => {
  const kunjungan = new Map((visits || []).map((v) => [v.id, v]));
  return ringkasPasien((soap || []).map((r) => {
    const v = kunjungan.get(r.daily_recap_id);
    return { ...r, tanggal: v?.recap_date || clinicYmd(r.created_at), diagnosis: diagnosaDari(v), nyeri: previousVas(r.objective) ?? nrsFromSubjective(r.subjective), terapis: r.therapist_name || v?.therapist?.name || '' };
  }), hariIni);
};

/** SOAP beberapa pasien sekaligus -> Map patient_id -> baris. Gagal: Map kosong, karena di beranda ini hanya tambahan. */
export const ambilSoapPasien = async (patientIds) => {
  const out = new Map();
  if (!patientIds.length) return out;
  // Per pasien, supaya pasien dengan riwayat panjang tidak menghabiskan jatah baris pasien lain.
  await Promise.all(patientIds.map(async (id) => {
    const { data, error } = await supabase.from('medical_records')
      .select('subjective, objective, plan, soap_continuation, created_at, daily_recap_id')
      .eq('patient_id', id).order('created_at', { ascending: false }).limit(40);
    if (!error) out.set(id, data || []);
  }));
  return out;
};

/** Tekanan darah terakhir dari kunjungan-kunjungan ini: { teks, tanggal, tinggi } atau null. */
export const ambilTekananDarah = async (visits) => {
  const ids = (visits || []).slice(0, 40).map((v) => v.id);
  if (!ids.length) return null;
  const { data, error } = await supabase.from('recap_vital_signs').select('recap_id, systolic, diastolic').in('recap_id', ids);
  if (error) return null;
  const v = visits.find((x) => data?.some((d) => d.recap_id === x.id && d.systolic && d.diastolic));
  if (!v) return null;
  const d = data.find((x) => x.recap_id === v.id);
  return { teks: `${d.systolic}/${d.diastolic}`, tanggal: `${v.recap_date}T12:00:00`, tinggi: d.systolic >= 140 || d.diastolic >= 90 };
};
