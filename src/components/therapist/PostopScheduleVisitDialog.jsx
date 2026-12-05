import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { addDaysIso, shortDate, dayLabel } from '@/lib/simpleMode';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Loader2 } from 'lucide-react';

const QUICK = [{ n: 1, l: 'Besok' }, { n: 2, l: '+2 hari' }, { n: 3, l: '+3 hari' }, { n: 7, l: '+1 minggu' }];

// Jadwalkan kunjungan berikutnya untuk satu episode. Sama dengan "Tambah pasien" di Jadwal Pasien:
// satu baris daily_recaps, tanpa jam, tanpa notifikasi WhatsApp/Telegram.
const PostopScheduleVisitDialog = ({ open, onClose, episode, therapist, today, onSaved }) => {
  const { toast } = useToast();
  const [date, setDate] = useState(addDaysIso(today, 1));
  const [therapists, setTherapists] = useState([]);
  const [therapistId, setTherapistId] = useState('none');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(addDaysIso(today, 1));
    setTherapistId(therapist?.id || 'none');
    if (!therapist?.id) {
      supabase.from('physiotherapists').select('id, name').eq('clinic_id', episode.clinic_id).eq('is_active', true).order('name')
        .then(({ data }) => { setTherapists(data || []); setTherapistId(data?.[0]?.id || 'none'); });
    }
  }, [open, today, therapist?.id, episode.clinic_id]);

  const save = async () => {
    if (!date || date < today) { toast({ variant: 'destructive', title: 'Pilih tanggal hari ini atau setelahnya' }); return; }
    const t = therapist?.id ? therapist : therapists.find((x) => x.id === therapistId);
    setSaving(true);
    const { data: dup, error: dErr } = await supabase.from('daily_recaps').select('id')
      .eq('clinic_id', episode.clinic_id).eq('patient_id', episode.patient_id).eq('recap_date', date).limit(1);
    if (dErr) { setSaving(false); toast({ variant: 'destructive', title: 'Gagal memeriksa jadwal', description: dErr.message }); return; }
    if (dup?.length) { setSaving(false); toast({ variant: 'destructive', title: 'Pasien ini sudah dijadwalkan pada tanggal itu' }); return; }
    const { error } = await supabase.from('daily_recaps').insert({
      clinic_id: episode.clinic_id, patient_id: episode.patient_id, actual_patient_id: episode.patient_id,
      recap_date: date, therapist_id: t?.id || null, therapist_name: t?.name || null, amount: 0,
    });
    setSaving(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menjadwalkan', description: error.message }); return; }
    toast({ title: `Kunjungan dijadwalkan ${shortDate(date)}` });
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="dlg-sport rounded-[28px] sm:rounded-[28px] max-h-[92vh] overflow-y-auto max-w-md">
        <DialogHeader>
          <DialogTitle>Jadwalkan kunjungan</DialogTitle>
          <DialogDescription>{episode.patients?.full_name} · tanpa jam, tanpa notifikasi WhatsApp.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Tanggal</Label>
            <div className="flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <Button key={q.n} type="button" size="sm" variant={date === addDaysIso(today, q.n) ? 'default' : 'outline'}
                  onClick={() => setDate(addDaysIso(today, q.n))}>{q.l}</Button>
              ))}
            </div>
            <Input type="date" min={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            {date && <p className="text-xs text-slate-500">{dayLabel(date)}</p>}
          </div>
          {!therapist?.id && (
            <div className="space-y-1">
              <Label>Terapis</Label>
              {therapists.length === 0 ? (
                <p className="text-xs text-amber-700">Belum ada terapis aktif di klinik ini.</p>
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
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Jadwalkan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PostopScheduleVisitDialog;
