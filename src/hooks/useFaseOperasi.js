import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { pickTemplate } from '@/lib/postop';
import { syaratFase } from '@/lib/buktiFase';

const KOSONG = [];

/** Fase protokol untuk satu kasus operasi: { fase, status: 'tidak' | 'memuat' | 'gagal' | 'siap', ulang }. 'tidak' = syaratnya belum ada. */
export const useFaseOperasi = (kode, episode) => {
  const [hasil, setHasil] = useState({ kode: null, fase: KOSONG, gagal: false });
  const [ke, setKe] = useState(0);
  const pakai = syaratFase(kode) ? kode : null;
  const { id, clinic_id: clinicId, template_id: templateId, custom_phases: khusus } = episode || {};
  useEffect(() => {
    if (!pakai) return undefined;
    if (Array.isArray(khusus) && khusus.length > 1) { setHasil({ kode: pakai, fase: khusus, gagal: false }); return undefined; }
    let batal = false;
    supabase.from('postop_protocol_templates').select('id, clinic_id, procedure_code, phases').eq('procedure_code', pakai).eq('is_active', true)
      .then(({ data, error }) => {
        if (batal) return;
        const fase = pickTemplate(data || [], { procedure_code: pakai, clinic_id: clinicId, template_id: templateId })?.phases || KOSONG;
        setHasil({ kode: pakai, fase, gagal: !!error || fase.length < 2 });
      });
    return () => { batal = true; };
  }, [pakai, id, clinicId, templateId, khusus, ke]);
  const ulang = useCallback(() => { setHasil({ kode: null, fase: KOSONG, gagal: false }); setKe((n) => n + 1); }, []);
  const status = !pakai ? 'tidak' : hasil.kode !== pakai ? 'memuat' : hasil.gagal ? 'gagal' : 'siap';
  return { fase: status === 'siap' ? hasil.fase : KOSONG, status, ulang };
};
