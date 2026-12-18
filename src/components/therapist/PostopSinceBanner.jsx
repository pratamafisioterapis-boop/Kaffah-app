import React, { useEffect, useState } from 'react';
import { Bone } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { todayWita } from '@/lib/soapFirst';
import { formatSinceSurgery, REGIONS, LATERALITY_OPTIONS, cleanProcedureName } from '@/lib/postop';
import { shortDate } from '@/lib/simpleMode';

// Catatan di form SOAP: sudah berapa lama pasien menjalani operasi (minggu dan bulan).
// Tidak tampil bila pasien tidak punya episode pasca operasi aktif.
const PostopSinceBanner = ({ patientId, className = '' }) => {
  const [episodes, setEpisodes] = useState([]);
  const today = todayWita();

  useEffect(() => {
    if (!patientId) { setEpisodes([]); return undefined; }
    let alive = true;
    supabase.from('postop_episodes')
      .select('id, procedure_name, region, laterality, surgery_date, surgeon_restrictions')
      .eq('patient_id', patientId).eq('status', 'active').order('surgery_date', { ascending: false })
      .then(({ data }) => { if (alive) setEpisodes(data || []); });
    return () => { alive = false; };
  }, [patientId]);

  if (episodes.length === 0) return null;

  return (
    <div className={`space-y-2 ${className}`}>
      {episodes.map((e) => {
        const since = formatSinceSurgery(e.surgery_date, today);
        const side = LATERALITY_OPTIONS.find((o) => o.value === e.laterality)?.label;
        const region = REGIONS.find((r) => r.key === e.region)?.label;
        return (
          <div key={e.id} className="flex items-start gap-2 rounded-app border border-sky-200 bg-sky-50 px-3 py-2.5 text-sky-900">
            <Bone className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-xs leading-relaxed">
              <span className="font-semibold">Pasca operasi:</span> {cleanProcedureName(e.procedure_name)}
              {(side || region) && <> ({[region, side].filter(Boolean).join(', ')})</>}
              {' · '}<strong>{since.text}</strong> sejak operasi, tanggal {shortDate(e.surgery_date)}.
              {e.surgeon_restrictions && <> <span className="font-semibold">Restriksi operator:</span> {e.surgeon_restrictions}</>}
            </p>
          </div>
        );
      })}
    </div>
  );
};

export default PostopSinceBanner;
