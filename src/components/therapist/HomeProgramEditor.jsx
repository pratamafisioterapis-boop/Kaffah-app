import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Save, Send, Square } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { confirmAction } from '@/lib/confirmAction';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { addDaysIso, shortDate } from '@/lib/simpleMode';
import { todayWita } from '@/lib/soapFirst';
import { cleanFreq, DEFAULT_FREQ, sameFreq } from '@/lib/exerciseFreq';
import { exerciseIdsOf, getCurrentProgram, programItemsOf, saveHomeProgram } from '@/lib/homeProgram';
import { infoBagian, labelDenganBagian, labelPencarian } from '@/lib/bagianDiagnosa';
import PlanChecklist from '@/components/therapist/PlanChecklist';
import ExerciseFreqPicker from '@/components/therapist/ExerciseFreqPicker';
import SendClinaraDialog from '@/components/admin/patients/SendClinaraDialog';
import { usePortalEnabled } from '@/hooks/usePortalEnabled';

const LAMA = [[2, '2 minggu'], [4, '4 minggu'], [6, '6 minggu'], [0, 'Tanpa batas']];

// Jadwal yang paling banyak dipakai menjadi jadwal utama; sisanya jadwal khusus per latihan.
const splitFreq = (planData) => {
  const ids = exerciseIdsOf(planData);
  const count = {};
  ids.forEach((id) => { const k = JSON.stringify(cleanFreq(planData.exFreq?.[id]) || DEFAULT_FREQ); count[k] = (count[k] || 0) + 1; });
  const top = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  const base = top ? JSON.parse(top) : DEFAULT_FREQ;
  const exFreq = {};
  ids.forEach((id) => { const f = cleanFreq(planData.exFreq?.[id]) || DEFAULT_FREQ; if (!sameFreq(f, base)) exFreq[id] = f; });
  return { base, planData: { ...planData, exFreq } };
};

