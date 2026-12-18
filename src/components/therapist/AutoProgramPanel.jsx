import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Loader2, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getPlanExerciseProgramInfo } from '@/lib/api';
import {
  buildPool, summarizeHistory, clinicalGate, statusOf, currentDose, nextDose, stepToDose, generateProgram,
  SESSIONS_FOR_PROGRESSION, PAIN_MAX_FOR_PROGRESSION,
} from '@/lib/exerciseAutoProgram';

const FOCUS = ['Seimbang', 'Kekuatan', 'Keseimbangan'];
const GROUPS = [
  { key: 'naik', title: 'Siap naik level', hint: `Sudah ${SESSIONS_FOR_PROGRESSION}× di dosis yang sama dan syarat nyeri/bengkak terpenuhi.` },
  { key: 'tahan', title: 'Tahan dulu', hint: 'Sudah waktunya naik, tetapi syarat klinis belum terpenuhi.' },
  { key: 'baru', title: 'Belum pernah dilakukan', hint: 'Prioritas sistem untuk sesi ini.' },
  { key: 'ulang', title: 'Lanjutkan (sedang dikonsolidasi)', hint: `Diulang sampai ${SESSIONS_FOR_PROGRESSION}× di dosis yang sama sebelum naik level.` },
];
const CHIP = {
  baru: ['Baru', 'bg-emerald-100 text-emerald-800'],
  naik: ['Siap naik', 'bg-amber-100 text-amber-800'],
  tahan: ['Tahan', 'bg-slate-200 text-slate-700'],
};

/**
 * Program latihan otomatis (opsi "papan status"): sistem memilih N latihan dari fase aktif berdasarkan riwayat
 * rekam sesi dan syarat klinis; terapis bisa mencentang sendiri lalu "Lengkapi otomatis".
 * items = [{id, dose}] latihan fase aktif; records = rekam sesi sebelumnya (terbaru dulu); clinicalRows = pengukuran NPRS/bengkak.
 * onApply([{id, dose}]) menaruh latihan + dosis ke sesi.
 */
