import React, { useEffect, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Check, Dumbbell, Flag, Loader2, Play, Plus, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { gambarKecil, mediaLatihan } from '@/lib/gambarLatihan';

export const ALASAN_LAPOR = [['gerakan', 'Gerakan beda dengan nama latihan'], ['cara', 'Beda dengan cara melakukan'], ['rusak', 'Rusak atau tidak jelas']];

/** Gambar kecil latihan. Diketuk untuk melihat video dan caranya. */
export const TombolGambar = ({ id, nama, video = false, onLihat }) => {
  const [url, setUrl] = useState(null);
  useEffect(() => { let hidup = true; setUrl(null); gambarKecil(id).then((u) => { if (hidup) setUrl(u); }); return () => { hidup = false; }; }, [id]);
  return (
    <button type="button" data-noscale="" onClick={onLihat} aria-label={`Lihat ${nama}`} className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-app-sm border border-slate-200 bg-slate-100 text-slate-500">
      {url ? <img src={url} alt="" loading="lazy" onError={() => setUrl('')} className="h-full w-full object-cover" /> : url === null ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Dumbbell className="h-5 w-5" aria-hidden="true" />}
      {video && <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/80 text-white"><Play className="h-3 w-3 fill-current" aria-hidden="true" /></span>}
    </button>
  );
};

/** Kartu pilih latihan: gambar untuk melihat, sisanya untuk memilih. */
export const KartuLatihan = ({ id, nama, ket, video, dipilih = false, onPilih, onLihat, children }) => (
  <div className={cn('flex items-stretch gap-2 rounded-app border p-2', dipilih ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white')}>
    <TombolGambar id={id} nama={nama} video={video} onLihat={onLihat} />
    <button type="button" data-noscale="" disabled={dipilih} onClick={onPilih} aria-label={dipilih ? `${nama} sudah dipilih` : `Pilih ${nama}`} className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-app-sm px-1 text-left hover:bg-app-soft disabled:hover:bg-transparent">
      <span className="min-w-0">
        <span className="block break-words text-sm font-medium text-slate-900">{nama}</span>
        {children}
        {ket && <span className="mt-0.5 block text-xs text-slate-600">{ket}</span>}
      </span>
      {dipilih ? <Check className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" /> : <Plus className="h-5 w-5 shrink-0 text-app-accent" aria-hidden="true" />}
    </button>
  </div>
);

/** Video latihan, atau gambarnya bila belum ada video, berikut tombol lapor ke pengelola latihan. */
const MediaLatihan = ({ id }) => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const [media, setMedia] = useState(null);
  const [lapor, setLapor] = useState(false);
  const [kirim, setKirim] = useState('');
  const [sudah, setSudah] = useState(false);
  const klinik = userDetails?.clinic_id;
  useEffect(() => {
    let hidup = true;
    setMedia(null); setLapor(false); setKirim(''); setSudah(false);
    mediaLatihan(id, klinik).catch(() => ({ video: '', gambar: [] })).then((m) => { if (hidup) setMedia(m); });
    return () => { hidup = false; };
  }, [id, klinik]);
  if (!media) return <p className="flex h-40 items-center justify-center gap-2 rounded-app bg-slate-100 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Memuat video</p>;
  const jenis = media.video ? 'video' : 'gambar';
  const laporkan = async (alasan) => {
    setKirim(alasan);
    const { error } = await supabase.rpc('laporkan_media_latihan', { p_exercise_id: id, p_media: jenis, p_alasan: alasan });
    setKirim('');
    if (error) { toast({ variant: 'destructive', title: 'Laporan gagal dikirim', description: 'Periksa internet lalu coba lagi.' }); return; }
    setLapor(false);
    setSudah(true);
  };
  const adaMedia = !!media.video || media.gambar.length > 0;
  return (
    <div className="space-y-2">
      {media.video ? <video key={media.video} src={media.video} controls playsInline preload="metadata" className="max-h-60 w-full rounded-app bg-black" />
        : media.gambar.length ? (
          <div className={cn('grid gap-2', media.gambar.length > 1 && 'grid-cols-2')}>
            {media.gambar.map((u, i) => <img key={u} src={u} alt={media.gambar.length > 1 ? `Langkah ${i + 1}` : 'Gambar latihan'} className="max-h-60 w-full rounded-app bg-slate-50 object-contain" />)}
          </div>
        ) : <p className="rounded-app bg-slate-100 px-3 py-4 text-center text-sm text-slate-600">Belum ada video</p>}
      {adaMedia && !media.milikKlinik && !id.startsWith('x-') && (sudah
        ? <p role="status" className="flex min-h-[40px] items-center gap-1.5 text-sm text-emerald-700"><Check className="h-4 w-4" aria-hidden="true" /> Laporan terkirim</p>
        : <button type="button" aria-expanded={lapor} onClick={() => setLapor(!lapor)} className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-app-accent-hover hover:underline"><Flag className="h-4 w-4" aria-hidden="true" /> {jenis === 'video' ? 'Video' : 'Gambar'} tidak cocok</button>)}
      {lapor && (
        <div role="group" aria-label="Alasan" className="grid gap-2">
          {ALASAN_LAPOR.map(([k, teks]) => (
            <Button key={k} type="button" variant="outline" className="h-auto min-h-[44px] justify-start whitespace-normal text-left" disabled={!!kirim} onClick={() => laporkan(k)}>
              {kirim === k && <Loader2 className="mr-1.5 h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}{teks}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};

/** Lihat satu latihan sebelum dipilih. Tampil di atas lembar "Latihan lain" di HP. */
export const LihatLatihan = ({ latihan, dipilih = false, onPilih, onTutup }) => (
  <DialogPrimitive.Root open={!!latihan} onOpenChange={(o) => { if (!o) onTutup(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-black/60" />
      <DialogPrimitive.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-[91] flex max-h-[90vh] w-full max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-app-lg border bg-white shadow-lg outline-none">
        <div className="flex items-start justify-between gap-2 py-3 pl-4 pr-2">
          <DialogPrimitive.Title className="min-w-0 break-words pt-2 text-base font-semibold text-slate-900">{latihan?.nama}</DialogPrimitive.Title>
          <DialogPrimitive.Close aria-label="Tutup" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"><X className="h-5 w-5" /></DialogPrimitive.Close>
        </div>
        {latihan && (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-4">
            <MediaLatihan id={latihan.id} />
            {latihan.cara && <p className="whitespace-pre-line text-sm text-slate-700">{latihan.cara}</p>}
            {latihan.perhatian && <p className="rounded-app-sm bg-amber-50 px-3 py-2 text-sm text-amber-900">Perhatian: {latihan.perhatian}</p>}
            {latihan.dosis && <p className="text-sm text-slate-700"><span className="font-semibold">Dosis:</span> {latihan.dosis}</p>}
          </div>
        )}
        {onPilih && !dipilih && <div className="border-t border-slate-100 p-4"><Button type="button" className="h-12 w-full" onClick={onPilih}>Pilih latihan ini</Button></div>}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
);

export default MediaLatihan;
