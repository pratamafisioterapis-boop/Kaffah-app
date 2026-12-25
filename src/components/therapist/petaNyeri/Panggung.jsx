import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { PANDANG } from '@/lib/petaTubuh/titik';
import Tubuh from './Tubuh';

/** Gambar tubuh yang bisa digeser dan diperbesar, dengan pilihan tampak di layar sempit. p: hasil usePanggung. */
const Panggung = ({ p, pandang, setPandang, pilihTampak = true, jari, ...tubuh }) => (
  <div className="relative flex min-h-0 flex-1 flex-col bg-slate-50">
    {!p.semua && pilihTampak && (
      <div className="mx-4 mt-3 flex rounded-full bg-slate-200/70 p-1" role="group" aria-label="Tampak tubuh">
        {Object.entries(PANDANG).map(([v, l]) => (
          <button key={v} type="button" aria-pressed={pandang === v} onClick={() => setPandang(v)}
            className={cn('min-h-[40px] flex-1 rounded-full px-2 text-sm font-semibold transition-colors', pandang === v ? 'bg-white text-app-accent shadow-sm' : 'text-slate-600')}>{l.label}</button>
        ))}
      </div>
    )}
    <div ref={p.panggung} className="relative min-h-0 flex-1 overflow-hidden">
      {p.kam && p.uk && <Tubuh ref={p.svg} w={p.uk.w} h={p.uk.h} kam={p.kam} hanya={p.semua ? null : pandang} role="img" className="absolute inset-0 cursor-pointer touch-none select-none" {...tubuh} {...jari} />}
      <div className="absolute bottom-3 right-3 flex flex-col gap-2">
        <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-full bg-white" aria-label="Perbesar" onClick={() => p.zum(1.7)}><Plus className="h-4 w-4" /></Button>
        <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-full bg-white" aria-label="Perkecil" disabled={!p.dekat} onClick={() => p.zum(1 / 1.7)}><Minus className="h-4 w-4" /></Button>
      </div>
    </div>
  </div>
);

export default Panggung;
