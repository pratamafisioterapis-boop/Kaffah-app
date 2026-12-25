import { supabase } from '@/lib/customSupabaseClient';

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
