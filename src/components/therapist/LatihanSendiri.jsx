import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { EXERCISE_TYPES } from '@/lib/exerciseTimer';
import { ALL_MUSCLES } from '@/data/muscles';

// Exercise buatan sendiri (tidak ada di katalog): disimpan di plan_exercises milik klinik ini,
// sehingga ikut muncul di pencarian, program Clinara pasien, dan PDF. onSimpan(id, isi) dipanggil setelah tersimpan.
const LatihanSendiri = ({ nama = '', onBatal, onSimpan }) => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const [customForm, setCustomForm] = useState({ n: nama, h: '', d: '', mp: [], t: 'isotonic' });
  const [savingCustom, setSavingCustom] = useState(false);
  const saveCustom = async () => {
    const n = customForm.n.trim();
    if (!n) { toast({ variant: 'destructive', title: 'Nama latihan wajib diisi' }); return; }
    if (!userDetails?.clinic_id) { toast({ variant: 'destructive', title: 'Klinik tidak dikenali' }); return; }
    setSavingCustom(true);
    const id = `x-${crypto.randomUUID()}`;
    const row = { id, name: n, grp: 'Tambahan klinik', how_to: customForm.h.trim() || null, dose: customForm.d.trim() || null, clinic_id: userDetails.clinic_id, exercise_type: customForm.t || 'isotonic' };
    if (customForm.mp.length) row.muscles_primary = customForm.mp; // hanya dikirim bila diisi (kolom baru)
    const { error } = await supabase.from('plan_exercises').insert(row);
    setSavingCustom(false);
    if (error) { toast({ variant: 'destructive', title: 'Latihan gagal disimpan', description: error.message }); return; }
    const ex = { n, g: row.grp, h: row.how_to, d: row.dose, p: null, c: null, t: row.exercise_type, mp: customForm.mp, ms: [] };
    toast({ title: 'Latihan ditambahkan', description: n });
    onSimpan(id, ex);
  };
  return (
    <div className="space-y-2 rounded-app border border-app-accent/40 bg-white p-3">
      <p className="text-xs font-semibold text-slate-700">Latihan baru (hanya untuk klinik ini)</p>
      <Input aria-label="Nama latihan" value={customForm.n} onChange={(e) => setCustomForm({ ...customForm, n: e.target.value })} placeholder="Nama latihan" className="h-11 rounded-app-sm text-base" autoFocus />
      <Textarea aria-label="Cara melakukan" value={customForm.h} onChange={(e) => setCustomForm({ ...customForm, h: e.target.value })} placeholder="Cara melakukan (opsional)" rows={2} className="rounded-app-sm text-base" />
      <Input aria-label="Dosis" value={customForm.d} onChange={(e) => setCustomForm({ ...customForm, d: e.target.value })} placeholder="Dosis, mis. 3 x 10 atau 10 x tahan 5 detik (opsional)" className="h-11 rounded-app-sm text-base" />
      <select value={customForm.t || 'isotonic'} onChange={(e) => setCustomForm({ ...customForm, t: e.target.value })} aria-label="Tipe latihan" className="h-11 w-full rounded-app-sm border border-slate-200 bg-white px-2 text-base">
        {EXERCISE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
      </select>
      <div className="space-y-1">
        <p className="text-[11px] font-semibold text-slate-600">Otot target (opsional)</p>
        <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
          {ALL_MUSCLES.map((m) => {
            const on = customForm.mp.includes(m);
            return (
              <button key={m} type="button" aria-pressed={on}
                onClick={() => setCustomForm({ ...customForm, mp: on ? customForm.mp.filter((x) => x !== m) : [...customForm.mp, m] })}
                className={cn('min-h-[40px] rounded-full border px-3 text-sm', on ? 'border-app-accent bg-app-accent text-white' : 'border-slate-200 text-slate-600')}>{m}</button>
            );
          })}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onBatal} disabled={savingCustom} className="min-h-[44px] rounded-app-sm border border-slate-300 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50">Batal</button>
        <button type="button" onClick={saveCustom} disabled={savingCustom} className="inline-flex items-center gap-1 rounded-app-sm bg-app-accent min-h-[44px] px-4 text-sm font-semibold text-white hover:bg-app-accent-hover disabled:opacity-60">
          {savingCustom && <Loader2 className="h-3 w-3 animate-spin" />} Simpan dan pilih
        </button>
      </div>
    </div>
  );
};

export default LatihanSendiri;
