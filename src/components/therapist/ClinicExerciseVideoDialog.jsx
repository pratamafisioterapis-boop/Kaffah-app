import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Upload, Trash2, Film } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { captureVideoFrame } from '@/lib/videoPoster';
import { TANPA_RINGAN, buatVideoRingan } from '@/lib/videoRingan';
import { confirmAction } from '@/lib/confirmAction';

const BUCKET = 'exercise-videos';
const MAX_BYTES = 100 * 1024 * 1024;
const EXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };
const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const readDuration = (file) => new Promise((resolve) => {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  v.preload = 'metadata';
  v.onloadedmetadata = () => { const d = Number.isFinite(v.duration) ? Math.round(v.duration) : null; URL.revokeObjectURL(url); resolve(d); };
  v.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
  v.src = url;
});

// Terapis/admin klinik mengunggah video referensi sendiri untuk satu latihan. Pasien klinik ini melihatnya
// di portal Clinara (menggantikan video bawaan bila ada). Skema: supabase/migrations/20261206110000_clinic_exercise_videos.sql
const ClinicExerciseVideoDialog = ({ exercise, onClose, onChanged }) => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const clinicId = userDetails?.clinic_id;
  const [row, setRow] = useState(null); // video klinik
  const [url, setUrl] = useState(null);
  const [hasDefault, setHasDefault] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  const load = useCallback(async () => {
    if (!exercise || !clinicId) return;
    setLoading(true);
    const [own, def] = await Promise.all([
      supabase.from('clinic_exercise_videos').select('*').eq('clinic_id', clinicId).eq('exercise_id', exercise.id).maybeSingle(),
      supabase.from('exercise_video_assets').select('storage_path').eq('exercise_id', exercise.id).maybeSingle(),
    ]);
    setRow(own.data || null);
    setHasDefault(!!def.data);
    const path = own.data?.storage_path || def.data?.storage_path;
    if (path) {
      const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(path, 1800);
      setUrl(signed?.signedUrl || null);
    } else setUrl(null);
    setLoading(false);
  }, [exercise, clinicId]);
  useEffect(() => { setRow(null); setUrl(null); load(); }, [load]);

  const upload = async (file) => {
    if (!file) return;
    const ext = EXT[file.type];
    if (!ext) { toast({ variant: 'destructive', title: 'Format belum didukung', description: 'Pakai video MP4, MOV, atau WebM.' }); return; }
    if (file.size > MAX_BYTES) { toast({ variant: 'destructive', title: 'Video terlalu besar', description: `Maksimal ${fmtSize(MAX_BYTES)}, video ini ${fmtSize(file.size)}. Rekam lebih singkat atau turunkan kualitas.` }); return; }
    setBusy(true);
    const base = `clinic/${clinicId}/${exercise.id}-${Date.now()}`;
    // Yang disimpan versi ringannya, supaya cepat tampil di HP pasien; berkas asli bila browser tidak bisa mengecilkan.
    const kecil = await buatVideoRingan(file), isi = kecil || file;
    const path = `${base}.${kecil ? 'mp4' : ext}`;
    const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, isi, { contentType: isi.type, cacheControl: '31536000' });
    if (upErr) { setBusy(false); toast({ variant: 'destructive', title: 'Gagal mengunggah', description: upErr.message }); return; }
    // Sampul bersifat tambahan: bila gagal, portal mengambil bingkai dari videonya.
    try {
      const blob = await captureVideoFrame(URL.createObjectURL(file));
      await supabase.storage.from(BUCKET).upload(`${base}.poster.jpg`, blob, { contentType: 'image/jpeg', cacheControl: '3600' });
    } catch { /* tanpa sampul */ }
    const duration = await readDuration(file);
    const { error } = await supabase.from('clinic_exercise_videos').upsert({
      clinic_id: clinicId, exercise_id: exercise.id, storage_path: path,
      duration_seconds: duration, size_bytes: isi.size, updated_at: new Date().toISOString(),
    }, { onConflict: 'clinic_id,exercise_id' });
    if (error) {
      await supabase.storage.from(BUCKET).remove([path, `${base}.poster.jpg`]);
      setBusy(false);
      toast({ variant: 'destructive', title: 'Gagal menyimpan video', description: error.message });
      return;
    }
    // Hapus berkas lama setelah yang baru tersimpan.
    if (row?.storage_path) {
      const old = row.storage_path.replace(/\.[^./]+$/, '');
      await supabase.storage.from(BUCKET).remove([row.storage_path, `${old}.poster.jpg`]);
    }
    setBusy(false);
    toast({ title: 'Video tersimpan', ...(!kecil && file.size > 5 * 1048576 ? { description: TANPA_RINGAN } : {}) });
    await load();
    onChanged?.(exercise.id, true);
  };

  const remove = async () => {
    if (!row) return;
    const ok = await confirmAction(hasDefault ? 'Hapus video klinik ini? Pasien akan kembali melihat video bawaan.' : 'Hapus video klinik ini? Latihan ini tidak akan punya video lagi.');
    if (!ok) return;
    setBusy(true);
    const { error } = await supabase.from('clinic_exercise_videos').delete().eq('id', row.id);
    if (error) { setBusy(false); toast({ variant: 'destructive', title: 'Gagal menghapus', description: error.message }); return; }
    const base = row.storage_path.replace(/\.[^./]+$/, '');
    await supabase.storage.from(BUCKET).remove([row.storage_path, `${base}.poster.jpg`]);
    setBusy(false);
    await load();
    onChanged?.(exercise.id, hasDefault);
  };

  return (
    <Dialog open={!!exercise} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Video: {exercise?.name}</DialogTitle>
          <DialogDescription>Tampil ke pasien di portal Clinara.</DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex h-40 items-center justify-center gap-2 rounded-lg bg-slate-100 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memuat…</div>
        ) : url ? (
          <video key={url} src={url} controls playsInline className="max-h-[50vh] w-full rounded-lg bg-black" />
        ) : (
          <div className="flex h-40 flex-col items-center justify-center gap-1 rounded-lg bg-slate-100 text-sm text-slate-500"><Film className="h-6 w-6" />Belum ada video untuk latihan ini</div>
        )}
        <p className="text-xs text-slate-500">
          {row ? `Video klinik Anda${row.size_bytes ? ` · ${fmtSize(row.size_bytes)}` : ''}${hasDefault ? ' (menggantikan video bawaan)' : ''}.`
            : hasDefault ? 'Memakai video bawaan.' : 'MP4/MOV/WebM, maks. 100 MB, 10–30 detik.'}
        </p>
        <input ref={input} type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(f); }} />
        <div className="flex flex-wrap justify-end gap-2">
          {row && <Button variant="outline" onClick={remove} disabled={busy}><Trash2 className="mr-2 h-4 w-4" />Hapus</Button>}
          <Button onClick={() => input.current?.click()} disabled={busy || loading}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}{row ? 'Ganti video' : 'Unggah video'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ClinicExerciseVideoDialog;
