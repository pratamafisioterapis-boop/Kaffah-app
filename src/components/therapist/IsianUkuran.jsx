import React from 'react';
import { cn } from '@/lib/utils';
import { labelStatus, STATUS_AKTIVITAS } from '@/lib/aktivitas';
import { GERAK_WAJAH, kataWajah, namaUkuran, TINGKAT_WAJAH } from '@/lib/ukuranUtama';
import { TombolNyeri } from './TombolNyeri';

const PIL = 'min-h-[44px] rounded-xl border px-2 text-sm font-semibold leading-tight disabled:opacity-60';
const DIAM = 'border-slate-300 bg-white text-slate-700', AKTIF = 'border-app-accent bg-app-accent text-white';

/** Isian satu ukuran utama: skala 0-10, lima gerakan wajah, atau aktivitas dengan empat keterangan. Bentuk nilainya sama dengan ukuranUtama.js. */
const IsianUkuran = ({ u, nilai, awal, kata = 'Awal', onUbah, disabled }) => {
  if (u.jenis === 'skala') return <TombolNyeri label={namaUkuran(u)} nilai={nilai ?? null} disabled={disabled} onPilih={onUbah} />;
  if (u.jenis === 'aktivitas') {
    const teks = nilai?.teks || awal?.teks || u.aktivitas;
    return (
      <div role="group" aria-label={`Kemampuan ${teks}`} className="grid grid-cols-2 gap-1.5">
        {STATUS_AKTIVITAS.map((s) => <button key={s.key} type="button" disabled={disabled} aria-pressed={nilai?.status === s.key} onClick={() => onUbah({ teks, status: s.key })} className={cn(PIL, nilai?.status === s.key ? AKTIF : DIAM)}>{s.label}</button>)}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {GERAK_WAJAH.map((g) => (
        <div key={g.key} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm"><span className="font-semibold text-slate-900">{g.label}</span>{awal?.[g.key] != null && <span className="shrink-0 text-slate-600">{kata} {kataWajah(awal[g.key]).toLowerCase()}</span>}</div>
          <div role="group" aria-label={g.label} className="grid grid-cols-4 gap-1.5">
            {TINGKAT_WAJAH.map((t, n) => <button key={t} type="button" disabled={disabled} aria-pressed={nilai?.[g.key] === n} onClick={() => onUbah({ ...(nilai || {}), [g.key]: nilai?.[g.key] === n ? null : n })} className={cn(PIL, 'px-1 text-[13px]', nilai?.[g.key] === n ? AKTIF : DIAM)}>{t}</button>)}
          </div>
        </div>
      ))}
    </div>
  );
};

/** Nilai awal di kanan judul, untuk skala dan aktivitas. */
export const teksAwal = (u, awal, kata = 'Awal') => (awal == null || u.jenis === 'wajah' ? '' : u.jenis === 'skala' ? `${kata} ${awal}/10` : `${kata} ${labelStatus(awal.status).toLowerCase()}`);
export default IsianUkuran;
