import React from 'react';
import { cn } from '@/lib/utils';
import { jawabAktivitas, tulisKemampuan } from '@/lib/aktivitas';
import { ukurAktivitas } from '@/lib/ukurAktivitas';

export const PIL = 'min-h-[44px] rounded-xl border px-3 py-1.5 text-sm font-semibold leading-tight disabled:opacity-60';
export const DIAM = 'border-slate-300 bg-white text-slate-700', AKTIF = 'border-app-accent bg-app-accent text-white';

/** Satu pertanyaan konkret untuk satu aktivitas, sekali ketuk. Tidak ada yang terpilih sendiri. nilai: isian plan_data.aktivitas; onPilih(isian baru). */
const PilihUkur = ({ teks, label, nilai, lalu = null, kata = 'Sesi lalu', disabled, onPilih }) => {
  const { tanya, pilih } = ukurAktivitas(teks, label), dulu = lalu?.status && String(lalu.teks).trim().toLowerCase() === String(teks).trim().toLowerCase() ? lalu : null;
  return (
    <div className="space-y-1.5">
      {dulu && <p className="text-sm text-slate-600">{kata} {(dulu.ukur || tulisKemampuan(dulu)).toLowerCase()}</p>}
      {nilai?.status && !nilai.ukur && <p className="text-sm text-slate-600">Tercatat {tulisKemampuan(nilai).toLowerCase()}</p>}
      <p className="text-sm font-semibold text-slate-900">{tanya}</p>
      <div role="group" aria-label={`${teks}: ${tanya}`} className="grid grid-cols-2 gap-1.5">
        {pilih.map(({ ukur }, i) => {
          const on = nilai?.ukur === ukur;
          return <button key={ukur} type="button" disabled={disabled} aria-pressed={on} onClick={() => onPilih(on ? { teks, status: '', ukur: undefined, tingkat: undefined, dari: undefined } : jawabAktivitas(teks, label, i))} className={cn(PIL, 'last:odd:col-span-2', on ? AKTIF : DIAM)}>{ukur}</button>;
        })}
      </div>
    </div>
  );
};

export default PilihUkur;
