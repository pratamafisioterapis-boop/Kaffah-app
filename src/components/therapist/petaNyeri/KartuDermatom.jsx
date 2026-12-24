import React, { lazy, useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AKAR, bacaDermatom, HASIL, SISI, tulisDermatom } from '@/lib/petaTubuh/dermatom';
import LayarPenuh from './LayarPenuh';

const PetaDermatom = lazy(() => import('./PetaDermatom'));

/** Tombol "Periksa dermatom" di Objective. Hasilnya dibaca dari teks Objective. nyeri: tanda lokasi nyeri pasien pada gambar yang sama. */
const KartuDermatom = ({ badan = 'pria', objective, onChange, nyeri = [], disabled = false, aset }) => {
  const [buka, setBuka] = useState(false);
  const uji = useMemo(() => bacaDermatom(objective), [objective]);
  const isi = AKAR.flatMap(({ kode }) => SISI.filter((s) => uji[`${kode} ${s}`]).map((s) => ({ nama: `${kode} ${s}`, h: HASIL.find((q) => q.kode === uji[`${kode} ${s}`]) })));
  return (
    <div className="mb-3">
      {isi.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <h4 className="text-sm font-bold text-slate-800">Rasa raba per dermatom</h4>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm text-slate-700">{isi.map(({ nama, h }) => <li key={nama} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: h.warna }} aria-hidden="true" /><span><b className="font-semibold">{nama}</b> {h.kode}</span></li>)}</ul>
          {!disabled && <Button type="button" variant="outline" className="mt-3 h-10" onClick={() => setBuka(true)}>Ubah hasil</Button>}
        </div>
      ) : (
        <Button type="button" variant="outline" disabled={disabled} className="h-12 w-full" onClick={() => setBuka(true)}><Layers className="mr-2 h-4 w-4" />Periksa dermatom</Button>
      )}
      <LayarPenuh buka={buka} setBuka={setBuka} judul="Rasa raba per dermatom">
        <PetaDermatom badan={badan} awal={uji} nyeri={nyeri} aset={aset} onBatal={() => setBuka(false)} onSelesai={(d) => { onChange(tulisDermatom(objective, d)); setBuka(false); }} />
      </LayarPenuh>
    </div>
  );
};

export default KartuDermatom;
