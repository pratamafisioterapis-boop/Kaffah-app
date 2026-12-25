import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { aktivitasDari, contohAktivitas, labelStatus, STATUS_AKTIVITAS } from '@/lib/aktivitas';

const PIL = 'min-h-[44px] rounded-xl border px-3 text-sm font-semibold leading-tight disabled:opacity-60';
const DIAM = 'border-slate-300 bg-white text-slate-700', AKTIF = 'border-app-accent bg-app-accent text-white';

const SatuAktivitas = ({ label, judul, nilai, lalu, disabled, onUbah }) => {
  const [tulis, setTulis] = useState(false);
  const teks = nilai?.teks || '', pilih = !teks || tulis;
  return (
    <div className="space-y-2">
      {judul && <p className="text-sm font-semibold text-slate-900">{label}</p>}
      {pilih ? (
        <>
          <div role="group" aria-label={`Aktivitas, ${label}`} className="flex flex-wrap gap-1.5">
            {contohAktivitas(label).map((c) => <button key={c} type="button" disabled={disabled} aria-pressed={teks === c} onClick={() => { onUbah({ teks: c }); setTulis(false); }} className={cn(PIL, teks === c ? AKTIF : DIAM)}>{c}</button>)}
          </div>
          <label className="block text-sm text-slate-700">Aktivitas lain
            <input type="text" value={teks} maxLength={60} disabled={disabled} onFocus={() => setTulis(true)} onBlur={() => setTulis(false)} onChange={(e) => { setTulis(true); onUbah({ teks: e.target.value }); }}
              className="mt-1 block h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-app-accent" />
          </label>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 break-words text-sm text-slate-900"><strong className="font-semibold">{teks}</strong>{lalu?.status && lalu.status !== nilai.status && <span className="text-slate-600"> · sesi lalu {labelStatus(lalu.status).toLowerCase()}</span>}</p>
          <button type="button" disabled={disabled} onClick={() => onUbah({ teks: '', status: '' })} className="tap-target shrink-0 text-sm text-app-accent-hover underline">Ganti</button>
        </div>
      )}
      {teks && (
        <div role="group" aria-label={`Kemampuan ${teks}`} className="grid grid-cols-2 gap-1.5">
          {STATUS_AKTIVITAS.map((s) => <button key={s.key} type="button" disabled={disabled} aria-pressed={nilai.status === s.key} onClick={() => onUbah({ status: nilai.status === s.key ? '' : s.key })} className={cn(PIL, nilai.status === s.key ? AKTIF : DIAM)}>{s.label}</button>)}
        </div>
      )}
    </div>
  );
};

/** Satu aktivitas yang terganggu per keluhan dan kemampuannya hari ini. onUbah(label, { teks?, status? }) */
const KartuAktivitas = ({ labels, planData, lalu = null, onUbah, disabled = false }) => (
  <div className="space-y-4">
    {labels.map((l) => <SatuAktivitas key={l} label={l} judul={labels.length > 1} nilai={aktivitasDari(planData, l)} lalu={aktivitasDari(lalu, l)} disabled={disabled} onUbah={(p) => onUbah(l, p)} />)}
  </div>
);

export default KartuAktivitas;
