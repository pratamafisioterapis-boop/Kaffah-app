import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, CheckCircle2, AlertTriangle, RefreshCw, Search } from 'lucide-react';
import PageHero from '@/components/shared/PageHero';
import {
  fetchFollowUpFeedback, summarizeFollowUpFeedback, markFollowUpFeedbackHandled,
  OUTCOME_LABEL, OUTCOME_TONE, SCHEDULE_LABEL,
} from '@/lib/followUpFeedback';

// Menu "Progres Pasien" (Clinic Management): rekap dan daftar semua balasan pasien atas
// follow-up WA, dibaca AI. Halaman ini hanya membaca; tidak ada pesan yang dikirim ke pasien.

const PERIODS = [30, 45, 90, 180];

const FILTERS = [
  { key: 'semua', label: 'Semua balasan' },
  { key: 'belum_balas', label: 'Belum membalas' },
  { key: 'membaik', label: 'Membaik' },
  { key: 'sama', label: 'Sama saja' },
  { key: 'memburuk', label: 'Memburuk' },
  { key: 'tidak_jelas', label: 'Tidak jelas' },
  { key: 'perlu', label: 'Masih sakit, belum ada jadwal' },
];

const dmy = (iso) => (iso
  ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Makassar' })
  : '');

const Stat = ({ label, value, tone = 'text-slate-900' }) => (
  <div className="rounded-app border border-slate-200 bg-white px-3 py-2">
    <div className={`text-xl font-bold ${tone}`}>{value}</div>
    <div className="text-xs text-slate-500">{label}</div>
  </div>
);

const matchesFilter = (r, key) => {
  switch (key) {
    case 'semua': return Boolean(r.first_reply_at);
    case 'perlu': return Boolean(r.needs_attention);
    case 'belum_balas': return !r.first_reply_at;
    default: return r.status === 'dianalisis' && r.outcome === key;
  }
};

