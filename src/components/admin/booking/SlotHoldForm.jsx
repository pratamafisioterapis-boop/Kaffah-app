import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { format } from 'date-fns';
import { Loader2, Lock, Unlock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { getPatients } from '@/lib/api';
import { cn } from '@/lib/utils';

// Jadwal tahan (hold): admin menahan satu slot atas nama pasien sebelum pasien setuju.
// Tidak mengirim pesan WA. Aturan durasi, konversi, dan pelepasan ada di migrasi 20261223120000_slot_holds.sql.
const SlotHoldForm = ({ slot, therapist, date, onClose, onSuccess }) => {
  const { toast } = useToast();
  const { userDetails } = useAuth();
  const dayStr = format(date, 'yyyy-MM-dd');
  const startTime = (slot.slot_start_time || '00:00').slice(0, 5);
  const duration = slot.duration_minutes || 60;

  const [mode, setMode] = useState('registered'); // 'registered' | 'new'
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [extraPhone, setExtraPhone] = useState(''); // nomor WA lain yang mungkin dipakai pasien (mis. keluarga)
  const [untilReply, setUntilReply] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [holds, setHolds] = useState([]);
  const [loadingHolds, setLoadingHolds] = useState(true);

  const loadHolds = async () => {
    setLoadingHolds(true);
    const { data, error } = await supabase
      .from('slot_holds')
      .select('id, patient_name, patient_phone, hold_start, duration_minutes, hold_mode, expires_at')
      .eq('therapist_id', therapist.id)
      .eq('status', 'active')
      .gte('hold_start', `${dayStr}T00:00:00+08:00`)
      .lt('hold_start', `${dayStr}T23:59:59+08:00`)
      .order('hold_start');
    if (!error) setHolds(data || []);
    setLoadingHolds(false);
  };

  useEffect(() => {
    loadHolds();
    getPatients().then(({ data }) => { if (data) setPatients(data); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [therapist.id, dayStr]);

  const filtered = patientSearch.trim()
    ? patients.filter((p) => (p.full_name || '').toLowerCase().includes(patientSearch.trim().toLowerCase())).slice(0, 30)
    : [];
  const selected = patients.find((p) => p.id === patientId);

  const handleSave = async () => {
    const name = mode === 'registered' ? selected?.full_name : newName.trim();
    if (!name) {
      toast({ variant: 'destructive', title: 'Pasien belum dipilih', description: mode === 'registered' ? 'Pilih pasien dari data pasien.' : 'Isi nama pasien baru.' });
      return;
    }
    if (mode === 'new' && !newPhone.trim()) {
      toast({ variant: 'destructive', title: 'Nomor WA wajib', description: 'Pasien baru cukup nama dan nomor WA.' });
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc('slot_hold_create', {
        p_clinic_id: therapist.clinic_id,
        p_therapist_id: therapist.id,
        p_start: `${dayStr}T${startTime}:00+08:00`,
        p_duration_minutes: duration,
        p_patient_id: mode === 'registered' ? patientId : null,
        p_patient_name: name,
        p_patient_phone: mode === 'registered' ? (selected?.phone || null) : newPhone.trim(),
        p_note: note.trim() || null,
        p_created_by_name: userDetails?.full_name || null,
        p_until_reply: untilReply,
        p_extra_phones: extraPhone.trim() ? [extraPhone.trim()] : [],
      });
      if (error) throw error;
      toast({ title: 'Jadwal ditahan', description: `${startTime} atas nama ${name}. Tidak ada pesan WA yang dikirim.` });
      if (onSuccess) onSuccess();
      onClose();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menahan jadwal', description: e.message || 'Slot mungkin sudah terisi.' });
    } finally {
      setSaving(false);
    }
  };

  const handleRelease = async (holdId) => {
    const { error } = await supabase.rpc('slot_hold_release', { p_hold_id: holdId });
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal melepas', description: error.message });
      return;
    }
    toast({ title: 'Jadwal tahan dilepas' });
    loadHolds();
    if (onSuccess) onSuccess();
  };

  return (
    <div className="space-y-5">
      <div className="rounded-app-sm bg-slate-50 border border-slate-200 p-3 text-sm">
        <div className="font-semibold text-slate-700">{format(date, 'EEEE, dd MMM yyyy')} · {startTime} ({duration} menit)</div>
        <div className="text-slate-500">Terapis: {therapist.name}</div>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold text-slate-500 uppercase">Pasien</Label>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant={mode === 'registered' ? 'default' : 'outline'} onClick={() => setMode('registered')}>Pasien lama</Button>
          <Button type="button" size="sm" variant={mode === 'new' ? 'default' : 'outline'} onClick={() => setMode('new')}>Pasien baru</Button>
        </div>

        {mode === 'registered' ? (
          <div className="space-y-2">
            <Input placeholder="Cari nama pasien..." value={patientSearch} onChange={(e) => setPatientSearch(e.target.value)} />
            {selected && <div className="text-sm text-emerald-700 font-medium">Dipilih: {selected.full_name}{selected.phone ? ` · ${selected.phone}` : ''}</div>}
            {filtered.length > 0 && (
              <ul className="max-h-40 overflow-y-auto border rounded-app-sm divide-y">
                {filtered.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => { setPatientId(p.id); setPatientSearch(''); }} className="w-full text-left px-3 py-2 text-sm hover:bg-emerald-50">
                      {p.full_name} <span className="text-slate-400 text-xs">{p.phone || ''}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input placeholder="Nama pasien" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <Input placeholder="No. WA (mis. 0812...)" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold text-slate-500 uppercase">No. WA lain (opsional)</Label>
        <Input placeholder="mis. nomor keluarga yang biasa chat untuk pasien ini" value={extraPhone} onChange={(e) => setExtraPhone(e.target.value)} />
        <p className="text-[11px] text-slate-500">Bila pasien atau keluarga chat dari nomor ini, AI tetap mengenali jadwal tahan ini.</p>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold text-slate-500 uppercase">Berlaku</Label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button type="button" onClick={() => setUntilReply(false)} className={cn('text-left p-3 rounded-app-sm border text-sm', !untilReply ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200')}>
            <div className="font-semibold">24 jam</div>
            <div className="text-xs text-slate-500">Lepas otomatis setelah 24 jam, atau saat jam jadwal lewat.</div>
          </button>
          <button type="button" onClick={() => setUntilReply(true)} className={cn('text-left p-3 rounded-app-sm border text-sm', untilReply ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200')}>
            <div className="font-semibold">Sampai pasien membalas</div>
            <div className="text-xs text-slate-500">Tahan sampai pasien setuju atau menolak. Bila menolak, lepas manual di bawah.</div>
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold text-slate-500 uppercase">Catatan (opsional)</Label>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. Reschedule dari Kamis 24 Des 15.00" />
      </div>

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
        <Button type="button" onClick={handleSave} disabled={saving} className="bg-emerald-600 hover:bg-emerald-700 text-white">
          {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Lock className="w-4 h-4 mr-2" />}
          Tahan Jadwal
        </Button>
      </DialogFooter>

      <div className="space-y-2 pt-2 border-t">
        <Label className="text-xs font-semibold text-slate-500 uppercase">Jadwal tahan hari ini ({therapist.name})</Label>
        {loadingHolds ? (
          <div className="text-sm text-slate-400">Memuat...</div>
        ) : holds.length === 0 ? (
          <div className="text-sm text-slate-400 italic">Belum ada jadwal tahan.</div>
        ) : (
          <ul className="space-y-2">
            {holds.map((h) => {
              const t = format(new Date(h.hold_start), 'HH:mm');
              const until = h.hold_mode === 'until_reply' ? 'sampai pasien membalas' : `sampai ${format(new Date(h.expires_at), 'dd MMM HH:mm')}`;
              return (
                <li key={h.id} className="flex items-center justify-between gap-2 rounded-app-sm border p-2 text-sm">
                  <div>
                    <div className="font-semibold">{t} · {h.patient_name}</div>
                    <div className="text-xs text-slate-500">{until}{h.patient_phone ? ` · ${h.patient_phone}` : ''}</div>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => handleRelease(h.id)}>
                    <Unlock className="w-3.5 h-3.5 mr-1" /> Lepas
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default SlotHoldForm;
