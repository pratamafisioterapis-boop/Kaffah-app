import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import { todayWita } from '@/lib/soapFirst';
import { ageFromIso, shortDate } from '@/lib/simpleMode';
import {
  REGIONS, LATERALITY_OPTIONS, EPISODE_STATUS_LABELS, formatPostopAge, episodeWords, buildSeries, cleanProcedureName } from '@/lib/postop';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/use-toast';
import { Avatar } from '@/components/simple/SimpleHome';
import { Loader2, ArrowLeft, Play, Send, ChevronRight, Phone, Plus, CheckCircle2 } from 'lucide-react';
import { NewEpisodeDialog } from '@/components/therapist/PostopMonitor';
import PatientPainFeedbackCard from '@/components/therapist/PatientPainFeedbackCard';
import PostopExerciseTab from '@/components/therapist/PostopExerciseTab';
import { MeasureTrendCard } from '@/components/therapist/PostopEpisodeDetail';
import { usePortalEnabled } from '@/hooks/usePortalEnabled';
import SendClinaraDialog from '@/components/admin/patients/SendClinaraDialog';

const regionLabel = (key) => REGIONS.find((r) => r.key === key)?.label || key;
const sideText = (v) => LATERALITY_OPTIONS.find((o) => o.value === v)?.label || '';