const HomeProgramEditor = ({ therapist }) => {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const portalEnabled = usePortalEnabled();
  const today = todayWita();
  const [patient, setPatient] = useState(null);
  const [labels, setLabels] = useState([]);
  const [namaDiagnosa, setNamaDiagnosa] = useState([]);
  const [current, setCurrent] = useState(null);
  const [planData, setPlanData] = useState(null);
  const [base, setBase] = useState(DEFAULT_FREQ);
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showLink, setShowLink] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [p, d, c] = await Promise.all([
      supabase.from('patients').select('id, clinic_id, full_name, nickname, birth_date, phone, medical_record_number').eq('id', patientId).maybeSingle(),
      supabase.from('daily_recaps').select('diagnosis_labels')
        .or(`actual_patient_id.eq.${patientId},and(actual_patient_id.is.null,patient_id.eq.${patientId})`).not('diagnosis_labels', 'is', null)
        .order('recap_date', { ascending: false }).limit(5),
      getCurrentProgram(patientId),
    ]);
    // Program yang gagal dibaca tidak boleh tampil sebagai "kosong": menyimpan akan menimpa latihan pasien.
    const error = p.error || c.error;
    setFailed(!!error || !p.data);
    if (error) toast({ variant: 'destructive', title: 'Home program gagal dimuat', description: error.message });
    setPatient(p.data || null);
    const terakhir = (d.data || []).map((r) => (Array.isArray(r.diagnosis_labels) ? r.diagnosis_labels : []).filter((x) => typeof x === 'string' && x.trim())).find((l) => l.length) || [];
    // Diagnosa umum: saran latihan mengikuti bagian tubuh yang dipilih di SOAP terakhir.
    let region = null;
    if (terakhir.some(infoBagian)) {
      const { data: soap } = await supabase.from('medical_records').select('diagnosis_region').eq('patient_id', patientId)
        .not('diagnosis_region', 'is', null).order('created_at', { ascending: false }).limit(1);
      region = soap?.[0]?.diagnosis_region;
    }
    setLabels(labelPencarian(terakhir, region));
    setNamaDiagnosa(terakhir.map((l) => labelDenganBagian(l, region)));
    const cur = c.data;
    setCurrent(cur);
    const pd = Object.fromEntries(['exercises', 'exDose', 'exTimer', 'exType', 'exFreq'].map((k) => [k, cur?.plan_data?.[k] || {}]));
    const split = splitFreq(pd);
    setBase(split.base);
    setPlanData(split.planData);
    setEndDate(cur?.end_date && !cur.expired ? cur.end_date : '');
    setNote(cur?.note || '');
    setLoading(false);
  }, [patientId, toast]);
  useEffect(() => { load(); }, [load]);

  const ids = exerciseIdsOf(planData);
  const running = exerciseIdsOf(current?.plan_data).length > 0 && !current?.expired;
  const previousProgram = useMemo(() => programItemsOf(current?.plan_data), [current]);

  const save = async () => {
    if (!ids.length) { toast({ variant: 'destructive', title: 'Pilih minimal satu latihan' }); return; }
    if (endDate && endDate < today) { toast({ variant: 'destructive', title: 'Berlaku sampai sudah lewat' }); return; }
    setSaving(true);
    const exFreq = Object.fromEntries(ids.map((id) => [id, cleanFreq(planData.exFreq?.[id]) || base]));
    const { error } = await saveHomeProgram({ patientId, planData: { ...planData, exFreq }, endDate, note: note.trim() });
    if (error) { setSaving(false); toast({ variant: 'destructive', title: 'Home program gagal disimpan', description: error.message }); return; }
    toast({ title: 'Home program disimpan' });
    await load();
    setSaving(false);
  };

  const stop = async () => {
    if (!(await confirmAction(`Hentikan home program ${patient.full_name}? Latihannya hilang dari portal pasien.`))) return;
    setSaving(true);
    const { error } = await saveHomeProgram({ patientId, planData: {} });
    if (error) { setSaving(false); toast({ variant: 'destructive', title: 'Home program gagal dihentikan', description: error.message }); return; }
    toast({ title: 'Home program dihentikan' });
    await load();
    setSaving(false);
  };

  const kembali = (
    <Button variant="ghost" size="sm" className="-ml-2 h-10 text-app-muted" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/therapist/home-program'))}><ArrowLeft className="mr-1 h-4 w-4" />Kembali</Button>
  );

  if (loading && !patient) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-app-accent" /></div>;
  if (failed) {
    return (
      <div className="space-y-4">
        {kembali}
        <div className="rounded-app-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          <p>{patient ? 'Home program gagal dimuat.' : 'Pasien tidak ditemukan.'}</p>
          <Button variant="outline" className="mt-4 h-10" onClick={load}>Coba lagi</Button>
        </div>
      </div>
    );
  }

  const status = !current || (!running && !current.expired) ? 'Belum ada program'
    : current.expired ? `Berakhir ${shortDate(current.end_date)}`
      : `${current.source === 'home' ? 'Diatur' : 'Dari SOAP'} ${shortDate(current.prescribed_at)}${current.by ? ` oleh ${current.by}` : ''}`;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      {kembali}
      <section className="rounded-app-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="break-words text-lg font-semibold text-slate-900">{patient.full_name}</h2>
        <p className="text-sm text-slate-500">{[patient.medical_record_number, status].filter(Boolean).join(' · ')}</p>
        {namaDiagnosa.length > 0 && <p className="mt-1 text-xs text-slate-500">{namaDiagnosa.join(', ')}</p>}
      </section>

      <section className="rounded-app-lg border border-slate-200 bg-white p-4 shadow-sm">
        <PlanChecklist
          diagnosisLabels={labels}
          value={planData}
          onChange={(pd) => setPlanData(pd)}
          patientId={patientId}
          showVideo
          previousProgram={previousProgram}
          showModalities={false}
          showNotes={false}
          defaultFreq={base}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-app-lg border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-4 text-sm font-semibold text-slate-800">Jadwal utama</h3>
          <ExerciseFreqPicker name="jadwal utama" value={base} onChange={setBase} />
        </section>
        <section className="space-y-4 rounded-app-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="space-y-2">
            <Label htmlFor="hp-sampai">Berlaku sampai</Label>
            <div data-kchips="rata" className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-2">
              {LAMA.map(([w, label]) => {
                const v = w ? addDaysIso(today, w * 7) : '';
                return (
                  <Button key={w} type="button" size="sm" variant={endDate === v ? 'default' : 'outline'} aria-pressed={endDate === v}
                    className={cn('h-10', endDate === v && 'bg-app-accent text-white hover:bg-app-accent-hover')} onClick={() => setEndDate(v)}>{label}</Button>
                );
              })}
            </div>
            <Input id="hp-sampai" type="date" min={today} value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-11 bg-white text-base sm:text-sm" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="hp-pesan">Pesan untuk pasien (opsional)</Label>
            <Textarea id="hp-pesan" value={note} maxLength={500} rows={3} onChange={(e) => setNote(e.target.value)}
              placeholder="Mis. kompres dingin 10 menit setelah latihan" className="bg-white text-base sm:text-sm" />
          </div>
        </section>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button className="h-12 sm:min-w-[220px]" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{saving ? 'Menyimpan…' : 'Simpan home program'}
        </Button>
        {portalEnabled && (
          <Button variant="outline" className="h-12" onClick={() => setShowLink(true)}><Send className="mr-2 h-4 w-4" />Kirim tautan ke pasien</Button>
        )}
        {running && (
          <Button variant="outline" className="h-12 border-rose-200 text-rose-700 hover:bg-rose-50 sm:mr-auto" onClick={stop} disabled={saving}><Square className="mr-2 h-4 w-4" />Hentikan program</Button>
        )}
      </div>

      <SendClinaraDialog patient={showLink ? patient : null} onClose={() => setShowLink(false)} />
    </div>
  );
};

export default HomeProgramEditor;
