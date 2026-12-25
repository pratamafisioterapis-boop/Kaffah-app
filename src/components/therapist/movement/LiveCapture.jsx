import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Camera, CheckCircle2, Circle, Loader2, RefreshCcw, Square, X } from 'lucide-react';
import { detectLive } from '@/lib/poseAnalysis/poseEngine';
import { drawSkeleton } from '@/lib/poseAnalysis/draw';
import { liveChecks } from '@/lib/poseAnalysis/liveChecks';
import { LM } from '@/lib/poseAnalysis/geometry';
import { analyzePosture, medianPose, postureGuides } from '@/lib/poseAnalysis/posture';
import { analyzeGait } from '@/lib/poseAnalysis/gait';
import { analyzeExercise, createRepCounter } from '@/lib/poseAnalysis/exercises';
import { bodyModel, bodyLabel } from '@/lib/poseAnalysis/bodyModel';

const MAX_SECONDS = 90;
const READY_HOLD_MS = 1200;
const POSTURE_HOLD_MS = 2500;

const pickMime = () => {
  const list = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return list.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
};
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Kamera langsung: rangka real-time, pemeriksaan posisi kamera, hitung mundur, lalu rekam video beserta overlay.
// Postur: otomatis mengambil gambar setelah posisi pas. Jalan/lari: rekam sampai Selesai (maks 90 dtk).
const STILL_LIMIT = 0.02; // pergeseran titik utama maksimum (fraksi tinggi layar) selama menahan
const KEY_PTS = [LM.nose, LM.shL, LM.shR, LM.hipL, LM.hipR, LM.knL, LM.knR, LM.anL, LM.anR];
const stillDelta = (ref, lm, h) => {
  if (!ref || !lm) return Infinity;
  return Math.max(...KEY_PTS.map((i) => Math.hypot(lm[i].x - ref[i].x, lm[i].y - ref[i].y))) / h;
};