// Profil pasien = pusat alur terapis di klinik sport medicine:
// kepala pasien + tombol Mulai sesi, lalu tab Kasus / Kunjungan.
const SimplePatientProfile = ({ therapist }) => {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const today = todayWita();
  const portalEnabled = usePortalEnabled();
  const [patient, setPatient] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [showNewCase, setShowNewCase] = useState(false);
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [showClinara, setShowClinara] = useState(false);
  const [caseId, setCaseId] = useState(null);
  const [defs, setDefs] = useState([]);
  const [measurements, setMeasurements] = useState([]);
  const [todaySaved, setTodaySaved] = useState(null); // recap hari ini yang sudah punya catatan sesi

  const load = useCallback(async () => {
    setLoading(true);
    const [p, e, v] = await Promise.all([
      supabase.from('patients').select('id, clinic_id, full_name, birth_date, phone, medical_record_number').eq('id', patientId).maybeSingle(),
      supabase.from('postop_episodes')
        .select('id, procedure_name, region, laterality, surgery_date, status, episode_type')
        .eq('patient_id', patientId).order('surgery_date', { ascending: false }),
      supabase.from('daily_recaps').select('id, recap_date, therapist_name')
        .eq('patient_id', patientId).order('recap_date', { ascending: false }).limit(100),
    ]);
    const todayIds = (v.data || []).filter((x) => x.recap_date === today).map((x) => x.id);
    if (todayIds.length) {
      const { data: mr } = await supabase.from('medical_records').select('daily_recap_id').in('daily_recap_id', todayIds).limit(1);
      setTodaySaved(mr?.[0]?.daily_recap_id || null);
    } else setTodaySaved(null);
    if (p.error) toast({ variant: 'destructive', title: 'Gagal memuat pasien', description: p.error.message });
    setPatient(p.data || null);
    setEpisodes(e.data || []);
    setVisits(v.data || []);
    setLoading(false);
  }, [patientId, toast]);

  useEffect(() => { load(); }, [load]);

  // Kasus yang ditampilkan di tab Exercise/Pengukuran: pilihan terapis, atau kasus aktif pertama.
  const current = episodes.find((e) => e.id === caseId) || episodes.find((e) => e.status === 'active') || episodes[0] || null;
  const currentId = current?.id;
  useEffect(() => {
    if (!currentId) { setMeasurements([]); return undefined; }
    let alive = true;
    Promise.all([
      supabase.from('postop_measure_defs').select('*'),
      supabase.from('postop_measurements').select('*').eq('episode_id', currentId).order('measured_at'),
    ]).then(([d, m]) => { if (alive) { setDefs(d.data || []); setMeasurements(m.data || []); } });
    return () => { alive = false; };
  }, [currentId]);
  const defByCode = useMemo(() => Object.fromEntries(defs.map((d) => [d.code, d])), [defs]);
  const seriesByCode = useMemo(() => buildSeries(measurements), [measurements]);
  const trendCodes = Object.keys(seriesByCode).filter((c) => defByCode[c]);

  const startSession = async () => {
    setStarting(true);
    try {
      const { data: found, error: fErr } = await supabase.from('daily_recaps').select('id')
        .eq('clinic_id', patient.clinic_id).eq('patient_id', patient.id).eq('recap_date', today).limit(1);
      if (fErr) throw fErr;
      let id = found?.[0]?.id;
      if (!id) {
        const { data: created, error: cErr } = await supabase.from('daily_recaps').insert({
          clinic_id: patient.clinic_id, patient_id: patient.id, actual_patient_id: patient.id,
          recap_date: today, therapist_id: therapist?.id || null, therapist_name: therapist?.name || null, amount: 0,
        }).select('id').single();
        if (cErr) throw cErr;
        id = created.id;
      }
      navigate(`/therapist/sesi/${id}`);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal membuka sesi', description: err.message });
      setStarting(false);
    }
  };

  if (loading) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>;
  if (!patient) {
    return (
      <div className="space-y-3">
        <Button variant="outline" onClick={() => navigate('/therapist/patients')}><ArrowLeft className="mr-2 h-4 w-4" />Kembali</Button>
        <p className="text-sm text-slate-500">Pasien tidak ditemukan.</p>
      </div>
    );
  }

  const age = ageFromIso(patient.birth_date, today);
  const upcoming = visits.filter((v) => v.recap_date >= today).reverse();
  const past = visits.filter((v) => v.recap_date < today);

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 pb-24 sm:pb-0 lg:grid-cols-12 lg:gap-x-6">
      <Button variant="ghost" size="sm" className="-ml-2 w-fit font-bold text-app-muted lg:col-span-12" onClick={() => navigate('/therapist/patients')}>
        <ArrowLeft className="mr-1 h-4 w-4" />Pasien
      </Button>

      <section className="relative overflow-hidden rounded-[28px] bg-app-accent p-5 lg:sticky lg:top-24 lg:col-span-4 lg:self-start text-white shadow-[0_18px_40px_-18px_rgba(11,111,164,0.8)]">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" aria-hidden="true" />
        <div className="relative flex items-start gap-3">
          <Avatar name={patient.full_name} size={52} />
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-extrabold leading-tight">{patient.full_name}</h1>
            <p className="text-sm text-white/75">
              {patient.medical_record_number}
              {age != null ? ` · ${age} th` : ''}
            </p>
            {patient.phone && (
              <a href={`tel:${patient.phone}`} className="mt-1 inline-flex items-center gap-1 text-sm text-white/85">
                <Phone className="h-3.5 w-3.5" />{patient.phone}
              </a>
            )}
          </div>
        </div>
        {current && (
          <div className="relative mt-3 rounded-2xl bg-white/12 px-3.5 py-2.5 text-sm">
            <span className="font-bold">{cleanProcedureName(current.procedure_name)}</span>
            <span className="text-white/75"> · {formatPostopAge(current.surgery_date, today)} {episodeWords(current).since}</span>
          </div>
        )}
        <div className="relative mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={todaySaved ? () => navigate(`/therapist/sesi/${todaySaved}`) : startSession}
            disabled={starting}
            className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-extrabold transition-transform active:scale-[0.98] disabled:opacity-60 ${todaySaved ? 'bg-white/15 text-white ring-1 ring-white/30' : 'bg-[#F4B63F] text-[#2B2108]'}`}
          >
            {todaySaved ? <><CheckCircle2 className="h-5 w-5" />Sesi hari ini tersimpan · Ubah</>
              : <>{starting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5 fill-current" />}Mulai sesi hari ini</>}
          </button>
          {portalEnabled && (
            <button
              type="button"
              onClick={() => setShowClinara(true)}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-white/15 px-5 text-sm font-bold text-white transition-transform active:scale-[0.98]"
            >
              <Send className="h-4 w-4" />Link Clinara
            </button>
          )}
        </div>
      </section>

      <div className="min-w-0 space-y-3 lg:col-span-8">
      <PatientPainFeedbackCard patientId={patient.id} />
      <Tabs defaultValue="kasus" className="min-w-0 space-y-3">
        <TabsList className="grid h-auto w-full grid-cols-4 gap-1 rounded-[20px] bg-white p-1.5 shadow-sm [&>button]:h-11 [&>button]:rounded-2xl [&>button]:text-[13px] [&>button]:font-bold [&>button[data-state=active]]:bg-app-accent [&>button[data-state=active]]:text-white">
          <TabsTrigger value="kasus">Kasus ({episodes.length})</TabsTrigger>
          <TabsTrigger value="exercise">Exercise</TabsTrigger>
          <TabsTrigger value="ukur">Pengukuran</TabsTrigger>
          <TabsTrigger value="kunjungan">Kunjungan ({visits.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="kasus" className="space-y-2">
          {episodes.length === 0 ? (
            <Card className="p-6 text-center text-sm text-slate-500">
              Belum ada kasus pemulihan untuk pasien ini.
              <div className="mt-3"><Button size="sm" className="h-10 rounded-xl font-bold" onClick={() => setShowNewCase(true)}><Plus className="mr-1 h-4 w-4" />Buat kasus</Button></div>
            </Card>
          ) : episodes.map((ep) => (
            <Card key={ep.id} className="p-4 cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/therapist/pasca-operasi?episode=${ep.id}`)}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-800 truncate">{cleanProcedureName(ep.procedure_name)}</div>
                  <div className="text-sm text-slate-500">
                    {regionLabel(ep.region)}{sideText(ep.laterality) ? `, ${sideText(ep.laterality)}` : ''} · {formatPostopAge(ep.surgery_date, today)} {episodeWords(ep).since}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="outline">{EPISODE_STATUS_LABELS[ep.status] || ep.status}</Badge>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </div>
              </div>
            </Card>
          ))}
          {episodes.length > 0 && (
            <Button variant="outline" className="h-11 w-full rounded-2xl font-bold" onClick={() => setShowNewCase(true)}><Plus className="mr-1 h-4 w-4" />Buat kasus baru</Button>
          )}
        </TabsContent>

        {['exercise', 'ukur'].map((tab) => (
          <TabsContent key={tab} value={tab} className="space-y-3">
            {!current ? (
              <Card className="p-6 text-center text-sm text-slate-500">Belum ada kasus pemulihan untuk pasien ini.</Card>
            ) : (
              <>
                {episodes.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {episodes.map((ep) => (
                      <Button key={ep.id} size="sm" variant={ep.id === current.id ? 'default' : 'outline'} onClick={() => setCaseId(ep.id)}>{cleanProcedureName(ep.procedure_name)}</Button>
                    ))}
                  </div>
                )}
                {tab === 'exercise' ? (
                  <PostopExerciseTab episode={{ ...current, clinic_id: patient.clinic_id, patient_id: patient.id }} today={today} />
                ) : trendCodes.length === 0 ? (
                  <Card className="p-6 text-center text-sm text-slate-500">Belum ada pengukuran. Catat saat sesi atau di detail kasus.</Card>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {trendCodes.map((c) => <MeasureTrendCard key={c} def={defByCode[c]} series={seriesByCode[c]} episode={current} />)}
                  </div>
                )}
              </>
            )}
          </TabsContent>
        ))}

        <TabsContent value="kunjungan" className="space-y-3">
          {upcoming.length > 0 && (
            <Card className="p-4">
              <div className="mb-2 text-sm font-medium text-slate-800">Terjadwal</div>
              <ul className="divide-y text-sm">
                {upcoming.map((v) => (
                  <li key={v.id} className="py-1.5">{shortDate(v.recap_date)}{v.therapist_name ? <span className="text-slate-500"> · {v.therapist_name}</span> : null}</li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="p-4">
            <div className="mb-2 text-sm font-medium text-slate-800">Riwayat</div>
            {past.length === 0 ? <p className="text-sm text-slate-500">Belum ada kunjungan.</p> : (
              <ul className="divide-y text-sm">
                {past.map((v) => (
                  <li key={v.id}>
                    <button type="button" className="flex w-full items-center justify-between py-2 text-left" onClick={() => navigate(`/therapist/sesi/${v.id}`)}>
                      <span>{shortDate(v.recap_date)}{v.therapist_name ? <span className="text-slate-500"> · {v.therapist_name}</span> : null}</span>
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>
      </Tabs>
      </div>

      <SendClinaraDialog patient={showClinara ? patient : null} onClose={() => setShowClinara(false)} />
      <NewEpisodeDialog
        open={showNewCase}
        onClose={() => setShowNewCase(false)}
        therapist={{ ...(therapist || {}), clinic_id: therapist?.clinic_id || patient.clinic_id }}
        patient={patient}
        onCreated={() => { setShowNewCase(false); load(); }}
      />
    </div>
  );
};

export default SimplePatientProfile;
