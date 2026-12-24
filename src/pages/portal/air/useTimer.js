import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildSteps, parseDose, sanitizeTimerCfg, totalSeconds } from '@/lib/exerciseTimer';

// Jalannya timer latihan: aturan tahap, bunyi, getar, dan layar tetap menyala sama dengan ExerciseTimer.jsx (portal sekarang).
const KUNCI = 'clinara-timer-air';
const bacaPilihan = () => { try { return { bunyi: true, getar: true, ...JSON.parse(localStorage.getItem(KUNCI) || '{}') }; } catch { return { bunyi: true, getar: true }; } };
export const NAMA_TAHAP = { prepare: 'Bersiap', work: 'Lakukan', rest: 'Istirahat', setrest: 'Istirahat antarset', cooldown: 'Pendinginan' };

export const useTimer = ({ dose, timerCfg }) => {
  const awal = useMemo(() => sanitizeTimerCfg(timerCfg) || parseDose(dose), [dose, timerCfg]);
  const [cfg, setCfg] = useState(awal), [layar, setLayar] = useState('atur'), [jalan, setJalan] = useState(false), [idx, setIdx] = useState(0), [sisa, setSisa] = useState(0), [pilihan, setPilihan] = useState(bacaPilihan);
  const tahap = useMemo(() => buildSteps(cfg), [cfg]);
  const akhir = useRef(0), jeda = useRef(0), aktif = useRef(0), lalu = useRef(0), tik = useRef(-1), audio = useRef(null), halus = useRef(0);
  const ubahPilihan = (k) => setPilihan((p) => { const n = { ...p, [k]: !p[k] }; try { localStorage.setItem(KUNCI, JSON.stringify(n)); } catch { /* mode privat */ } return n; });

  const bunyi = useCallback((jenis, n) => {
    if (!pilihan.bunyi) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      audio.current = audio.current || new Ctx(); const c = audio.current; if (c.state === 'suspended') c.resume();
      const nada = (f, lama, kuat, mulai = 0) => [[1, 1], [2, 0.24], [3, 0.08]].forEach(([m, a]) => {
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + mulai; o.frequency.value = f * m;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kuat * a, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, t + lama);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + lama + 0.03);
      });
      if (jenis === 'tik') nada(n === 1 ? 1175 : 880, 0.09, 0.2);
      else if (jenis === 'work') [[659, 0], [880, 0.11], [1319, 0.22]].forEach(([f, t]) => nada(f, 0.55, 0.3, t));
      else if (jenis === 'selesai') [[523, 0], [659, 0.14], [784, 0.28], [1047, 0.42]].forEach(([f, t]) => nada(f, 0.7, 0.28, t));
      else [[784, 0], [587, 0.17], [440, 0.34]].forEach(([f, t]) => nada(f, 0.9, 0.26, t));
    } catch { /* tanpa suara */ }
  }, [pilihan.bunyi]);
  const getarkan = useCallback((p) => { if (pilihan.getar) { try { navigator.vibrate?.(p); } catch { /* tidak didukung */ } } }, [pilihan.getar]);

  const ke = useCallback((i) => {
    if (i >= tahap.length) { setJalan(false); setLayar('selesai'); bunyi('selesai'); getarkan([200, 100, 200, 100, 300]); return; }
    const j = Math.max(0, i), t = tahap[j]; setIdx(j); setSisa(t.secs); tik.current = -1; akhir.current = Date.now() + t.secs * 1000;
    bunyi(t.kind === 'work' ? 'work' : 'rest'); getarkan(t.kind === 'work' ? 250 : 120);
  }, [tahap, bunyi, getarkan]);
  const mulai = () => { aktif.current = 0; setLayar('jalan'); setJalan(true); ke(0); };

  useEffect(() => {
    if (!jalan) return undefined;
    lalu.current = Date.now();
    const id = setInterval(() => {
      const n = Date.now(); aktif.current += Math.min(1000, n - lalu.current); lalu.current = n;
      const r = (akhir.current - n) / 1000; if (r <= 0) { ke(idx + 1); return; }
      setSisa(r); const c = Math.ceil(r);
      if (c <= 3 && c < tahap[idx].secs && c !== tik.current) { tik.current = c; bunyi('tik', c); }
    }, 200);
    return () => clearInterval(id);
  }, [jalan, idx, ke, bunyi, tahap]);

  // Layar HP tetap menyala selama timer dibuka.
  useEffect(() => {
    if (layar === 'selesai' || !navigator.wakeLock) return undefined;
    let mati = false, kunci = null;
    const minta = async () => { if (mati || document.visibilityState !== 'visible' || (kunci && !kunci.released)) return; try { kunci = await navigator.wakeLock.request('screen'); if (mati) kunci.release().catch(() => {}); } catch { /* ditolak */ } };
    minta(); document.addEventListener('visibilitychange', minta);
    return () => { mati = true; document.removeEventListener('visibilitychange', minta); kunci?.release?.().catch(() => {}); };
  }, [layar]);
  useEffect(() => () => { try { audio.current?.close(); } catch { /* abaikan */ } }, []);

  const jedaLanjut = () => {
    if (jalan) { jeda.current = akhir.current - Date.now(); setSisa(jeda.current / 1000); setJalan(false); }
    else { akhir.current = Date.now() + jeda.current; setJalan(true); }
  };
  const langkah = (d) => { setJalan(true); ke(idx + d); };
  const kini = tahap[idx] || tahap[0], total = totalSeconds(cfg);
  const lewat = tahap.slice(0, idx).reduce((a, t) => a + t.secs, 0) + (kini ? kini.secs - sisa : 0);
  // sisa waktu halus untuk gerak air (state hanya diperbarui 5x per detik)
  halus.current = { jalan, sisa, secs: kini?.secs || 1 };
  const sisaHalus = () => (halus.current.jalan ? Math.max(0, (akhir.current - Date.now()) / 1000) : halus.current.sisa);
  return { awal, cfg, setCfg, layar, setLayar, jalan, setJalan, idx, sisa, sisaHalus, tahap, kini, berikut: tahap[idx + 1], total, lewat, pilihan, ubahPilihan, mulai, jedaLanjut, langkah, detikAktif: () => Math.round(aktif.current / 1000) };
};
