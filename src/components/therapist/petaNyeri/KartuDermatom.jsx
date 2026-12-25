import React, { lazy, useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AKAR, bacaDermatom, HASIL, motorikUji, nilaiRaba, SISI, tulisDermatom } from '@/lib/petaTubuh/dermatom';
import { getClinicTimezone } from '@/lib/clinicTime';
import LayarPenuh from './LayarPenuh';

const PetaDermatom = lazy(() => import('./PetaDermatom'));

const tanggal = (v) => new Date(v).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: getClinicTimezone() });
const TANPA_LALU = [];
const WARNA_ARAH = { baik: 'text-emerald-700', buruk: 'text-rose-700', tetap: 'text-slate-600', netral: 'text-slate-600' };

/** Empat hasil rasa raba untuk satu sisi. Ketuk lagi untuk mengosongkan. */
export const PilihRaba = ({ label, nilai, onPilih, disabled }) => (
  <div className="grid grid-cols-4 gap-2" role="group" aria-label={label}>
    {HASIL.map((h) => { const on = nilai === h.kode; return (
      <button key={h.kode} type="button" disabled={disabled} aria-pressed={on} onClick={() => onPilih(on ? null : h.kode)} style={on ? { background: h.warna } : undefined}
        className={cn('min-h-[44px] rounded-lg border px-0.5 text-[13px] font-semibold transition-colors disabled:opacity-60', !on && 'border-slate-200 bg-white text-slate-700', on && (h.kode === 'menurun' ? 'border-transparent text-slate-900' : 'border-transparent text-white'))}>{h.label}</button>
    ); })}
  </div>
);

/** Tombol "Periksa dermatom" di Objective. Hasilnya dibaca dari teks Objective. nyeri: tanda lokasi nyeri pasien pada gambar yang sama. lalu: rabaLalu(), area yang masih terganggu di sesi sebelumnya. */
const KartuDermatom = ({ badan = 'pria', objective, onChange, nyeri = [], lalu = TANPA_LALU, disabled = false, aset }) => {
  const [buka, setBuka] = useState(false);
  const uji = useMemo(() => bacaDermatom(objective), [objective]);
  const pasang = (nama, h) => { const { [nama]: _, ...sisa } = uji; onChange(tulisDermatom(objective, h ? { ...sisa, [nama]: h } : sisa)); };
  // Yang terganggu hari ini, ditambah yang terganggu di sesi lalu dan belum diperiksa hari ini.
  const motorik = motorikUji({ ...Object.fromEntries(lalu.map((x) => [x.nama, x.hasil])), ...uji });
  const isi = AKAR.flatMap(({ kode }) => SISI.filter((s) => uji[`${kode} ${s}`]).map((s) => ({ nama: `${kode} ${s}`, h: HASIL.find((q) => q.kode === uji[`${kode} ${s}`]) }))).filter((x) => !lalu.some((l) => l.nama === x.nama));
  return (
    <div className="mb-3">
      {isi.length > 0 || lalu.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <h4 className="text-sm font-bold text-slate-800">Rasa raba per dermatom</h4>
          {lalu.map((x) => {
            const v = nilaiRaba(uji[x.nama], x.hasil);
            return (
              <div key={x.nama} className="mt-3 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span><b className="text-base font-semibold text-slate-900">{x.nama}</b> <span className="text-slate-600">· lalu {x.hasil}{x.usang ? `, ${tanggal(x.tanggal)}` : ''}</span></span>
                  {v && <span className={cn('font-semibold', WARNA_ARAH[v.arah])}>{v.teks}</span>}
                </div>
                <PilihRaba label={`Rasa raba ${x.nama} hari ini`} nilai={uji[x.nama]} disabled={disabled} onPilih={(h) => pasang(x.nama, h)} />
              </div>
            );
          })}
          {isi.length > 0 && <ul className="mt-3 flex flex-wrap gap-2 text-sm text-slate-700">{isi.map(({ nama, h }) => <li key={nama} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: h.warna }} aria-hidden="true" /><span><b className="font-semibold">{nama}</b> {h.kode}</span></li>)}</ul>}
          {motorik.length > 0 && (
            <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-slate-800">
              <h5 className="font-bold">Kemungkinan gangguan motorik</h5>
              <ul className="mt-1 space-y-1.5">
                {motorik.map((m) => (
                  <li key={m.kode}>
                    <b className="font-semibold">{m.kode} {m.sisi.join(' dan ')}</b> bisa lemah: {m.lemah.charAt(0).toLowerCase() + m.lemah.slice(1)}.{m.refleks && ` Refleks ${m.refleks} bisa menurun.`}
                    {m.rujuk && <strong className="block font-semibold text-rose-700">Tanyakan BAK dan BAB. Bila terganggu, rujuk segera.</strong>}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-slate-600">Uji dulu. Daftar ini tidak ditulis di SOAP.</p>
            </div>
          )}
          {!disabled && <Button type="button" variant="outline" className="mt-3 h-10" onClick={() => setBuka(true)}>{lalu.length > 0 ? 'Periksa area lain' : 'Ubah hasil'}</Button>}
        </div>
      ) : (
        <Button type="button" variant="outline" disabled={disabled} className="h-12 w-full" onClick={() => setBuka(true)}><Layers className="mr-2 h-4 w-4" />Periksa dermatom</Button>
      )}
      <LayarPenuh buka={buka} setBuka={setBuka} judul="Rasa raba per dermatom">
        <PetaDermatom badan={badan} awal={uji} nyeri={nyeri} lalu={lalu} aset={aset} onBatal={() => setBuka(false)} onSelesai={(d) => { onChange(tulisDermatom(objective, d)); setBuka(false); }} />
      </LayarPenuh>
    </div>
  );
};

export default KartuDermatom;
