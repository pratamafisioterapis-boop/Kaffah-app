import React from 'react';
import { cn } from '@/lib/utils';

const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Satu ketukan untuk diagnosa pasca operasi yang tidak menyebut operasinya. pilihan: dari pilihanOperasi; ketuk lagi = kosong. */
const PilihOperasi = ({ judul, pilihan, value, onChange, disabled = false, className = '' }) => (
  <div className={cn('border-b bg-white', className)}>
    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{judul}</div>
    <p className="mb-2 mt-1 text-xs text-slate-500">Sesuai surat dokter. Kosongkan bila belum tahu.</p>
    <div role="group" aria-label={judul} className="flex flex-wrap gap-2">
      {pilihan.map((x) => (
        <button
          key={x}
          type="button"
          disabled={disabled}
          aria-pressed={value === x}
          onClick={() => onChange(value === x ? '' : x)}
          className={cn('min-h-[40px] rounded-full border px-4 text-sm font-semibold disabled:opacity-60', value === x ? 'border-app-accent bg-app-soft text-app-accent' : 'border-[#D5E1E2] bg-white text-slate-700')}
        >
          {besar(x)}
        </button>
      ))}
    </div>
  </div>
);

export default PilihOperasi;
