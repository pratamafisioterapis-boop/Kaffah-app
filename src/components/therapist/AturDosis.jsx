import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { bacaDosis, ubahDosis } from '@/lib/cekResep';

const Atur = ({ label, nilai, onUbah }) => (
  <div className="flex items-center justify-between gap-2 rounded-app-sm border border-slate-200 bg-white p-1">
    <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={`Kurangi ${label}`} disabled={nilai <= 1} onClick={() => onUbah(nilai - 1)}><Minus className="h-4 w-4" /></Button>
    <span className="text-center text-sm"><b className="block text-lg tabular-nums leading-tight">{nilai}</b>{label}</span>
    <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={`Tambah ${label}`} onClick={() => onUbah(nilai + 1)}><Plus className="h-4 w-4" /></Button>
  </div>
);

/** Tombol − / + untuk dosis "3 x 10". Kosong bila bentuk dosisnya lain. */
const AturDosis = ({ dosis, onUbah }) => {
  const angka = bacaDosis(dosis);
  if (!angka) return null;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Atur label="Set" nilai={angka.set} onUbah={(n) => onUbah(ubahDosis(dosis, { set: n }))} />
      <Atur label={angka.label} nilai={angka.isi} onUbah={(n) => onUbah(ubahDosis(dosis, { isi: n }))} />
    </div>
  );
};

export default AturDosis;
