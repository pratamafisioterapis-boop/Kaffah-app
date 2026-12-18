import React, { useCallback, useEffect, useState } from 'react';
import { Dumbbell, Play, Check, Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import ExerciseTimer from '@/components/portal/ExerciseTimer';
import { isHoldExercise } from '@/lib/exerciseTimer';

// Latihan di klinik saat sesi: program dari SOAP terbaru, dosis bisa diubah di sini (ikut mengubah SOAP),
// timer + video sama dengan portal pasien, hasilnya dicatat terpisah dari kepatuhan home program.
// Skema: supabase/migrations/20261209140000_therapist_clinic_exercise_session.sql
const ClinicExerciseSessionDialog = ({ open, onClose, patient }) => {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [doses, setDoses] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [media, setMedia] = useState({});
  const [timerFor, setTimerFor] = useState(null);
  const patientId = patient?.id;

  const load = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    const { data, error } = await supabase.rpc('therapist_get_exercise_program', { p_patient_id: patientId });
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal memuat program latihan', description: error.message });
      setItems([]);
      setLoading(false);
      return;
    }
    const list = data || [];
    setItems(list);
    setDoses(Object.fromEntries(list.map((i) => [i.exercise_id, i.dose || ''])));
    setLoading(false);
    const ids = list.filter((i) => i.has_video || i.has_illustration).map((i) => i.exercise_id);
    if (ids.length) {
      const { data: res } = await supabase.functions.invoke('portal-exercise-video', { body: { patient_id: patientId, exercise_ids: ids } });
      setMedia(res?.items || {});
    }
  }, [patientId, toast]);

  useEffect(() => {
    if (open && patientId) { setTimerFor(null); setMedia({}); load(); }
  }, [open, patientId, load]);

  const saveDose = async (item) => {
    const dose = (doses[item.exercise_id] || '').trim();
    setSavingId(item.exercise_id);
    const { error } = await supabase.rpc('therapist_set_exercise_dose', { p_patient_id: patientId, p_exercise_id: item.exercise_id, p_dose: dose });
    setSavingId(null);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan dosis', description: error.message }); return; }
    // Pengaturan timer manual dihapus di server; timer ikut dosis baru.
    setItems((prev) => prev.map((i) => (i.exercise_id === item.exercise_id ? { ...i, dose, timer: null } : i)));
    toast({ title: 'Dosis disimpan', description: 'SOAP terbaru dan program di portal pasien ikut berubah.' });
  };

  const finish = async (item, secs, fb) => {
    const { error } = await supabase.rpc('therapist_log_clinic_exercise', {
      p_patient_id: patientId, p_exercise_id: item.exercise_id, p_duration: secs > 0 ? secs : null, p_dose: item.dose || null,
      p_pain: fb?.pain ?? null, p_note: fb?.note || null, p_quality: fb?.quality || null,
    });
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal mencatat latihan', description: error.message });
      throw error;
    }
    setItems((prev) => prev.map((i) => (i.exercise_id === item.exercise_id ? { ...i, done_today: true } : i)));
    toast({ title: 'Latihan tercatat', description: item.title });
  };

  const m = timerFor ? media[timerFor.exercise_id] : null;

  return (
    <>
      <Dialog open={open && !timerFor} onOpenChange={(v) => { if (!v) onClose(); }}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg max-h-[88vh] grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 pr-6 text-left"><Dumbbell className="w-4 h-4 shrink-0" /><span className="min-w-0 break-words">Latihan sesi: {patient?.name}</span></DialogTitle>
            <DialogDescription className="text-left">Program dari SOAP terbaru. Mengubah dosis ikut mengubah SOAP dan program di portal pasien.</DialogDescription>
          </DialogHeader>
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="animate-spin w-5 h-5" /></div>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Pasien ini belum punya latihan di SOAP. Tambahkan latihan di bagian Plan SOAP terlebih dahulu.</p>
          ) : (
            <ul className="space-y-3">
              {items.map((i) => {
                const hold = isHoldExercise(i.exercise_type, i.dose, i.timer);
                const changed = (doses[i.exercise_id] ?? '') !== (i.dose || '');
                return (
                  <li key={i.exercise_id} className="min-w-0 rounded-xl border border-slate-200 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 break-words">{i.title}</p>
                        <span className="text-[11px] font-medium text-slate-500">{hold ? 'Isometrik · pakai timer' : 'Isotonik · repetisi'}</span>
                      </div>
                      {i.done_today && <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-full px-2 py-0.5"><Check className="w-3 h-3" />Dilakukan hari ini</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        value={doses[i.exercise_id] ?? ''}
                        onChange={(e) => setDoses((p) => ({ ...p, [i.exercise_id]: e.target.value }))}
                        maxLength={200}
                        aria-label={`Dosis ${i.title}`}
                        placeholder="Dosis, mis. 3 x 10"
                        className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                      <button type="button" disabled={!changed || savingId === i.exercise_id} onClick={() => saveDose(i)}
                        className="h-9 shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 disabled:opacity-40">
                        {savingId === i.exercise_id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}Simpan
                      </button>
                    </div>
                    <button type="button" disabled={changed} onClick={() => setTimerFor(i)}
                      className="h-9 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-app-accent text-white text-sm font-semibold disabled:opacity-40">
                      {hold ? <Play className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}{changed ? 'Simpan dosis dulu' : hold ? 'Mulai latihan' : 'Catat hasil latihan'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogContent>
      </Dialog>
      {timerFor && (
        <ExerciseTimer
          clinicMode feedbackOnly={!isHoldExercise(timerFor.exercise_type, timerFor.dose, timerFor.timer)}
          title={timerFor.title} dose={timerFor.dose} timerCfg={timerFor.timer}
          hasVideo={!!timerFor.has_video} videoUrl={m?.url || undefined} poster={m?.poster || undefined}
          images={m?.images?.length ? m.images : m?.image ? [{ step_number: 1, url: m.image }] : []}
          done={timerFor.done_today}
          onClose={() => setTimerFor(null)}
          onDone={(secs, fb) => finish(timerFor, secs, fb)}
        />
      )}
    </>
  );
};

export default ClinicExerciseSessionDialog;
