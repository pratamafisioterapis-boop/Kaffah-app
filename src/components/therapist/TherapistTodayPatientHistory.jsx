import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { differenceInCalendarDays } from 'date-fns';
import { getDailyRecaps, getPatientClinicalHistory, setDailyRecapStartTime, setDailyRecapEndTime } from '@/lib/api';
import { formatTime } from '@/lib/dateFormatHelpers';
import { cn } from '@/lib/utils';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, ChevronRight, CalendarCheck, Clock, Play, Square, Dumbbell, ClipboardList, QrCode } from 'lucide-react';
import PatientClinicalHistoryDrawer from './PatientClinicalHistoryDrawer';
import { lazyRetry } from '@/lib/lazyRetry';
import BarcodePortal from './BarcodePortal';
import { usePortalEnabled } from '@/hooks/usePortalEnabled';
import { Tanda } from './RingkasanPasien';
import { ambilSoapPasien, ringkasDariKunjungan } from '@/lib/ringkasanPasienApi';
import { tandaSingkat } from '@/lib/ringkasanPasien';
import { alamatFormSoap } from '@/lib/alamatSoap';

// Membawa komponen portal pasien; dimuat saat tombol Latihan ditekan supaya beranda tetap ringan.
const LatihanKlinik = React.lazy(lazyRetry(() => import('./latihanKlinik/LatihanKlinik'), 'LatihanKlinik'));

const TYPE_COLOR_PALETTE = [
  'bg-slate-50 text-slate-700 border-slate-200',
];

export const colorForLabel = (label) => {
  if (!label) return 'bg-slate-100 text-slate-600 border-slate-200';
  let hash = 0;
  for (let i = 0; i < label.length; i++) hash = (hash * 31 + label.charCodeAt(i)) % TYPE_COLOR_PALETTE.length;
  return TYPE_COLOR_PALETTE[Math.abs(hash) % TYPE_COLOR_PALETTE.length];
};

const getTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getPatientName = (recap) =>
  recap.actual_patients?.full_name || recap.patients?.full_name || recap.guest_name || 'Tanpa Nama';

const getPatientRM = (recap) =>
  recap.actual_patients?.medical_record_number || recap.patients?.medical_record_number || '-';

const getPatientId = (recap) => recap.actual_patient_id || recap.patient_id || null;

// Guest dikenali dari recap-nya, bukan namanya: dua guest bisa bernama sama.
const getPatientKey = (recap) => getPatientId(recap) || recap.id;

const getDiagnosisList = (recap) => {
  if (Array.isArray(recap.diagnosis)) return recap.diagnosis.filter(Boolean);
  return recap.diagnosis ? [recap.diagnosis] : [];
};

// Sesi yang dipakai tombol kartu: yang sedang berjalan, lalu yang belum selesai, lalu yang pertama.
const activeSessionOf = (p) => p.visits.find((v) => v.start_time && !v.end_time) || p.visits.find((v) => !v.end_time) || p.visits[0];

// Urutan kartu: sedang berlangsung, menunggu, selesai; di tiap kelompok menurut jam appointment.
const sessionRank = (v) => (v?.end_time ? 2 : v?.start_time ? 0 : 1);
const sessionTime = (v) => {
  const t = new Date(v?.appointment?.appointment_date || v?.start_time || NaN).getTime();
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
};
const bySession = (a, b) => {
  const x = activeSessionOf(a); const y = activeSessionOf(b);
  return sessionRank(x) - sessionRank(y) || sessionTime(x) - sessionTime(y);
};

// "3 hari lalu" up to a week, "2 minggu lalu" up to 4 weeks, "2 bulan lalu" beyond that.
const formatLastVisitGap = (lastDateStr, todayStr) => {
  if (!lastDateStr) return null;
  const days = differenceInCalendarDays(new Date(`${todayStr}T00:00:00`), new Date(`${lastDateStr}T00:00:00`));
  if (days <= 0) return null;
  if (days <= 7) return `${days} hari lalu`;
  if (days <= 28) return `${Math.max(1, Math.round(days / 7))} minggu lalu`;
  return `${Math.max(1, Math.round(days / 30))} bulan lalu`;
};

