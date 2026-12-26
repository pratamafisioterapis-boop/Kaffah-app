import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { bacaDosis, langkahDosis, ubahDosis } from '@/lib/dosis';

const Atur = ({ label, jenis, nilai, maks, onUbah }) => (
  <div className="flex items-center justify-between gap-2 rounded-app-sm border border-slate-200 bg-white p-1">
    <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={`Kurangi ${label}`} disabled={nilai <= 1} onClick={() => onUbah(langkahDosis(jenis, nilai, -1))}><Minus className="h-4 w-4" /></Button>
    <span className="text-center text-sm"><b className="block text-lg tabular-nums leading-tight">{nilai}</b>{label}</span>
    <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={`Tambah ${label}`} disabled={nilai >= maks} onClick={() => onUbah(langkahDosis(jenis, nilai, 1))}><Plus className="h-4 w-4" /></Button>
  </div>
);

/** Tombol − / + untuk tiap angka dosis: set, ulangan, detik, menit. Kosong bila bentuk dosisnya tidak dikenali. */
const AturDosis = ({ dosis, onUbah }) => {
  const angka = bacaDosis(dosis);
  if (!angka) return null;
  return (
    <div role="group" aria-label="Ubah dosis" className="grid grid-cols-[repeat(auto-fit,minmax(136px,1fr))] gap-2">
      {angka.map((a) => <Atur key={a.jenis} {...a} onUbah={(n) => onUbah(ubahDosis(dosis, a.jenis, n))} />)}
    </div>
  );
};

export default AturDosis;
