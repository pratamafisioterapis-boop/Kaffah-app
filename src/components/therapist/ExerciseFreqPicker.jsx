import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { cleanFreq, DEFAULT_FREQ, HARI_LATIHAN, MAX_PER_DAY } from '@/lib/exerciseFreq';

const cell = (on) => cn(
  'flex h-10 min-w-0 items-center justify-center rounded-app-sm border text-sm font-semibold tabular-nums transition-colors',
  on ? 'border-app-accent bg-app-accent text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-app-accent/50',
);

// Jadwal latihan di rumah: berapa kali seminggu, hari tertentu (opsional), dan berapa kali sehari.
const ExerciseFreqPicker = ({ value, onChange, name = 'latihan' }) => {
  const f = cleanFreq(value) || DEFAULT_FREQ;
  const days = f.days || [];
  const toggleDay = (d) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
    onChange(cleanFreq({ ...f, days: next, week: next.length || f.week }));
  };
  const setDay = (n) => onChange(cleanFreq({ ...f, day: n }));
  return (
    <div className="space-y-4">
      <div role="group" aria-label={`Berapa kali seminggu, ${name}`}>
        <p className="mb-2 text-xs font-semibold text-slate-600">Berapa kali seminggu</p>
        <div className="grid grid-cols-7 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <button key={n} type="button" aria-pressed={f.week === n} aria-label={n === 7 ? '7 kali, setiap hari' : `${n} kali seminggu`}
              onClick={() => onChange(cleanFreq({ week: n, day: f.day }))} className={cell(f.week === n)}>{n}×</button>
          ))}
        </div>
      </div>
      <div role="group" aria-label={`Hari latihan, ${name}`}>
        <p className="mb-2 text-xs font-semibold text-slate-600">Hari tertentu (opsional)</p>
        <div className="grid grid-cols-7 gap-1.5">
          {HARI_LATIHAN.map((h, i) => (
            <button key={h} type="button" aria-pressed={days.includes(i + 1)} onClick={() => toggleDay(i + 1)} className={cn(cell(days.includes(i + 1)), 'text-xs')}>{h}</button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">Berapa kali sehari</span>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="icon" className="h-10 w-10" disabled={f.day <= 1} aria-label={`Kurangi kali sehari, ${name}`} onClick={() => setDay(f.day - 1)}><Minus className="h-4 w-4" /></Button>
          <b className="w-8 text-center tabular-nums" aria-live="polite">{f.day}×</b>
          <Button type="button" variant="outline" size="icon" className="h-10 w-10" disabled={f.day >= MAX_PER_DAY} aria-label={`Tambah kali sehari, ${name}`} onClick={() => setDay(f.day + 1)}><Plus className="h-4 w-4" /></Button>
        </div>
      </div>
    </div>
  );
};

export default ExerciseFreqPicker;