// Dashboard widget (matches the white rounded-app-lg card language used by
// TherapistMetrics / TherapistPerformanceWidget) that lets a therapist
// recognize the patients they're seeing today and jump into each one's
// cross-therapist diagnosis + SOAP history.
const TherapistTodayPatientHistory = ({ therapist }) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [recaps, setRecaps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [exercisePatient, setExercisePatient] = useState(null);
  const [portalPatient, setPortalPatient] = useState(null);
  const portalEnabled = usePortalEnabled();
  // patientId -> { lastVisitDate, fallbackDiagnosis, ringkas }
  const [enrichment, setEnrichment] = useState({});
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [filter, setFilter] = useState('all'); // all | wait | done

  const todayISO = getTodayISO();

  useEffect(() => {
    if (therapist?.id) fetchToday();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [therapist?.id]);

  const fetchToday = async () => {
    setLoading(true);
    const { data, error } = await getDailyRecaps({
      therapistId: therapist.id,
      startDate: todayISO,
      endDate: todayISO,
      limit: 'all',
      sort: { key: 'recap_date', direction: 'desc' },
    });

    if (error) {
      toast({ variant: 'destructive', title: 'Gagal memuat pasien hari ini', description: error.message });
      setRecaps([]);
    } else {
      setRecaps(data || []);
    }
    setLoading(false);
  };

  // Mulai / Akhiri Sesi — same API calls as the admin Daily Recap, with the
  // local row patched optimistically so the button flips immediately.
  const handleSession = async (e, recapId, kind) => {
    e.stopPropagation();
    if (!recapId) return;
    setActionLoadingId(recapId);
    try {
      const { error } = kind === 'start'
        ? await setDailyRecapStartTime(recapId)
        : await setDailyRecapEndTime(recapId);
      if (error) {
        toast({
          variant: 'destructive',
          title: kind === 'start' ? 'Gagal Memulai Sesi' : 'Gagal Mengakhiri Sesi',
          description: error.message || 'Terjadi kesalahan.',
        });
      } else {
        const nowISO = new Date().toISOString();
        toast({ title: kind === 'start' ? 'Sesi Dimulai' : 'Sesi Selesai' });
        setRecaps((prev) => prev.map((r) => (r.id === recapId
          ? { ...r, ...(kind === 'start' ? { start_time: nowISO } : { end_time: nowISO }) }
          : r)));
      }
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal', description: err.message });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Dedupe visits into one row per patient treated today.
  const todaysPatients = useMemo(() => {
    const map = new Map();
    recaps.forEach((r) => {
      const key = getPatientKey(r);
      if (!map.has(key)) {
        map.set(key, { key, patientId: getPatientId(r), name: getPatientName(r), rm: getPatientRM(r), visits: [] });
      }
      map.get(key).visits.push(r);
    });
    return Array.from(map.values());
  }, [recaps]);

  // Pasien dianggap selesai bila sesi aktifnya sudah diakhiri (sama dengan logika tombol Akhiri Sesi).
  const visiblePatients = useMemo(() => todaysPatients.filter((p) => {
    const session = activeSessionOf(p);
    const isDone = !!session?.end_time;
    return filter === 'all' || (filter === 'done' ? isDone : !isDone);
  }).sort(bySession), [todaysPatients, filter]);

  // For each real patient, look up their last visit before today so the
  // therapist can see "3 hari lalu" and — when today's session has no
  // diagnosis yet — fall back to the most recent diagnosis on record.
  useEffect(() => {
    const ids = todaysPatients.map((p) => p.patientId).filter(Boolean);
    if (ids.length === 0) {
      setEnrichment({});
      return;
    }
    let cancelled = false;
    (async () => {
      const soap = ambilSoapPasien(ids).catch(() => new Map());
      const results = await Promise.all(ids.map(async (id) => {
        const { data } = await getPatientClinicalHistory(id);
        const priorVisits = (data || []).filter((v) => v.recap_date !== todayISO);
        const lastPriorVisit = priorVisits[0] || null;
        const lastDiagnosedVisit = priorVisits.find((v) => getDiagnosisList(v).length > 0);
        return [id, {
          lastVisitDate: lastPriorVisit?.recap_date || null,
          fallbackDiagnosis: lastDiagnosedVisit ? getDiagnosisList(lastDiagnosedVisit) : [],
          ringkas: ringkasDariKunjungan((await soap).get(id), data, todayISO),
        }];
      }));
      if (!cancelled) setEnrichment(Object.fromEntries(results));
    })();
    return () => { cancelled = true; };
  }, [todaysPatients, todayISO]);

  return (
    <div className="flex flex-col overflow-hidden rounded-[18px] border border-app-border bg-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pb-3 pt-4 lg:px-5">
        <h3 className="text-[17px] font-extrabold text-app-ink">Pasien hari ini</h3>
        <div data-kseg="" className="grid flex-1 grid-flow-col auto-cols-fr gap-[3px] rounded-[11px] border border-app-border bg-[#F5F9FC] p-[3px] max-sm:basis-full sm:flex-none" role="group" aria-label="Filter pasien">
          {[['all', 'Semua'], ['wait', 'Menunggu'], ['done', 'Selesai']].map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)} aria-pressed={filter === k}
              className={cn('min-h-8 rounded-lg px-3 text-[13px] font-bold transition', filter === k ? 'bg-white text-app-ink shadow-[0_1px_3px_rgba(10,40,60,.2)]' : 'text-app-muted')}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="animate-spin w-5 h-5 text-app-accent-bright" /></div>
      ) : todaysPatients.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center px-5">
          <div className="w-10 h-10 rounded-app bg-slate-50 flex items-center justify-center mb-3">
            <CalendarCheck className="w-5 h-5 text-slate-300" />
          </div>
          <p className="text-xs font-medium text-slate-500">Belum ada pasien yang ditangani hari ini</p>
        </div>
      ) : (
        <div className="flex-1 space-y-2 overflow-y-auto px-4 pb-4 max-h-[34rem] lg:px-5">
          {visiblePatients.length === 0 && (
            <p className="py-6 text-center text-sm text-app-muted">Tidak ada pasien di filter ini.</p>
          )}
          {visiblePatients.map((p) => {
            const latestVisit = p.visits[0];
            const todaysDiagnosis = getDiagnosisList(latestVisit);
            const patientEnrichment = p.patientId ? enrichment[p.patientId] : null;
            const usingFallback = todaysDiagnosis.length === 0 && (patientEnrichment?.fallbackDiagnosis?.length > 0);
            const diagnosisList = usingFallback ? patientEnrichment.fallbackDiagnosis : todaysDiagnosis;
            const sessionRecap = activeSessionOf(p);
            const ringkas = patientEnrichment?.ringkas;
            const gapLabel = formatLastVisitGap(patientEnrichment?.lastVisitDate, todayISO);

            const stripe = sessionRecap?.end_time ? 'bg-[#1E8A5F]' : sessionRecap?.start_time ? 'bg-[#F2A93B]' : 'bg-[#DCE7EE]';

            const bukaKartu = () => (p.patientId
              ? setSelectedPatient({ id: p.patientId, name: p.name, rm: p.rm })
              : navigate(alamatFormSoap({ recapId: sessionRecap.id, hari: todayISO })));

            return (
              <div key={p.key} className="relative overflow-hidden rounded-[14px] border border-app-border bg-white py-1 pl-1 transition hover:-translate-y-0.5">
              <span className={cn('absolute inset-y-0 left-0 w-1', stripe)} aria-hidden="true" />
              <div
                role="button"
                tabIndex={0}
                onClick={bukaKartu}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bukaKartu(); } }}
                className="w-full flex items-center gap-3 px-2 py-3 rounded-app text-left transition-colors hover:bg-slate-50 cursor-pointer"
              >
                <div className="tv2-display w-10 h-10 rounded-xl bg-app-soft flex items-center justify-center text-app-accent font-extrabold text-[13.5px] shrink-0">
                  {p.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="font-semibold text-slate-800 text-sm break-words sm:truncate">{p.name}</p>
                    {p.visits.length > 1 && (
                      <span className="shrink-0 text-xs font-bold bg-app-accent/15 text-app-accent-hover px-1.5 py-0.5 rounded-full">
                        {p.visits.length}x
                      </span>
                    )}
                    {gapLabel && (
                      <span className="shrink-0 inline-flex items-center gap-0.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded-full">
                        <Clock className="w-2.5 h-2.5" /> {gapLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    <span className="text-xs text-slate-500">{p.patientId ? p.rm : 'Belum terdaftar'}</span>
                    {usingFallback && (
                      <span className="text-xs text-slate-500 italic">riwayat:</span>
                    )}
                    {diagnosisList.slice(0, 2).map((d, idx) => (
                      <span key={idx} className={cn('text-xs font-medium px-1.5 py-0.5 rounded-full border', colorForLabel(d))}>
                        {d}
                      </span>
                    ))}
                    {diagnosisList.length === 0 && (
                      <span className="text-xs text-slate-500 italic">Belum ada diagnosa</span>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
              </div>
              {ringkas && (
                <div className="space-y-2 px-2 pb-3">
                  {ringkas.keluhan && <p className="line-clamp-3 break-words text-sm leading-snug text-slate-800">{ringkas.keluhan.utama}</p>}
                  <div className="flex flex-wrap gap-1.5 empty:hidden [&>span]:shrink">{tandaSingkat(ringkas).map((t) => <Tanda key={t.teks} arah={t.arah}>{t.teks}</Tanda>)}</div>
                </div>
              )}
              {sessionRecap && (
                <div className="px-2 pb-2">
                  {!sessionRecap.start_time ? (
                    <button
                      type="button"
                      onClick={(e) => handleSession(e, sessionRecap.id, 'start')}
                      disabled={actionLoadingId === sessionRecap.id}
                      className="h-10 w-full text-xs font-medium text-white bg-app-accent hover:bg-app-accent-hover rounded-app-sm inline-flex items-center justify-center disabled:opacity-60"
                    >
                      {actionLoadingId === sessionRecap.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <><Play className="w-3 h-3 mr-1.5" />Mulai Sesi</>}
                    </button>
                  ) : !sessionRecap.end_time ? (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded border border-blue-100 shrink-0">{formatTime(new Date(sessionRecap.start_time))}</span>
                      <button
                        type="button"
                        onClick={(e) => handleSession(e, sessionRecap.id, 'end')}
                        disabled={actionLoadingId === sessionRecap.id}
                        className="h-10 flex-1 text-xs font-medium text-white bg-green-600 hover:bg-green-700 rounded-app-sm inline-flex items-center justify-center disabled:opacity-60"
                      >
                        {actionLoadingId === sessionRecap.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <><Square className="w-3 h-3 mr-1.5" />Akhiri Sesi</>}
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500 bg-slate-100 px-2 py-1 rounded border border-slate-200">
                      <span>{formatTime(new Date(sessionRecap.start_time))}</span>
                      <span className="text-slate-300">→</span>
                      <span>{formatTime(new Date(sessionRecap.end_time))}</span>
                      <span className="font-sans text-emerald-600 font-semibold ml-1">Selesai</span>
                    </div>
                  )}
                </div>
              )}
              {!p.patientId && (
                <div className="flex px-2 pb-2">
                  <button
                    type="button"
                    onClick={bukaKartu}
                    className="h-10 flex-1 text-xs font-medium text-app-accent border border-app-accent/30 hover:bg-app-soft rounded-app-sm inline-flex items-center justify-center"
                  >
                    <ClipboardList className="w-3 h-3 mr-1.5" />SOAP
                  </button>
                </div>
              )}
              {p.patientId && (
                <div className="flex gap-2 px-2 pb-2">
                  {ringkas && (
                    <button
                      type="button"
                      onClick={() => setSelectedPatient({ id: p.patientId, name: p.name, rm: p.rm })}
                      className="h-10 flex-1 text-xs font-medium text-app-accent border border-app-accent/30 hover:bg-app-soft rounded-app-sm inline-flex items-center justify-center"
                    >
                      <ClipboardList className="w-3 h-3 mr-1.5" />Ringkasan
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setExercisePatient({ id: p.patientId, name: p.name })}
                    className="h-10 flex-1 text-xs font-medium text-app-accent border border-app-accent/30 hover:bg-app-soft rounded-app-sm inline-flex items-center justify-center"
                  >
                    <Dumbbell className="w-3 h-3 mr-1.5" />Latihan
                  </button>
                  {portalEnabled && (
                    <button
                      type="button"
                      aria-label={`Barcode portal ${p.name}`}
                      onClick={() => setPortalPatient({ id: p.patientId, name: p.name })}
                      className="h-10 flex-1 text-xs font-medium text-app-accent border border-app-accent/30 hover:bg-app-soft rounded-app-sm inline-flex items-center justify-center"
                    >
                      <QrCode className="w-3 h-3 mr-1.5" />Portal
                    </button>
                  )}
                </div>
              )}
              </div>
            );
          })}
        </div>
      )}


      {exercisePatient && <Suspense fallback={null}><LatihanKlinik key={exercisePatient.id} patient={exercisePatient} onClose={() => setExercisePatient(null)} /></Suspense>}
      <BarcodePortal pasien={portalPatient} onTutup={() => setPortalPatient(null)} />

      <PatientClinicalHistoryDrawer
        isOpen={!!selectedPatient}
        onClose={() => setSelectedPatient(null)}
        patient={selectedPatient}
        currentTherapist={therapist}
        todayISO={todayISO}
      />
    </div>
  );
};

export default TherapistTodayPatientHistory;
