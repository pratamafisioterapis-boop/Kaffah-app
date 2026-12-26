import React from 'react';
import { cn } from '@/lib/utils';

export const TOMBOL = 'min-h-[44px] rounded-xl border px-2 text-sm font-semibold leading-tight transition-colors active:scale-[0.98] disabled:opacity-60';
export const DIAM = 'border-slate-300 bg-white text-slate-800 hover:border-app-accent/50 hover:bg-app-soft';
export const HIJAU = 'border-emerald-700 bg-emerald-700 text-white';
export const MERAH = 'border-rose-700 bg-rose-700 text-white';
const nadaNyeri = (n) => (n <= 3 ? HIJAU : n <= 6 ? 'border-amber-700 bg-amber-700 text-white' : MERAH);

/** Skala 0-10 (nyeri dan ukuran utama lain); ketuk lagi untuk mengosongkan. */
export const TombolNyeri = ({ label, nilai, onPilih, disabled }) => (
  <div role="group" aria-label={`${label}, 0 sampai 10`} className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
    {Array.from({ length: 11 }, (_, n) => (
      <button key={n} type="button" disabled={disabled} aria-pressed={nilai === n} aria-label={`${label} ${n}`} onClick={() => onPilih(nilai === n ? null : n)} className={cn(TOMBOL, 'px-0 tabular-nums', nilai === n ? nadaNyeri(n) : DIAM)}>{n}</button>
    ))}
  </div>
);
