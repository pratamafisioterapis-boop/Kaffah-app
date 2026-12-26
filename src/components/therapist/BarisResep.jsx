import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { arahDosis, BATAS_SAMA, sesiSama } from '@/lib/cekResep';
import { bacaDosis } from '@/lib/dosis';
import { ubahTindakan } from '@/lib/sesiLanjutan';
import { freqLabel } from '@/lib/exerciseFreq';
import AturDosis from '@/components/therapist/AturDosis';
import { DIAM, TOMBOL } from '@/components/therapist/TombolNyeri';

const BIRU = 'border-app-accent bg-app-accent text-white';
const NAMA_ARAH = { naik: 'Naikkan', turun: 'Turunkan', ubah: 'Ubah dosis' };

// Satu latihan dari sesi lalu: diteruskan, diubah dosisnya, atau dihentikan. Tidak ada angka yang berubah sendiri.
const BarisResep = ({ t, dasar, kini, lama, lib, onPlan, disabled }) => {
  const [buka, setBuka] = useState(false);
  const { id, aktif } = t;
  const nama = lib?.[id]?.n || 'Latihan';
  const dosisLalu = dasar?.exDose?.[id] || lib?.[id]?.d || '';
  const dosis = aktif ? (kini?.exDose?.[id] ?? lib?.[id]?.d ?? '') : dosisLalu;
  const arah = aktif ? arahDosis(dosis, dosisLalu) : null;
  const atur = aktif && (buka || !!arah);
  const sama = sesiSama(id, dasar, lama, lib);
  const isi = (teks) => onPlan({ ...kini, exDose: { ...(kini?.exDose || {}), [id]: teks } });
  const teruskan = () => {
    setBuka(false);
    if (!aktif) { onPlan(ubahTindakan(dasar, kini, t)); return; }
    if (!arah) return;
    const exDose = { ...(kini?.exDose || {}) };
    if (dasar?.exDose?.[id] !== undefined) exDose[id] = dasar.exDose[id]; else delete exDose[id];
    onPlan({ ...kini, exDose });
  };
  const ubah = () => { if (!aktif) onPlan(ubahTindakan(dasar, kini, t)); setBuka(true); };
  const henti = () => { setBuka(false); if (aktif) onPlan(ubahTindakan(dasar, kini, t)); };
  const pilihan = [['Teruskan', aktif && !atur, teruskan], [NAMA_ARAH[arah] || 'Naikkan', atur, ubah], ['Hentikan', !aktif, henti]];
  return (
    <div role="group" aria-label={nama} className="space-y-2 rounded-xl border border-slate-300 bg-white p-3">
      <div>
        <p className={cn('break-words text-sm font-semibold', aktif ? 'text-slate-900' : 'text-slate-600 line-through')}>{nama}</p>
        <p className="text-sm text-slate-600">{[dosis, freqLabel(kini?.exFreq?.[id] || dasar?.exFreq?.[id])].filter(Boolean).join(' · ')}</p>
        {arah && <p className="text-sm text-slate-600">Sesi lalu: {dosisLalu || 'tanpa dosis'}</p>}
      </div>
      {sama >= BATAS_SAMA && aktif && !arah && <p className="rounded-app-sm bg-amber-50 px-3 py-2 text-sm text-amber-900">Dosis sama dalam {sama} sesi terakhir. Perlu dinaikkan?</p>}
      <div className="grid grid-cols-3 gap-1.5">
        {pilihan.map(([teks, on, fn], i) => <button key={i} type="button" disabled={disabled} aria-pressed={on} onClick={fn} className={cn(TOMBOL, on ? BIRU : DIAM)}>{teks}</button>)}
      </div>
      {atur && (bacaDosis(dosis)
        ? <AturDosis dosis={dosis} onUbah={isi} />
        : <input type="text" value={dosis} disabled={disabled} maxLength={80} aria-label={`Dosis ${nama}`} placeholder="Mis. 3 x 10" onChange={(e) => isi(e.target.value)} className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-app-accent" />)}
    </div>
  );
};

export default BarisResep;