const PatientProgressPage = () => {
  const [days, setDays] = useState(45);
  const [filter, setFilter] = useState('semua');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setRows(null);
    setRows(await fetchFollowUpFeedback({ days }));
  }, [days]);

  useEffect(() => { load(); }, [load]);

  const summary = useMemo(() => summarizeFollowUpFeedback(rows || []), [rows]);

  const counts = useMemo(() => {
    const c = {};
    for (const f of FILTERS) c[f.key] = (rows || []).filter((r) => matchesFilter(r, f.key)).length;
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows || [])
      .filter((r) => matchesFilter(r, filter))
      .filter((r) => !q || [r.patient_name, r.patient_rm, r.therapist_name, ...(r.diagnosis_labels || [])]
        .filter(Boolean).some((v) => String(v).toLowerCase().includes(q)))
      .sort((a, b) => String(b.first_reply_at || b.sent_at || '').localeCompare(String(a.first_reply_at || a.sent_at || '')));
  }, [rows, filter, query]);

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
    <div className="space-y-5">
      <PageHero
        image="/hero/clinara-patients-hero.webp"
        title="Progres"
        highlight="Pasien"
        description={<>Kondisi pasien dari balasan follow-up WA, dibaca otomatis. Tidak ada pesan yang dikirim dari sini.</>}
      />

      <div className="flex flex-wrap items-center justify-center gap-2">
        <div data-kseg="" className="flex gap-2">{PERIODS.map((d) => (
          <Button key={d} size="sm" variant={d === days ? 'default' : 'outline'} onClick={() => setDays(d)} aria-pressed={d === days}>
            {d} hari
          </Button>
        ))}</div>
        <Button size="sm" variant="outline" className="h-11 rounded-[14px] px-4" onClick={load} disabled={rows === null}>
          <RefreshCw className="h-4 w-4" /><span className="ml-1">Muat ulang</span>
        </Button>
      </div>

      {rows === null ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : !rows.length ? (
        <div className="rounded-app border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Belum ada follow-up WA yang tercatat dalam {days} hari terakhir.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label={`Dibalas dari ${summary.terkirim} follow-up`} value={summary.dibalas} />
            <Stat label="Membaik" value={summary.membaik} tone="text-emerald-700" />
            <Stat label="Sama saja" value={summary.sama} tone="text-amber-700" />
            <Stat label="Memburuk" value={summary.memburuk} tone="text-red-700" />
            <Stat label="Berhenti karena membaik" value={summary.berhenti_membaik} tone="text-emerald-700" />
            <Stat label="Berhenti padahal masih sakit" value={summary.berhenti_masih_sakit} tone="text-red-700" />
          </div>

          <div className="space-y-3 rounded-app-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
            <div data-kchips="rata" className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
              {FILTERS.map((f) => (
                <Button
                  key={f.key}
                  size="sm"
                  variant={f.key === filter ? 'default' : 'outline'}
                  onClick={() => setFilter(f.key)} aria-pressed={f.key === filter}
                  className={`h-8 text-xs ${f.key === 'perlu' ? 'col-span-2' : ''}`}
                >
                  {f.key === 'perlu' && <AlertTriangle className="mr-1 h-3.5 w-3.5" />}
                  {f.label}<span className="ml-1.5 tabular-nums opacity-70">{counts[f.key] || 0}</span>
                </Button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nama, RM, diagnosa"
                className="pl-8"
              />
            </div>

            {shown.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">Tidak ada pasien di daftar ini.</p>
            ) : (
              <ul className="divide-y rounded-app border border-slate-200 bg-white text-sm">
                {shown.map((r) => (
                  <li key={r.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-900">{r.patient_name || 'Pasien tidak dikenali'}</span>
                        {r.patient_rm && <span className="text-xs text-slate-500">{r.patient_rm}</span>}
                        {r.status === 'dianalisis' && r.outcome && (
                          <Badge variant="outline" className={OUTCOME_TONE[r.outcome]}>{OUTCOME_LABEL[r.outcome]}</Badge>
                        )}
                        {r.first_reply_at && r.status !== 'dianalisis' && (
                          <Badge variant="outline" className={OUTCOME_TONE.tidak_jelas}>Sedang dibaca</Badge>
                        )}
                        {r.pain_score != null && (
                          <Badge variant="outline" className={r.pain_score >= 4 ? OUTCOME_TONE.memburuk : OUTCOME_TONE.sama}>
                            NPRS {r.pain_score}/10
                          </Badge>
                        )}
                        {SCHEDULE_LABEL[r.wants_schedule] && (
                          <Badge variant="outline" className="border-sky-300 bg-sky-50 text-sky-700">{SCHEDULE_LABEL[r.wants_schedule]}</Badge>
                        )}
                        {r.needs_attention && (
                          <Badge variant="outline" className={OUTCOME_TONE.memburuk}>Belum ada jadwal</Badge>
                        )}
                        {r.handled_at && (
                          <Badge variant="outline" className={OUTCOME_TONE.membaik}>Sudah ditangani</Badge>
                        )}
                      </div>
                      {r.ai_summary && <p className="text-slate-700">{r.ai_summary}</p>}
                      {!r.ai_summary && r.reply_text && <p className="text-slate-600 italic">"{r.reply_text}"</p>}
                      <p className="text-xs text-slate-400">
                        {[
                          r.first_reply_at ? `Balas ${dmy(r.first_reply_at)}` : `Follow-up ${dmy(r.sent_at)}, belum dibalas`,
                          r.last_visit_date && `Kunjungan terakhir ${dmy(r.last_visit_date)}`,
                          r.therapist_name,
                          r.diagnosis_labels?.join(', '),
                          r.next_appointment_date && `Jadwal berikutnya ${dmy(r.next_appointment_date)}`,
                        ].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    {r.needs_attention && (
                      <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => handle(r)} className="shrink-0">
                        {busyId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        <span className="ml-1">Sudah ditangani</span>
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default PatientProgressPage;
