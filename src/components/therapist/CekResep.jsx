import React, { useEffect, useState } from 'react';
import { Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { getPlanExercisesByIds } from '@/lib/api';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import ExerciseFreqPicker from '@/components/therapist/ExerciseFreqPicker';
import { bacaDosis, ubahDosis } from '@/lib/cekResep';

const Atur = ({ label, nilai, onUbah }) => (
  <div className="flex items-center justify-between gap-2 rounded-app-sm border border-slate-200 p-1">
    <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={`Kurangi ${label}`} disabled={nilai <= 1} onClick={() => onUbah(nilai - 1)}><Minus className="h-4 w-4" /></Button>
    <span className="text-center text-sm"><b className="block text-lg tabular-nums leading-tight">{nilai}</b>{label}</span>
    <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={`Tambah ${label}`} onClick={() => onUbah(nilai + 1)}><Plus className="h-4 w-4" /></Button>
  </div>
);

// Satu kartu per latihan baru atau berubah: video, cara, dosis, dan jadwal dicek bersama sebelum SOAP disimpan.
const CekResep = ({ ids, planData, onBatal, onSelesai }) => {
  const [pd, setPd] = useState(planData);
  const [sisa, setSisa] = useState(ids);
  const [ke, setKe] = useState(0);
  const [lib, setLib] = useState(null);
  const [gagal, setGagal] = useState(false);
  const [video, setVideo] = useState({}); // id -> url, '' = tidak ada
  const muat = () => {
    setGagal(false);
    getPlanExercisesByIds(ids).then(({ data, error }) => (error ? setGagal(true) : setLib(data))).catch(() => setGagal(true));
  };
  useEffect(muat, []);
  const id = sisa[ke];
  useEffect(() => {
    if (!id || video[id] !== undefined) return;
    (async () => {
      const { data: a } = await supabase.from('exercise_video_assets').select('storage_path').eq('exercise_id', id).maybeSingle();
      const { data: s } = a ? await supabase.storage.from('exercise-videos').createSignedUrl(a.storage_path, 1800) : { data: null };
      setVideo((v) => ({ ...v, [id]: s?.signedUrl || '' }));
    })().catch(() => setVideo((v) => ({ ...v, [id]: '' })));
  }, [id]);
  const ex = lib?.[id];
  const dosis = pd.exDose?.[id] ?? ex?.d ?? '';
  const angka = bacaDosis(dosis);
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
            {video[id] ? <video key={id} src={video[id]} controls playsInline preload="metadata" className="max-h-60 w-full rounded-app bg-black" />
              : <p className="rounded-app bg-slate-100 px-3 py-4 text-center text-sm text-slate-600">{video[id] === undefined ? 'Memuat video' : 'Belum ada video'}</p>}
            {ex?.h && <p className="whitespace-pre-line text-sm text-slate-700">{ex.h}</p>}
            {ex?.c && <p className="rounded-app-sm bg-amber-50 px-3 py-2 text-sm text-amber-900">Perhatian: {ex.c}</p>}
            <label className="block text-sm font-medium">Dosis
              <Input value={dosis} onChange={(e) => isiDosis(e.target.value)} placeholder="Mis. 3 x 10" className="mt-1 h-11 text-base font-normal" />
            </label>
            {angka && (
              <div className="grid grid-cols-2 gap-2">
                <Atur label="Set" nilai={angka.set} onUbah={(n) => isiDosis(ubahDosis(dosis, { set: n }))} />
                <Atur label={angka.label} nilai={angka.isi} onUbah={(n) => isiDosis(ubahDosis(dosis, { isi: n }))} />
              </div>
            )}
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
