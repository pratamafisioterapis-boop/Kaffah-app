import { confirmAction } from '@/lib/confirmAction';
import React, { useState } from 'react';
import { History, Layers, Dumbbell, Save, Trash2, Loader2, X } from 'lucide-react';
import { Input } from '@/components/ui/input';

export const QUICK_DOSES = ['2 x 10', '3 x 10', '3 x 15', '3 x 30 detik', '10 x tahan 5 detik'];

// Pilihan dosis cepat di bawah baris latihan yang dosisnya masih kosong.
export const QuickDose = ({ onPick }) => (
  <div className="mt-2 flex flex-wrap gap-1.5">
    {QUICK_DOSES.map((d) => (
      <button key={d} type="button" onClick={() => onPick(d)}
        className="rounded-full border border-slate-200 bg-white min-h-[40px] px-3 text-sm text-slate-700 hover:border-app-accent/50 hover:bg-app-soft">
        {d}
      </button>
    ))}
  </div>
);

const chip = 'inline-flex items-center gap-1 min-h-[40px] rounded-full border px-3 py-1 text-sm font-medium transition-colors';

// Jalan pintas program latihan: pakai program terakhir pasien, pakai paket klinik, atau simpan pilihan sekarang sebagai paket.
const ExerciseProgramBar = ({ programs, previousProgram, phaseProgram, selectedIds, onApply, onSave, onDelete, busy }) => {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');

  const prevNew = (previousProgram || []).filter((it) => !selectedIds.includes(it.id));
  const phaseNew = (phaseProgram?.items || []).filter((it) => !selectedIds.includes(it.id));
  const canSave = selectedIds.length > 0;

  if (!prevNew.length && !phaseNew.length && programs.length === 0 && !canSave) return null;

  return (
    <div className="space-y-2 rounded-app bg-app-soft p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {phaseNew.length > 0 && (
          <button type="button" disabled={busy} onClick={() => onApply(phaseProgram.items)}
            className={`${chip} border-sky-300 bg-white text-sky-800 hover:bg-sky-50 disabled:opacity-60`}>
            <Dumbbell className="h-3.5 w-3.5" /> Muat latihan {phaseProgram.label} ({phaseNew.length})
          </button>
        )}
        {prevNew.length > 0 && (
          <button type="button" disabled={busy} onClick={() => onApply(previousProgram)}
            className={`${chip} border-app-accent/40 bg-white text-app-accent-hover hover:bg-app-soft disabled:opacity-60`}>
            <History className="h-3.5 w-3.5" /> Pakai program terakhir ({previousProgram.length})
          </button>
        )}
        {programs.length > 0 && (
          <button type="button" onClick={() => setOpen((v) => !v)}
            className={`${chip} ${open ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-app-accent/40 bg-white text-app-accent-hover hover:bg-app-soft'}`}>
            <Layers className="h-3.5 w-3.5" /> Paket latihan ({programs.length})
          </button>
        )}
        {canSave && !saving && (
          <button type="button" onClick={() => setSaving(true)}
            className={`${chip} border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}>
            <Save className="h-3.5 w-3.5" /> Simpan pilihan sebagai paket
          </button>
        )}
      </div>

      {saving && (
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label="Nama paket" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama paket, mis. ACL minggu 0-2"
            className="h-8 w-full rounded-app-sm bg-white text-xs sm:w-64" autoFocus />
          <button type="button" disabled={busy || !name.trim()}
            onClick={async () => { const ok = await onSave(name.trim()); if (ok) { setSaving(false); setName(''); } }}
            className={`${chip} border-transparent bg-app-accent text-white hover:bg-app-accent-hover disabled:opacity-60`}>
            {busy && <Loader2 className="h-3 w-3 animate-spin" />} Simpan
          </button>
          <button type="button" onClick={() => { setSaving(false); setName(''); }} aria-label="Batal" className="rounded-app-sm p-1 text-slate-500 hover:bg-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {open && programs.length > 0 && (
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {programs.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-app-sm border border-slate-200 bg-white px-3 py-1.5">
              <button type="button" disabled={busy} onClick={() => { onApply(p.items); setOpen(false); }} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-medium text-slate-800">{p.name}</span>
                <span className="block text-[11px] text-slate-500">{(p.items || []).length} latihan</span>
              </button>
              <button type="button" aria-label={`Hapus paket ${p.name}`} onClick={async () => { if (await confirmAction(`Hapus paket "${p.name}"?`)) onDelete(p.id); }}
                className="rounded-app-sm p-1 text-slate-400 hover:bg-slate-50 hover:text-rose-500">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ExerciseProgramBar;
