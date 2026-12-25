// Aturan wajib NPRS (skala nyeri 0-10) di SOAP.
// Aktif hanya bila owner menyalakan soap_first_settings.nprs_required DAN diagnosa yang dipilih
// ditandai operational_options.requires_nprs = true. Sebelum migrasi terpasang, keduanya tidak ada,
// jadi aturan ini diam (tidak memblokir apa pun).
import { supabase } from '@/lib/customSupabaseClient';
import { currentProgressVas } from '@/components/therapist/ObjectiveProgressUpdate';
import { nrsFromSubjective } from '@/lib/soapDictation';

// Membaca angka NPRS yang benar-benar diisi di Objective, mis. "NPRS : 6/10" atau "NPRS: (4)/10".
// Placeholder template "NPRS : (.....)/10" TIDAK dihitung.
const NPRS_RE = /NPRS\s*(?:\(\s*0\s*-\s*10\s*\))?[^\d\n(]{0,8}\(?\s*(\d{1,2})\s*\)?\s*\/\s*10/i;
export const objectiveNprs = (text) => {
  const m = String(text || '').match(NPRS_RE);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 0 && n <= 10 ? n : null;
};

export async function fetchNprsRequiredDiagnosisIds() {
  const { data, error } = await supabase
    .from('operational_options')
    .select('id')
    .eq('category', 'diagnosa')
    .eq('requires_nprs', true);
  if (error) return new Set(); // kolom belum ada: aturan tidak berlaku
  return new Set((data || []).map((r) => r.id));
}

/**
 * Menentukan apakah SOAP ini wajib NPRS dan apakah sudah terisi.
 * - Sesi pertama / diagnosa baru (continuation bukan 'same'): angka NPRS di Objective (atau di Subjective pada SOAP lama).
 * - Sesi lanjutan diagnosa sama: NPRS hari ini (baris "Update Kondisi: nyeri sekarang X/10").
 * - Diagnosa pasca operasi: pengukuran NPRS di daftar pengukuran.
 */
export function checkNprs({ enabled, requiredIds, diagnosis, continuation, subjective, objective, postopSelected, postopRows }) {
  const none = { required: false, missing: false, where: null };
  if (!enabled || !requiredIds?.size || !diagnosis?.length) return none;
  const needs = diagnosis.some((d) => requiredIds.has(d));
  if (!needs) return none;
  if (postopSelected) {
    const ok = (postopRows || []).some((r) => r.measure_code === 'nprs' && r.value != null);
    return { required: true, missing: !ok, where: 'postop' };
  }
  if (continuation === 'same') {
    return { required: true, missing: currentProgressVas(objective) === null, where: 'lanjutan' };
  }
  return { required: true, missing: (objectiveNprs(objective) ?? currentProgressVas(objective) ?? nrsFromSubjective(subjective)) === null, where: 'awal' };
}
