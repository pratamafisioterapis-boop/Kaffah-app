// Data SOAP untuk tombol "Ambil dari SOAP" di resume medis.
import { supabase } from '@/lib/customSupabaseClient';
import { getDiagnosisOptions } from '@/lib/api';
import { clinicYmd } from '@/lib/clinicTime';
import { bacaNyeri } from '@/lib/nyeriSoap';
import { susunResume } from '@/lib/resumeDariSoap';

/** Hasil susunResume, atau null bila pasien belum punya SOAP sampai tanggal itu. */
export const ambilResumeDariSoap = async (patientId, sampai) => {
  const [soap, opsi] = await Promise.all([
    supabase.from('medical_records')
      .select('id, subjective, objective, plan_data, soap_continuation, created_at, daily_recap_id, daily_recap:daily_recaps (recap_date, diagnosis, therapist_id), setelah:soap_setelah_terapi (nyeri, utama, sistolik, diastolik, temuan)')
      .eq('patient_id', patientId).order('created_at', { ascending: false }).limit(100),
    getDiagnosisOptions(),
  ]);
  if (soap.error) throw soap.error;
  if (opsi.error) throw opsi.error;
  const records = (soap.data || []).map((r) => {
    const recap = [r.daily_recap].flat()[0];
    return { ...r, tanggal: recap?.recap_date || clinicYmd(r.created_at), diagnosis: [recap?.diagnosis || []].flat(), terapis: recap?.therapist_id || null, nyeri: bacaNyeri(r) };
  }).filter((r) => !sampai || r.tanggal <= sampai);
  if (!records.length) return null;
  const ids = [...new Set(records.flatMap((r) => Object.keys(r.plan_data?.exercises || {}).filter((id) => r.plan_data.exercises[id])))];
  const [ttv, latihan] = await Promise.all([
    records[0].daily_recap_id ? supabase.from('recap_vital_signs').select('systolic, diastolic, pulse, spo2, respiration, temperature, weight, height').eq('recap_id', records[0].daily_recap_id).maybeSingle() : { data: null },
    ids.length ? supabase.from('plan_exercises').select('id, name, grp').in('id', ids) : { data: [] },
  ]);
  return susunResume({
    records, vital: ttv.data,
    latihan: Object.fromEntries((latihan.data || []).map((x) => [x.id, x])),
    label: (id) => (opsi.data || []).find((o) => o.value === id || o.label === id)?.label,
  });
};
