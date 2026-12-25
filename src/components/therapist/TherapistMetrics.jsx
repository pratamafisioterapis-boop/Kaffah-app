import React, { useState, useEffect } from 'react';
import {
  Users,
  Calendar,
  Target,
  AlertCircle,
  Ban,
  CalendarDays,
  Lightbulb,
  Umbrella,
  Briefcase,
  Stethoscope,
  FileText,
  GraduationCap
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { getTherapistRecaps, getTherapistTargetProgress, getActiveTherapistTarget, getAppointments, getTherapistAnnualLeaveBalance, getTherapistTimeOff, getTherapistExtraShifts, getTherapistApprovedSundaySwaps } from '@/lib/api';
import { getUnfilledSOAPVisits } from '@/lib/therapistDataUtils';
import { format, startOfMonth, endOfMonth, subDays, eachDayOfInterval, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import { cn, getTherapistPeriodRange } from '@/lib/utils';


// Kartu statistik seragam: tinggi sama per baris, bar progres selalu menempel di bawah.
const StatCard = ({
  label, value, sub, Icon, iconBox, iconColor, onClick, className,
  tone, surface, labelColor, valueColor,
  progress, barTrack, barColor
}) => {
  const danger = tone === 'danger';
  const interactive = typeof onClick === 'function';
  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={interactive ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      className={cn(
        "rounded-app-lg border shadow-sm p-4 flex flex-col h-full min-w-0 transition-shadow [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-md",
        interactive && "cursor-pointer",
        surface || (danger ? "bg-rose-50 border-rose-200" : "bg-white border-slate-100"),
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn(
          "text-[11px] font-semibold uppercase tracking-wider truncate",
          labelColor || (danger ? "text-rose-400" : "text-slate-500")
        )}>
          {label}
        </span>
        <div className={cn("w-10 h-10 shrink-0 rounded-app flex items-center justify-center", iconBox)}>
          <Icon className={cn("w-5 h-5", iconColor)} />
        </div>
      </div>
      <div className="mt-3 flex-1">
        <p className={cn("text-3xl font-bold leading-none tabular-nums", valueColor || (danger ? "text-rose-700" : "text-slate-900"))}>
          {value}
        </p>
        <p className={cn("text-[13px] mt-1.5 leading-snug", danger ? "text-rose-500" : "text-slate-500")}>{sub}</p>
      </div>
      {progress !== undefined && (
        <div className={cn("mt-3 h-1.5 w-full rounded-full overflow-hidden", barTrack)}>
          <div className={cn("h-full rounded-full transition-[width] duration-300", barColor)} style={{ width: `${progress}%` }} />
        </div>
      )}
    </div>
  );
};

const TherapistMetrics = ({ therapist, userId, today = null }) => {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState({
    totalPatients: 0,
    todayAppointments: 0,
    monthlyVisitsCalculated: 0,
    monthlyVisitsTotal: 0,
    targetVisits: 0,
    targetVisitsProgress: 0,
    unfilledSoapCount: 0,
    olderUnfilledSoap: 0,
    activeTargetPeriod: null,
    excludedTypes: [],
    targetStatus: null,
    annualLeaveRemaining: 0,
    annualLeaveQuota: 0,
    annualLeaveEntries: [],
    workDays: 0,
    izinEntries: [],
    swapEntries: [],
    workDayList: [],
    absence: { cuti: 0, izin: 0, sakit: 0, training: 0 }
  });
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [izinDialogOpen, setIzinDialogOpen] = useState(false);
  const [swapDialogOpen, setSwapDialogOpen] = useState(false);
  const [workDialogOpen, setWorkDialogOpen] = useState(false);
  const [activePeriod, setActivePeriod] = useState({ start: null, end: null });

  useEffect(() => {
    if (therapist?.id && userId) {
      loadMetrics();
    }
  }, [therapist, userId]);

  const loadMetrics = async () => {
    try {
      const now = new Date();

const todayISO = format(
  now,
  'yyyy-MM-dd'
);

const startMonth = format(
  startOfMonth(now),
  'yyyy-MM-dd'
);

const endMonth = format(
  endOfMonth(now),
  'yyyy-MM-dd'
);


const { startDate: startPeriod, endDate: endPeriod } = getTherapistPeriodRange(therapist, now);

const startCustom = format(startPeriod, 'yyyy-MM-dd');
const endCustom = format(endPeriod, 'yyyy-MM-dd');
setActivePeriod({ start: startPeriod, end: endPeriod });

const [
  recapsRes,
  activeTargetRes,
  unfilledRes,
  patientTypeRes,
  todayAppointmentsRes,
  leaveBalanceRes,
  timeOffRes,
  extraShiftRes,
  swapsRes,
  olderUnfilledRes
] = await Promise.all([
  getTherapistRecaps(therapist.id, { startDate: startMonth, endDate: endMonth }),
  getActiveTherapistTarget(therapist.id),  // ← pakai therapist.id bukan userId
  getUnfilledSOAPVisits(null, therapist.id, startCustom, endCustom),
  getTherapistRecaps(therapist.id, { startDate: startCustom, endDate: endCustom }),
  getAppointments({ date: todayISO, therapistId: therapist.id }),
  getTherapistAnnualLeaveBalance(therapist.id),
  getTherapistTimeOff(therapist.id),
  getTherapistExtraShifts(therapist.id),
  getTherapistApprovedSundaySwaps(therapist.id),
  getUnfilledSOAPVisits(null, therapist.id, startCustom, format(subDays(now, 1), 'yyyy-MM-dd'))
]);

// Fetch target progress setelah dapat activeTarget (perlu start_date & end_date dulu)
const activeTarget = activeTargetRes?.data;
const targetProgressRes = activeTarget
  ? await getTherapistTargetProgress(therapist.id, activeTarget.start_date, activeTarget.end_date)
  : { data: null };

const rawMonthlyRecaps = recapsRes.data || [];
      const periodRecaps = patientTypeRes.data || [];

      const unfilledCount = Number(unfilledRes?.count ?? 0);
      const allPatientsCount = periodRecaps.length;
      const todayAppointmentsCount = (todayAppointmentsRes?.data || [])
        .filter(a => a.status !== 'cancelled').length;

      // Gunakan hasil targetProgressRes yang sudah di-fetch sebelumnya (tidak fetch ulang)
      let targetInfo = {
        targetVisits: 0,
        monthlyVisitsCalculated: 0,
        progress: 0,
        period: null,
        excluded: [],
        status: null
      };

      const progressData = targetProgressRes?.data;
      if (progressData) {
        targetInfo = {
          targetVisits: progressData.target_visits || 0,
          monthlyVisitsCalculated: progressData.actual_visits || 0,
          progress: progressData.achievement_percentage || 0,
          period: { start: progressData.start_date, end: progressData.end_date },
          excluded: progressData.excluded_patient_types || [],
          status: progressData.status || null
        };
      }
      // Hari kerja & ketidakhadiran pada periode (libur mingguan tidak dihitung hari kerja)
      const periodDays = eachDayOfInterval({ start: startPeriod, end: endPeriod }).map(d => format(d, 'yyyy-MM-dd'));
      const periodSet = new Set(periodDays);
      const liburDates = new Set();
      const absentByCategory = { cuti: new Set(), izin: new Set(), sakit: new Set(), training: new Set() };
      const categoryOf = { annual: 'cuti', sick: 'sakit', training: 'training', personal: 'izin', other: 'izin' };
      const izinEntries = [];
      const swapEntries = [];
      const swaps = swapsRes?.data || [];
      const swapById = new Map(swaps.map(w => [w.id, w]));
      const swapByTimeOff = new Map(swaps.filter(w => w.time_off_id).map(w => [w.time_off_id, w]));
      (timeOffRes?.data || []).forEach(t => {
        // Tukar jadwal Minggu: hari tidak masuk dihitung libur (bukan izin); gantinya ada shift tambahan.
        const isSwapOff = !t.start_time && (t.reason || '').trim().startsWith('Tukar jadwal Minggu');
        // Hanya tukar jadwal yang diajukan terapis ini; hari masuk sebagai pengganti rekan tidak dihitung di sini.
        if (isSwapOff && periodSet.has(t.start_date)) {
          swapEntries.push({ id: `off-${t.id}`, date: t.start_date, partner: swapByTimeOff.get(t.id)?.substitute_name, note: t.reason });
        }
        const isLiburEntry = isSwapOff || t.leave_type === 'weekly_off' || (t.reason || '').trim().startsWith('Libur');
        if (!isLiburEntry && (categoryOf[t.leave_type] || 'izin') === 'izin'
          && t.end_date >= startCustom && t.start_date <= endCustom) {
          izinEntries.push(t);
        }
        if (t.start_time) return; // izin parsial (jam tertentu) tidak menghilangkan satu hari penuh
        const isLibur = isSwapOff || t.leave_type === 'weekly_off' || (t.reason || '').trim().startsWith('Libur');
        const cat = categoryOf[t.leave_type] || 'izin';
        eachDayOfInterval({ start: parseISO(t.start_date), end: parseISO(t.end_date) }).forEach(d => {
          const key = format(d, 'yyyy-MM-dd');
          if (!periodSet.has(key)) return;
          if (isLibur) liburDates.add(key);
          else absentByCategory[cat].add(key);
        });
      });
      Object.values(absentByCategory).forEach(set => set.forEach(k => liburDates.delete(k)));
      // Hari libur yang diganti kerja (pengganti izin seharian) dihitung hari kerja.
      // Pengganti izin parsial tidak: hari izin parsialnya sudah dihitung hari kerja.
      const extraByDate = new Map();
      (extraShiftRes?.data || []).forEach(e => {
        if (periodSet.has(e.shift_date)) extraByDate.set(e.shift_date, e);
        if (!e.replaces_partial_leave && periodSet.has(e.shift_date)) liburDates.delete(e.shift_date);
      });
      const workDays = periodDays.length - liburDates.size;

      // Daftar tanggal kerja + penanda (izin/cuti/sakit/training, tukar jadwal, pengganti jadwal)
      const catLabel = { cuti: 'Cuti', izin: 'Izin', sakit: 'Sakit', training: 'Training' };
      const workDayList = periodDays.filter(k => !liburDates.has(k)).map(k => {
        const tags = [];
        Object.entries(absentByCategory).forEach(([cat, set]) => {
          if (set.has(k)) tags.push({ kind: 'absen', text: catLabel[cat] });
        });
        const ex = extraByDate.get(k);
        if (ex && !ex.replaces_partial_leave) {
          if (ex.sunday_swap_id) {
            const partner = swapById.get(ex.sunday_swap_id)?.therapist_name;
            tags.push({ kind: 'swap', text: partner ? `Tukar jadwal – menggantikan ${partner}` : 'Tukar jadwal – menggantikan rekan' });
          } else if (ex.leave_request_id) {
            tags.push({ kind: 'pengganti', text: 'Pengganti jadwal (hari libur diganti kerja)' });
          } else {
            tags.push({ kind: 'pengganti', text: 'Shift tambahan' });
          }
          if (ex.start_time && ex.end_time) tags.push({ kind: 'jam', text: `${ex.start_time.slice(0, 5)} – ${ex.end_time.slice(0, 5)}` });
        }
        return { date: k, tags };
      });

      swapEntries.sort((a, b) => a.date.localeCompare(b.date));
      izinEntries.sort((a, b) => a.start_date.localeCompare(b.start_date));

      setMetrics({
        workDays,
        izinEntries,
        swapEntries,
        workDayList,
        absence: {
          cuti: absentByCategory.cuti.size,
          izin: absentByCategory.izin.size,
          sakit: absentByCategory.sakit.size,
          training: absentByCategory.training.size
        },
        totalPatients: allPatientsCount,
        todayAppointments: todayAppointmentsCount,
        monthlyVisitsTotal: rawMonthlyRecaps.length, 
        monthlyVisitsCalculated: targetInfo.monthlyVisitsCalculated,
        targetVisits: targetInfo.targetVisits,
        targetVisitsProgress: targetInfo.progress,
        unfilledSoapCount: unfilledCount,
        olderUnfilledSoap: Number(olderUnfilledRes?.count ?? 0),
        activeTargetPeriod: targetInfo.period,
        excludedTypes: targetInfo.excluded,
        targetStatus: targetInfo.status,
        annualLeaveRemaining: leaveBalanceRes?.data?.remaining ?? 0,
        annualLeaveQuota: leaveBalanceRes?.data?.quota ?? 0,
        annualLeaveEntries: leaveBalanceRes?.data?.entries ?? []
      });

    } catch (error) {
  console.error(error);
}
  };

  // Helper: progress color
  const getProgressColor = (pct) => {
    if (pct >= 100) return { bar: 'bg-emerald-500', text: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200' };
    if (pct >= 60) return { bar: 'bg-app-accent-bright', text: 'text-app-accent', bg: 'bg-app-soft', border: 'border-app-accent/25' };
    return { bar: 'bg-amber-500', text: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200' };
  };
  const progressColors = getProgressColor(metrics.targetVisitsProgress);
  const progressCapped = Math.min(metrics.targetVisitsProgress, 100);

  // Kartu SOAP: di klinik dengan alur SOAP-sebelum-pembayaran angkanya sama dengan badge SOAP di atas
  // (sesi hari ini yang SOAP-nya belum selesai); sisa hari sebelumnya disebut di keterangan.
  const soapHariIni = !!today?.soapLoaded && !!today?.soapActive;
  const soapMemuat = !!today && (!today.soapLoaded || (soapHariIni && today.loading));
  const soapCount = soapHariIni ? today.sessions.filter((s) => !s.soapDone).length : metrics.unfilledSoapCount;
  const soapOlder = soapHariIni ? metrics.olderUnfilledSoap : 0;
  const soapDanger = !soapMemuat && soapCount + soapOlder > 0;
  const soapSub = () => {
    if (soapMemuat) return 'Memuat';
    if (!soapDanger) return 'Semua sudah tercatat ✓';
    if (!soapHariIni) return 'Kunjungan belum tercatat →';
    if (!soapCount) return `${soapOlder} dari hari sebelumnya belum tercatat →`;
    return `Belum lengkap hari ini${soapOlder ? `, +${soapOlder} dari hari sebelumnya` : ''} →`;
  };

  const absenceCards = [
    { key: 'workDays', label: 'Hari Kerja', value: metrics.workDays, sub: 'hari kerja periode ini', onClick: () => setWorkDialogOpen(true), Icon: Briefcase, box: 'bg-app-soft', icon: 'text-app-accent', always: true },
    { key: 'cuti', label: 'Cuti', value: metrics.absence.cuti, sub: 'hari cuti periode ini', Icon: Umbrella, box: 'bg-teal-50', icon: 'text-teal-600' },
    { key: 'izin', label: 'Izin', value: metrics.absence.izin, sub: 'hari izin periode ini', onClick: () => setIzinDialogOpen(true), Icon: FileText, box: 'bg-amber-50', icon: 'text-amber-600' },
    { key: 'sakit', label: 'Sakit', value: metrics.absence.sakit, sub: 'hari sakit periode ini', Icon: Stethoscope, box: 'bg-rose-50', icon: 'text-rose-600' },
    { key: 'swap', label: 'Tukar Jadwal', value: metrics.swapEntries.length, sub: 'hari tukar jadwal Minggu', onClick: () => setSwapDialogOpen(true), Icon: CalendarDays, box: 'bg-sky-50', icon: 'text-sky-600' },
    { key: 'training', label: 'Training', value: metrics.absence.training, sub: 'hari training periode ini', Icon: GraduationCap, box: 'bg-violet-50', icon: 'text-violet-600' }
  ].filter(c => c.always || c.value > 0);

  return (
    <div className="space-y-5 mb-8">

      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold text-slate-800 tracking-tight">Ringkasan Aktivitas</h2>
            <span className="inline-flex items-center gap-1 bg-app-soft text-app-accent border border-app-accent/15 text-xs font-semibold px-2.5 py-0.5 rounded-full">
              <CalendarDays className="w-3 h-3" />
              {activePeriod.start ? format(activePeriod.start, 'dd MMM yyyy', { locale: idLocale }) : '...'} – {activePeriod.end ? format(activePeriod.end, 'dd MMM yyyy', { locale: idLocale }) : '...'}
            </span>
          </div>
        </div>
      </div>

      {/* ── Row 1: stat cards ── */}
      <div data-kmet className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard
          label="Hari Ini"
          value={metrics.todayAppointments}
          sub="Sesi terapi hari ini"
          Icon={Calendar}
          iconBox="bg-blue-50"
          iconColor="text-blue-600"
          barTrack="bg-slate-100"
          barColor="bg-blue-400"
          progress={Math.min(metrics.todayAppointments * 10, 100)}
        />

        <StatCard
          label="Pasien"
          value={metrics.totalPatients}
          sub="Kunjungan periode ini"
          Icon={Users}
          iconBox="bg-app-soft"
          iconColor="text-app-accent"
          barTrack="bg-slate-100"
          barColor="bg-app-accent-bright"
          progress={Math.min(metrics.totalPatients * 2, 100)}
        />

        <StatCard
          onClick={() => navigate('/therapist/records')}
          label="SOAP"
          value={soapMemuat ? '–' : soapCount}
          sub={soapSub()}
          Icon={AlertCircle}
          tone={soapDanger ? 'danger' : undefined}
          iconBox={soapDanger ? "bg-rose-100" : "bg-slate-50"}
          iconColor={soapDanger ? "text-rose-600" : "text-slate-500"}
          barTrack="bg-rose-100"
          barColor={soapDanger ? "bg-rose-400" : "bg-emerald-400"}
          progress={soapDanger ? 100 : 0}
        />

        <StatCard
          label="Target"
          value={`${progressCapped}%`}
          sub={`${metrics.monthlyVisitsCalculated} / ${metrics.targetVisits} kunjungan`}
          Icon={Target}
          surface={cn(progressColors.bg, progressColors.border)}
          labelColor={progressColors.text}
          valueColor={progressColors.text}
          iconBox="bg-white/60"
          iconColor={progressColors.text}
          barTrack="bg-white/60"
          barColor={progressColors.bar}
          progress={progressCapped}
        />

        <StatCard
          onClick={() => setLeaveDialogOpen(true)}
          label="Cuti Tahunan"
          value={metrics.annualLeaveRemaining}
          sub={`dari ${metrics.annualLeaveQuota} hari tersisa`}
          Icon={Umbrella}
          iconBox="bg-teal-50"
          iconColor="text-teal-600"
          barTrack="bg-slate-100"
          barColor="bg-teal-400"
          progress={metrics.annualLeaveQuota ? Math.min((metrics.annualLeaveRemaining / metrics.annualLeaveQuota) * 100, 100) : 0}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {/* ── Row 2: hari kerja & ketidakhadiran periode (kartu absensi hanya muncul bila ada) ── */}
      <div data-kmet className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {absenceCards.map(({ key, label, value, sub, Icon, box, icon, onClick }, i) => (
          <StatCard
            key={key}
            label={label}
            value={value}
            sub={onClick ? `${sub} →` : sub}
            onClick={onClick}
            Icon={Icon}
            iconBox={box}
            iconColor={icon}
            className={absenceCards.length % 2 === 1 && i === absenceCards.length - 1 ? "col-span-2 lg:col-span-1" : undefined}
          />
        ))}
      </div>

      {/* Dialog: daftar tanggal cuti tahunan */}
      <Dialog open={leaveDialogOpen} onOpenChange={setLeaveDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Riwayat Cuti Tahunan</DialogTitle>
            <DialogDescription>
              Terpakai {metrics.annualLeaveQuota - metrics.annualLeaveRemaining} dari {metrics.annualLeaveQuota} hari · sisa {metrics.annualLeaveRemaining} hari
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto space-y-2">
            {metrics.annualLeaveEntries.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">Belum ada cuti tahunan yang diambil.</p>
            ) : (
              metrics.annualLeaveEntries.map((entry) => {
                const sameDay = entry.start_date === entry.end_date;
                const fmt = (d) => format(new Date(`${d}T00:00:00`), 'dd MMM yyyy', { locale: idLocale });
                return (
                  <div key={entry.id} className="rounded-app border border-slate-100 bg-slate-50 p-3">
                    <p className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-teal-600" />
                      {sameDay ? fmt(entry.start_date) : `${fmt(entry.start_date)} – ${fmt(entry.end_date)}`}
                    </p>
                    {entry.start_time && entry.end_time && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pukul {entry.start_time.slice(0, 5)} – {entry.end_time.slice(0, 5)}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 mt-1">
                      Keterangan: {entry.reason || '-'}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: daftar izin periode ini */}
      <Dialog open={izinDialogOpen} onOpenChange={setIzinDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Riwayat Izin</DialogTitle>
            <DialogDescription>
              {metrics.absence.izin} hari izin pada periode ini
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto space-y-2">
            {metrics.izinEntries.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">Belum ada izin pada periode ini.</p>
            ) : (
              metrics.izinEntries.map((entry) => {
                const sameDay = entry.start_date === entry.end_date;
                const fmt = (d) => format(new Date(`${d}T00:00:00`), 'dd MMM yyyy', { locale: idLocale });
                return (
                  <div key={entry.id} className="rounded-app border border-slate-100 bg-slate-50 p-3">
                    <p className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-amber-600" />
                      {sameDay ? fmt(entry.start_date) : `${fmt(entry.start_date)} – ${fmt(entry.end_date)}`}
                    </p>
                    {entry.start_time && entry.end_time && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pukul {entry.start_time.slice(0, 5)} – {entry.end_time.slice(0, 5)}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 mt-1">
                      Catatan: {entry.reason || '-'}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: tukar jadwal Minggu periode ini */}
      <Dialog open={swapDialogOpen} onOpenChange={setSwapDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tukar Jadwal Minggu</DialogTitle>
            <DialogDescription>
              Tidak dihitung izin.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto space-y-2">
            {metrics.swapEntries.map((e) => (
              <div key={e.id} className="rounded-app border border-slate-100 bg-slate-50 p-3">
                <p className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-sky-600" />
                  {format(new Date(`${e.date}T00:00:00`), 'dd MMM yyyy', { locale: idLocale })}
                </p>
                {e.partner && (
                  <p className="text-xs text-slate-600 mt-1">
                    Digantikan oleh: <span className="font-semibold">{e.partner}</span>
                  </p>
                )}
                {e.note && <p className="text-xs text-slate-500 mt-1">Catatan: {e.note}</p>}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: daftar tanggal kerja periode ini */}
      <Dialog open={workDialogOpen} onOpenChange={setWorkDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hari Kerja</DialogTitle>
            <DialogDescription>
              {metrics.workDays} hari kerja pada periode ini.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto space-y-1.5">
            {metrics.workDayList.map(({ date, tags }) => (
              <div key={date} className={cn("rounded-app border px-3 py-2", tags.length ? "border-sky-100 bg-sky-50/60" : "border-slate-100 bg-slate-50")}>
                <p className="text-sm font-medium text-slate-800">
                  {format(new Date(`${date}T00:00:00`), 'EEEE, dd MMM yyyy', { locale: idLocale })}
                </p>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {tags.map((t, i) => (
                      <span key={i} className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-full",
                        t.kind === 'absen' ? "bg-amber-100 text-amber-700"
                          : t.kind === 'swap' ? "bg-sky-100 text-sky-700"
                          : t.kind === 'pengganti' ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-200 text-slate-600")}>
                        {t.text}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default TherapistMetrics;