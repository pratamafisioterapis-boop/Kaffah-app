import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { addDaysIso } from '@/lib/simpleMode';

// Data ringkasan lintas pasien untuk klinik pasca operasi: episode, tanggal ukur terakhir,
// aktivitas latihan (sesi klinik + centang Clinara), dan kunjungan terjadwal berikutnya.
export const usePostopOverview = (clinicId, today) => {
  const [state, setState] = useState({
    episodes: [], lastMeasured: {}, activity: {}, nextVisit: {}, loading: !!clinicId, error: null,
  });

  const reload = useCallback(async () => {
    if (!clinicId) { setState((s) => ({ ...s, loading: false })); return; }
    setState((s) => ({ ...s, loading: true, error: null }));
    const { data, error } = await supabase
      .from('postop_episodes')
      .select('*, patients(full_name, medical_record_number)')
      .eq('clinic_id', clinicId)
      .order('surgery_date', { ascending: false });
    if (error) { setState((s) => ({ ...s, loading: false, error })); return; }
    const episodes = data || [];

    const lastMeasured = {};
    const ids = episodes.map((e) => e.id);
    if (ids.length) {
      const { data: ms } = await supabase.from('postop_measurements').select('episode_id, measured_at').in('episode_id', ids);
      (ms || []).forEach((m) => {
        if (!lastMeasured[m.episode_id] || m.measured_at > lastMeasured[m.episode_id]) lastMeasured[m.episode_id] = m.measured_at;
      });
    }

    // Aktivitas latihan per pasien: sesi di klinik (rekam medis berisi latihan) dan centang Clinara.
    const activity = {};
    const nextVisit = {};
    const active = episodes.filter((e) => e.status === 'active');
    const pids = [...new Set(active.map((e) => e.patient_id))];
    if (pids.length) {
      const minSurgery = active.reduce((m, e) => (e.surgery_date < m ? e.surgery_date : m), active[0].surgery_date);
      const [recRes, logRes, visRes, homeRes] = await Promise.all([
        supabase.from('medical_records').select('patient_id, created_at, exercises:plan_data->exercises')
          .in('patient_id', pids).gte('created_at', `${minSurgery}T00:00:00`).order('created_at', { ascending: false }).limit(2000),
        supabase.from('patient_exercise_logs').select('patient_id, done_on')
          .in('patient_id', pids).eq('is_done', true).gte('done_on', addDaysIso(today, -45)).limit(5000),
        supabase.from('daily_recaps').select('patient_id, recap_date')
          .eq('clinic_id', clinicId).in('patient_id', pids).gte('recap_date', today).order('recap_date').limit(2000),
        supabase.from('patient_home_programs').select('patient_id, created_at, exercises:plan_data->exercises')
          .in('patient_id', pids).gte('created_at', `${minSurgery}T00:00:00`).order('created_at', { ascending: false }).limit(2000),
      ]);
      pids.forEach((id) => { activity[id] = { program: null, clinic: null, portal: null }; });
      (recRes.data || []).forEach((r) => {
        const ex = r.exercises;
        if (!ex || typeof ex !== 'object' || !Object.values(ex).some(Boolean)) return;
        const d = String(r.created_at).slice(0, 10);
        const a = activity[r.patient_id];
        if (!a.clinic || d > a.clinic) a.clinic = d;
        if (!a.program || d > a.program) a.program = d;
      });
      (homeRes.data || []).forEach((r) => {
        const a = activity[r.patient_id];
        const d = String(r.created_at).slice(0, 10);
        if (Object.values(r.exercises || {}).some(Boolean) && (!a.program || d > a.program)) a.program = d;
      });
      (logRes.data || []).forEach((l) => {
        const a = activity[l.patient_id];
        if (a && (!a.portal || l.done_on > a.portal)) a.portal = l.done_on;
      });
      (visRes.data || []).forEach((v) => {
        if (!nextVisit[v.patient_id] || v.recap_date < nextVisit[v.patient_id]) nextVisit[v.patient_id] = v.recap_date;
      });
    }
    setState({ episodes, lastMeasured, activity, nextVisit, loading: false, error: null });
  }, [clinicId, today]);

  useEffect(() => { reload(); }, [reload]);

  return { ...state, reload };
};
