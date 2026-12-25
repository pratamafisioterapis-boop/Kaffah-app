import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Loader2, Video, Upload, RotateCcw, Save, X, Camera, Download } from 'lucide-react';
import PatientPicker from '@/components/simple/PatientPicker';
import { shortDate } from '@/lib/simpleMode';
import { analyzeVideo, detectImage } from '@/lib/poseAnalysis/poseEngine';
import { drawSkeleton } from '@/lib/poseAnalysis/draw';
import { analyzePosture, medianPose, postureGuides } from '@/lib/poseAnalysis/posture';
import { analyzeGait } from '@/lib/poseAnalysis/gait';
import { EXERCISES, analyzeExercise } from '@/lib/poseAnalysis/exercises';
import ResultView from './ResultView';
import LiveCapture from './LiveCapture';
import { bodyModel, bodyLabel } from '@/lib/poseAnalysis/bodyModel';

const KINDS = {
  posture: { label: 'Postur', desc: 'Berdiri diam, dari depan, samping, atau belakang. Foto atau video pendek.', views: ['front', 'side', 'back'], accept: 'image/*,video/*' },
  exercise: { label: 'Latihan', desc: 'Repetisi, kedalaman, tempo, valgus, dan asimetri.', views: ['side', 'front', 'back'], accept: 'video/*' },
  gait: { label: 'Jalan / lari', desc: 'Jenisnya dikenali otomatis.', views: ['side', 'back', 'front'], accept: 'video/*' },
};
const VIEW_LABEL = { front: 'Depan', side: 'Samping', back: 'Belakang' };
const KIND_LABEL = { posture: 'Postur', walk: 'Jalan', run: 'Lari treadmill', exercise: 'Latihan' };
const SIDE_LABEL = { R: 'Kanan', L: 'Kiri', both: 'Kedua' };
const SIDE_CHOICES = (ex) => (ex.single === 'optional' ? ['both', 'L', 'R'] : ex.single ? ['L', 'R'] : null);
const GUIDE = {
  posture: ['Berdiri santai, kaki selebar pinggul, pandangan lurus.', 'Seluruh badan dari kepala sampai kaki terlihat, kamera setinggi pinggul, jarak 2–3 m.', 'Pakaian ketat atau tanpa baju atas membantu pembacaan.'],
  exercise: ['Seluruh badan terlihat dari kepala sampai kaki, kamera diam setinggi pinggul, jarak 2–3 m.', 'Mulai dari posisi berdiri tegak (atau duduk untuk sit-to-stand), lakukan repetisi dengan tempo biasa.', 'Pilih arah kamera sesuai latihan: samping untuk kedalaman dan kemiringan badan, depan untuk valgus lutut.'],
  gait: ['Samping: kamera setinggi pinggul, tegak lurus arah gerak, seluruh badan dan tapak terlihat. Belakang: 2–3 m di belakang.', 'Kamera diam (pakai penyangga), lantai atau treadmill terlihat. Jalan minimal 10 langkah; lari 30–60 detik setelah kecepatan stabil.', '60 frame/detik lebih baik untuk mengenali fase melayang pada lari.'],
};

const MAX_VIDEO_SECONDS = 90;
const histLabel = (h) => (h.kind === 'exercise' ? (EXERCISES[h.exercise]?.label || 'Latihan') : KIND_LABEL[h.kind]);

