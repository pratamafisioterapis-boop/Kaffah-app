import React, { useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { getPlanExercisesByIds } from '@/lib/api';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import ExerciseFreqPicker from '@/components/therapist/ExerciseFreqPicker';
import AturDosis from '@/components/therapist/AturDosis';
import MediaLatihan from '@/components/therapist/MediaLatihan';

// Satu kartu per latihan baru atau berubah: video, cara, dosis, dan jadwal dicek bersama sebelum SOAP disimpan.
const CekResep = ({ ids, planData, onBatal, onSelesai }) => {
  const [pd, setPd] = useState(planData);
  const [sisa, setSisa] = useState(ids);
  const [ke, setKe] = useState(0);
  const [lib, setLib] = useState(null);
  const [gagal, setGagal] = useState(false);
  const muat = () => {
    setGagal(false);
    getPlanExercisesByIds(ids).then(({ data, error }) => (error ? setGagal(true) : setLib(data))).catch(() => setGagal(true));
  };
  useEffect(muat, []);
  const id = sisa[ke];
  const ex = lib?.[id];
  const dosis = pd.exDose?.[id] ?? ex?.d ?? '';
  const isiDosis = (t) => setPd((p) => ({ ...p, exDose: { ...(p.exDose || {}), [id]: t } }));
  const akhir = ke >= sisa.length - 1;
  const hapus = () => {
    const baru = { ...pd };
    ['exercises', 'exDose', 'exFreq', 'exType', 'exTimer'].forEach((k) => { baru[k] = { ...(pd[k] || {}) }; delete baru[k][id]; });
    const s = sisa.filter((x) => x !== id);
    setPd(baru);
    if (!s.length) { onSelesai(baru); return; }
    setSisa(s);
    setKe(Math.min(ke, s.length - 1));
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onBatal(); }}>
      <DialogContent aria-describedby={undefined} className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>Cek resep {ke + 1} dari {sisa.length}</DialogTitle></DialogHeader>
        {gagal ? (
          <div className="space-y-3 py-4 text-center text-sm text-slate-700"><p>Latihan gagal dimuat.</p><Button type="button" variant="outline" onClick={muat}>Coba lagi</Button></div>
        ) : !lib ? (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Memuat latihan</p>
        ) : (
          <div className="space-y-4">
            <p className="text-base font-semibold text-slate-900">{ex?.n || 'Latihan tidak ada di daftar'}</p>
            <MediaLatihan id={id} />
            {ex?.h && <p className="whitespace-pre-line text-sm text-slate-700">{ex.h}</p>}
            {ex?.c && <p className="rounded-app-sm bg-amber-50 px-3 py-2 text-sm text-amber-900">Perhatian: {ex.c}</p>}
            <label className="block text-sm font-medium">Dosis
              <Input value={dosis} onChange={(e) => isiDosis(e.target.value)} placeholder="Mis. 3 x 10" className="mt-1 h-11 text-base font-normal" />
            </label>
            <AturDosis dosis={dosis} onUbah={isiDosis} />
            <ExerciseFreqPicker name={ex?.n} value={pd.exFreq?.[id]} onChange={(f) => setPd((p) => ({ ...p, exFreq: { ...(p.exFreq || {}), [id]: f } }))} />
            <div className="sticky bottom-0 space-y-2 bg-white pt-2">
              <Button type="button" className="h-12 w-full" disabled={!dosis.trim()} onClick={() => (akhir ? onSelesai(pd) : setKe(ke + 1))}>{!dosis.trim() ? 'Isi dosis dulu' : akhir ? 'Sesuai, simpan SOAP' : 'Sesuai, lanjut'}</Button>
              <div className="flex justify-between gap-2">
                <Button type="button" variant="outline" className="h-10" disabled={ke === 0} onClick={() => setKe(ke - 1)}>Sebelumnya</Button>
                <Button type="button" variant="ghost" className="h-10 gap-1.5 text-red-700" onClick={hapus}><Trash2 className="h-4 w-4" /> Hapus latihan</Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CekResep;
