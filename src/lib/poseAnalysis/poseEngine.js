// Pembaca pose di perangkat (MediaPipe Pose Landmarker). Model dan WASM dilayani dari /pose, video tidak diunggah.

let landmarkerPromise = null;

export const loadLandmarker = () => {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks('/pose');
      const make = (delegate) => PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/pose/pose_landmarker_lite.task', delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      try { return await make('GPU'); } catch { return make('CPU'); }
    })().catch((e) => { landmarkerPromise = null; throw e; });
  }
  return landmarkerPromise;
};

export const toPixels = (lms, w, h) => lms.map((p) => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 1 }));

/** Deteksi satu gambar diam. Mengembalikan 33 titik (piksel) atau null. */
export const detectImage = async (source, w, h) => {
  const lm = await loadLandmarker();
  await lm.setOptions({ runningMode: 'IMAGE' });
  const res = lm.detect(source);
  await lm.setOptions({ runningMode: 'VIDEO' });
  const pts = res.landmarks?.[0];
  return pts ? toPixels(pts, w, h) : null;
};

/**
 * Putar video dan baca pose tiap frame. onFrame({t, lm}) dipanggil untuk tiap hasil.
 * Mengembalikan fungsi stop. Selesai saat video berakhir (onDone).
 */
export const analyzeVideo = async (video, { onFrame, onDone, maxSeconds = 60, rate = 1 }) => {
  const lm = await loadLandmarker();
  await lm.setOptions({ runningMode: 'VIDEO' });
  const w = video.videoWidth, h = video.videoHeight;
  let stopped = false;
  let lastTs = -1;
  let procMs = 0;
  let count = 0;
  const useRvfc = typeof video.requestVideoFrameCallback === 'function';

  const handle = (mediaTime) => {
    const ts = Math.floor(mediaTime * 1000);
    if (ts <= lastTs) return;
    lastTs = ts;
    const started = performance.now();
    const res = lm.detectForVideo(video, ts);
    // Perangkat lambat: perlambat putaran supaya tetap ~30 frame video terbaca per detik video.
    const spent = performance.now() - started;
    procMs = procMs ? procMs * 0.85 + spent * 0.15 : spent;
    if (++count % 8 === 0) video.playbackRate = Math.max(0.15, Math.min(rate, 30 / Math.max(procMs, 1)));
    const pts = res.landmarks?.[0];
    onFrame({ t: mediaTime, lm: pts ? toPixels(pts, w, h) : null });
  };

  const finish = () => { if (!stopped) { stopped = true; video.pause(); onDone?.(); } };
  const loop = (_now, meta) => {
    if (stopped) return;
    if (video.ended || video.currentTime >= maxSeconds) { finish(); return; }
    handle(meta?.mediaTime ?? video.currentTime);
    if (useRvfc) video.requestVideoFrameCallback(loop); else requestAnimationFrame(() => loop(0, null));
  };

  video.currentTime = 0;
  video.playbackRate = rate;
  video.muted = true;
  video.onended = finish;
  await video.play();
  if (useRvfc) video.requestVideoFrameCallback(loop); else requestAnimationFrame(() => loop(0, null));
  return () => { stopped = true; video.pause(); };
};

/** Deteksi satu frame kamera langsung. ts harus naik terus (ms). */
export const detectLive = async (video, ts) => {
  const lm = await loadLandmarker();
  const res = lm.detectForVideo(video, ts);
  const pts = res.landmarks?.[0];
  return pts ? toPixels(pts, video.videoWidth, video.videoHeight) : null;
};
