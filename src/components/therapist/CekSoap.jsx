import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eraser } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { alasanCukup, kunciCek, NAMA_KOLOM } from '@/lib/cekSoap';

const Isi = ({ t, kolom }) => (
  <>
    <p className="break-words text-sm font-semibold leading-snug">{kolom ? `${NAMA_KOLOM[t.kolom]}: ` : ''}{t.pesan}</p>
    {t.kutipan && <p className="mt-0.5 break-words text-sm leading-snug text-slate-700">&ldquo;{t.kutipan}&rdquo;</p>}
  </>
);

/** Yang harus dibetulkan di satu kolom SOAP. Hilang sendiri begitu isinya benar. */
export const TemuanKolom = ({ temuan, onRapikan }) => (temuan.length > 0 ? (
  <div role="alert" className="mb-3 space-y-2">
    {temuan.map((t) => (
      <div key={kunciCek(t)} className={cn('rounded-app border px-3 py-2', t.tingkat === 'tolak' ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-amber-300 bg-amber-50 text-amber-900')}>
        <Isi t={t} />
      </div>
    ))}
    {onRapikan && (
      <button type="button" onClick={onRapikan} className="inline-flex min-h-[44px] items-center gap-2 rounded-app border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-app-soft">
        <Eraser className="h-4 w-4" aria-hidden="true" /> Hapus kata yang bolong
      </button>
    )}
  </div>
) : null);

/** Isi yang janggal tapi bisa benar: dibetulkan, atau disimpan dengan alasan terapis. */
export const DialogAlasan = ({ temuan, onPerbaiki, onSimpan }) => {
  const [alasan, setAlasan] = useState('');
  const buka = temuan.length > 0;
  useEffect(() => { if (buka) setAlasan(''); }, [buka]);
  return (
    <Dialog open={buka} onOpenChange={(o) => !o && onPerbaiki()}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />Cek lagi sebelum disimpan</DialogTitle>
          <DialogDescription>Betulkan, atau tulis alasannya bila memang benar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {temuan.map((t) => <div key={kunciCek(t)} className="rounded-app border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900"><Isi t={t} kolom /></div>)}
        </div>
        <label className="block text-sm font-semibold text-slate-800">Alasan
          <Textarea className="mt-1 text-base font-normal" rows={2} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button type="button" className="h-11" onClick={onPerbaiki}>Betulkan dulu</Button>
          <Button type="button" variant="outline" className="h-11" disabled={!alasanCukup(alasan)} onClick={() => onSimpan(alasan)}>Simpan dengan alasan</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
