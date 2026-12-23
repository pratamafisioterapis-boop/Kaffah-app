import { useCallback, useEffect, useRef, useState } from 'react';

const getCtor = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

const FATAL = {
  'not-allowed': 'Mikrofon diblokir. Izinkan akses mikrofon untuk situs ini di pengaturan browser.',
  'service-not-allowed': 'Pengenalan suara tidak tersedia di sini. Buka aplikasi lewat Chrome (atau Safari di iPhone), bukan dari ikon layar utama.',
  'audio-capture': 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.',
  'language-not-supported': 'Browser ini belum mendukung pengenalan suara bahasa Indonesia.',
};
const MAX_FAILS = 4;

/**
 * Pengenalan suara panjang (percakapan) dengan Web Speech API bawaan browser, tanpa API berbayar.
 * Browser menghentikan sesi sendiri setelah jeda atau batas waktu, jadi sesi disambung otomatis
 * sampai stop() dipanggil. Tiap ucapan final dikirim ke onUtterance.
 */
export const useSpeechTranscript = ({ onUtterance, onError, onStopped }) => {
  const Ctor = getCtor();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [seconds, setSeconds] = useState(0);
  const cb = useRef({});
  cb.current = { onUtterance, onError, onStopped };
  const want = useRef(false);
  const rec = useRef(null);
  const timer = useRef(null);
  const fails = useRef(0);
  const lock = useRef(null);

  const releaseLock = () => { try { lock.current?.release(); } catch { /* noop */ } lock.current = null; };
  // Layar yang mati menghentikan mikrofon, jadi layar dijaga menyala selama merekam.
  const acquireLock = async () => {
    try {
      const l = await navigator.wakeLock?.request('screen');
      if (want.current) lock.current = l || null; else l?.release();
    } catch { /* tidak didukung */ }
  };

  const finish = useCallback(() => {
    want.current = false;
    clearTimeout(timer.current);
    rec.current = null;
    releaseLock();
    setInterim('');
    setListening(false);
    cb.current.onStopped?.();
  }, []);

  const open = useCallback(() => {
    const r = new Ctor();
    // Chrome Android mengulang teks yang sama pada mode continuous, jadi di sana satu sesi
    // berisi satu ucapan dan hasil terakhirnya baru dicatat saat sesi selesai.
    const single = isAndroid();
    let pending = '';
    let failed = false;
    r.lang = 'id-ID';
    r.continuous = !single;
    r.interimResults = true;
    r.onresult = (e) => {
      fails.current = 0;
      if (single) {
        pending = e.results[e.results.length - 1][0].transcript;
      } else {
        pending = '';
        for (let i = e.resultIndex; i < e.results.length; i += 1) {
          const text = e.results[i][0].transcript.trim();
          if (e.results[i].isFinal) { if (text) cb.current.onUtterance(text); } else pending += `${text} `;
        }
      }
      setInterim(pending.trim());
    };
    r.onerror = (e) => {
      if (FATAL[e.error]) {
        want.current = false;
        cb.current.onError?.(FATAL[e.error]);
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') failed = true;
    };
    r.onend = () => {
      if (rec.current !== r) return;
      const rest = pending.trim();
      if (rest) cb.current.onUtterance(rest);
      setInterim('');
      if (failed) fails.current += 1;
      if (want.current && fails.current >= MAX_FAILS) {
        want.current = false;
        cb.current.onError?.('Pengenalan suara terputus. Periksa koneksi internet, lalu lanjutkan rekaman. Teks yang sudah terekam tetap aman.');
      }
      if (!want.current) { finish(); return; }
      timer.current = setTimeout(() => {
        if (want.current) open(); else finish();
      }, failed ? 1000 : 150);
    };
    rec.current = r;
    try { r.start(); } catch {
      cb.current.onError?.('Perekaman gagal dimulai. Coba lagi.');
      finish();
    }
  }, [Ctor, finish]);

  const start = useCallback(() => {
    if (!Ctor || want.current) return;
    want.current = true;
    fails.current = 0;
    setSeconds(0);
    setListening(true);
    acquireLock();
    open();
  }, [Ctor, open]);

  const stop = useCallback(() => {
    if (!want.current) return;
    want.current = false;
    clearTimeout(timer.current);
    const r = rec.current;
    try { r?.stop(); } catch { /* sudah berhenti */ }
    // Sebagian browser tidak mengirim onend (mis. sedang di jeda antar sesi).
    timer.current = setTimeout(() => {
      if (!rec.current) return;
      const dead = rec.current;
      dead.onend?.();
      try { dead.abort(); } catch { /* noop */ }
    }, 1500);
  }, []);

  useEffect(() => {
    if (!listening) return undefined;
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    const onVisible = () => { if (document.visibilityState === 'visible' && want.current) acquireLock(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', onVisible); };
  }, [listening]);

  useEffect(() => () => {
    want.current = false;
    clearTimeout(timer.current);
    const r = rec.current;
    rec.current = null;
    try { r?.abort(); } catch { /* noop */ }
    releaseLock();
  }, []);

  return { supported: !!Ctor, listening, interim, seconds, start, stop };
};
