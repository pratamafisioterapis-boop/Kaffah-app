import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { todayWita } from '@/lib/soapFirst';
import {
  addDaysIso, weekDaysIso, dayLabel, shortDay, dayNum, shortDate,
  collectDiagnosisIds, diagnosisLabelText,
} from '@/lib/simpleMode';
import { loadDiagnosisLabels } from '@/lib/simpleDiagnosis';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, ChevronLeft, ChevronRight, Plus, Trash2, Send, FileText, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePortalEnabled } from '@/hooks/usePortalEnabled';
import SendClinaraDialog from '@/components/admin/patients/SendClinaraDialog';
import PatientPicker from '@/components/simple/PatientPicker';
import { Avatar } from '@/components/simple/SimpleHome';
import { weeksSince, effectiveProcedureCode, cleanProcedureName } from '@/lib/postop';

const RECAP_COLS = 'id, recap_date, patient_id, diagnosis, therapist_id, therapist_name, status';

// Jadwal per hari tanpa jam. Satu baris jadwal = satu kunjungan (daily_recaps) pada hari itu.
// Tidak membuat appointment, jadi tidak ada notifikasi WhatsApp/Telegram dan tidak ada batas jam.
const SimpleSchedule = ({ therapist }) => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const clinicId = userDetails?.clinic_id;
  const [date, setDate] = useState(todayWita());
  const [rows, setRows] = useState([]);
  const [patientsById, setPatientsById] = useState({});
  const [loading, setLoading] = useState(true);
  const [therapists, setTherapists] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [labelById, setLabelById] = useState({});
  const navigate = useNavigate();
  const portalEnabled = usePortalEnabled();
  const [clinaraPatient, setClinaraPatient] = useState(null);
  const [postopByPatient, setPostopByPatient] = useState({});
  const [savedRecaps, setSavedRecaps] = useState(new Set()); // kunjungan yang sudah punya catatan sesi

  const week = useMemo(() => weekDaysIso(date), [date]);

  const load = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    const { data, error } = await supabase.from('daily_recaps').select(RECAP_COLS)
      .eq('clinic_id', clinicId).gte('recap_date', week[0]).lte('recap_date', week[6]).order('created_at');
    if (error) { toast({ variant: 'destructive', title: 'Gagal memuat jadwal', description: error.message }); setLoading(false); return; }
    setRows(data || []);
    const recapIds = (data || []).map((r) => r.id);
    if (recapIds.length) {
      const { data: mrs } = await supabase.from('medical_records').select('daily_recap_id').in('daily_recap_id', recapIds);
      setSavedRecaps(new Set((mrs || []).map((m) => m.daily_recap_id)));
    } else setSavedRecaps(new Set());
    loadDiagnosisLabels(collectDiagnosisIds(data)).then(setLabelById);
    const ids = [...new Set((data || []).map((r) => r.patient_id).filter(Boolean))];
    if (ids.length) {
      const { data: ps } = await supabase.from('patients').select('id, full_name, birth_date, phone, nickname').in('id', ids);
      setPatientsById(Object.fromEntries((ps || []).map((p) => [p.id, p])));
      // Episode pasca operasi aktif: tampilkan prosedur, minggu, dan fase di baris jadwal.
      const { data: eps } = await supabase.from('postop_episodes')
        .select('patient_id, procedure_code, procedure_name, surgery_date, phase_key')
        .eq('clinic_id', clinicId).eq('status', 'active').in('patient_id', ids).order('surgery_date');
      const codes = [...new Set((eps || []).map((e) => effectiveProcedureCode(e)))];
      let phaseLabel = {};
      if (codes.length) {
        const { data: tpls } = await supabase.from('postop_protocol_templates')
          .select('procedure_code, clinic_id, phases').in('procedure_code', codes).eq('is_active', true);
        (tpls || []).forEach((t) => {
          (t.phases || []).forEach((ph) => {
            const k = `${t.procedure_code}:${ph.key}`;
            if (!phaseLabel[k] || t.clinic_id) phaseLabel[k] = ph.label;
          });
        });
      }
      setPostopByPatient(Object.fromEntries((eps || []).map((e) => [e.patient_id, { ...e, phase: phaseLabel[`${effectiveProcedureCode(e)}:${e.phase_key}`] || null }])));
    } else {
      setPatientsById({});
      setPostopByPatient({});
    }
    setLoading(false);
  }, [clinicId, week, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    window.addEventListener('medical-record-updated', load);
    return () => window.removeEventListener('medical-record-updated', load);
  }, [load]);

  useEffect(() => {
    if (!clinicId || therapist?.id) return;
    supabase.from('physiotherapists').select('id, name').eq('clinic_id', clinicId).eq('is_active', true).order('name')
      .then(({ data }) => setTherapists(data || []));
  }, [clinicId, therapist?.id]);

  const countByDay = useMemo(() => {
    const m = {};
    rows.forEach((r) => { m[r.recap_date] = (m[r.recap_date] || 0) + 1; });
    return m;
  }, [rows]);
  const dayRows = rows.filter((r) => r.recap_date === date);

  const remove = async (r) => {
    const name = patientsById[r.patient_id]?.full_name || 'pasien ini';
    if (!window.confirm(`Hapus ${name} dari jadwal ${shortDate(date)}?`)) return;
    const { error } = await supabase.from('daily_recaps').delete().eq('id', r.id);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menghapus', description: error.message }); return; }
    setRows((list) => list.filter((x) => x.id !== r.id));
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 pb-6">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <p className="text-sm font-semibold text-app-muted">{dayLabel(date)}</p>
          <h1 className="text-[28px] font-extrabold leading-tight text-app-ink">Jadwal</h1>
        </div>
        <Button className="h-12 rounded-2xl px-5 font-extrabold" onClick={() => setShowAdd(true)}><Plus className="mr-1.5 h-5 w-5" />Tambah</Button>
      </div>

      <Card className="space-y-3 rounded-[24px] border-app-border bg-white p-3">
        <div>
          <div className="grid grid-cols-7 gap-1">
            {week.map((d) => {
              const active = d === date;
              const n = countByDay[d] || 0;
              return (
                <button key={d} type="button" onClick={() => setDate(d)}
                  className={`min-h-[64px] min-w-0 rounded-2xl px-0.5 py-2 text-center text-xs transition-colors active:scale-95 ${active ? 'bg-app-accent font-bold text-white' : 'bg-app-soft/60 text-app-ink hover:bg-app-soft'}`}>
                  <div className={active ? 'opacity-80' : 'text-app-muted'}>{shortDay(d)}</div>
                  <div className="text-base font-extrabold">{dayNum(d)}</div>
                  <div className={active ? 'opacity-90' : n ? 'font-bold text-app-accent' : 'text-slate-300'}>{n || '·'}</div>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button variant="outline" size="icon" className="h-10 w-9 shrink-0 rounded-xl sm:w-10" aria-label="Minggu sebelumnya" onClick={() => setDate(addDaysIso(date, -7))}><ChevronLeft className="h-4 w-4" /></Button>
          <Input type="date" className="h-10 min-w-0 flex-1 rounded-xl px-2 text-[13px] sm:max-w-[11rem] sm:flex-none sm:px-3 sm:text-sm [&::-webkit-calendar-picker-indicator]:ml-0 [&::-webkit-calendar-picker-indicator]:p-0" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <Button variant="outline" size="sm" className="h-10 shrink-0 whitespace-nowrap rounded-xl px-3 font-bold" onClick={() => setDate(todayWita())}>Hari ini</Button>
          <Button variant="outline" size="icon" className="h-10 w-9 shrink-0 rounded-xl sm:w-10" aria-label="Minggu berikutnya" onClick={() => setDate(addDaysIso(date, 7))}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </Card>

      {loading ? (
        <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>
      ) : dayRows.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-app-border bg-white/60 p-8 text-center text-sm text-app-muted">Belum ada pasien dijadwalkan pada hari ini.</div>
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {dayRows.map((r) => {
            const p = patientsById[r.patient_id];
            const ep = postopByPatient[r.patient_id];
            const wk = ep ? weeksSince(ep.surgery_date, r.recap_date) : null;
            return (
              <li key={r.id} className="min-w-0 rounded-[22px] border border-app-border bg-white p-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <Avatar name={p?.full_name} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-bold text-app-ink">{p?.full_name || 'Pasien'}</div>
                    <div className="truncate text-xs text-app-muted">
                      {diagnosisLabelText(r.diagnosis, labelById) || 'Diagnosa diisi lewat SOAP'}
                    </div>
                    {ep && (
                      <div className="mt-0.5 truncate text-xs font-semibold text-app-accent">
                        {cleanProcedureName(ep.procedure_name)}{wk != null && wk >= 0 ? ` · minggu ${wk}` : ''}{ep.phase ? ` · ${ep.phase}` : ''}
                      </div>
                    )}
                    {r.therapist_name && <div className="text-[11px] text-slate-400">Terapis: {r.therapist_name}</div>}
                  </div>
                  <div className="flex shrink-0 items-center">
                    {portalEnabled && p && (
                      <Button variant="ghost" size="icon" aria-label="Kirim link Clinara" title="Kirim link Clinara" onClick={() => setClinaraPatient(p)}><Send className="h-4 w-4 text-app-accent" /></Button>
                    )}
                    <Button variant="ghost" size="icon" aria-label="Hapus dari jadwal" onClick={() => remove(r)}><Trash2 className="h-4 w-4 text-slate-400" /></Button>
                  </div>
                </div>
                {therapist?.id && (
                  <button
                    type="button"
                    title="Ukur, beri latihan, dan catat sesi ini"
                    onClick={() => navigate(`/therapist/sesi/${r.id}`)}
                    className={`mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold transition-transform active:scale-[0.98] ${savedRecaps.has(r.id) ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'bg-app-accent text-white'}`}
                  >
                    {savedRecaps.has(r.id)
                      ? <><CheckCircle2 className="h-4 w-4" />Sesi tersimpan · Ubah</>
                      : <><FileText className="h-4 w-4" />Mulai sesi</>}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <SendClinaraDialog patient={clinaraPatient} onClose={() => setClinaraPatient(null)} />
      <AddVisitDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        date={date}
        clinicId={clinicId}
        therapist={therapist}
        therapists={therapists}
        existingPatientIds={dayRows.map((r) => r.patient_id)}
        onSaved={() => { setShowAdd(false); load(); }}
      />
    </div>
  );
};

const AddVisitDialog = ({ open, onClose, date, clinicId, therapist, therapists, existingPatientIds, onSaved }) => {
  const { toast } = useToast();
  const [patient, setPatient] = useState(null);
  const [therapistId, setTherapistId] = useState('none');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setPatient(null);
      setTherapistId(therapist?.id || therapists[0]?.id || 'none');
    }
  }, [open, therapist?.id, therapists]);

  const save = async () => {
    if (!patient) { toast({ variant: 'destructive', title: 'Pilih pasien dulu' }); return; }
    if (existingPatientIds.includes(patient.id)) { toast({ variant: 'destructive', title: 'Pasien ini sudah ada di jadwal hari itu' }); return; }
    const t = therapist?.id ? therapist : therapists.find((x) => x.id === therapistId);
    setSaving(true);
    const { error } = await supabase.from('daily_recaps').insert({
      clinic_id: clinicId,
      patient_id: patient.id,
      actual_patient_id: patient.id,
      recap_date: date,
      therapist_id: t?.id || null,
      therapist_name: t?.name || null,
      amount: 0,
    });
    setSaving(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message }); return; }
    toast({ title: `${patient.full_name} dijadwalkan ${shortDate(date)}` });
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="dlg-sport rounded-[28px] sm:rounded-[28px] max-h-[92vh] overflow-y-auto max-w-lg">
        <DialogHeader>
          <DialogTitle>Tambah pasien ke {shortDate(date)}</DialogTitle>
          <DialogDescription>Tanpa jam. Diagnosa diisi nanti lewat SOAP.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1"><Label>Pasien</Label><PatientPicker clinicId={clinicId} value={patient} onChange={setPatient} /></div>
          {!therapist?.id && (
            <div className="space-y-1">
              <Label>Terapis</Label>
              {therapists.length === 0 ? (
                <p className="text-xs text-amber-700">Belum ada terapis di klinik ini. Jadikan owner sebagai terapis di Super Admin agar SOAP bisa ditulis.</p>
              ) : (
                <Select value={therapistId} onValueChange={setTherapistId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{therapists.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="dlg-foot">
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SimpleSchedule;
