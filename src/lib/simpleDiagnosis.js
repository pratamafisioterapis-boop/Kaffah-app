import { supabase } from '@/lib/customSupabaseClient';

// ID diagnosa -> label, dari daftar diagnosa klinik (operational_options).
export const loadDiagnosisLabels = async (ids) => {
  if (!ids || ids.length === 0) return {};
  const { data } = await supabase.from('operational_options').select('id, label').in('id', ids);
  return Object.fromEntries((data || []).map((o) => [o.id, o.label]));
};
