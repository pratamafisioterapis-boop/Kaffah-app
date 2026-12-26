import React from 'react';
import { cn } from '@/lib/utils';
import { tulisKemampuan } from '@/lib/aktivitas';
import { GERAK_WAJAH, kataWajah, namaUkuran, TINGKAT_WAJAH } from '@/lib/ukuranUtama';
import PilihUkur, { AKTIF, DIAM, PIL } from './PilihUkur';
import { TombolNyeri } from './TombolNyeri';

/** Isian satu ukuran utama: skala 0-10, lima gerakan wajah, atau aktivitas dengan ukuran konkretnya. Bentuk nilainya sama dengan ukuranUtama.js. */
const IsianUkuran = ({ u, nilai, awal, kata = 'Awal', onUbah, disabled }) => {
  if (u.jenis === 'skala') return <TombolNyeri label={namaUkuran(u)} nilai={nilai ?? null} disabled={disabled} onPilih={onUbah} />;
  if (u.jenis === 'aktivitas') {
    const teks = nilai?.teks || awal?.teks || u.aktivitas;
    return <PilihUkur teks={teks} label={u.dx} nilai={nilai} disabled={disabled} onPilih={(n) => onUbah(n.status ? n : null)} />;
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
export const teksAwal = (u, awal, kata = 'Awal') => (awal == null || u.jenis === 'wajah' ? '' : u.jenis === 'skala' ? `${kata} ${awal}/10` : `${kata} ${(awal.ukur || tulisKemampuan(awal)).toLowerCase()}`);
export default IsianUkuran;
