import { useCallback, useEffect, useRef, useState } from 'react';
import { mainkan } from './suara';

// Bunyi, getar, dan layar yang tetap menyala; dipakai timer (useTimer.js) dan hitung set (HitungSet.jsx).
const KUNCI = 'clinara-timer-air';
const bacaPilihan = () => { try { return { bunyi: true, getar: true, ...JSON.parse(localStorage.getItem(KUNCI) || '{}') }; } catch { return { bunyi: true, getar: true }; } };

export const useIsyarat = () => {
  const [pilihan, setPilihan] = useState(bacaPilihan), audio = useRef(null);
  const ubahPilihan = (k) => setPilihan((p) => { const n = { ...p, [k]: !p[k] }; try { localStorage.setItem(KUNCI, JSON.stringify(n)); } catch { /* mode privat */ } return n; });
  const bunyi = useCallback((jenis) => {
    if (!pilihan.bunyi) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      audio.current = audio.current || new Ctx(); if (audio.current.state === 'suspended') audio.current.resume();
      mainkan(audio.current, jenis);
    } catch { /* tanpa suara */ }
  }, [pilihan.bunyi]);
  const getarkan = useCallback((p) => { if (pilihan.getar) { try { navigator.vibrate?.(p); } catch { /* tidak didukung */ } } }, [pilihan.getar]);
  useEffect(() => () => { try { audio.current?.close(); } catch { /* abaikan */ } }, []);
  return { pilihan, ubahPilihan, bunyi, getarkan };
};

export const useLayarNyala = (nyala) => {
  useEffect(() => {
    if (!nyala || !navigator.wakeLock) return undefined;
    let mati = false, kunci = null;
    const minta = async () => { if (mati || document.visibilityState !== 'visible' || (kunci && !kunci.released)) return; try { kunci = await navigator.wakeLock.request('screen'); if (mati) kunci.release().catch(() => {}); } catch { /* ditolak */ } };
    minta(); document.addEventListener('visibilitychange', minta);
    return () => { mati = true; document.removeEventListener('visibilitychange', minta); kunci?.release?.().catch(() => {}); };
  }, [nyala]);
};
