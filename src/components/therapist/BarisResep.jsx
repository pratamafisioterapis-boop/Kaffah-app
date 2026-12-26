import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { arahDosis, BATAS_SAMA, sesiSama } from '@/lib/cekResep';
import { bacaBeban, bacaDosis, tanpaBeban, tulisBeban, ubahDosis } from '@/lib/dosis';
import { bisaBeban, jenisNaik, perluDiingatkan, pilihanNaik } from '@/lib/kenaikan';
import { ubahTindakan } from '@/lib/sesiLanjutan';
import { freqLabel } from '@/lib/exerciseFreq';
import AturDosis from '@/components/therapist/AturDosis';
import { DIAM, TOMBOL } from '@/components/therapist/TombolNyeri';

const BIRU = 'border-app-accent bg-app-accent text-white';
const NAMA_ARAH = { naik: 'Naikkan', turun: 'Turunkan', ubah: 'Ubah dosis' };

// Satu latihan dari sesi lalu: diteruskan, diubah dosisnya, atau dihentikan. Tidak ada angka yang berubah sendiri.
// izin: izinNaik() hari ini; pilihan naik dihitung dari dosis sesi lalu, satu langkah.
const BarisResep = ({ t, dasar, kini, lama, izin, lib, onPlan, disabled }) => {
  const [buka, setBuka] = useState(false);
  const { id, aktif } = t;
  const nama = lib?.[id]?.n || 'Latihan';
  const dosisLalu = dasar?.exDose?.[id] || lib?.[id]?.d || '';
  const dosis = aktif ? (kini?.exDose?.[id] ?? lib?.[id]?.d ?? '') : dosisLalu;
  const arah = aktif ? arahDosis(dosis, dosisLalu) : null;
  const atur = aktif && (buka || !!arah);
  const sama = sesiSama(id, dasar, lama, lib);
  const jenis = jenisNaik(id, lib?.[id]?.g, dosisLalu);
  const naik = pilihanNaik(jenis, dosisLalu, izin.tingkat);
  const penuh = izin.tingkat === 'semua', beban = bacaBeban(dosis);
  const ulangan = bacaDosis(dosis)?.find((a) => a.jenis === 'ulang')?.nilai;
  const ingatkan = sama >= BATAS_SAMA && aktif && !arah && izin.sebab !== 'nyeri' && izin.sebab !== 'redflag' && perluDiingatkan(id, lib?.[id]?.g, dosisLalu);
  const pesan = izin.pesan || (naik.length || !jenis ? '' : penuh ? 'Dosis sudah di batas atas.' : 'Belum ada pilihan naik pada nyeri 4-6.');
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
  const pilihan = [['Teruskan', aktif && !atur, teruskan], [NAMA_ARAH[arah] || (['nyeri', 'redflag', 'diagnosa'].includes(izin.sebab) ? 'Ubah dosis' : 'Naikkan'), atur, ubah], ['Hentikan', !aktif, henti]];
  return (
    <div role="group" aria-label={nama} className="space-y-2 rounded-xl border border-slate-300 bg-white p-3">
      <div>
        <p className={cn('break-words text-sm font-semibold', aktif ? 'text-slate-900' : 'text-slate-600 line-through')}>{nama}</p>
        <p className="text-sm text-slate-600">{[dosis, freqLabel(kini?.exFreq?.[id] || dasar?.exFreq?.[id])].filter(Boolean).join(' · ')}</p>
        {arah && <p className="text-sm text-slate-600">Sesi lalu: {dosisLalu || 'tanpa dosis'}</p>}
      </div>
      {ingatkan && <p className="rounded-app-sm bg-amber-50 px-3 py-2 text-sm text-amber-900">Dosis sama dalam {sama} sesi terakhir.{izin.sebab !== 'diagnosa' && ' Perlu dinaikkan?'}</p>}
      <div className="grid grid-cols-3 gap-1.5">
        {pilihan.map(([teks, on, fn], i) => <button key={i} type="button" disabled={disabled} aria-pressed={on} onClick={fn} className={cn(TOMBOL, on ? BIRU : DIAM)}>{teks}</button>)}
      </div>
      {atur && pesan && <p className="text-sm text-slate-700">{pesan}</p>}
      {atur && naik.length > 0 && (
        <div role="group" aria-label={`Pilihan naik ${nama}`} className="grid grid-cols-2 gap-1.5">
          {naik.map((p) => {
            const on = tanpaBeban(dosis) === tanpaBeban(p.dosis);
            return <button key={p.label} type="button" disabled={disabled} aria-pressed={on} onClick={() => isi(tulisBeban(on ? dosisLalu : p.dosis, beban))} className={cn(TOMBOL, 'py-2', on ? BIRU : DIAM)}>{p.label}<span className="block break-words font-normal">{tanpaBeban(p.dosis)}</span></button>;
          })}
        </div>
      )}
      {atur && (bacaDosis(dosis)
        ? <AturDosis dosis={dosis} onUbah={isi} />
        : <input type="text" value={dosis} disabled={disabled} maxLength={80} aria-label={`Dosis ${nama}`} placeholder="Mis. 3 x 10" onChange={(e) => isi(e.target.value)} className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-app-accent" />)}
      {atur && penuh && bisaBeban(jenis) && (
        <label className="block text-sm font-medium text-slate-800">Beban (opsional)
          <input type="text" value={beban} disabled={disabled} maxLength={40} placeholder="Mis. 1 kg atau band merah" onChange={(e) => isi(tulisBeban(dosis, e.target.value))} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-normal text-slate-900 outline-none focus:border-app-accent" />
        </label>
      )}
      {atur && penuh && beban.trim() && beban !== bacaBeban(dosisLalu) && ulangan > 10 && <button type="button" disabled={disabled} onClick={() => isi(ubahDosis(dosis, 'ulang', 10))} className={cn(TOMBOL, 'w-full', DIAM)}>Kembali ke 10 ulangan</button>}
      {atur && penuh && jenis && lib?.[id]?.p && <p className="text-sm text-slate-600">Tahap berikutnya: {lib[id].p}</p>}
    </div>
  );
};

export default BarisResep;