const LiveCapture = ({ kind, view, exercise, side, targetReps, patient, onDone, onCancel }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const framesRef = useRef([]);
  const loopRef = useRef({ stopped: true, lastTs: 0 });
  const stateRef = useRef({ phase: 'intro', lm: null, checks: [], readySince: 0, t0: 0, hud: {}, holdStart: 0, fpsN: 0, fpsT: 0, lastHud: 0, lastChecks: 0, count: 0 });
  const tiltRef = useRef(null);
  const bodyRef = useRef(bodyModel(patient));
  bodyRef.current = bodyModel(patient);
  const counterRef = useRef(null);
  const wakeRef = useRef(null);
  const finishRef = useRef(null);
  const [phase, setPhase] = useState('intro');
  const [facing, setFacing] = useState('environment');
  const [checks, setChecks] = useState([]);
  const [hud, setHud] = useState({ fps: 0, elapsed: 0, cadence: null, kind: null, reps: 0, phase: '' });
  const [count, setCount] = useState(0);
  const [error, setError] = useState('');

  const setPh = (p) => { stateRef.current.phase = p; setPhase(p); };

  const stopCamera = useCallback(() => {
    loopRef.current.stopped = true;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    wakeRef.current?.release?.().catch(() => {});
    wakeRef.current = null;
  }, []);

  useEffect(() => {
    const onOri = (e) => { tiltRef.current = { beta: e.beta, gamma: e.gamma }; };
    window.addEventListener('deviceorientation', onOri);
    return () => { window.removeEventListener('deviceorientation', onOri); stopCamera(); try { recorderRef.current?.stop(); } catch { /* sudah berhenti */ } };
  }, [stopCamera]);

  const portrait = () => (window.matchMedia ? window.matchMedia('(orientation: portrait)').matches : true);

  const drawHud = (ctx, w, h) => {
    const st = stateRef.current;
    if (st.phase !== 'recording') return;
    const u = Math.max(w, h) / 720;
    const parts = [`● ${clock(st.hud.elapsed || 0)}`];
    if (st.hud.kind) parts.push(st.hud.kind === 'run' ? 'Lari' : 'Jalan');
    if (st.hud.cadence) parts.push(`${Math.round(st.hud.cadence)} spm`);
    if (kind === 'exercise') {
      parts.length = 0; parts.push(`● ${clock(st.hud.elapsed || 0)}`);
      const big = `${st.hud.reps || 0}${targetReps ? ` / ${targetReps}` : ''} rep`;
      ctx.font = `800 ${34 * u}px system-ui, sans-serif`; ctx.textBaseline = 'middle';
      const bw = ctx.measureText(big).width;
      ctx.fillStyle = 'rgba(11,36,51,.72)'; ctx.fillRect(12 * u, 58 * u, bw + 28 * u, 56 * u);
      ctx.fillStyle = '#C8F169'; ctx.fillText(big, 26 * u, 87 * u);
      if (st.hud.phase) {
        ctx.font = `800 ${30 * u}px system-ui, sans-serif`;
        const pw = ctx.measureText(st.hud.phase).width;
        ctx.fillStyle = 'rgba(11,36,51,.72)'; ctx.fillRect(w / 2 - pw / 2 - 14 * u, 14 * u, pw + 28 * u, 48 * u);
        ctx.fillStyle = '#fff'; ctx.fillText(st.hud.phase, w / 2 - pw / 2, 39 * u);
      }
    }
    const text = parts.join('  ');
    ctx.font = `700 ${22 * u}px system-ui, sans-serif`; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(11,36,51,.72)'; ctx.fillRect(12 * u, 12 * u, tw + 24 * u, 38 * u);
    ctx.fillStyle = '#fff'; ctx.fillText(text, 24 * u, 31 * u);
  };

  // Bingkai panduan posisi: siluet putus-putus sesuai usia, tinggi dan berat pasien + garis pinggul/lantai.
  // Hijau bila semua pemeriksaan lolos. Hanya digambar sebelum merekam, jadi tidak ikut masuk ke video hasil.
  const drawGuideFrame = (ctx, w, h) => {
    const st = stateRef.current;
    if (st.phase === 'recording' || st.phase === 'holding') return;
    const u = Math.max(w, h) / 720;
    const ok = (st.checks || []).length > 0 && st.checks.every((c) => c.ok);
    const col = ok ? '#7BE08F' : 'rgba(255,255,255,.9)';
    const m = bodyRef.current;
    const cx = w / 2, top = h * 0.14, bot = h * 0.88, bh = bot - top;
    const Y = (f) => bot - bh * f; // f = tinggi relatif dari lantai
    const side = view === 'side';
    const sh = Y(m.shoulderY), hip = Y(m.hipY);
    const sw = side ? bh * m.depthHalf * 1.1 : bh * m.shoulderHalf;
    const hw = side ? bh * m.depthHalf : bh * m.hipHalf;
    const aw = bh * m.ankleHalf * (side ? 1.4 : 1);
    ctx.save();
    ctx.lineWidth = 3 * u; ctx.strokeStyle = col; ctx.setLineDash([12 * u, 9 * u]); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 4 * u;
    ctx.beginPath(); ctx.ellipse(cx, top + bh * m.head * 0.5, bh * m.head * (side ? 0.42 : 0.38), bh * m.head * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - sw, sh); ctx.lineTo(cx + sw, sh); ctx.lineTo(cx + hw, hip); ctx.lineTo(cx + aw + (side ? 0 : hw * 0.45), bot);
    ctx.moveTo(cx - sw, sh); ctx.lineTo(cx - hw, hip); ctx.lineTo(cx - aw - (side ? 0 : hw * 0.45), bot);
    if (!side) {
      const wr = hip + bh * 0.04;
      ctx.moveTo(cx - sw, sh); ctx.lineTo(cx - sw - bh * 0.02, wr);
      ctx.moveTo(cx + sw, sh); ctx.lineTo(cx + sw + bh * 0.02, wr);
    }
    ctx.stroke();
    ctx.setLineDash([4 * u, 8 * u]); ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(w * 0.08, hip); ctx.lineTo(w * 0.92, hip); ctx.moveTo(w * 0.2, bot); ctx.lineTo(w * 0.8, bot); ctx.stroke();
    ctx.setLineDash([]); ctx.shadowBlur = 0;
    ctx.font = `700 ${18 * u}px system-ui, sans-serif`; ctx.textBaseline = 'bottom';
    const tag = (t, x, y, al) => { ctx.textAlign = al; const tw = ctx.measureText(t).width; ctx.fillStyle = 'rgba(11,36,51,.7)'; ctx.fillRect(al === 'left' ? x - 6 * u : x - tw - 6 * u, y - 24 * u, tw + 12 * u, 26 * u); ctx.fillStyle = '#fff'; ctx.fillText(t, x, y - 3 * u); };
    tag('Pinggul di garis ini', w * 0.08 + 8 * u, hip - 4 * u, 'left');
    tag('Tapak kaki di garis ini', w * 0.8, bot - 4 * u, 'right');
    ctx.textAlign = 'center';
    const info = bodyLabel(m);
    const msg = ok ? 'Posisi pas' : 'Masukkan badan ke dalam bingkai';
    const line = info ? `${msg} · siluet ${info}` : msg;
    const mw = ctx.measureText(line).width;
    const my = Math.max(8 * u, top - 44 * u);
    ctx.fillStyle = ok ? 'rgba(20,110,60,.85)' : 'rgba(11,36,51,.72)'; ctx.fillRect(cx - mw / 2 - 12 * u, my, mw + 24 * u, 30 * u);
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(line, cx, my + 15 * u);
    ctx.restore();
  };

  const frame = useCallback(async () => {
    const lp = loopRef.current;
    if (lp.stopped) return;
    const video = videoRef.current, canvas = canvasRef.current;
    const st = stateRef.current;
    if (video && canvas && video.readyState >= 2 && video.videoWidth) {
      const w = video.videoWidth, h = video.videoHeight;
      if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, w, h);
      const now = performance.now();
      const ts = Math.round(now);
      if (ts > lp.lastTs) {
        lp.lastTs = ts;
        try { st.lm = await detectLive(video, ts); } catch { st.lm = null; }
        st.fpsN += 1;
        if (now - st.fpsT >= 1000) { st.hud.fps = st.fpsN; st.fpsN = 0; st.fpsT = now; }
        const posture = kind === 'posture';
        if (st.phase === 'recording' || st.phase === 'holding') {
          framesRef.current.push({ t: (now - st.t0) / 1000, lm: st.lm });
          st.hud.elapsed = (now - st.t0) / 1000;
        }
        if (kind === 'exercise' && st.phase === 'recording' && counterRef.current) {
          const r = counterRef.current.push(st.lm, (now - st.t0) / 1000);
          st.hud.reps = r.reps; st.hud.phase = r.phase;
          if (targetReps && r.reps >= targetReps && !st.autoStop) st.autoStop = now + 1500;
          if (st.autoStop && now > st.autoStop) { st.autoStop = 0; finishRef.current?.(); }
        }
        if (kind === 'gait' && st.phase === 'recording' && now - st.lastHud > 1500 && framesRef.current.length > 60) {
          st.lastHud = now;
          const tail = framesRef.current.filter((f) => f.t > st.hud.elapsed - 8);
          const r = analyzeGait(tail, { kind: 'auto', view });
          const cad = r.metrics.find((m) => m.key === 'cadence');
          st.hud.cadence = cad ? cad.value : null;
          st.hud.kind = r.kind || null;
        }
        if (now - st.lastChecks > 200) {
          st.lastChecks = now;
          const list = liveChecks(st.lm, w, h, view, portrait() ? tiltRef.current : null);
          st.checks = list;
          const ok = list.length > 0 && list.every((c) => c.ok);
          if (ok) { if (!st.readySince) st.readySince = now; } else st.readySince = 0;
          setChecks(list);
          setHud((prev) => ({ ...prev, fps: st.hud.fps || 0, elapsed: st.hud.elapsed || 0, cadence: st.hud.cadence ?? null, kind: st.hud.kind ?? null, reps: st.hud.reps || 0, phase: st.hud.phase || '' }));
        }
        // Postur: otomatis ambil saat posisi pas.
        if (posture && st.phase === 'live' && st.readySince && now - st.readySince > READY_HOLD_MS) { st.holdStart = now; st.t0 = now; st.holdRef = st.lm; framesRef.current = []; setPh('holding'); }
        // Harus diam: bila badan bergeser, hitungan tahan diulang supaya rangka cocok dengan gambar yang diambil.
        if (posture && st.phase === 'holding') {
          if (!st.lm || stillDelta(st.holdRef, st.lm, h) > STILL_LIMIT) { st.holdRef = st.lm; st.holdStart = now; st.t0 = now; framesRef.current = []; }
        }
        if (posture && st.phase === 'holding' && now - st.holdStart > POSTURE_HOLD_MS) { await finishPosture(w, h); return; }
      }
      const guides = kind === 'posture' && st.lm && (st.phase === 'holding') ? postureGuides(st.lm, view) : [];
      drawGuideFrame(ctx, w, h);
      drawSkeleton(ctx, st.lm, { w, h, guides, clear: false, angles: kind !== 'posture' });
      drawHud(ctx, w, h);
    }
    if (video?.requestVideoFrameCallback) video.requestVideoFrameCallback(() => frame()); else requestAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, view]);

  const thumbOf = (canvas) => {
    const k = 280 / Math.max(canvas.width, canvas.height);
    const c = document.createElement('canvas');
    c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  };

  async function finishPosture(w, h) {
    setPh('processing');
    const canvas = canvasRef.current;
    const lastT = framesRef.current.length ? framesRef.current[framesRef.current.length - 1].t : 0;
    const tail = framesRef.current.filter((f) => f.t >= lastT - 1);
    const lm = medianPose(tail.some((f) => f.lm) ? tail : framesRef.current);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoRef.current, 0, 0, w, h);
    drawSkeleton(ctx, lm, { w, h, guides: postureGuides(lm, view), clear: false });
    const thumb = thumbOf(canvas);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    stopCamera();
    onDone({ result: analyzePosture(lm, view), imageBlob: blob, thumb });
  }

  const openCamera = async (face = facing) => {
    setError('');
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        try { await DeviceOrientationEvent.requestPermission(); } catch { /* sensor ditolak, lewati pemeriksaan tegak lurus */ }
      }
      stopCamera();
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: face }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } }, audio: false,
        });
      } catch (e) {
        if (e?.name === 'NotAllowedError' || e?.name === 'NotFoundError') throw e;
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); // batasan terlalu ketat di perangkat ini
      }
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      try { wakeRef.current = await navigator.wakeLock?.request('screen'); } catch { /* tidak didukung */ }
      const st = stateRef.current;
      Object.assign(st, { lm: null, readySince: 0, hud: {}, fpsN: 0, fpsT: performance.now() });
      framesRef.current = [];
      loopRef.current = { stopped: false, lastTs: 0 };
      setPh('live');
      frame();
    } catch (e) {
      console.warn('Kamera gagal dibuka', e);
      setError(e?.name === 'NotAllowedError' ? 'Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di pengaturan peramban, lalu coba lagi.'
        : e?.name === 'NotFoundError' ? 'Kamera tidak ditemukan di perangkat ini.' : 'Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera lalu coba lagi.');
    }
  };

  const flip = () => { const next = facing === 'environment' ? 'user' : 'environment'; setFacing(next); openCamera(next); };

  const startRecording = () => {
    const st = stateRef.current;
    framesRef.current = []; chunksRef.current = [];
    st.t0 = performance.now(); st.hud = { fps: st.hud.fps, elapsed: 0, reps: 0, phase: '' }; st.lastHud = st.t0; st.autoStop = 0;
    counterRef.current = kind === 'exercise' ? createRepCounter(exercise, side) : null;
    const mime = pickMime();
    try {
      const rec = new MediaRecorder(canvasRef.current.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 4_000_000 } : undefined);
      rec.ondataavailable = (e) => { if (e.data?.size) chunksRef.current.push(e.data); };
      recorderRef.current = rec;
      rec.start(1000);
    } catch { recorderRef.current = null; }
    setPh('recording');
  };

  const beginCountdown = () => {
    setPh('countdown'); setCount(3);
    let n = 3;
    const id = setInterval(() => { n -= 1; setCount(n); if (n <= 0) { clearInterval(id); startRecording(); } }, 1000);
  };

  const finishGait = async () => {
    if (stateRef.current.phase !== 'recording') return;
    const st = stateRef.current;
    const w = canvasRef.current.width, h = canvasRef.current.height;
    setPh('processing');
    const frames = framesRef.current;
    const thumb = thumbOf(canvasRef.current);
    const rec = recorderRef.current;
    const mime = rec?.mimeType || 'video/webm';
    const blob = await new Promise((resolve) => {
      if (!rec || rec.state === 'inactive') { resolve(null); return; }
      rec.onstop = () => resolve(new Blob(chunksRef.current, { type: mime }));
      rec.stop();
    });
    stopCamera();
    const result = kind === 'exercise' ? analyzeExercise(frames, { exercise, view, side }) : analyzeGait(frames, { kind: 'auto', view });
    onDone({ result, videoBlob: blob, ext: mime.includes('mp4') ? 'mp4' : 'webm', thumb, w, h, st: st.hud });
  };

  finishRef.current = finishGait;
  useEffect(() => {
    if (phase === 'recording' && hud.elapsed >= MAX_SECONDS) finishGait();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, hud.elapsed]);

  const allOk = checks.length > 0 && checks.every((c) => c.ok);
  const firstFail = checks.find((c) => !c.ok);
  const live = phase !== 'intro';

  return (
    <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-5 lg:space-y-0">
      <div className="relative overflow-hidden rounded-[24px] border border-app-border bg-slate-900">
        <video ref={videoRef} playsInline muted className="pointer-events-none absolute h-px w-px opacity-0" />
        <canvas ref={canvasRef} className={`block max-h-[72vh] w-full object-contain ${live ? '' : 'hidden'}`} />
        {!live && (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 p-6 text-center text-white lg:min-h-[56vh]">
            <Camera className="h-10 w-10 text-app-accent-soft" />
            <p className="text-lg font-extrabold">Kamera langsung</p>
            <p className="max-w-xs text-sm text-slate-300">Taruh HP di penyangga setinggi pinggul.</p>
            <Button className="mt-1 h-12 rounded-2xl px-6 font-extrabold" onClick={() => openCamera()}>Buka kamera</Button>
          </div>
        )}
        {phase === 'countdown' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50"><span className="text-[96px] font-extrabold text-white">{count}</span></div>
        )}
        {phase === 'holding' && (
          <div className="absolute inset-x-0 bottom-0 bg-slate-900/70 p-3 text-center text-sm font-bold text-white">Tahan posisi… jangan bergerak</div>
        )}
        {phase === 'processing' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/60 text-white"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Memproses…</div>
        )}
        {phase === 'live' && firstFail && (
          <div className="absolute inset-x-0 bottom-0 bg-amber-100/95 p-3 text-center text-sm font-bold text-amber-900">{firstFail.fix}</div>
        )}
        {phase === 'live' && allOk && (
          <div className="absolute inset-x-0 bottom-0 bg-emerald-100/95 p-3 text-center text-sm font-bold text-emerald-900">Posisi sudah pas{kind === 'posture' ? ', mengambil otomatis…' : ''}</div>
        )}
        {phase === 'recording' && hud.fps > 0 && hud.fps < 20 && (
          <div className="absolute inset-x-0 bottom-0 bg-amber-100/95 p-2 text-center text-xs font-bold text-amber-900">Hanya {hud.fps} frame/dtk, hasil kurang rinci.</div>
        )}
      </div>

      <div className="space-y-3">
        {error && <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

        {(phase === 'live' || phase === 'countdown') && checks.length > 0 && (
          <ul className="grid grid-cols-1 gap-1 rounded-[24px] border border-app-border bg-white p-3 sm:grid-cols-2 lg:grid-cols-1 lg:gap-2 lg:p-4">
            {checks.map((c) => (
              <li key={c.key} className={`flex items-center gap-2 text-sm font-semibold ${c.ok ? 'text-emerald-700' : 'text-app-muted'}`}>
                {c.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <Circle className="h-4 w-4 shrink-0" />}{c.label}
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-2 gap-2">
          {phase === 'recording' ? (
            <Button className="col-span-2 h-14 rounded-2xl bg-red-600 text-base font-extrabold hover:bg-red-700" onClick={finishGait}><Square className="mr-2 h-5 w-5" />Selesai · {clock(hud.elapsed)}</Button>
          ) : (
            <>
              <Button variant="outline" className="h-12 rounded-2xl bg-white font-extrabold" onClick={() => { stopCamera(); onCancel(); }}><X className="mr-2 h-4 w-4" />Batal</Button>
              {kind === 'posture' ? (
                <Button className="h-12 rounded-2xl font-extrabold" disabled={phase !== 'live' || !stateRef.current.lm} onClick={() => { const st = stateRef.current; st.holdStart = performance.now(); st.t0 = st.holdStart; framesRef.current = []; setPh('holding'); }}>Ambil sekarang</Button>
              ) : (
                <Button className="h-12 rounded-2xl font-extrabold" disabled={phase !== 'live' || !stateRef.current.lm} onClick={beginCountdown}>{allOk ? 'Mulai rekam' : 'Rekam (belum ideal)'}</Button>
              )}
              {live && <Button variant="ghost" className="col-span-2 h-10 rounded-2xl font-bold text-app-muted" onClick={flip} disabled={phase === 'processing'}><RefreshCcw className="mr-2 h-4 w-4" />{facing === 'environment' ? 'Pakai kamera depan' : 'Pakai kamera belakang'}</Button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default LiveCapture;
