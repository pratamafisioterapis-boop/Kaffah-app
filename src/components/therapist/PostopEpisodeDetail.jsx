import { confirmAction } from '@/lib/confirmAction';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend,
} from 'recharts';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { todayWita } from '@/lib/soapFirst';
import {
  REGIONS, LATERALITY_OPTIONS, EPISODE_STATUS_LABELS, sideLabelsFor,
  formatPostopAge, weeksSince, measuresForRegion, groupMeasuresByCategory,
  validateMeasureValue, buildSeries, latestPair, episodeWords, pickTemplate, effectiveProcedureCode, cleanProcedureName } from '@/lib/postop';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableHeader, TableRow, TableHead, TableBody, TableCell,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/use-toast';
import IsianEkstensi from '@/components/therapist/IsianEkstensi';
import { adalahEkstensi, kataEkstensi } from '@/lib/romEkstensi';
import PostopPhasePanel from '@/components/therapist/PostopPhasePanel';
import PostopExerciseTab from '@/components/therapist/PostopExerciseTab';
import PostopScheduleVisitDialog from '@/components/therapist/PostopScheduleVisitDialog';
import { shortDate } from '@/lib/simpleMode';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Loader2, ArrowLeft, Plus, Trash2, ExternalLink, Info, Send, Pencil, Play, CalendarPlus, FileDown, CheckCircle2 } from 'lucide-react';
import { Avatar } from '@/components/simple/SimpleHome';
import { fetchClinicRow } from '@/lib/clinicRow';
import { downloadPostopSummary } from '@/lib/postopSummaryPdf';
import PostopPhaseEditor from '@/components/therapist/PostopPhaseEditor';
import PostopEpisodeEditDialog from '@/components/therapist/PostopEpisodeEditDialog';
import { usePortalEnabled } from '@/hooks/usePortalEnabled';
import SendClinaraDialog from '@/components/admin/patients/SendClinaraDialog';

const fmtNum = (n) => (n == null ? '-' : Number(Number(n).toFixed(2)).toString());
const regionLabel = (key) => REGIONS.find((r) => r.key === key)?.label || key;
const sideText = (v) => LATERALITY_OPTIONS.find((o) => o.value === v)?.label || '-';

// Gabungkan deret sisi operasi & sisi sehat ke satu tabel per tanggal untuk grafik.
const chartRows = (series) => {
  const map = {};
  ['operated', 'contralateral', 'na'].forEach((k) => {
    series[k].forEach((pt) => {
      map[pt.date] = map[pt.date] || { date: pt.date };
      map[pt.date][k] = pt.value;
    });
  });
  return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
};

