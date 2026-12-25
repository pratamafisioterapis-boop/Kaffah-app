import React, { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { attentionFlags, formatPostopAge, cleanProcedureName } from '@/lib/postop';
import { AlertTriangle, CheckCircle2, Loader2, ChevronRight } from 'lucide-react';

const LIMIT = 6;

// Dashboard lintas pasien: episode aktif yang perlu perhatian minggu ini
// (tidak latihan, belum diberi program, belum dijadwalkan, lama tidak diukur).
const PostopAttentionBoard = ({ data, today, onOpen, title = 'Perlu perhatian' }) => {
  const { episodes, lastMeasured, activity, nextVisit, loading } = data;
  const [all, setAll] = useState(false);

  const { rows, activeCount } = useMemo(() => {
    const act = episodes.filter((e) => e.status === 'active');
    const rs = act
      .map((e) => ({ e, flags: attentionFlags(e, { lastMeasured: lastMeasured[e.id], activity: activity[e.patient_id], nextVisit: nextVisit[e.patient_id], today }) }))
      .filter((r) => r.flags.length > 0)
      .sort((a, b) => {
        const la = Math.max(...a.flags.map((f) => f.level));
        const lb = Math.max(...b.flags.map((f) => f.level));
        return lb - la || b.flags.length - a.flags.length || a.e.surgery_date.localeCompare(b.e.surgery_date);
      });
    return { rows: rs, activeCount: act.length };
  }, [episodes, lastMeasured, activity, nextVisit, today]);

  if (loading) {
    return <Card className="flex justify-center rounded-[24px] p-6"><Loader2 className="h-5 w-5 animate-spin text-app-accent" /></Card>;
  }
  if (activeCount === 0) return null;

  const shown = all ? rows : rows.slice(0, LIMIT);
  return (
    <Card className="rounded-[24px] border-app-border bg-white p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium text-slate-800">
          <AlertTriangle className="h-4 w-4 text-amber-600" />{title}
        </div>
        <span className="text-xs text-slate-500">{rows.length} dari {activeCount} pasien aktif</span>
      </div>
      {rows.length === 0 ? (
        <div className="flex items-center gap-2 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />Semua pasien aktif terpantau: berlatih, terjadwal, dan diukur.
        </div>
      ) : (
        <ul className="divide-y">
          {shown.map(({ e, flags }) => (
            <li key={e.id}>
              <button type="button" onClick={() => onOpen(e.id)}
                className="flex w-full items-start justify-between gap-3 py-2.5 text-left hover:bg-app-soft/60">
                <div className="min-w-0">
                  <div className="font-medium text-slate-800">{e.patients?.full_name || '-'}</div>
                  <div className="text-xs text-slate-500">{cleanProcedureName(e.procedure_name)} · {formatPostopAge(e.surgery_date, today)} sejak operasi</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {flags.map((f) => (
                      <Badge key={f.key} variant="outline"
                        className={f.level >= 2 ? 'border-red-300 bg-red-50 text-red-700' : 'border-amber-300 bg-amber-50 text-amber-700'}>
                        {f.label}
                      </Badge>
                    ))}
                  </div>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > LIMIT && (
        <button type="button" className="mt-2 text-xs font-medium text-app-accent" onClick={() => setAll((v) => !v)}>
          {all ? 'Ringkas' : `Tampilkan semua (${rows.length})`}
        </button>
      )}
    </Card>
  );
};

export default PostopAttentionBoard;
