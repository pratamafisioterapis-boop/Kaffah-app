import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  fetchFollowUpFeedback, OUTCOME_LABEL, OUTCOME_TONE, SCHEDULE_LABEL,
} from '@/lib/followUpFeedback';

const dmy = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'Asia/Makassar' });
};

// Catatan progres dari balasan pasien atas follow-up WA, untuk profil pasien (terapis/admin).
// Tidak tampil bila belum ada balasan yang dicatat, kecuali showEmpty (tampil satu baris keterangan).
const FollowUpProgressCard = ({ patientId, compact = false, showEmpty = false }) => {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!patientId) return undefined;
    fetchFollowUpFeedback({ days: 365, patientId }).then((list) => {
      if (alive) { setRows(list.filter((r) => r.first_reply_at)); setLoaded(true); }
    });
    return () => { alive = false; };
  }, [patientId]);

  if (!rows.length) {
    if (!showEmpty || !loaded) return null;
    return (
      <div className="rounded-app border border-dashed border-app-border px-3 py-2 text-sm text-slate-500">
        <span className="font-medium text-slate-700">Progres dari follow-up WA:</span> belum ada balasan pasien yang tercatat.
      </div>
    );
  }
  const latest = rows[0];
  const attention = latest.needs_attention;

  return (
    <Card className={`rounded-[24px] bg-white p-4 ${attention ? 'border-red-300' : 'border-app-border'}`}>
      <div className="mb-2 font-medium text-slate-800">
        Progres dari follow-up WA <span className="font-normal text-slate-500">· balasan pasien</span>
        {attention && (
          <Badge variant="outline" className="ml-2 border-red-300 bg-red-50 text-red-700">Masih sakit, belum ada jadwal</Badge>
        )}
      </div>
      <ul className="divide-y rounded-app border text-sm">
        {(compact ? rows.slice(0, 2) : rows.slice(0, 6)).map((r) => (
          <li key={r.id} className="space-y-1 px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500">{dmy(r.first_reply_at)}</span>
              {r.status === 'dianalisis' && r.outcome && (
                <Badge variant="outline" className={OUTCOME_TONE[r.outcome]}>{OUTCOME_LABEL[r.outcome]}</Badge>
              )}
              {r.pain_score != null && (
                <Badge variant="outline" className={r.pain_score >= 5 ? OUTCOME_TONE.memburuk : r.pain_score >= 3 ? OUTCOME_TONE.sama : OUTCOME_TONE.membaik}>
                  NPRS {r.pain_score}/10
                </Badge>
              )}
              {SCHEDULE_LABEL[r.wants_schedule] && (
                <Badge variant="outline" className="border-sky-300 bg-sky-50 text-sky-700">{SCHEDULE_LABEL[r.wants_schedule]}</Badge>
              )}
              {r.status !== 'dianalisis' && (
                <Badge variant="outline" className="border-slate-300 bg-slate-50 text-slate-600">Belum dibaca AI</Badge>
              )}
            </div>
            {r.ai_summary && <p className="text-slate-700">{r.ai_summary}</p>}
            {!compact && r.reply_text && (
              <details className="text-xs text-slate-500">
                <summary className="cursor-pointer">Lihat balasan asli</summary>
                <p className="mt-1 whitespace-pre-line">{r.reply_text}</p>
              </details>
            )}
            <p className="text-xs text-slate-400">
              {[r.therapist_name && `Terapis: ${r.therapist_name}`, r.last_visit_date && `kunjungan terakhir ${dmy(r.last_visit_date)}`, r.shared_phone && 'nomor dipakai bersama']
                .filter(Boolean).join(' · ')}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
};

export default FollowUpProgressCard;
