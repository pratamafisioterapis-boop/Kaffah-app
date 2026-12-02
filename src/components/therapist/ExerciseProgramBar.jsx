import React, { useState } from 'react';
import { History, Layers, Save, Trash2, Loader2, X, Tag, Sparkles } from 'lucide-react';
import { Input } from '@/components/ui/input';

export const QUICK_DOSES = ['2 x 10', '3 x 10', '3 x 15', '3 x 30 detik', '10 x tahan 5 detik'];

// Pilihan dosis cepat di bawah baris latihan yang dosisnya masih kosong.
export const QuickDose = ({ onPick }) => (
  <div className="mt-2 flex flex-wrap gap-1.5">
    {QUICK_DOSES.map((d) => (
      <button key={d} type="button" onClick={() => onPick(d)}
        className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-600 hover:border-rose-300 hover:bg-rose-50">
        {d}
      </button>
    ))}
  </div>
);

const chip = 'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors';

// Jalan pintas program latihan: pakai program terakhir pasien, pakai paket klinik, atau simpan pilihan sekarang sebagai paket.
const ExerciseProgramBar = ({ programs, previousProgram, selectedIds, onApply, onSave, onDelete, onTag, busy, context }) => {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [tagIt, setTagIt] = useState(true);

  // Paket yang ditandai untuk prosedur + fase pasien saat ini diletakkan paling atas.
  const canTag = !!(context?.procedureCode && context?.phaseKey);
  const isMatch = (p) => canTag && p.procedure_code === context.procedureCode && p.phase_key === context.phaseKey;
  const matching = programs.filter(isMatch);
  const ordered = [...matching, ...programs.filter((p) => !isMatch(p))];
  const phaseText = canTag ? `${context.procedureName}${context.phaseLabel ? ` · ${context.phaseLabel}` : ''}` : '';

  const prevNew = (previousProgram || []).filter((it) => !selectedIds.includes(it.id));
  const canSave = selectedIds.length > 0;

  if (!prevNew.length && programs.length === 0 && !canSave) return null;

  return (
    <div className="space-y-2 rounded-app border border-rose-100 bg-rose-50/40 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {matching.map((m) => (
          <button key={m.id} type="button" disabled={busy} onClick={() => onApply(m.items)}
            className={`${chip} border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-60`}
            title={`Paket untuk ${phaseText}`}>
            <Sparkles className="h-3.5 w-3.5" /> Paket fase ini: {m.name}
          </button>
        ))}
        {prevNew.length > 0 && (
          <button type="button" disabled={busy} onClick={() => onApply(previousProgram)}
            className={`${chip} border-rose-200 bg-white text-rose-700 hover:bg-rose-50 disabled:opacity-60`}>
            <History className="h-3.5 w-3.5" /> Pakai program terakhir ({previousProgram.length})
          </button>
        )}
        {programs.length > 0 && (
          <button type="button" onClick={() => setOpen((v) => !v)}
            className={`${chip} ${open ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'}`}>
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
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama paket, mis. ACL minggu 0-2"
            className="h-8 w-full rounded-app-sm bg-white text-xs sm:w-64" autoFocus />
          <button type="button" disabled={busy || !name.trim()}
            onClick={async () => { const ok = await onSave(name.trim(), canTag && tagIt); if (ok) { setSaving(false); setName(''); } }}
            className={`${chip} border-transparent bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60`}>
            {busy && <Loader2 className="h-3 w-3 animate-spin" />} Simpan
          </button>
          <button type="button" onClick={() => { setSaving(false); setName(''); }} aria-label="Batal" className="rounded-app-sm p-1 text-slate-500 hover:bg-white">
            <X className="h-4 w-4" />
          </button>
          {canTag && (
            <label className="flex basis-full items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={tagIt} onChange={(e) => setTagIt(e.target.checked)} />
              Tandai untuk {phaseText}
            </label>
          )}
        </div>
      )}

      {open && programs.length > 0 && (
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {ordered.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-app-sm border border-slate-200 bg-white px-3 py-1.5">
              <button type="button" disabled={busy} onClick={() => { onApply(p.items); setOpen(false); }} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-medium text-slate-800">{p.name}</span>
                <span className="block text-[11px] text-slate-500">
                  {(p.items || []).length} latihan
                  {p.procedure_code && p.phase_key ? <span className={isMatch(p) ? ' font-semibold text-emerald-700' : ''}> · {isMatch(p) ? 'cocok untuk fase ini' : 'ditandai fase lain'}</span> : null}
                </span>
              </button>
              {canTag && onTag && (
                <button type="button" disabled={busy} onClick={() => onTag(p.id, !isMatch(p))}
                  title={isMatch(p) ? 'Lepas tanda fase' : `Tandai untuk ${phaseText}`}
                  className={`rounded-app-sm p-1 hover:bg-slate-50 ${isMatch(p) ? 'text-emerald-600' : 'text-slate-400 hover:text-emerald-600'}`}>
                  <Tag className="h-4 w-4" />
                </button>
              )}
              <button type="button" aria-label={`Hapus paket ${p.name}`} onClick={() => { if (window.confirm(`Hapus paket "${p.name}"?`)) onDelete(p.id); }}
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
