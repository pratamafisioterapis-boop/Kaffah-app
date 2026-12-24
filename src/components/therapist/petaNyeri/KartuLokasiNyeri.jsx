import React, { lazy, Suspense, useState } from 'react';
import * as Lapis from '@radix-ui/react-dialog';
import { Loader2, PersonStanding } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { kalimatTitik } from '@/lib/petaTubuh/titik';
import Tubuh from './Tubuh';

const PetaNyeri = lazy(() => import('./PetaNyeri'));

/** Tombol "Tandai lokasi nyeri" di Subjective, dan gambar kecil hasilnya setelah pasien menandai. */
const KartuLokasiNyeri = ({ badan = 'pria', titik = [], onChange, disabled = false, aset }) => {
  const [buka, setBuka] = useState(false);
  const telapak = titik.some((t) => [t, ...(t.jalur || [])].some((q) => q.pandang === 'telapak'));
  const lebar = telapak ? 210 : 148;
  return (
    <div className="mb-3">
      {titik.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <Tubuh ringkas w={lebar} h={178} kam={{ x: telapak ? 70 : 38, y: -86, s: 1 }} badan={badan} titik={titik} aset={aset} role="img" aria-label="Lokasi nyeri pada gambar tubuh" className="shrink-0" />
            <div className="min-w-[124px] flex-1">
              <h4 className="text-sm font-bold text-slate-800">Lokasi nyeri</h4>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-700">{titik.map((t) => <li key={t.id}>{kalimatTitik(t)}</li>)}</ol>
              {!disabled && <Button type="button" variant="outline" className="mt-3 h-10" onClick={() => setBuka(true)}>Ubah tanda</Button>}
            </div>
          </div>
        </div>
      ) : (
        <Button type="button" variant="outline" disabled={disabled} className="h-12 w-full" onClick={() => setBuka(true)}><PersonStanding className="mr-2 h-4 w-4" />Tandai lokasi nyeri</Button>
      )}
      <Lapis.Root open={buka} onOpenChange={setBuka}>
        <Lapis.Portal>
          <Lapis.Content aria-describedby={undefined} className="fixed inset-0 z-[70] h-[100dvh] bg-white pb-[env(safe-area-inset-bottom,0px)] pt-[env(safe-area-inset-top,0px)]" onEscapeKeyDown={(e) => e.preventDefault()}>
            <Lapis.Title className="sr-only">Tandai lokasi nyeri</Lapis.Title>
            <Suspense fallback={<div className="grid h-full place-items-center"><Loader2 className="h-6 w-6 animate-spin text-app-accent" aria-label="Memuat" /></div>}>
              <PetaNyeri badan={badan} awal={titik} aset={aset} onBatal={() => setBuka(false)} onSelesai={(d) => { onChange(d); setBuka(false); }} />
            </Suspense>
          </Lapis.Content>
        </Lapis.Portal>
      </Lapis.Root>
    </div>
  );
};

export default KartuLokasiNyeri;
