import React from 'react';
import { cn } from '@/lib/utils';
import { ARAH_EKSTENSI, bacaIsian, salahEkstensi, susunIsian } from '@/lib/romEkstensi';

/** Satu sisi ROM ekstensi: arah lewat tombol, derajat tanpa tanda minus. Nilainya memakai bentuk isian di romEkstensi.js. */
// polos: labelnya sudah tertulis di layar, dan pesan salahnya ditampilkan di sini.
const IsianEkstensi = ({ label, value, lalu = null, disabled = false, polos = false, onChange }) => {
  const { arah, derajat } = bacaIsian(value);
  const dulu = bacaIsian(lalu);
  return (
    <div role="group" aria-label={label}>
      {!polos && <div className="text-xs text-slate-500">{label}</div>}
      <div className="mt-1 flex flex-wrap gap-1.5">
        {ARAH_EKSTENSI.map((a) => (
          <button key={a.key} type="button" disabled={disabled} aria-pressed={arah === a.key} onClick={() => onChange(arah === a.key ? '' : susunIsian(a.key, derajat))}
            className={cn('min-h-[44px] flex-auto whitespace-nowrap rounded-full border px-1 text-[13px] font-medium', arah === a.key ? 'border-app-accent bg-app-accent text-white' : 'border-slate-200 bg-white text-slate-700')}
          >{a.label}</button>
        ))}
      </div>
      {arah && arah !== 'lurus' && (
        <label className="mt-2 flex items-center gap-2 text-sm text-slate-600">
          <input type="text" inputMode="decimal" aria-label={`Derajat ${label.toLowerCase()}`} disabled={disabled} value={derajat.replace('.', ',')} placeholder={dulu.arah === arah ? dulu.derajat.replace('.', ',') : ''}
            onChange={(e) => onChange(susunIsian(arah, e.target.value))}
            className="block h-12 w-24 rounded-app border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-app-accent-bright focus:ring-2 focus:ring-app-accent/15" />
          derajat
        </label>
      )}
      {polos && salahEkstensi(value) && <p role="alert" className="mt-1.5 text-sm font-semibold text-rose-700">{salahEkstensi(value)}</p>}
    </div>
  );
};

export default IsianEkstensi;
