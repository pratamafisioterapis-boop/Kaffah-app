import React, { useMemo } from 'react';
import { Loader2, Plus, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MUSCLE_REGIONS } from '@/data/muscles';

const chip = (on) => cn(
  'tap-target inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
  on ? 'border-rose-400 bg-rose-50 text-rose-700' : 'border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50'
);

/**
 * Filter exercise berdasarkan otot target: pilih regio lalu otot (atau ketik di kotak cari, otot dikenali dari
 * nama/istilah lain), hasil dikelompokkan "Otot utama" dan "Pendukung".
 * Presentasional: state & pengambilan data ada di PlanChecklist.
 */
const MuscleExerciseFinder = ({
  searchMode, matched, active, onPick, region, onRegion, type, onType,
  items, loading, error, selected, onAdd, videoTag, counts = {},
}) => {
  const regionMuscles = MUSCLE_REGIONS.find((r) => r.name === region)?.muscles || [];
  const chips = searchMode ? matched : regionMuscles;

  const types = useMemo(() => {
    const counts = {};
    items.forEach(({ ex }) => { if (ex.g) counts[ex.g] = (counts[ex.g] || 0) + 1; });
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 5);
  }, [items]);

  const shown = items.filter(({ ex }) => type === 'Semua' || ex.g === type);
  const main = shown.filter(({ ex }) => (ex.mp || []).includes(active));
  const support = shown.filter(({ ex }) => !(ex.mp || []).includes(active));

  const row = ({ id, ex }, role) => {
    const on = !!selected[id];
    const others = [...(ex.mp || []), ...(ex.ms || [])].filter((m) => m !== active);
    return (
      <li key={id}>
        <button
          type="button"
          disabled={on}
          onClick={() => onAdd(id)}
          className={cn('flex w-full items-center justify-between gap-2 rounded-app-sm border px-3 py-3 text-left sm:py-2', on ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-100 bg-white hover:border-rose-300 hover:bg-rose-50')}
        >
          <span className="min-w-0">
            <span className="block text-sm font-medium text-slate-800">{ex.n}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', role === 'main' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800')}>{role === 'main' ? 'Otot utama' : 'Pendukung'}</span>
              {ex.g && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{ex.g}</span>}
              {ex.d && <span className="text-xs text-slate-500">{ex.d}</span>}
            </span>
            {others.length > 0 && <span className="mt-0.5 block text-[11px] text-slate-500">Juga melatih: {others.join(', ')}</span>}
            {videoTag(id)}
          </span>
          {on ? <Check className="h-4 w-4 shrink-0 text-emerald-600" /> : <Plus className="h-4 w-4 shrink-0 text-rose-500" />}
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-2.5 rounded-app border border-slate-200 bg-white p-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
        {searchMode ? (matched.length ? 'Otot dikenali' : 'Cari per otot target') : 'Cari per otot target'}
      </p>
      {!searchMode && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Regio tubuh">
          {MUSCLE_REGIONS.map((r) => (
            <button key={r.name} type="button" role="tab" aria-selected={r.name === region} onClick={() => onRegion(r.name)}
              className={cn('tap-target rounded-full border px-3.5 py-2 text-sm font-semibold sm:px-3 sm:py-1.5 sm:text-xs', r.name === region ? 'border-sky-600 bg-sky-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}>
              {r.name}
            </button>
          ))}
        </div>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((m) => (
            <button key={m} type="button" aria-pressed={m === active} onClick={() => onPick(m === active && !searchMode ? '' : m)} className={chip(m === active)}>
              {m}
              {counts[m] != null && <span className={cn('ml-1.5 rounded-full px-1.5 text-[11px]', m === active ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-600')}>{counts[m]}</span>}
            </button>
          ))}
        </div>
      )}
      {searchMode && matched.length === 0 && <p className="text-xs text-slate-500">Teks ini bukan nama otot, jadi dicari berdasarkan nama latihan.</p>}

      {active && (
        <div className="space-y-2 border-t border-slate-100 pt-2.5">
          {types.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {['Semua', ...types].map((t) => (
                <button key={t} type="button" aria-pressed={t === type} onClick={() => onType(t)}
                  className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold', t === type ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>{t}</button>
              ))}
            </div>
          )}
          {loading && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat latihan {active}...</div>}
          {!loading && error && <p className="text-xs text-rose-600">Data otot target belum tersedia. Pastikan migrasi kolom otot sudah dijalankan.</p>}
          {!loading && !error && shown.length === 0 && <p className="text-xs text-slate-500">Belum ada latihan {type === 'Semua' ? '' : `${type.toLowerCase()} `}untuk otot {active}.</p>}
          {main.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">Otot utama <span className="font-normal text-slate-500">({main.length})</span></p>
              <ul className="space-y-1.5">{main.map((it) => row(it, 'main'))}</ul>
            </div>
          )}
          {support.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">Pendukung <span className="font-normal text-slate-500">({support.length})</span></p>
              <ul className="space-y-1.5">{support.map((it) => row(it, 'support'))}</ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MuscleExerciseFinder;
