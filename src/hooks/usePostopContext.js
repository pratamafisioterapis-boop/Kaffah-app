import { useEffect, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { todayWita } from '@/lib/soapFirst';
import { weeksSince, suggestPhaseKey } from '@/lib/postop';

// Konteks pasca operasi pasien untuk SOAP: prosedur dan fase saat ini.
// Fase = fase aktual yang ditetapkan terapis; bila belum ada, fase menurut jadwal (perkiraan).
// Hasil null bila pasien tidak punya episode pasca operasi aktif.
export const usePostopContext = (patientId, enabled = true) => {
  const [ctx, setCtx] = useState(null);

  useEffect(() => {
    if (!enabled || !patientId) { setCtx(null); return undefined; }
    let alive = true;
    (async () => {
      const { data: eps } = await supabase.from('postop_episodes')
        .select('id, clinic_id, procedure_code, procedure_name, surgery_date, phase_key, template_id')
        .eq('patient_id', patientId).eq('status', 'active')
        .order('surgery_date', { ascending: false }).limit(1);
      const ep = eps?.[0];
      if (!ep) { if (alive) setCtx(null); return; }
      const { data: tpls } = await supabase.from('postop_protocol_templates')
        .select('id, clinic_id, phases').eq('procedure_code', ep.procedure_code).eq('is_active', true);
      const list = tpls || [];
      const tpl = list.find((t) => t.id === ep.template_id)
        || list.find((t) => t.clinic_id === ep.clinic_id)
        || list.find((t) => t.clinic_id == null);
      const phases = Array.isArray(tpl?.phases) ? tpl.phases : [];
      const key = ep.phase_key || suggestPhaseKey(phases, weeksSince(ep.surgery_date, todayWita()));
      const phase = phases.find((p) => p.key === key);
      if (!alive) return;
      setCtx({
        procedureCode: ep.procedure_code === 'other' ? null : ep.procedure_code,
        procedureName: ep.procedure_name,
        phaseKey: key || null,
        phaseLabel: phase?.label || null,
        fromSchedule: !ep.phase_key && !!key,
      });
    })();
    return () => { alive = false; };
  }, [patientId, enabled]);

  return ctx;
};
