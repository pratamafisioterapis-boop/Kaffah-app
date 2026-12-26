import { supabase } from '@/lib/customSupabaseClient';
import { infoBagian, labelPencarian } from '@/lib/bagianDiagnosa';

// Home program terapis. Program yang berlaku = yang terakhir diatur: home program atau SOAP.
// Aturannya ada di server: patient_exercise_plan (supabase/migrations/20261224140000_home_program.sql).
export const EXERCISE_KEYS = ['exercises', 'exDose', 'exTimer', 'exType', 'exFreq'];

export const exerciseIdsOf = (pd) => {
  const ex = pd?.exercises;
  return ex && typeof ex === 'object' ? Object.keys(ex).filter((id) => ex[id]) : [];
};

export const programItemsOf = (pd) => exerciseIdsOf(pd).map((id) => ({
  id, dose: pd.exDose?.[id] || '', type: pd.exType?.[id], freq: pd.exFreq?.[id], timer: pd.exTimer?.[id],
}));

// { source: 'home' | 'soap', plan_data, prescribed_at, end_date, note, expired, by } atau null.
export const getCurrentProgram = async (patientId) => {
  const { data, error } = await supabase.rpc('therapist_get_home_program', { p_patient_id: patientId });
  return { data: data || null, error };
};

export const saveHomeProgram = ({ patientId, planData, endDate, note }) => supabase.rpc('therapist_save_home_program', {
  p_patient_id: patientId, p_plan: Object.fromEntries(EXERCISE_KEYS.map((k) => [k, planData?.[k] || {}])),
  p_end_date: endDate || null, p_note: note || null,
});

export const listHomeProgramPatients = async (therapistId, search) => {
  const { data, error } = await supabase.rpc('therapist_home_program_patients', { p_therapist_id: therapistId, p_search: search || null });
  return { data: data || [], error };
};

// Latihan pada plan_data SOAP diganti latihan home program; modalitas, target, dan catatan SOAP dibiarkan.
export const withHomeProgram = (planData, program) => ({
  ...(planData || {}), ...Object.fromEntries(EXERCISE_KEYS.map((k) => [k, program?.plan_data?.[k] || {}])),
});

// Diagnosa rekap terakhir yang berisi, dan bagian tubuh yang dipilih di SOAP terakhir: { diagnosa, region }. Diagnosa umum butuh bagiannya.
export const diagnosaTerakhir = async (patientId) => {
  const { data } = await supabase.from('daily_recaps').select('diagnosis_labels')
    .or(`actual_patient_id.eq.${patientId},and(actual_patient_id.is.null,patient_id.eq.${patientId})`).not('diagnosis_labels', 'is', null)
    .order('recap_date', { ascending: false }).limit(5);
  const diagnosa = (data || []).map((r) => (Array.isArray(r.diagnosis_labels) ? r.diagnosis_labels : []).filter((x) => typeof x === 'string' && x.trim())).find((l) => l.length) || [];
  if (!diagnosa.some(infoBagian)) return { diagnosa, region: null };
  const { data: soap } = await supabase.from('medical_records').select('diagnosis_region').eq('patient_id', patientId)
    .not('diagnosis_region', 'is', null).order('created_at', { ascending: false }).limit(1);
  return { diagnosa, region: soap?.[0]?.diagnosis_region };
};
/** Label untuk mencari saran latihan diagnosanya. */
export const labelDiagnosaTerakhir = (patientId) => diagnosaTerakhir(patientId).then((d) => labelPencarian(d.diagnosa, d.region));
