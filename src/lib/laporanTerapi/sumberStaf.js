import { supabase } from '@/lib/customSupabaseClient';
import { getOperationalOptionsByCategory, getPatientClinicalHistory, getEducationForDiagnoses, getCaseExplanationForDiagnoses, getPlanExercisesByIds } from '@/lib/api';
import { getExerciseImages } from '@/lib/exerciseImages';
import { isValidUUID } from '@/lib/utils';

// Data laporan dari akun staf yang sedang masuk (aturan akses klinik berlaku). Bentuknya: sumber di buatPdf.js.
export const sumberStaf = (rec, patient) => ({
  pasien: async () => (patient?.phone !== undefined && patient?.full_name
    ? patient
    : (await supabase.from('patients').select('id, full_name, phone').eq('id', rec.patient_id).maybeSingle()).data),
  recap: async () => (rec.daily_recap_id && isValidUUID(rec.daily_recap_id)
    ? (await supabase.from('daily_recaps').select('recap_date, diagnosis').eq('id', rec.daily_recap_id).maybeSingle()).data : null) || rec.daily_recap || null,
  opsiDiagnosa: async () => (await getOperationalOptionsByCategory('diagnosa')).data,
  terapis: async () => rec.therapist_name
    || (rec.created_by && (await supabase.from('physiotherapists').select('name').eq('user_id', rec.created_by).maybeSingle()).data?.name) || '',
  edukasi: async (kunci) => (await getEducationForDiagnoses(kunci)).data,
  penjelasan: async (diagnosa) => (await getCaseExplanationForDiagnoses(diagnosa)).data,
  latihan: async (ids) => (await getPlanExercisesByIds(ids)).data,
  gambarLatihan: getExerciseImages,
  riwayat: async () => {
    const [soap, visits] = await Promise.all([
      supabase.from('medical_records').select('id, subjective, objective, soap_continuation, created_at, daily_recap_id, aktivitas:plan_data->aktivitas')
        .eq('patient_id', rec.patient_id).order('created_at', { ascending: false }).limit(200),
      getPatientClinicalHistory(rec.patient_id),
    ]);
    if (soap.error) throw soap.error;
    if (visits.error) throw visits.error;
    return { soap: soap.data, kunjungan: visits.data };
  },
  setelah: async () => (await supabase.from('soap_setelah_terapi').select('nyeri, utama, sistolik, diastolik, temuan').eq('medical_record_id', rec.id).maybeSingle()).data,
  vital: async () => (rec.daily_recap_id && isValidUUID(rec.daily_recap_id)
    ? (await supabase.from('recap_vital_signs').select('systolic, diastolic').eq('recap_id', rec.daily_recap_id).maybeSingle()).data : null),
});
