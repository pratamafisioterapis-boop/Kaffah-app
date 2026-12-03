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
import { Loader2, ChevronLeft, ChevronRight, Plus, Trash2, CalendarDays, Send, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePortalEnabled } from '@/hooks/usePortalEnabled';
import SendClinaraDialog from '@/components/admin/patients/SendClinaraDialog';
import PatientPicker from '@/components/simple/PatientPicker';
import { weeksSince } from '@/lib/postop';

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

  const week = useMemo(() => weekDaysIso(date), [date]);

  const load = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    const { data, error } = await supabase.from('daily_recaps').select(RECAP_COLS)
      .eq('clinic_id', clinicId).gte('recap_date', week[0]).lte('recap_date', week[6]).order('created_at');
    if (error) { toast({ variant: 'destructive', title: 'Gagal memuat jadwal', description: error.message }); setLoading(false); return; }
    setRows(data || []);
    loadDiagnosisLabels(collectDiagnosisIds(data)).then(setLabelById);
    const ids = [...new Set((data || []).map((r) => r.patient_id).filter(Boolean))];
    if (ids.length) {
      const { data: ps } = await supabase.from('patients').select('id, full_name, birth_date, phone').in('id', ids);
      setPatientsById(Object.fromEntries((ps || []).map((p) => [p.id, p])));
      // Episode pasca operasi aktif: tampilkan prosedur, minggu, dan fase di baris jadwal.
      const { data: eps } = await supabase.from('postop_episodes')
        .select('patient_id, procedure_code, procedure_name, surgery_date, phase_key')
        .eq('clinic_id', clinicId).eq('status', 'active').in('patient_id', ids).order('surgery_date');
      const codes = [...new Set((eps || []).map((e) => e.procedure_code))];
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
      setPostopByPatient(Object.fromEntries((eps || []).map((e) => [e.patient_id, { ...e, phase: phaseLabel[`${e.procedure_code}:${e.phase_key}`] || null }])));
    } else {
      setPatientsById({});
      setPostopByPatient({});
    }
    setLoading(false);
  }, [clinicId, week, toast]);

  useEffect(() => { load(); }, [load]);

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-app-accent" /> Jadwal Pasien
          </h1>
          <p className="text-sm text-slate-500">{dayLabel(date)}</p>
        </div>
        <Button onClick={() => setShowAdd(true)}><Plus className="mr-2 h-4 w-4" />Tambah pasien</Button>
      </div>

      <Card className="p-3 space-y-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Minggu sebelumnya" onClick={() => setDate(addDaysIso(date, -7))}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="grid flex-1 grid-cols-7 gap-1">
            {week.map((d) => {
              const active = d === date;
              const n = countByDay[d] || 0;
              return (
                <button key={d} type="button" onClick={() => setDate(d)}
                  className={`rounded-app-sm border px-1 py-2 text-center text-xs ${active ? 'border-app-accent bg-app-soft font-semibold' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <div className="text-slate-500">{shortDay(d)}</div>
                  <div className="text-base">{dayNum(d)}</div>
                  <div className={n ? 'text-app-accent' : 'text-slate-300'}>{n || '·'}</div>
                </button>
              );
            })}
          </div>
          <Button variant="outline" size="icon" aria-label="Minggu berikutnya" onClick={() => setDate(addDaysIso(date, 7))}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" className="w-44" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <Button variant="outline" size="sm" onClick={() => setDate(todayWita())}>Hari ini</Button>
        </div>
      </Card>

      <Card>
        {loading ? (
          <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>
        ) : dayRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Belum ada pasien dijadwalkan pada hari ini.</div>
        ) : (
          <ul className="divide-y">
            {dayRows.map((r) => {
              const p = patientsById[r.patient_id];
              return (
                <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800">{p?.full_name || 'Pasien'}</div>
                    <div className="text-sm text-slate-500">
                      {diagnosisLabelText(r.diagnosis, labelById) || <span className="text-slate-400">Diagnosa diisi lewat SOAP</span>}
                    </div>
                    {postopByPatient[r.patient_id] && (() => {
                      const ep = postopByPatient[r.patient_id];
                      const wk = weeksSince(ep.surgery_date, r.recap_date);
                      return (
                        <div className="text-xs text-teal-700">
                          {ep.procedure_name}{wk != null && wk >= 0 ? ` · minggu ${wk}` : ''}{ep.phase ? ` · ${ep.phase}` : ''}
                        </div>
                      );
                    })()}
                    {r.therapist_name && <div className="text-xs text-slate-400">Terapis: {r.therapist_name}</div>}
                  </div>
                  <div className="flex shrink-0">
                    {portalEnabled && p && (
                      <Button variant="ghost" size="icon" aria-label="Kirim link Clinara" title="Kirim link Clinara" onClick={() => setClinaraPatient(p)}><Send className="h-4 w-4 text-green-600" /></Button>
                    )}
                    {therapist?.id && (
                      <Button variant="ghost" size="sm" aria-label="Mulai sesi" title="Ukur, beri latihan, dan catat sesi ini"
                        onClick={() => navigate(`/therapist/sesi/${r.id}`)}>
                        <FileText className="mr-1 h-4 w-4 text-app-accent" />Mulai sesi
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" aria-label="Hapus dari jadwal" onClick={() => remove(r)}><Trash2 className="h-4 w-4 text-slate-400" /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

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
      <DialogContent className="max-w-lg">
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
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SimpleSchedule;