export const MeasureTrendCard = ({ def, series, episode = null }) => {
  const sideLabels = sideLabelsFor(episode);
  const pair = latestPair(series, def);
  const rows = chartRows(series);
  const hasContra = series.contralateral.length > 0;
  const hasSingle = series.na.length > 0;
  const unit = def.unit || '';
  const eks = adalahEkstensi(def);
  return (
    <Card className="space-y-2 rounded-[24px] border-app-border bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-medium text-slate-800">{def.name}</div>
          {def.threshold_note && (
            <div className="text-xs text-slate-500 flex gap-1 mt-0.5">
              <Info className="h-3 w-3 mt-0.5 shrink-0" />
              <span>{def.threshold_note}{def.verified ? '' : ' (belum diverifikasi)'}</span>
            </div>
          )}
        </div>
        {pair?.lsi != null && (
          <Badge variant="outline" className="shrink-0">LSI {Math.round(pair.lsi)}%</Badge>
        )}
      </div>
      <div className="text-sm text-slate-600">
        {pair?.operated && <span>Operasi: <b>{eks ? kataEkstensi(pair.operated.value) : fmtNum(pair.operated.value)}</b> {eks ? '' : unit}</span>}
        {pair?.contra && <span className="ml-3">Sehat: <b>{eks ? kataEkstensi(pair.contra.value) : fmtNum(pair.contra.value)}</b> {eks ? '' : unit}</span>}
        {pair?.single && <span><b>{fmtNum(pair.single.value)}</b> {unit}</span>}
      </div>
      {pair?.lsi != null && (
        <div className="text-xs text-slate-500">
          Sisi sehat bisa ikut menurun. Pantau nilai absolut.
        </div>
      )}
      {rows.length >= 2 && (
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} />
              <Tooltip formatter={eks ? (n) => kataEkstensi(n) : undefined} />
              {(hasContra || hasSingle) && <Legend wrapperStyle={{ fontSize: 11 }} />}
              {series.operated.length > 0 && (
                <Line type="monotone" dataKey="operated" name={sideLabels.operated} stroke="#005bbd" strokeWidth={2} dot connectNulls />
              )}
              {hasContra && (
                <Line type="monotone" dataKey="contralateral" name="Sisi sehat" stroke="#94a3b8" strokeWidth={2} dot connectNulls />
              )}
              {hasSingle && (
                <Line type="monotone" dataKey="na" name="Nilai" stroke="#005bbd" strokeWidth={2} dot connectNulls />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
};

const PostopEpisodeDetail = ({ episodeId, therapist, userId, onBack }) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { role } = useAuth();
  const { pathname } = useLocation();
  // Dasar rute mengikuti halaman yang sedang dibuka (owner/admin bisa bekerja lewat dashboard terapis).
  const inTherapist = pathname.startsWith('/therapist');
  const base = inTherapist ? '/therapist' : role === 'owner' ? '/owner' : role === 'admin' ? '/admin' : '/therapist';
  const historyPath = inTherapist ? '/therapist/appointments' : role === 'owner' ? '/owner/daily-recap' : role === 'admin' ? '/admin/daily-recap' : '/therapist/appointments';
  const today = todayWita();
  const [episode, setEpisode] = useState(null);
  const [defs, setDefs] = useState([]);
  const [template, setTemplate] = useState(null);
  const [showPhases, setShowPhases] = useState(false);
  const [measurements, setMeasurements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [restrictions, setRestrictions] = useState('');
  const [savingEp, setSavingEp] = useState(false);
  const portalEnabled = usePortalEnabled();
  const [showClinara, setShowClinara] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [startingSession, setStartingSession] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [upcoming, setUpcoming] = useState([]);
  const [todayRecapId, setTodayRecapId] = useState(null); // id kunjungan hari ini bila sesinya sudah tersimpan

  const [mDate, setMDate] = useState(today);
  const [mCode, setMCode] = useState('');
  const [vOp, setVOp] = useState('');
  const [vContra, setVContra] = useState('');
  const [vSingle, setVSingle] = useState('');
  const [mNotes, setMNotes] = useState('');
  const [savingM, setSavingM] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [epRes, defRes, mRes] = await Promise.all([
      supabase.from('postop_episodes')
        .select('*, patients(id, full_name, medical_record_number, birth_date, gender, phone, nickname)')
        .eq('id', episodeId).single(),
      supabase.from('postop_measure_defs').select('*').order('name'),
      supabase.from('postop_measurements').select('*').eq('episode_id', episodeId)
        .order('measured_at', { ascending: false }).order('created_at', { ascending: false }),
    ]);
    if (epRes.error) {
      toast({ variant: 'destructive', title: 'Gagal memuat episode', description: epRes.error.message });
    } else {
      setEpisode(epRes.data);
      setRestrictions(epRes.data.surgeon_restrictions || '');
      const { data: tpls } = await supabase.from('postop_protocol_templates')
        .select('*').eq('procedure_code', effectiveProcedureCode(epRes.data)).eq('is_active', true);
      setTemplate(pickTemplate(tpls || [], epRes.data));
    }
    if (epRes.data) {
      const { data: up } = await supabase.from('daily_recaps').select('id, recap_date, therapist_name')
        .eq('clinic_id', epRes.data.clinic_id).eq('patient_id', epRes.data.patient_id)
        .gt('recap_date', todayWita()).order('recap_date').limit(10);
      setUpcoming(up || []);
      // Sesi hari ini sudah tersimpan bila kunjungan hari ini punya rekam medis.
      const { data: tr } = await supabase.from('daily_recaps').select('id')
        .eq('clinic_id', epRes.data.clinic_id).eq('patient_id', epRes.data.patient_id).eq('recap_date', todayWita());
      const ids = (tr || []).map((x) => x.id);
      let done = null;
      if (ids.length) {
        const { data: mr } = await supabase.from('medical_records').select('daily_recap_id').in('daily_recap_id', ids).limit(1);
        done = mr?.[0]?.daily_recap_id || null;
      }
      setTodayRecapId(done);
    }
    setDefs(defRes.data || []);
    setMeasurements(mRes.data || []);
    setLoading(false);
  }, [episodeId, toast]);

  useEffect(() => { load(); }, [load]);

  const regionDefs = useMemo(() => (episode ? measuresForRegion(defs, episode.region) : []), [defs, episode]);
  const grouped = useMemo(() => groupMeasuresByCategory(regionDefs), [regionDefs]);
  const defByCode = useMemo(() => Object.fromEntries(defs.map((d) => [d.code, d])), [defs]);
  const seriesByCode = useMemo(() => buildSeries(measurements), [measurements]);
  const selectedDef = defByCode[mCode];

  const updateEpisode = async (patch) => {
    setSavingEp(true);
    const { error } = await supabase.from('postop_episodes')
      .update({ ...patch, updated_at: new Date().toISOString() }).eq('id', episodeId);
    setSavingEp(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message }); return; }
    setEpisode((e) => ({ ...e, ...patch }));
    toast({ title: 'Tersimpan' });
  };

  // Buka layar Sesi untuk kunjungan hari ini; buat baris jadwal hari ini bila belum ada.
  const startSessionToday = async () => {
    setStartingSession(true);
    try {
      const { data: found, error: fErr } = await supabase.from('daily_recaps').select('id')
        .eq('clinic_id', episode.clinic_id).eq('patient_id', episode.patient_id).eq('recap_date', today).limit(1);
      if (fErr) throw fErr;
      let id = found?.[0]?.id;
      if (!id) {
        const { data: created, error: cErr } = await supabase.from('daily_recaps').insert({
          clinic_id: episode.clinic_id, patient_id: episode.patient_id, actual_patient_id: episode.patient_id,
          recap_date: today, therapist_id: therapist?.id || null, therapist_name: therapist?.name || null, amount: 0,
        }).select('id').single();
        if (cErr) throw cErr;
        id = created.id;
      }
      navigate(`/therapist/sesi/${id}`);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal membuka sesi', description: err.message });
      setStartingSession(false);
    }
  };

  const cancelVisit = async (v) => {
    if (!(await confirmAction(`Batalkan kunjungan ${shortDate(v.recap_date)}?`))) return;
    const { error } = await supabase.from('daily_recaps').delete().eq('id', v.id);
    if (error) { toast({ variant: 'destructive', title: 'Gagal membatalkan', description: error.message }); return; }
    setUpcoming((list) => list.filter((x) => x.id !== v.id));
  };

  // PDF ringkasan untuk dokter perujuk; dibuat di browser, tidak ada data yang dikirim ke luar.
  const exportSummary = async (effective) => {
    setExporting(true);
    try {
      const { data: clinic } = await fetchClinicRow(episode.clinic_id);
      await downloadPostopSummary({
        episode, clinicName: clinic?.name || '', template: effective, defByCode, seriesByCode, today,
        therapistName: therapist?.name || '',
      });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal membuat PDF', description: err.message || String(err) });
    } finally {
      setExporting(false);
    }
  };

  const addMeasurement = async () => {
    if (!selectedDef) { toast({ variant: 'destructive', title: 'Pilih pengukuran dulu' }); return; }
    const rows = [];
    const push = (side, raw) => {
      if (raw === '' || raw == null) return null;
      const err = validateMeasureValue(selectedDef, raw);
      if (err) return `${sideLabelsFor(episode)[side] !== '-' ? sideLabelsFor(episode)[side] : selectedDef.name}: ${err}`;
      rows.push({
        clinic_id: therapist.clinic_id, episode_id: episodeId, measure_code: selectedDef.code,
        measured_at: mDate, side, value: Number(raw), notes: mNotes.trim() || null, recorded_by: userId || null,
      });
      return null;
    };
    const errs = selectedDef.bilateral
      ? [push('operated', vOp), push('contralateral', vContra)]
      : [push('na', vSingle)];
    const firstErr = errs.find(Boolean);
    if (firstErr) { toast({ variant: 'destructive', title: firstErr }); return; }
    if (rows.length === 0) { toast({ variant: 'destructive', title: 'Isi minimal satu nilai' }); return; }
    setSavingM(true);
    const { error } = await supabase.from('postop_measurements').insert(rows);
    setSavingM(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message }); return; }
    setVOp(''); setVContra(''); setVSingle(''); setMNotes('');
    toast({ title: 'Pengukuran tersimpan' });
    load();
  };

  const deleteMeasurement = async (id) => {
    if (!(await confirmAction('Hapus pengukuran ini?'))) return;
    const { error } = await supabase.from('postop_measurements').delete().eq('id', id);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menghapus', description: error.message }); return; }
    setMeasurements((ms) => ms.filter((m) => m.id !== id));
  };

  if (loading && !episode) {
    return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>;
  }
  if (!episode) {
    return (
      <div className="space-y-3">
        <Button variant="outline" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" />Kembali</Button>
        <p className="text-sm text-slate-500">Episode tidak ditemukan.</p>
      </div>
    );
  }

  const trendCodes = Object.keys(seriesByCode).filter((c) => defByCode[c]);
  const week = weeksSince(episode.surgery_date, today);
  const words = episodeWords(episode);
  const effectiveTemplate = episode.custom_phases
    ? { ...(template || {}), name: template?.name || episode.procedure_name, note: 'Fase disesuaikan oleh terapis untuk kasus ini.', review_status: 'reviewed', phases: episode.custom_phases }
    : template;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-6">
      <Button variant="ghost" size="sm" className="-ml-2 font-bold text-app-muted" onClick={onBack}>
        <ArrowLeft className="mr-1 h-4 w-4" />Daftar pasien
      </Button>

      <section className="relative overflow-hidden rounded-[28px] bg-app-accent p-5 text-white shadow-[0_18px_40px_-18px_rgba(11,111,164,0.8)]">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" aria-hidden="true" />
        <div className="relative flex items-start gap-3">
          <Avatar name={episode.patients?.full_name} size={52} />
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-extrabold leading-tight">{episode.patients?.full_name}</h1>
            <p className="text-sm text-white/75">{episode.patients?.medical_record_number}</p>
          </div>
          <Select value={episode.status} onValueChange={(v) => updateEpisode({ status: v })}>
            <SelectTrigger className="h-10 w-36 rounded-xl border-white/30 bg-white/15 text-white"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(EPISODE_STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="relative mt-3 rounded-2xl bg-white/12 px-3.5 py-2.5 text-sm">
          <span className="font-bold">{cleanProcedureName(episode.procedure_name)}</span>
          <span className="text-white/80"> · {regionLabel(episode.region)}, {sideText(episode.laterality)} · {formatPostopAge(episode.surgery_date, today)} {words.since}</span>
          <div className="text-xs text-white/70">
            {words.lead} {episode.surgery_date}{episode.surgeon ? ` · ${episode.episode_type === 'conservative' ? 'Perujuk' : 'Operator'}: ${episode.surgeon}` : ''}
          </div>
        </div>
        {base === '/therapist' && todayRecapId && (
          <button
            type="button"
            onClick={() => navigate(`/therapist/sesi/${todayRecapId}`)}
            className="relative mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white/15 text-base font-extrabold text-white ring-1 ring-white/30 transition-transform active:scale-[0.98]"
          >
            <CheckCircle2 className="h-5 w-5" />Sesi hari ini tersimpan · Ubah
          </button>
        )}
        {base === '/therapist' && !todayRecapId && (
          <button
            type="button"
            onClick={startSessionToday}
            disabled={startingSession}
            className="relative mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#F4B63F] text-base font-extrabold text-[#2B2108] transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {startingSession ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5 fill-current" />}Mulai sesi hari ini
          </button>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {[
          [() => setShowSchedule(true), CalendarPlus, 'Jadwalkan', false],
          [() => exportSummary(effectiveTemplate), FileDown, exporting ? 'Menyiapkan…' : 'Ringkasan PDF', exporting],
          [() => setShowEdit(true), Pencil, 'Ubah kasus', false],
          [() => navigate(historyPath), ExternalLink, 'Riwayat', false],
        ].map(([fn, Icon, label, busy]) => (
          <Button key={label} variant="outline" className="h-11 min-w-0 justify-center rounded-2xl bg-white px-3 font-bold" onClick={fn} disabled={busy}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 shrink-0 animate-spin" /> : <Icon className="mr-1.5 h-4 w-4 shrink-0" />}<span className="truncate">{label}</span>
          </Button>
        ))}
        {portalEnabled && episode.patients && (
          <Button className="col-span-2 h-11 rounded-2xl font-bold sm:col-auto" onClick={() => setShowClinara(true)}>
            <Send className="mr-1.5 h-4 w-4" />Kirim link Clinara
          </Button>
        )}
      </div>

      <PostopEpisodeEditDialog
        open={showEdit}
        onClose={() => setShowEdit(false)}
        episode={episode}
        onSaved={() => { setShowEdit(false); load(); }}
      />
      <PostopPhaseEditor
        open={showPhases}
        templatePhases={template?.phases || []}
        onClose={() => setShowPhases(false)}
        episode={episode}
        basePhases={episode.custom_phases || template?.phases || []}
        hasTemplate={!!template}
        baseTemplate={template}
        onTemplateChanged={() => { setShowPhases(false); load(); }}
        onSaved={(patch) => { setShowPhases(false); setEpisode((e) => ({ ...e, ...patch })); }}
      />
      <SendClinaraDialog patient={showClinara ? episode.patients : null} onClose={() => setShowClinara(false)} />

      <PostopScheduleVisitDialog
        open={showSchedule}
        onClose={() => setShowSchedule(false)}
        episode={episode}
        therapist={therapist}
        today={today}
        onSaved={() => { setShowSchedule(false); load(); }}
      />

      {upcoming.length > 0 && (
        <Card className="rounded-[24px] border-app-border bg-white p-4">
          <div className="mb-2 font-medium text-slate-800">Kunjungan terjadwal</div>
          <ul className="divide-y text-sm">
            {upcoming.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 py-1.5">
                <span>{shortDate(v.recap_date)}{v.therapist_name ? <span className="text-slate-500"> · {v.therapist_name}</span> : null}</span>
                <Button variant="ghost" size="icon" aria-label="Batalkan kunjungan" onClick={() => cancelVisit(v)}>
                  <Trash2 className="h-4 w-4 text-slate-400" />
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Tabs defaultValue="ringkasan" className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-[20px] bg-white p-1.5 shadow-sm [&>button]:h-11 [&>button]:rounded-2xl [&>button]:text-[13px] [&>button]:font-bold [&>button[data-state=active]]:bg-app-accent [&>button[data-state=active]]:text-white">
          <TabsTrigger value="ringkasan">Ringkasan</TabsTrigger>
          <TabsTrigger value="latihan">Latihan</TabsTrigger>
          <TabsTrigger value="pengukuran">Pengukuran</TabsTrigger>
        </TabsList>

      <TabsContent value="ringkasan" className="space-y-4">
      <PostopPhasePanel
        template={effectiveTemplate}
        episode={episode}
        onEditPhases={() => setShowPhases(true)}
        week={week}
        defByCode={defByCode}
        seriesByCode={seriesByCode}
        saving={savingEp}
        onSetPhase={(key) => updateEpisode({ phase_key: key })}
      />

      <Card className="space-y-2 rounded-[24px] border-app-border bg-white p-4">
        <Label>Restriksi dari operator</Label>
        <Textarea rows={3} value={restrictions} onChange={(e) => setRestrictions(e.target.value)}
          placeholder="Weight bearing, batas ROM, brace, larangan aktivitas…" />
        <div className="flex justify-end">
          <Button size="sm" onClick={() => updateEpisode({ surgeon_restrictions: restrictions.trim() || null })}
            disabled={savingEp || restrictions === (episode.surgeon_restrictions || '')}>
            {savingEp && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan restriksi
          </Button>
        </div>
      </Card>

      </TabsContent>

      <TabsContent value="latihan">
        <PostopExerciseTab episode={episode} today={today} />
      </TabsContent>

      <TabsContent value="pengukuran" className="space-y-4">
      <Card className="space-y-3 rounded-[24px] border-app-border bg-white p-4">
        <div className="font-medium text-slate-800">Catat pengukuran</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label>Tanggal</Label>
            <Input type="date" value={mDate} max={today} onChange={(e) => setMDate(e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Pengukuran</Label>
            <Select value={mCode} onValueChange={(v) => { setMCode(v); setVOp(''); setVContra(''); setVSingle(''); }}>
              <SelectTrigger><SelectValue placeholder="Pilih pengukuran" /></SelectTrigger>
              <SelectContent className="max-h-72">
                {grouped.map((g) => (
                  <React.Fragment key={g.category}>
                    <div className="px-2 py-1 text-xs font-semibold text-slate-400">{g.label}</div>
                    {g.items.map((d) => <SelectItem key={d.code} value={d.code}>{d.name}</SelectItem>)}
                  </React.Fragment>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {selectedDef && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {adalahEkstensi(selectedDef) ? (
              <div className="grid gap-3 sm:col-span-3 sm:grid-cols-2">
                <IsianEkstensi label={sideLabelsFor(episode).operated} value={vOp} onChange={setVOp} />
                <IsianEkstensi label="Sisi sehat" value={vContra} onChange={setVContra} />
              </div>
            ) : selectedDef.bilateral ? (
              <>
                <div className="space-y-1">
                  <Label>{sideLabelsFor(episode).operated} {selectedDef.unit ? `(${selectedDef.unit})` : ''}</Label>
                  <Input inputMode="decimal" value={vOp} onChange={(e) => setVOp(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Sisi sehat {selectedDef.unit ? `(${selectedDef.unit})` : ''}</Label>
                  <Input inputMode="decimal" value={vContra} onChange={(e) => setVContra(e.target.value)} />
                </div>
              </>
            ) : (
              <div className="space-y-1">
                <Label>Nilai {selectedDef.unit ? `(${selectedDef.unit})` : ''}</Label>
                <Input inputMode="decimal" value={vSingle} onChange={(e) => setVSingle(e.target.value)} />
              </div>
            )}
            <div className="space-y-1 sm:col-span-3">
              <Label>Catatan (opsional)</Label>
              <Input value={mNotes} onChange={(e) => setMNotes(e.target.value)}
                placeholder="Kondisi saat tes, alat, nyeri saat tes…" />
            </div>
            {selectedDef.threshold_note && (
              <div className="sm:col-span-3 text-xs text-slate-500 flex gap-1">
                <Info className="h-3 w-3 mt-0.5 shrink-0" />
                <span>{selectedDef.threshold_note}{selectedDef.verified ? '' : ' (referensi, belum diverifikasi ke sumber primer)'}</span>
              </div>
            )}
          </div>
        )}
        <div className="flex justify-end">
          <Button onClick={addMeasurement} disabled={savingM || !selectedDef}>
            {savingM ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}Simpan
          </Button>
        </div>
      </Card>

      <div>
        <div className="mb-2 font-medium text-slate-800">Tren</div>
        {trendCodes.length === 0 ? (
          <Card className="p-6 text-center text-sm text-slate-500">Belum ada pengukuran.</Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {trendCodes.map((c) => <MeasureTrendCard key={c} def={defByCode[c]} series={seriesByCode[c]} episode={episode} />)}
          </div>
        )}
      </div>

      {measurements.length > 0 && (
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tanggal</TableHead><TableHead>Pengukuran</TableHead><TableHead>Sisi</TableHead>
                <TableHead>Nilai</TableHead><TableHead>Catatan</TableHead><TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {measurements.slice(0, 60).map((m) => (
                <TableRow key={m.id}>
                  <TableCell>{m.measured_at}</TableCell>
                  <TableCell>{defByCode[m.measure_code]?.name || m.measure_code}</TableCell>
                  <TableCell>{sideLabelsFor(episode)[m.side]}</TableCell>
                  <TableCell>{adalahEkstensi(m.measure_code) ? kataEkstensi(m.value) : `${fmtNum(m.value)} ${defByCode[m.measure_code]?.unit || ''}`}</TableCell>
                  <TableCell className="max-w-[16rem] truncate">{m.notes}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => deleteMeasurement(m.id)} aria-label="Hapus">
                      <Trash2 className="h-4 w-4 text-slate-400" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      </TabsContent>
      </Tabs>
    </div>
  );
};

export default PostopEpisodeDetail;
