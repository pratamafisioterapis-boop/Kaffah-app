import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  fetchFollowUpFeedback, summarizeFollowUpFeedback, markFollowUpFeedbackHandled,
  OUTCOME_LABEL, OUTCOME_TONE,
} from '@/lib/followUpFeedback';

const dmy = (iso) => (iso
  ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', timeZone: 'Asia/Makassar' })
  : '');

const Stat = ({ label, value, tone = 'text-slate-900' }) => (
  <div className="rounded-app border border-slate-200 bg-white px-3 py-2">
    <div className={`text-xl font-bold ${tone}`}>{value}</div>
    <div className="text-xs text-slate-500">{label}</div>
  </div>
);

// Hasil follow-up WA untuk owner/admin: ringkasan dan daftar pasien yang masih sakit tapi belum
// punya jadwal. Panel ini hanya membaca; tidak ada pesan yang dikirim ke pasien dari sini.
const FollowUpFeedbackPanel = ({ days = 30 }) => {
  const [rows, setRows] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setRows(await fetchFollowUpFeedback({ days }));
  }, [days]);

  useEffect(() => { load(); }, [load]);

  const summary = useMemo(() => summarizeFollowUpFeedback(rows || []), [rows]);
  const attention = useMemo(() => (rows || []).filter((r) => r.needs_attention), [rows]);

  if (rows === null) {
    return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;
  }
  if (!rows.length) return null;

  const handle = async (row) => {
    setBusyId(row.id);
    try {
      await markFollowUpFeedbackHandled(row.id);
      toast({ title: 'Ditandai sudah ditangani', description: row.patient_name || '' });
      await load();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menandai', description: e.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3 rounded-app-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
      <div>
        <h3 className="font-semibold text-slate-900">Hasil follow-up WA · {days} hari terakhir</h3>
        <p className="text-xs text-slate-500">Dibaca otomatis dari balasan pasien. Tidak ada pesan yang dikirim dari sini.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={`Dibalas dari ${summary.terkirim} follow-up`} value={summary.dibalas} />
        <Stat label="Membaik" value={summary.membaik} tone="text-emerald-700" />
        <Stat label="Berhenti karena membaik" value={summary.berhenti_membaik} tone="text-emerald-700" />
        <Stat label="Berhenti padahal masih sakit" value={summary.berhenti_masih_sakit} tone="text-red-700" />
      </div>

      {attention.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-red-700">
            <AlertTriangle className="h-4 w-4" /> Masih sakit, belum ada jadwal ({attention.length})
          </div>
          <ul className="divide-y rounded-app border border-slate-200 bg-white text-sm">
            {attention.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-900">{r.patient_name || 'Pasien tidak dikenali'}</span>
                    {r.patient_rm && <span className="text-xs text-slate-500">{r.patient_rm}</span>}
                    {r.outcome && <Badge variant="outline" className={OUTCOME_TONE[r.outcome]}>{OUTCOME_LABEL[r.outcome]}</Badge>}
                    {r.pain_score != null && <Badge variant="outline" className={OUTCOME_TONE.memburuk}>NPRS {r.pain_score}/10</Badge>}
                  </div>
                  {r.ai_summary && <p className="text-slate-700">{r.ai_summary}</p>}
                  <p className="text-xs text-slate-400">
                    {[`Balas ${dmy(r.first_reply_at)}`, r.therapist_name, r.diagnosis_labels?.join(', ')].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => handle(r)} className="shrink-0">
                  {busyId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  <span className="ml-1">Sudah ditangani</span>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-emerald-700">Tidak ada pasien yang masih sakit tanpa jadwal.</p>
      )}
    </div>
  );
};

export default FollowUpFeedbackPanel;
