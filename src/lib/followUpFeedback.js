import { supabase } from '@/lib/customSupabaseClient';

// Balasan pasien atas pesan follow-up WA ("Bagaimana kondisi Anda setelah sesi fisioterapi...").
// Data dikumpulkan otomatis di server (tabel follow_up_feedback) dan dibaca AI.
// Semua fungsi di sini aman dipanggil walau migrasi belum terpasang: hasilnya kosong, bukan error.

export const OUTCOME_LABEL = {
  membaik: 'Membaik',
  sama: 'Sama saja',
  memburuk: 'Memburuk',
  tidak_jelas: 'Tidak jelas',
};

export const OUTCOME_TONE = {
  membaik: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  sama: 'border-amber-300 bg-amber-50 text-amber-700',
  memburuk: 'border-red-300 bg-red-50 text-red-700',
  tidak_jelas: 'border-slate-300 bg-slate-50 text-slate-600',
};

export const SCHEDULE_LABEL = {
  ya: 'Ingin jadwal lagi',
  tidak: 'Tidak ingin jadwal',
  belum_jelas: null,
};

export async function fetchFollowUpFeedback({ days = 30, patientId = null } = {}) {
  const { data, error } = await supabase.rpc('follow_up_feedback_list', {
    p_days: days,
    p_patient_id: patientId,
  });
  if (error) {
    // Fungsi belum ada (migrasi belum dipasang) atau tidak ada akses: tampilkan kosong.
    if (import.meta.env?.DEV) console.warn('follow_up_feedback_list:', error.message);
    return [];
  }
  return data || [];
}

// Ringkasan untuk owner/admin: berapa yang berhenti karena membaik vs. berhenti padahal masih sakit.
export function summarizeFollowUpFeedback(rows) {
  const s = {
    terkirim: rows.length,
    dibalas: 0,
    dianalisis: 0,
    membaik: 0,
    sama: 0,
    memburuk: 0,
    tidak_jelas: 0,
    ingin_jadwal: 0,
    berhenti_membaik: 0,
    berhenti_masih_sakit: 0,
    perlu_ditindak: 0,
  };
  for (const r of rows) {
    if (r.first_reply_at) s.dibalas += 1;
    if (r.status !== 'dianalisis') continue;
    s.dianalisis += 1;
    if (r.outcome && s[r.outcome] !== undefined) s[r.outcome] += 1;
    if (r.wants_schedule === 'ya') s.ingin_jadwal += 1;
    if (!r.booked_after_follow_up) {
      if (r.still_in_pain) s.berhenti_masih_sakit += 1;
      else if (r.outcome === 'membaik') s.berhenti_membaik += 1;
    }
    if (r.needs_attention) s.perlu_ditindak += 1;
  }
  return s;
}

export async function markFollowUpFeedbackHandled(id, note = '') {
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('follow_up_feedback')
    .update({
      handled_at: new Date().toISOString(),
      handled_by: auth?.user?.id || null,
      handled_note: note ? String(note).slice(0, 500) : null,
    })
    .eq('id', id);
  if (error) throw error;
}
