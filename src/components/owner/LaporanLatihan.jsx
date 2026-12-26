import React, { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Check, Loader2, Play } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { ALASAN_LAPOR } from '@/components/therapist/MediaLatihan';

const ALASAN = Object.fromEntries(ALASAN_LAPOR);

// Laporan terapis: video atau gambar latihan yang tidak cocok. Satu baris per latihan dan jenis medianya.
const LaporanLatihan = ({ latihan, onLihat }) => {
  const { toast } = useToast();
  const [baris, setBaris] = useState(null);
  const [gagal, setGagal] = useState(false);
  const [proses, setProses] = useState('');
  const muat = useCallback(async () => {
    setGagal(false);
    const { data, error } = await supabase.from('laporan_media_latihan').select('id, exercise_id, media, alasan, nama_pelapor, created_at').is('selesai_at', null).order('created_at', { ascending: false });
    if (error) { setGagal(true); return; }
    const grup = {};
    data.forEach((r) => { (grup[`${r.exercise_id}|${r.media}`] ||= []).push(r); });
    setBaris(Object.entries(grup).map(([kunci, isi]) => ({ kunci, id: isi[0].exercise_id, media: isi[0].media, isi })));
  }, []);
  useEffect(() => { muat(); }, [muat]);
  const selesai = async (b) => {
    setProses(b.kunci);
    const { error } = await supabase.rpc('selesaikan_laporan_media_latihan', { p_exercise_id: b.id, p_media: b.media });
    setProses('');
    if (error) { toast({ variant: 'destructive', title: 'Laporan gagal ditutup', description: 'Coba lagi.' }); return; }
    toast({ title: `Laporan ${b.id} ditutup` });
    muat();
  };
  if (gagal) return <div className="flex flex-wrap items-center justify-between gap-2 rounded-app-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">Laporan terapis gagal dimuat. <Button type="button" variant="outline" className="h-10" onClick={muat}>Coba lagi</Button></div>;
  if (!baris?.length) return null;
  return (
    <section aria-label="Laporan terapis" className="rounded-app-lg border border-slate-200 bg-white p-4">
      <h2 className="text-base font-semibold text-slate-900">Laporan terapis: tidak cocok ({baris.length})</h2>
      <ul className="mt-2 divide-y divide-slate-100">
        {baris.map((b) => (
          <li key={b.kunci} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1 basis-60">
              <p className="break-words font-medium text-slate-900">{latihan[b.id]?.name || b.id} <span className="font-mono text-xs text-slate-600">{b.id}</span></p>
              {b.isi.map((r) => <p key={r.id} className="text-sm text-slate-700">{b.media === 'video' ? 'Video' : 'Gambar'}: {ALASAN[r.alasan].toLowerCase()}. {r.nama_pelapor || 'Staf klinik'}, {format(new Date(r.created_at), 'dd/MM/yyyy')}</p>)}
            </div>
            <div className="flex gap-2">
              {latihan[b.id] && <Button type="button" variant="outline" className="h-10" onClick={() => onLihat(latihan[b.id])}><Play className="mr-1 h-4 w-4" /> Lihat</Button>}
              <Button type="button" className="h-10" disabled={!!proses} onClick={() => selesai(b)}>{proses === b.kunci ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />} Sudah dibetulkan</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default LaporanLatihan;
