import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { createMedicalRecord, updateMedicalRecord } from '@/lib/api';
import { kabari } from '@/lib/kabarPulau';
import { todayWita } from '@/lib/soapFirst';
import { getCurrentProgram, programItemsOf } from '@/lib/homeProgram';
import {
  REGIONS, LATERALITY_OPTIONS, sideLabelsFor, formatPostopAge, weeksSince,
  measuresForRegion, groupMeasuresByCategory, validateMeasureValue, episodeWords, pickTemplate, effectiveProcedureCode, suggestPhaseKey, cleanProcedureName } from '@/lib/postop';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import IsianEkstensi from '@/components/therapist/IsianEkstensi';
import { adalahEkstensi, kataEkstensi } from '@/lib/romEkstensi';
import PlanChecklist from '@/components/therapist/PlanChecklist';
import { Loader2, ArrowLeft, Plus, Trash2, Save, X } from 'lucide-react';

const regionLabel = (key) => REGIONS.find((r) => r.key === key)?.label || key;
const sideText = (v) => LATERALITY_OPTIONS.find((o) => o.value === v)?.label || '-';
const fmt = (n) => (n == null ? '-' : Number(Number(n).toFixed(2)).toString());

// Layar Sesi untuk klinik pasca operasi: satu halaman untuk satu kunjungan (daily_recaps).
// Pengukuran tersimpan langsung ke postop_measurements; latihan + catatan disimpan sebagai satu
// baris medical_records (plan_data.exercises), yang dibaca program latihan Clinara pasien.
// S/O/A tidak diwajibkan di sini; klinik ini tidak memakai aturan SOAP-first.
const PostopSession = ({ therapist }) => {
  const { recapId } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [recap, setRecap] = useState(null);
  const [patient, setPatient] = useState(null);
  const [episode, setEpisode] = useState(null);
  const [phaseProgram, setPhaseProgram] = useState(null);
  const [sessionRecords, setSessionRecords] = useState([]); // rekam sesi sebelumnya (riwayat latihan), terbaru dulu
  const [epMeasures, setEpMeasures] = useState([]); // NPRS + lingkar bengkak seluruh episode (syarat naik level)
  const [defs, setDefs] = useState([]);
  const [measures, setMeasures] = useState([]);
  const [existing, setExisting] = useState(null);
  const [previous, setPrevious] = useState(null);
  const [planData, setPlanData] = useState(null);
  const [planText, setPlanText] = useState('');
  const [note, setNote] = useState('');
  const [complaint, setComplaint] = useState('');
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState(false);

  const [mCode, setMCode] = useState('');
  const [vOp, setVOp] = useState('');
  const [vContra, setVContra] = useState('');
  const [vSingle, setVSingle] = useState('');
  const [savingM, setSavingM] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: rc, error } = await supabase.from('daily_recaps')
      .select('id, clinic_id, patient_id, recap_date').eq('id', recapId).maybeSingle();
    if (error || !rc) {
      toast({ variant: 'destructive', title: 'Kunjungan tidak ditemukan', description: error?.message });
      setLoading(false);
      return;
    }
    setRecap(rc);
    const [pRes, epRes, dRes, recRes, prevRes] = await Promise.all([
      supabase.from('patients').select('id, full_name, medical_record_number').eq('id', rc.patient_id).maybeSingle(),
      supabase.from('postop_episodes').select('*').eq('patient_id', rc.patient_id).eq('status', 'active')
        .order('surgery_date', { ascending: false }).limit(1),
      supabase.from('postop_measure_defs').select('*').order('name'),
      supabase.from('medical_records').select('id, subjective, assessment, plan, plan_data').eq('daily_recap_id', recapId).maybeSingle(),
      supabase.from('medical_records').select('plan_data, created_at, daily_recap_id').eq('patient_id', rc.patient_id)
        .neq('daily_recap_id', recapId).order('created_at', { ascending: false }).limit(10),
    ]);
    setPatient(pRes.data || null);
    const ep = epRes.data?.[0] || null;
    setEpisode(ep);
    // Latihan fase aktif: dari fase hasil atur terapis, atau dari template protokol.
    setPhaseProgram(null);
    if (ep) {
      let phases = ep.custom_phases;
      if (!Array.isArray(phases)) {
        const { data: tpls } = await supabase.from('postop_protocol_templates').select('id, clinic_id, procedure_code, phases')
          .eq('procedure_code', effectiveProcedureCode(ep)).eq('is_active', true);
        phases = pickTemplate(tpls || [], ep)?.phases;
      }
      // Fase belum diatur: pakai fase menurut minggu sejak operasi.
      const key = ep.phase_key || suggestPhaseKey(phases, weeksSince(ep.surgery_date, rc.recap_date || todayWita()));
      const ph = (phases || []).find((x) => x.key === key);
      if (ph?.exercises?.length) setPhaseProgram({ label: `fase "${ph.label}"`, items: ph.exercises });
    }
    setDefs(dRes.data || []);
    if (recRes.data) {
      setExisting(recRes.data);
      setPlanData(recRes.data.plan_data || null);
      setPlanText(recRes.data.plan || '');
      setNote(recRes.data.assessment || '');
      setComplaint(recRes.data.subjective || '');
    }
    // Program terakhir = rekam terbaru yang berisi latihan.
    const prevWithEx = (prevRes.data || []).find((r) => {
      const ex = r.plan_data?.exercises;
      return ex && Object.values(ex).some(Boolean);
    });
    if (prevWithEx) {
      const pd = prevWithEx.plan_data;
      setPrevious(programItemsOf(pd));
    }
    const { data: running } = await getCurrentProgram(rc.patient_id);
    if (running?.source === 'home') setPrevious(programItemsOf(running.plan_data));
    // Riwayat exercise: tiga kunjungan terakhir yang berisi latihan.
    const histRecs = (prevRes.data || []).filter((r) => r.plan_data?.exercises
      && Object.values(r.plan_data.exercises).some(Boolean)).slice(0, 3);
    if (histRecs.length) {
      const ids = [...new Set(histRecs.flatMap((r) => Object.keys(r.plan_data.exercises).filter((id) => r.plan_data.exercises[id])))];
      const { data: names } = await supabase.from('plan_exercises').select('id, name').in('id', ids);
      const nameOf = Object.fromEntries((names || []).map((n) => [n.id, n.name]));
      // Tanggal riwayat = tanggal kunjungan (daily_recaps), bukan waktu rekam medis dibuat.
      const recapIds = [...new Set(histRecs.map((r) => r.daily_recap_id).filter(Boolean))];
      const { data: recs } = recapIds.length
        ? await supabase.from('daily_recaps').select('id, recap_date').in('id', recapIds) : { data: [] };
      const dateOf = Object.fromEntries((recs || []).map((x) => [x.id, x.recap_date]));
      setHistory(histRecs.map((r) => ({
        date: dateOf[r.daily_recap_id] || (r.created_at || '').slice(0, 10),
        items: Object.keys(r.plan_data.exercises).filter((id) => r.plan_data.exercises[id])
          .map((id) => ({ id, name: nameOf[id] || 'Latihan', dose: r.plan_data.exDose?.[id] || '' })),
      })));
    }
    if (ep) {
      const [recsRes, clinRes] = await Promise.all([
        supabase.from('medical_records').select('plan_data, created_at, daily_recap_id').eq('patient_id', rc.patient_id)
          .neq('daily_recap_id', recapId).gte('created_at', ep.surgery_date).order('created_at', { ascending: false }).limit(80),
        supabase.from('postop_measurements').select('id, measure_code, measured_at, side, value, created_at')
          .eq('episode_id', ep.id).in('measure_code', ['nprs', 'swelling_girth']).order('measured_at', { ascending: false }).limit(40),
      ]);
      setSessionRecords(recsRes.data || []);
      setEpMeasures(clinRes.data || []);
    } else { setSessionRecords([]); setEpMeasures([]); }
    if (ep) {
      const { data: ms } = await supabase.from('postop_measurements').select('*')
        .eq('episode_id', ep.id).eq('measured_at', rc.recap_date).order('created_at');
      setMeasures(ms || []);
    }
    setLoading(false);
  }, [recapId, toast]);

  useEffect(() => { load(); }, [load]);

  const regionDefs = useMemo(() => (episode ? measuresForRegion(defs, episode.region) : []), [defs, episode]);
  const grouped = useMemo(() => groupMeasuresByCategory(regionDefs), [regionDefs]);
  const defByCode = useMemo(() => Object.fromEntries(defs.map((d) => [d.code, d])), [defs]);
  const selectedDef = defByCode[mCode];
  // Pengukuran hari ini yang baru diisi ikut dihitung untuk syarat naik level.
  const clinicalRows = useMemo(() => {
    const have = new Set(epMeasures.map((m) => m.id));
    return [...epMeasures, ...measures.filter((m) => ['nprs', 'swelling_girth'].includes(m.measure_code) && !have.has(m.id))];
  }, [epMeasures, measures]);
  const autoProgram = useMemo(
    () => (phaseProgram ? { phaseLabel: phaseProgram.label, items: phaseProgram.items, records: sessionRecords, clinicalRows } : null),
    [phaseProgram, sessionRecords, clinicalRows]
  );
  const sideLabels = sideLabelsFor(episode);
  const diagnosisLabels = useMemo(() => (episode?.procedure_name ? [cleanProcedureName(episode.procedure_name)] : []), [episode?.procedure_name]);

  const addMeasurement = async () => {
    if (!selectedDef || !episode) { toast({ variant: 'destructive', title: 'Pilih pengukuran dulu' }); return; }
    const rows = [];
    const push = (side, raw) => {
      if (raw === '' || raw == null) return null;
      const err = validateMeasureValue(selectedDef, raw);
      if (err) return err;
      rows.push({
        clinic_id: therapist.clinic_id, episode_id: episode.id, measure_code: selectedDef.code,
        measured_at: recap.recap_date, side, value: Number(raw), recorded_by: user?.id || null,
      });
      return null;
    };
    const errs = selectedDef.bilateral ? [push('operated', vOp), push('contralateral', vContra)] : [push('na', vSingle)];
    const firstErr = errs.find(Boolean);
    if (firstErr) { toast({ variant: 'destructive', title: firstErr }); return; }
    if (rows.length === 0) { toast({ variant: 'destructive', title: 'Isi minimal satu nilai' }); return; }
    setSavingM(true);
    const { data, error } = await supabase.from('postop_measurements').insert(rows).select();
    setSavingM(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message }); return; }
    setMeasures((m) => [...m, ...(data || [])]);
    setVOp(''); setVContra(''); setVSingle(''); setMCode('');
  };

  const removeMeasurement = async (id) => {
    const { error } = await supabase.from('postop_measurements').delete().eq('id', id);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menghapus', description: error.message }); return; }
    setMeasures((m) => m.filter((x) => x.id !== id));
  };

  const hasExercises = !!planData?.exercises && Object.values(planData.exercises).some(Boolean);

  const save = async () => {
    if (!hasExercises && !complaint.trim() && !note.trim() && !(planText || '').trim() && measures.length === 0) {
      toast({ variant: 'destructive', title: 'Belum ada isi', description: 'Isi keluhan, pemeriksaan, atau pilih minimal satu exercise.' });
      return;
    }
    setSaving(true);
    const payload = {
      subjective: complaint.trim(),
      objective: existing ? undefined : '',
      assessment: note.trim(),
      plan: planText || '',
      plan_data: planData,
    };
    let result;
    if (existing) {
      result = await updateMedicalRecord(existing.id, payload);
    } else {
      result = await createMedicalRecord({
        ...payload,
        patient_id: recap.patient_id,
        daily_recap_id: recap.id,
        created_by: therapist.user_id,
        record_type: 'DAILY_EVALUATION',
        created_at: `${recap.recap_date}T12:00:00`,
      });
    }
    setSaving(false);
    if (result?.error) { toast({ variant: 'destructive', title: 'Gagal menyimpan', description: result.error.message }); return; }
    window.dispatchEvent(new CustomEvent('medical-record-updated', { detail: { patientId: recap.patient_id } }));
    if (!kabari({ id: `soap:${recap.id}`, nada: 'hijau', ikon: 'cek', judul: 'Sesi tersimpan', isi: patient?.full_name, sesi: recap.id, depan: true })) toast({ title: 'Sesi tersimpan' });
    navigate('/therapist/booking');
  };

  if (loading) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>;
  if (!recap || !patient) {
    return (
      <div className="space-y-3">
        <Button variant="outline" onClick={() => navigate('/therapist/booking')}><ArrowLeft className="mr-2 h-4 w-4" />Kembali ke jadwal</Button>
        <p className="text-sm text-slate-500">Kunjungan tidak ditemukan.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-4 pb-32 lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-5 lg:pb-10">
      <div className="space-y-1 lg:col-span-2">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate('/therapist/booking')}>
          <ArrowLeft className="mr-1 h-4 w-4" />Jadwal
        </Button>
        <h1 className="text-2xl font-extrabold leading-tight text-app-ink">{patient.full_name}</h1>
        {episode ? (
          <p className="text-sm text-slate-600">
            {cleanProcedureName(episode.procedure_name)} ({regionLabel(episode.region)}, {sideText(episode.laterality)}) ·{' '}
            <b>{formatPostopAge(episode.surgery_date, recap.recap_date)}</b> {episodeWords(episode).since}
            {episode.surgeon_restrictions ? <span className="block text-amber-700">Restriksi operator: {episode.surgeon_restrictions}</span> : null}
          </p>
        ) : (
          <p className="text-sm text-amber-700">
            Belum ada kasus aktif. Buat di Pemantauan pemulihan.
          </p>
        )}
        <p className="text-xs text-slate-400">Kunjungan {recap.recap_date}{existing ? ' sudah tersimpan. Simpan untuk memperbarui.' : ''}</p>
      </div>

      <div className="contents">
      <Card className="space-y-2 rounded-[24px] border-app-border bg-white p-4">
        <Label className="font-medium text-slate-800">Keluhan hari ini</Label>
        <Textarea rows={3} value={complaint} onChange={(e) => setComplaint(e.target.value)}
          placeholder="Keluhan pasien hari ini: nyeri, bengkak, kaku, aktivitas yang sulit…" />
      </Card>

      {episode && (
        <Card className="space-y-3 rounded-[24px] border-app-border bg-white p-4">
          <div className="font-medium text-slate-800">Pemeriksaan hari ini (opsional)</div>
          {measures.length > 0 && (
            <ul className="divide-y rounded-app border text-sm">
              {measures.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span>{defByCode[m.measure_code]?.name || m.measure_code}
                    {sideLabels[m.side] !== '-' && <span className="text-slate-500"> · {sideLabels[m.side]}</span>}
                    : {adalahEkstensi(m.measure_code) ? <b>{kataEkstensi(m.value)}</b> : <><b>{fmt(m.value)}</b> {defByCode[m.measure_code]?.unit || ''}</>}
                  </span>
                  <Button variant="ghost" size="icon" aria-label="Hapus pengukuran" onClick={() => removeMeasurement(m.id)}>
                    <Trash2 className="h-4 w-4 text-slate-400" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Select value={mCode} onValueChange={(v) => { setMCode(v); setVOp(''); setVContra(''); setVSingle(''); }}>
            <SelectTrigger><SelectValue placeholder="Tambah pengukuran (nyeri, ROM, kekuatan…)" /></SelectTrigger>
            <SelectContent className="max-h-72">
              {grouped.map((g) => (
                <React.Fragment key={g.category}>
                  <div className="px-2 py-1 text-xs font-semibold text-slate-400">{g.label}</div>
                  {g.items.map((d) => <SelectItem key={d.code} value={d.code}>{d.name}</SelectItem>)}
                </React.Fragment>
              ))}
            </SelectContent>
          </Select>
          {selectedDef && (
            <div className="flex flex-wrap items-end gap-3">
              {adalahEkstensi(selectedDef) ? (
                <div className="grid w-full gap-3 sm:grid-cols-2">
                  <IsianEkstensi label={sideLabels.operated} value={vOp} onChange={setVOp} />
                  <IsianEkstensi label="Sisi sehat" value={vContra} onChange={setVContra} />
                </div>
              ) : selectedDef.bilateral ? (
                <>
                  <div className="space-y-1"><Label>{sideLabels.operated} {selectedDef.unit ? `(${selectedDef.unit})` : ''}</Label>
                    <Input className="w-32" inputMode="decimal" value={vOp} onChange={(e) => setVOp(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Sisi sehat {selectedDef.unit ? `(${selectedDef.unit})` : ''}</Label>
                    <Input className="w-32" inputMode="decimal" value={vContra} onChange={(e) => setVContra(e.target.value)} /></div>
                </>
              ) : (
                <div className="space-y-1"><Label>Nilai {selectedDef.unit ? `(${selectedDef.unit})` : ''}</Label>
                  <Input className="w-32" inputMode="decimal" value={vSingle} onChange={(e) => setVSingle(e.target.value)} /></div>
              )}
              <Button onClick={addMeasurement} disabled={savingM}>
                {savingM ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}Tambah
              </Button>
            </div>
          )}
        </Card>
      )}

      <Card className="space-y-3 rounded-[24px] border-app-border bg-white p-4">
        <div className="font-medium text-slate-800">Exercise pasien</div>
        {history.length > 0 && (
          <div className="rounded-app border bg-slate-50 p-3 text-sm space-y-2">
            <div className="text-xs font-semibold text-slate-500">Riwayat exercise sebelumnya</div>
            {history.map((h) => (
              <div key={h.date + h.items[0]?.id}>
                <div className="font-medium text-slate-700">{h.date}</div>
                <div className="text-slate-600">{h.items.map((i) => `${i.name}${i.dose ? ` (${i.dose})` : ''}`).join(', ')}</div>
              </div>
            ))}
          </div>
        )}
        <PlanChecklist
          diagnosisLabels={diagnosisLabels}
          value={planData}
          goalsEnabled={false}
          patientId={recap?.patient_id}
          showModalities={false}
          showNotes={false}
          previousProgram={previous}
          phaseProgram={phaseProgram}
          autoProgram={autoProgram}
          onChange={(pd, text) => { setPlanData(pd); setPlanText(text); }}
        />
      </Card>

      <div className="space-y-4">
        <Card className="space-y-2 rounded-[24px] border-app-border bg-white p-4">
          <Label className="font-medium text-slate-800">Catatan sesi (opsional)</Label>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="Respons terhadap latihan, nyeri/bengkak, hal yang perlu dipantau…" />
        </Card>
        {/* Bilah aksi: di HP menggantikan menu bawah (rata, penuh selebar layar, tanpa bayangan melayang); di desktop berupa kartu tepat di bawah Catatan sesi (tidak melayang). */}
        <div className="fixed inset-x-0 bottom-0 z-[58] border-t border-app-border bg-white px-3 pb-[calc(10px+env(safe-area-inset-bottom,0px))] pt-2.5 lg:static lg:z-auto lg:rounded-[24px] lg:border lg:bg-white lg:p-4">
          <div className="mx-auto flex max-w-md items-center gap-2 lg:max-w-none lg:justify-end">
            <button type="button" onClick={() => navigate('/therapist/booking')} disabled={saving}
              className="flex h-12 shrink-0 items-center gap-1.5 rounded-[16px] border border-app-border px-4 text-sm font-bold text-app-muted transition-colors hover:bg-app-soft active:bg-app-soft disabled:opacity-50 lg:h-12 lg:flex-1 lg:justify-center lg:text-[15px] lg:font-extrabold">
              <X className="h-4 w-4" aria-hidden="true" />Batal
            </button>
            <Button className="h-12 flex-1 rounded-[16px] text-[15px] font-extrabold lg:h-12 lg:flex-1" onClick={save} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Save className="mr-2 h-5 w-5" />}{existing ? 'Simpan perubahan' : 'Simpan sesi'}
            </Button>
          </div>
        </div>
      </div>
      </div>

    </div>
  );
};

export default PostopSession;
