import { useCallback, useEffect, useRef, useState } from 'react';
import { useWakeLock } from '@/hooks/useWakeLock';
import { buatPencatatJeda } from '@/lib/jedaUcapan';

const getCtor = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
// Tablet Android dalam mode "situs desktop" menyamar sebagai Linux.
const isAndroid = () => typeof navigator !== 'undefined'
  && (/Android/i.test(navigator.userAgent) || navigator.userAgentData?.platform === 'Android' || (/Linux/i.test(navigator.platform || '') && navigator.maxTouchPoints > 1));

const FATAL = {
  'not-allowed': 'Mikrofon diblokir. Izinkan akses mikrofon untuk situs ini di pengaturan browser.',
  'service-not-allowed': 'Pengenalan suara tidak tersedia di sini. Buka aplikasi lewat Chrome (atau Safari di iPhone), bukan dari ikon layar utama.',
  'audio-capture': 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.',
  'language-not-supported': 'Browser ini belum mendukung pengenalan suara bahasa Indonesia.',
};
const MAX_FAILS = 4;
// Sesi yang langsung mati tanpa galat berarti mikrofon tidak benar-benar mendengar.
const QUICK_MS = 500;
const MAX_QUICK = 10;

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
  const quick = useRef(0);
  const flush = useRef(null); // simpan ucapan yang belum final
  const waitVisible = useRef(null);

  // Layar yang mati menghentikan mikrofon, jadi layar dijaga menyala selama merekam.
  const screenAwake = useWakeLock(listening);

  const stopWaiting = useCallback(() => {
    if (waitVisible.current) document.removeEventListener('visibilitychange', waitVisible.current);
    waitVisible.current = null;
  }, []);

  const finish = useCallback(() => {
    want.current = false;
    clearTimeout(timer.current);
    stopWaiting();
    rec.current = null;
    setInterim('');
    setListening(false);
    cb.current.onStopped?.();
  }, [stopWaiting]);

  const open = useCallback(() => {
    const r = new Ctor();
    // Chrome Android mengulang teks yang sama pada mode continuous, jadi di sana satu sesi
    // berisi satu ucapan dan hasil terakhirnya baru dicatat saat sesi selesai.
    const single = isAndroid();
    let pending = '';
    let failed = false;
    let taken = 0; // Safari kadang mengirim ulang hasil yang sudah final
    const began = Date.now();
    const jeda = buatPencatatJeda();
    const emit = (text) => { const t = jeda.potong(text); if (t) cb.current.onUtterance(t); };
    flush.current = () => { const rest = pending.trim(); pending = ''; if (rest) emit(rest); };
    r.lang = 'id-ID';
    r.continuous = !single;
    r.interimResults = true;
    r.onresult = (e) => {
      if (rec.current !== r) return;
      fails.current = 0;
      quick.current = 0;
      if (single) {
        pending = e.results[e.results.length - 1][0].transcript;
      } else {
        pending = '';
        if (e.results.length < taken) taken = e.resultIndex;
        for (let i = taken; i < e.results.length; i += 1) {
          const text = e.results[i][0].transcript.trim();
          if (e.results[i].isFinal && !pending) { if (text) emit(text); taken = i + 1; } else pending += `${text} `;
        }
      }
      jeda.catat(pending, Date.now());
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
      flush.current?.();
      flush.current = null;
      setInterim('');
      if (failed) fails.current += 1;
      const short = Date.now() - began < QUICK_MS;
      if (short && !failed && document.visibilityState === 'visible') quick.current += 1;
      if (want.current && fails.current >= MAX_FAILS) {
        want.current = false;
        cb.current.onError?.('Pengenalan suara terputus. Periksa koneksi internet, lalu lanjutkan rekaman. Teks yang sudah terekam tetap aman.');
      }
      if (want.current && quick.current >= MAX_QUICK) {
        want.current = false;
        cb.current.onError?.('Mikrofon tidak merespons. Tutup aplikasi lain yang memakai mikrofon, lalu lanjutkan rekaman.');
      }
      if (!want.current) { finish(); return; }
      // Aplikasi sedang di belakang: mikrofon pasti ditolak, jadi tunggu sampai halaman dibuka lagi.
      if (document.visibilityState !== 'visible') {
        stopWaiting();
        waitVisible.current = () => {
          if (document.visibilityState !== 'visible') return;
          stopWaiting();
          if (want.current) open();
        };
        document.addEventListener('visibilitychange', waitVisible.current);
        return;
      }
      timer.current = setTimeout(() => {
        if (want.current) open(); else finish();
      }, failed ? 1000 : short ? 300 : 50); // jeda sesingkat mungkin: ucapan di sela sesi tidak terdengar
    };
    rec.current = r;
    try { r.start(); } catch {
      cb.current.onError?.('Perekaman gagal dimulai. Coba lagi.');
      finish();
    }
  }, [Ctor, finish, stopWaiting]);

  const start = useCallback(() => {
    if (!Ctor || want.current) return;
    want.current = true;
    fails.current = 0;
    quick.current = 0;
    setSeconds(0);
    setListening(true);
    open();
  }, [Ctor, open]);

  const stop = useCallback(() => {
    if (!want.current) return;
    want.current = false;
    clearTimeout(timer.current);
    stopWaiting();
    const r = rec.current;
    try { r?.stop(); } catch { /* sudah berhenti */ }
    // Sebagian browser tidak mengirim onend (mis. sedang di jeda antar sesi).
    timer.current = setTimeout(() => {
      if (!rec.current) return;
      const dead = rec.current;
      dead.onend?.();
      try { dead.abort(); } catch { /* noop */ }
    }, 1500);
  }, [stopWaiting]);

  useEffect(() => {
    if (!listening) return undefined;
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(tick);
  }, [listening]);

  useEffect(() => () => {
    want.current = false;
    clearTimeout(timer.current);
    stopWaiting();
    flush.current?.();
    flush.current = null;
    const r = rec.current;
    rec.current = null;
    try { r?.abort(); } catch { /* noop */ }
  }, [stopWaiting]);

  return { supported: !!Ctor, listening, interim, seconds, screenAwake, start, stop };
};
