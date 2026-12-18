import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const dmy = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${y.slice(2)}`; };

// Keluhan nyeri (NRS + catatan) yang diisi pasien saat menandai latihan selesai di portal Clinara.
// Berlaku untuk semua pasien (tidak harus pasca-operasi). Tidak tampil bila belum ada isian.
const PatientPainFeedbackCard = ({ patientId }) => {
  const [rows, setRows] = useState([]);
  const [names, setNames] = useState({});

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.from('patient_exercise_logs')
        .select('exercise_id, done_on, pain_nrs, pain_note').eq('patient_id', patientId)
        .or('pain_nrs.not.is.null,pain_note.not.is.null').order('done_on', { ascending: false }).limit(15);
      const list = data || [];
      let map = {};
      const ids = [...new Set(list.map((r) => r.exercise_id))];
      if (ids.length) {
        const { data: ex } = await supabase.from('plan_exercises').select('id, name').in('id', ids);
        map = Object.fromEntries((ex || []).map((e) => [e.id, e.name]));
      }
      if (alive) { setRows(list); setNames(map); }
    })();
    return () => { alive = false; };
  }, [patientId]);

  if (!rows.length) return null;
  const high = rows.some((r) => r.pain_nrs >= 5 && r.done_on >= new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10));
  return (
    <Card className={`rounded-[24px] bg-white p-4 ${high ? 'border-red-300' : 'border-app-border'}`}>
      <div className="mb-2 font-medium text-slate-800">
        Keluhan nyeri saat latihan <span className="font-normal text-slate-500">· dari portal Clinara</span>
        {high && <Badge variant="outline" className="ml-2 border-red-300 bg-red-50 text-red-700">NRS ≥ 5 minggu ini</Badge>}
      </div>
      <ul className="divide-y rounded-app border text-sm">
        {rows.map((r) => (
          <li key={`${r.exercise_id}-${r.done_on}`} className="flex items-start justify-between gap-3 px-3 py-2">
            <span className="min-w-0">
              <span className="font-medium">{names[r.exercise_id] || r.exercise_id}</span>
              <span className="text-slate-500"> · {dmy(r.done_on)}</span>
              {r.pain_note && <span className="block text-slate-600">“{r.pain_note}”</span>}
            </span>
            {r.pain_nrs != null && (
              <Badge variant="outline" className={r.pain_nrs >= 5 ? 'border-red-300 bg-red-50 text-red-700' : r.pain_nrs >= 3 ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}>
                NRS {r.pain_nrs}/10
              </Badge>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
};

export default PatientPainFeedbackCard;