const MovementAnalysisPage = () => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const clinicId = userDetails?.clinic_id;
  const [kind, setKind] = useState('gait');
  const [view, setView] = useState('side');
  const [exercise, setExercise] = useState('squat');
  const [side, setSide] = useState('R');
  const [targetReps, setTargetReps] = useState(10);
  const [patient, setPatient] = useState(null);
  const [stage, setStage] = useState('setup'); // setup | working | result
  const [progress, setProgress] = useState({ pct: 0, frames: 0, found: 0 });
  const [result, setResult] = useState(null);
  const [mediaUrl, setMediaUrl] = useState(null);
  const [mediaType, setMediaType] = useState('video');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [history, setHistory] = useState([]);
  const [openHist, setOpenHist] = useState(null);
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const imgRef = useRef(null);
  const canvasRef = useRef(null);
  const stopRef = useRef(null);
  const fileRef = useRef(null);
  const guidesRef = useRef([]);
  const landmarksRef = useRef(null);
  const thumbRef = useRef(null);
  const [download, setDownload] = useState(null);
  const [size, setSize] = useState({ h: '', w: '' });
  useEffect(() => { setSize({ h: patient?.height_cm ?? '', w: patient?.weight_kg ?? '' }); }, [patient?.id, patient?.height_cm, patient?.weight_kg]);
  const saveSize = async () => {
    if (!patient?.id) return;
    const h = size.h === '' ? null : Number(size.h), w = size.w === '' ? null : Number(size.w);
    if ((h ?? null) === (patient.height_cm ?? null) && (w ?? null) === (patient.weight_kg ?? null)) return;
    if ((h != null && (h < 40 || h > 250)) || (w != null && (w < 3 || w > 300))) { toast({ variant: 'destructive', title: 'Tinggi 40–250 cm, berat 3–300 kg' }); return; }
    const { error: err } = await supabase.from('patients').update({ height_cm: h, weight_kg: w }).eq('id', patient.id);
    if (err) { toast({ variant: 'destructive', title: 'Gagal menyimpan tinggi/berat', description: err.message }); return; }
    setPatient({ ...patient, height_cm: h, weight_kg: w });
    toast({ title: 'Tinggi dan berat disimpan' });
  };

  useEffect(() => () => { stopRef.current?.(); }, []);
  useEffect(() => () => { if (mediaUrl) URL.revokeObjectURL(mediaUrl); }, [mediaUrl]);

  const loadHistory = useCallback(async () => {
    if (!patient?.id) { setHistory([]); return; }
    const { data } = await supabase.from('movement_analyses')
      .select('id, kind, view, exercise, metrics, series, notes, quality, thumb, created_at')
      .eq('patient_id', patient.id).order('created_at', { ascending: false }).limit(20);
    setHistory(data || []);
  }, [patient?.id]);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  const exViews = kind === 'exercise' ? EXERCISES[exercise].views : KINDS[kind].views;
  const pickKind = (k) => { setKind(k); setView(k === 'exercise' ? EXERCISES[exercise].views[0] : KINDS[k].views[0]); };
  const pickExercise = (key) => {
    const ex = EXERCISES[key];
    setExercise(key); setView(ex.views[0]);
    setSide(ex.single === 'optional' ? 'both' : 'R');
  };

  const reset = () => {
    stopRef.current?.();
    setStage('setup'); setResult(null); setSaved(false); setError(''); setDownload(null); thumbRef.current = null;
    setMediaUrl(null); setProgress({ pct: 0, frames: 0, found: 0 });
    guidesRef.current = []; landmarksRef.current = null;
  };

  const sizeCanvas = (w, h) => { const c = canvasRef.current; if (c) { c.width = w; c.height = h; } };

  const redraw = (lm, guides = []) => {
    const c = canvasRef.current; if (!c) return;
    drawSkeleton(c.getContext('2d'), lm, { w: c.width, h: c.height, guides });
  };

  const finishWith = (res) => { setResult(res); setStage('result'); };

  const runPhoto = async (url) => {
    const img = imgRef.current;
    await new Promise((r) => { if (img.complete && img.naturalWidth) r(); else img.onload = r; });
    sizeCanvas(img.naturalWidth, img.naturalHeight);
    const lm = await detectImage(img, img.naturalWidth, img.naturalHeight);
    landmarksRef.current = lm;
    guidesRef.current = postureGuides(lm, view);
    redraw(lm, guidesRef.current);
    finishWith(analyzePosture(lm, view));
  };

  const runVideo = async () => {
    const video = videoRef.current;
    await new Promise((r) => { if (video.readyState >= 1) r(); else video.onloadedmetadata = r; });
    if (video.duration > MAX_VIDEO_SECONDS + 1) toast({ title: `Hanya ${MAX_VIDEO_SECONDS} detik pertama yang dianalisis` });
    sizeCanvas(video.videoWidth, video.videoHeight);
    const frames = [];
    const total = Math.min(video.duration || MAX_VIDEO_SECONDS, MAX_VIDEO_SECONDS);
    stopRef.current = await analyzeVideo(video, {
      maxSeconds: MAX_VIDEO_SECONDS,
      onFrame: (f) => {
        frames.push(f);
        redraw(f.lm);
        setProgress({ pct: Math.min(100, Math.round((f.t / total) * 100)), frames: frames.length, found: frames.filter((x) => x.lm).length });
      },
      onDone: () => {
        if (kind === 'posture') {
          // Median hanya dari frame di sekitar titik yang ditampilkan, supaya rangka cocok dengan gambar.
          const mid = Math.min(total / 2, video.duration || 0);
          const near = frames.filter((f) => f.lm && Math.abs(f.t - mid) <= 0.5);
          const lm = medianPose(near.length >= 3 ? near : frames);
          landmarksRef.current = lm;
          guidesRef.current = postureGuides(lm, view);
          video.currentTime = mid;
          video.onseeked = () => { redraw(lm, guidesRef.current); video.onseeked = null; };
          finishWith(analyzePosture(lm, view));
        } else if (kind === 'exercise') {
          video.currentTime = 0;
          redraw(null);
          finishWith(analyzeExercise(frames, { exercise, view, side }));
        } else {
          video.currentTime = 0;
          const lastLm = frames.find((f) => f.lm)?.lm || null;
          landmarksRef.current = lastLm;
          redraw(null);
          finishWith(analyzeGait(frames, { kind: 'auto', view }));
        }
      },
    });
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    if (isImage && kind !== 'posture') { toast({ variant: 'destructive', title: 'Pilih video', description: 'Analisis ini membutuhkan video.' }); return; }
    if (file.size > 600 * 1024 * 1024) { toast({ variant: 'destructive', title: 'Berkas terlalu besar' }); return; }
    setError(''); setSaved(false); setResult(null);
    setMediaType(isImage ? 'image' : 'video');
    setMediaUrl(URL.createObjectURL(file));
    setStage('working');
    setProgress({ pct: 0, frames: 0, found: 0 });
  };

  // Mulai analisis setelah elemen media terpasang.
  useEffect(() => {
    if (stage !== 'working' || !mediaUrl) return;
    let cancelled = false;
    (async () => {
      try {
        if (mediaType === 'image') await runPhoto(mediaUrl); else await runVideo();
      } catch (err) {
        if (cancelled) return;
        setError(err?.message?.includes('fetch') || err?.name === 'TypeError'
          ? 'Model pembaca pose gagal dimuat. Periksa koneksi lalu coba lagi.'
          : 'Video tidak bisa dibaca di perangkat ini. Coba rekam ulang atau pakai format MP4.');
        setStage('setup');
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, mediaUrl, mediaType]);

  const snapshot = () => {
    if (thumbRef.current) return thumbRef.current;
    try {
      const src = mediaType === 'image' ? imgRef.current : videoRef.current;
      const w = src.naturalWidth || src.videoWidth, h = src.naturalHeight || src.videoHeight;
      if (!w) return null;
      const k = 280 / Math.max(w, h);
      const c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      const ctx = c.getContext('2d');
      ctx.drawImage(src, 0, 0, c.width, c.height);
      ctx.drawImage(canvasRef.current, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.6);
    } catch { return null; }
  };

  const save = async () => {
    if (!patient?.id || !result) return;
    setSaving(true);
    const { error: err } = await supabase.from('movement_analyses').insert({
      clinic_id: clinicId, patient_id: patient.id, kind: kind === 'posture' ? 'posture' : kind === 'exercise' ? 'exercise' : (result.kind || 'walk'), view,
      exercise: kind === 'exercise' ? exercise : null,
      metrics: result.metrics, series: result.series || null, notes: result.notes || [], quality: result.quality || null, thumb: snapshot(),
    });
    setSaving(false);
    if (err) { toast({ variant: 'destructive', title: 'Gagal menyimpan', description: err.message }); return; }
    setSaved(true);
    toast({ title: 'Analisis disimpan ke pasien' });
    loadHistory();
  };

  const onLiveDone = ({ result: res, imageBlob, videoBlob, ext, thumb }) => {
    thumbRef.current = thumb;
    setSaved(false); setError('');
    if (imageBlob) { setMediaType('image'); setMediaUrl(URL.createObjectURL(imageBlob)); setDownload(null); }
    else if (videoBlob) {
      const url = URL.createObjectURL(videoBlob);
      setMediaType('video'); setMediaUrl(url);
      setDownload({ ext, name: `analisis-gerak-${res.kind || 'gait'}-${new Date().toISOString().slice(0, 10)}.${ext}` });
    } else { setMediaType('image'); setMediaUrl(null); }
    setResult(res);
    setStage('result');
  };

  const media = (
    <div className="relative order-1 overflow-hidden rounded-[24px] border border-app-border bg-slate-900">
      {mediaType === 'image'
        ? <img ref={imgRef} src={mediaUrl} alt="Foto pasien yang dianalisis" className="block max-h-[70vh] w-full object-contain lg:max-h-[56vh]" />
        : <video ref={videoRef} src={mediaUrl} muted playsInline controls={stage === 'result'} className="block max-h-[70vh] w-full object-contain lg:max-h-[56vh]" />}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
    </div>
  );

  if (stage === 'live') {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 pb-6 lg:max-w-none">
        <div className="px-1">
          <p className="text-sm font-semibold text-app-muted">{kind === 'posture' ? 'Postur' : kind === 'exercise' ? EXERCISES[exercise].label : 'Jalan / lari'} · {VIEW_LABEL[view]}</p>
          <h1 className="text-[28px] font-extrabold leading-tight text-app-ink">Kamera langsung</h1>
        </div>
        <LiveCapture kind={kind} view={view} exercise={exercise} side={side} targetReps={targetReps} patient={patient} onDone={onLiveDone} onCancel={() => setStage('setup')} />
      </div>
    );
  }

  // Riwayat pasien
  if (openHist) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-3 pb-6 lg:max-w-none">
        <button type="button" onClick={() => setOpenHist(null)} className="flex h-10 items-center gap-1.5 text-sm font-semibold text-app-muted"><X className="h-4 w-4" />Tutup</button>
        <h2 className="text-lg font-extrabold text-app-ink">{histLabel(openHist)} · {VIEW_LABEL[openHist.view]} · {shortDate(openHist.created_at.slice(0, 10))}</h2>
        <div className={openHist.thumb ? 'space-y-3 lg:grid lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0' : ''}>
          {openHist.thumb && <img src={openHist.thumb} alt="" className="mx-auto max-h-72 rounded-[20px] border border-app-border lg:max-h-[60vh] lg:w-full lg:object-contain" />}
          <ResultView result={openHist} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pb-6 lg:max-w-none">
      <div className="space-y-4 lg:flex lg:items-end lg:justify-between lg:gap-8 lg:space-y-0">
        <div className="px-1">
          <p className="text-sm font-semibold text-app-muted">Video tidak diunggah, dibaca di perangkat ini</p>
          <h1 className="text-[28px] font-extrabold leading-tight text-app-ink">Analisis Gerak</h1>
        </div>
        {stage === 'setup' && (
          <div className="lg:w-[480px] lg:shrink-0">
            <div data-kseg="full" className="grid grid-cols-3 gap-2" role="tablist" aria-label="Jenis analisis">
              {Object.entries(KINDS).map(([k, v]) => (
                <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => pickKind(k)}
                  className={`min-h-[52px] rounded-2xl border px-2 text-sm font-extrabold transition-colors ${kind === k ? 'border-app-accent bg-app-accent text-white' : 'border-app-border bg-white text-app-ink'}`}>{v.label}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {stage === 'setup' && (
        <>
          <p className="px-1 text-sm text-app-muted">{KINDS[kind].desc}</p>

          <div className="space-y-4 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0 lg:gap-5">
            <div className="space-y-4">
              {kind === 'exercise' && (
                <div className="space-y-2 rounded-[24px] border border-app-border bg-white p-4">
                  <label htmlFor="ex-pick" className="text-sm font-extrabold text-app-ink">Jenis latihan</label>
                  <select id="ex-pick" value={exercise} onChange={(e) => pickExercise(e.target.value)} className="h-12 w-full rounded-[14px] border border-app-border bg-white px-3 text-base font-bold text-app-ink">
                    {Object.entries(EXERCISES).map(([key, ex]) => <option key={key} value={key}>{ex.label}</option>)}
                  </select>
                  {SIDE_CHOICES(EXERCISES[exercise]) && (
                    <div>
                      <div className="mb-1 text-sm font-extrabold text-app-ink">Sisi yang dinilai</div>
                      <div className="flex gap-2">
                        {SIDE_CHOICES(EXERCISES[exercise]).map((sd) => (
                          <button key={sd} type="button" aria-pressed={side === sd} onClick={() => setSide(sd)}
                            className={`h-11 flex-1 rounded-[14px] border text-sm font-bold ${side === sd ? 'border-app-accent bg-app-soft text-app-accent' : 'border-app-border bg-white text-app-muted'}`}>{SIDE_LABEL[sd]}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-extrabold text-app-ink">Target repetisi (berhenti otomatis)</span>
                    <span className="flex items-center gap-1">
                      <button type="button" aria-label="Kurangi" onClick={() => setTargetReps((n) => Math.max(1, n - 1))} className="h-11 w-11 rounded-[14px] border border-app-border bg-white text-lg font-extrabold">−</button>
                      <span className="w-8 text-center text-base font-extrabold text-app-ink">{targetReps}</span>
                      <button type="button" aria-label="Tambah" onClick={() => setTargetReps((n) => Math.min(30, n + 1))} className="h-11 w-11 rounded-[14px] border border-app-border bg-white text-lg font-extrabold">+</button>
                    </span>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 rounded-[24px] border border-app-border bg-white p-4">
                <div className="text-sm font-extrabold text-app-ink">Arah kamera</div>
                <div data-kchips="" className="grid grid-cols-3 gap-2">
                  {exViews.map((v) => (
                    <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                      className={`h-11 rounded-[14px] border text-sm font-bold ${view === v ? 'border-app-accent bg-app-soft text-app-accent' : 'border-app-border bg-white text-app-muted'}`}>{VIEW_LABEL[v]}</button>
                  ))}
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-app-muted lg:space-y-2 lg:text-sm">
                  {GUIDE[kind].map((g) => <li key={g}>{g}</li>)}
                </ul>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2 rounded-[24px] border border-app-border bg-white p-4">
                <div className="text-sm font-extrabold text-app-ink">Pasien <span className="font-normal text-app-muted">(opsional, perlu untuk menyimpan)</span></div>
                <PatientPicker clinicId={clinicId} value={patient} onChange={setPatient} />
                {patient && (
                  <div className="space-y-1.5 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-xs font-bold text-app-ink">Tinggi (cm)
                        <input type="number" inputMode="decimal" min="40" max="250" step="0.1" value={size.h} onChange={(e) => setSize({ ...size, h: e.target.value })} onBlur={saveSize} placeholder="170" className="h-11 w-full rounded-[14px] border border-app-border bg-white px-3 text-base font-semibold" />
                      </label>
                      <label className="space-y-1 text-xs font-bold text-app-ink">Berat (kg)
                        <input type="number" inputMode="decimal" min="3" max="300" step="0.1" value={size.w} onChange={(e) => setSize({ ...size, w: e.target.value })} onBlur={saveSize} placeholder="65" className="h-11 w-full rounded-[14px] border border-app-border bg-white px-3 text-base font-semibold" />
                      </label>
                    </div>
                    <p className="text-xs text-app-muted">Siluet mengikuti usia, tinggi, dan berat pasien{bodyLabel(bodyModel(patient)) ? ` (${bodyLabel(bodyModel(patient))})` : ''}.</p>
                  </div>
                )}
              </div>

              {error && <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

              <input ref={fileRef} type="file" accept={KINDS[kind].accept} className="hidden" onChange={onFile} />
              <Button className="h-14 w-full rounded-2xl text-base font-extrabold" onClick={() => { setResult(null); setSaved(false); setStage('live'); }}><Camera className="mr-2 h-5 w-5" />Kamera langsung (disarankan)</Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-14 rounded-2xl text-base font-extrabold" onClick={() => { fileRef.current.setAttribute('capture', 'environment'); fileRef.current.click(); }}><Video className="mr-2 h-5 w-5" />Rekam</Button>
                <Button variant="outline" className="h-14 rounded-2xl text-base font-extrabold" onClick={() => { fileRef.current.removeAttribute('capture'); fileRef.current.click(); }}><Upload className="mr-2 h-5 w-5" />Pilih berkas</Button>
              </div>

              {patient && history.length > 0 && (
                <div className="rounded-[24px] border border-app-border bg-white p-4">
                  <div className="mb-1 text-sm font-extrabold text-app-ink">Riwayat {patient.full_name}</div>
                  <ul className="divide-y divide-app-border">
                    {history.map((h) => (
                      <li key={h.id}>
                        <button type="button" onClick={() => setOpenHist(h)} className="flex min-h-[52px] w-full items-center gap-3 py-2 text-left">
                          {h.thumb ? <img src={h.thumb} alt="" className="h-12 w-9 rounded-lg object-cover" /> : <span className="h-12 w-9 rounded-lg bg-app-soft" />}
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-app-ink">{histLabel(h)} · {VIEW_LABEL[h.view]}</span>
                            <span className="block text-xs text-app-muted">{shortDate(h.created_at.slice(0, 10))}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* HP dan tablet: video, hasil, lalu tombol simpan. Desktop: video dan tombol di kiri, hasil di kanan. */}
      {stage !== 'setup' && (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:items-start lg:gap-5">
          <div className="contents lg:block lg:space-y-4">
            {media}
            {stage === 'result' && result && (
              <div className="order-3 space-y-4">
                {!patient && (
                  <div className="space-y-2 rounded-[24px] border border-app-border bg-white p-4">
                    <div className="text-sm font-extrabold text-app-ink">Simpan ke pasien</div>
                    <PatientPicker clinicId={clinicId} value={patient} onChange={setPatient} />
                  </div>
                )}
                {download && (
                  <a href={mediaUrl} download={download.name} className="flex h-12 items-center justify-center rounded-2xl border border-app-border bg-white text-sm font-extrabold text-app-accent"><Download className="mr-2 h-4 w-4" />Unduh video dengan overlay ({download.ext})</a>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" className="h-12 rounded-2xl bg-white font-extrabold" onClick={reset}><RotateCcw className="mr-2 h-4 w-4" />Analisis baru</Button>
                  <Button className="h-12 rounded-2xl font-extrabold" disabled={!patient || saving || saved || result.metrics.length === 0} onClick={save}>
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{saved ? 'Tersimpan' : patient ? 'Simpan' : 'Pilih pasien'}
                  </Button>
                </div>
              </div>
            )}
          </div>
          {stage === 'working' && (
            <div className="order-2 space-y-2 rounded-[24px] border border-app-border bg-white p-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-app-ink"><Loader2 className="h-4 w-4 animate-spin text-app-accent" />Membaca gerakan…</div>
              {mediaType === 'video' && (
                <>
                  <div className="h-2 overflow-hidden rounded-full bg-app-soft"><div className="h-full bg-app-accent transition-[width]" style={{ width: `${progress.pct}%` }} /></div>
                  <p className="text-xs text-app-muted">{progress.pct}% · {progress.found} dari {progress.frames} frame. Biarkan layar menyala.</p>
                </>
              )}
              <Button variant="outline" className="h-11 rounded-2xl font-bold" onClick={reset}>Batal</Button>
            </div>
          )}
          {stage === 'result' && result && (
            <div className="order-2 min-w-0"><ResultView result={result} /></div>
          )}
        </div>
      )}
    </div>
  );
};

export default MovementAnalysisPage;