const AutoProgramPanel = ({ phaseLabel, items, records, clinicalRows, onApply, busy }) => {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(null);
  const [n, setN] = useState(7);
  const [focus, setFocus] = useState('Seimbang');
  const [sel, setSel] = useState(null); // null = pilihan otomatis; selain itu { id: true }
  const [accepted, setAccepted] = useState({}); // id -> true: dosis dinaikkan untuk sesi ini

  const idsKey = useMemo(() => (items || []).map((it) => it.id).join(','), [items]);
  useEffect(() => {
    if (!open || info || !idsKey) return undefined;
    let alive = true;
    getPlanExerciseProgramInfo(idsKey.split(',')).then(({ data }) => { if (alive) setInfo(data); });
    return () => { alive = false; };
  }, [open, info, idsKey]);

  const pool = useMemo(() => (info ? buildPool(items, info) : []), [info, items]);
  const { byId: hist, sessionCount } = useMemo(() => summarizeHistory(records, pool.map((e) => e.id)), [records, pool]);
  const gate = useMemo(() => clinicalGate(clinicalRows), [clinicalRows]);
  const stat = (e) => statusOf(e, hist[e.id], gate);

  const auto = useMemo(
    () => generateProgram({ pool, hist, gate, n, focus }),
    [pool, hist, gate, n, focus]
  );
  const selIds = sel ? Object.keys(sel).filter((k) => sel[k]) : auto;
  const toSel = (ids) => Object.fromEntries(ids.map((i) => [i, true]));
  const change = (setter) => (v) => { setter(v); setSel(null); };

  const doseFor = (e) => (accepted[e.id] ? stepToDose(currentDose(e, hist[e.id]), nextDose(e, hist[e.id])) : currentDose(e, hist[e.id]));
  const everDone = pool.filter((e) => hist[e.id]?.total > 0).length;
  const autoN = Math.max(0, n - selIds.length);

  const apply = () => onApply(selIds.map((id) => ({ id, dose: doseFor(pool.find((e) => e.id === id)) })));

  if (!items?.length) return null;
  return (
    <div className="rounded-app border border-sky-200 bg-sky-50/50">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="tap-target flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left">
        <span className="flex items-center gap-2 text-sm font-semibold text-sky-900"><Sparkles className="h-4 w-4" /> Susun program otomatis</span>
        <ChevronDown className={cn('h-4 w-4 text-sky-700 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-sky-100 px-3 py-3">
          {!info && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat latihan fase...</div>}
          {info && pool.length === 0 && <p className="text-xs text-slate-500">Latihan fase ini tidak ditemukan di katalog.</p>}
          {pool.length > 0 && (
            <>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Sesi ke-{sessionCount + 1} · {phaseLabel}</p>
                <div className="mt-2 flex items-center justify-between rounded-app-sm border border-slate-200 bg-white px-3 py-1.5">
                  <span className="text-sm font-medium text-slate-700">Jumlah latihan</span>
                  <div className="flex items-center gap-1.5">
                    <button type="button" aria-label="Kurangi jumlah latihan" onClick={() => change(setN)(Math.max(3, n - 1))} className="tap-target h-10 w-10 rounded-app-sm border border-slate-200 text-lg text-slate-600">−</button>
                    <span className="w-6 text-center text-base font-bold text-slate-800">{n}</span>
                    <button type="button" aria-label="Tambah jumlah latihan" onClick={() => change(setN)(Math.min(12, n + 1))} className="tap-target h-10 w-10 rounded-app-sm border border-slate-200 text-lg text-slate-600">+</button>
                  </div>
                </div>
                <div className="mt-2 flex gap-1 rounded-app-sm bg-slate-100 p-1">
                  {FOCUS.map((f) => (
                    <button key={f} type="button" aria-pressed={f === focus} onClick={() => change(setFocus)(f)}
                      className={cn('tap-target flex-1 rounded-md px-2 py-1.5 text-xs font-semibold', f === focus ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600')}>{f}</button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 rounded-app-sm border border-slate-200 bg-white px-3 py-2">
                <div className="flex justify-between text-xs text-slate-600"><span>Latihan fase ini yang sudah pernah dilakukan</span><strong>{everDone}/{pool.length}</strong></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-2 rounded-full bg-sky-600" style={{ width: `${Math.round((everDone / pool.length) * 100)}%` }} /></div>
                {gate.state !== 'ok' && <p className={cn('text-xs', gate.state === 'hold' ? 'text-amber-700' : 'text-slate-500')}>{gate.note}</p>}
                {gate.state === 'ok' && <p className="text-xs text-slate-500">Syarat naik level: {SESSIONS_FOR_PROGRESSION}× di dosis sama, NPRS terakhir ≤ {PAIN_MAX_FOR_PROGRESSION}, lingkar sendi tidak bertambah.</p>}
              </div>

              <div className={cn('flex items-center justify-between gap-2 rounded-app-sm px-3 py-2', selIds.length > n ? 'bg-amber-50' : selIds.length === n ? 'bg-emerald-50' : 'bg-slate-100')}>
                <span className="text-sm font-bold text-slate-800">{selIds.length} dari {n} dipilih</span>
                <div className="flex gap-1.5">
                  <button type="button" disabled={autoN === 0} onClick={() => setSel(toSel(generateProgram({ pool, hist, gate, n, focus, fixed: selIds })))}
                    className="tap-target rounded-app-sm bg-sky-700 px-3 text-xs font-bold text-white disabled:bg-slate-300">{autoN > 0 ? `Lengkapi otomatis (+${autoN})` : selIds.length > n ? 'Melebihi target' : 'Sudah lengkap'}</button>
                  <button type="button" onClick={() => setSel({})} className="tap-target rounded-app-sm border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">Kosongkan</button>
                </div>
              </div>

              {GROUPS.map((g) => {
                const list = pool.filter((e) => stat(e) === g.key);
                if (!list.length) return null;
                return (
                  <div key={g.key} className="space-y-1.5">
                    <p className="text-sm font-bold text-slate-700">{g.title} <span className="font-medium text-slate-500">({list.length})</span></p>
                    <p className="-mt-1 text-xs text-slate-500">{g.hint}</p>
                    {list.map((e) => {
                      const on = selIds.includes(e.id); const up = nextDose(e, hist[e.id]); const chip = CHIP[g.key];
                      return (
                        <div key={e.id} className="flex items-stretch gap-1.5">
                          <button type="button" aria-pressed={on} onClick={() => setSel(toSel(on ? selIds.filter((x) => x !== e.id) : [...selIds, e.id]))}
                            className={cn('flex min-h-[3.5rem] flex-1 items-center gap-2.5 rounded-app border px-3 py-2 text-left', on ? 'border-sky-600 bg-sky-50' : 'border-slate-200 bg-white')}>
                            <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md', on ? 'bg-sky-600 text-white' : 'border-2 border-slate-300')}>{on && <Check className="h-4 w-4" />}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-slate-800">{e.name}</span>
                              <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                                {chip && <span className={cn('rounded-full px-1.5 py-0.5 text-[11px] font-bold', chip[1])}>{chip[0]}</span>}
                                {g.key === 'ulang' && <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">Ulang ke-{(hist[e.id]?.total || 0) + 1}</span>}
                                <span className="font-semibold">{doseFor(e)}</span>
                                {accepted[e.id] && <span className="text-amber-700">naik dari {currentDose(e, hist[e.id])}</span>}
                              </span>
                              {e.mus.length > 0 && <span className="block text-[11px] text-slate-500">{e.mus.join(', ')}</span>}
                            </span>
                          </button>
                          {g.key === 'naik' && up && (
                            <button type="button" aria-pressed={!!accepted[e.id]} onClick={() => setAccepted((a) => ({ ...a, [e.id]: !a[e.id] }))}
                              className={cn('w-24 shrink-0 rounded-app px-1.5 text-xs font-bold leading-tight', accepted[e.id] ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400' : 'bg-amber-600 text-white')}>
                              {accepted[e.id] ? 'Naik dipakai (batal)' : `Naik ke: ${up}`}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              <button type="button" disabled={busy || selIds.length === 0} onClick={apply}
                className="tap-target w-full rounded-app bg-sky-700 py-3 text-sm font-bold text-white disabled:bg-slate-300">
                {busy ? 'Menerapkan...' : `Terapkan ${selIds.length} latihan ke sesi ini`}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default AutoProgramPanel;
