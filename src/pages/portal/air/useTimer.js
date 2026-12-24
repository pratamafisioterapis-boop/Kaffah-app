import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildSteps, parseDose, sanitizeTimerCfg, totalSeconds } from '@/lib/exerciseTimer';
import { GETAR, mainkan } from './suara';

// Jalannya timer latihan: aturan tahap dan layar tetap menyala sama dengan ExerciseTimer.jsx (latihan di klinik); bunyi dan getar per tahap di suara.js.
const KUNCI = 'clinara-timer-air';
const bacaPilihan = () => { try { return { bunyi: true, getar: true, ...JSON.parse(localStorage.getItem(KUNCI) || '{}') }; } catch { return { bunyi: true, getar: true }; } };
export const NAMA_TAHAP = { prepare: 'Bersiap', work: 'Lakukan', rest: 'Istirahat', setrest: 'Istirahat antarset', cooldown: 'Pendinginan' };

export const useTimer = ({ dose, timerCfg }) => {
  const awal = useMemo(() => sanitizeTimerCfg(timerCfg) || parseDose(dose), [dose, timerCfg]);
  const [cfg, setCfg] = useState(awal), [layar, setLayar] = useState('atur'), [jalan, setJalan] = useState(false), [idx, setIdx] = useState(0), [sisa, setSisa] = useState(0), [pilihan, setPilihan] = useState(bacaPilihan);
  const tahap = useMemo(() => buildSteps(cfg), [cfg]);
  const akhir = useRef(0), jeda = useRef(0), aktif = useRef(0), lalu = useRef(0), tik = useRef(-1), audio = useRef(null), halus = useRef(0);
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

  const ke = useCallback((i) => {
    if (i >= tahap.length) { setJalan(false); setLayar('selesai'); bunyi('selesai'); getarkan(GETAR.selesai); return; }
    const j = Math.max(0, i), t = tahap[j]; setIdx(j); setSisa(t.secs); tik.current = -1; akhir.current = Date.now() + t.secs * 1000;
    bunyi(t.kind); getarkan(GETAR[t.kind] || GETAR.rest);
  }, [tahap, bunyi, getarkan]);
  const mulai = () => { aktif.current = 0; setLayar('jalan'); setJalan(true); ke(0); };

  useEffect(() => {
    if (!jalan) return undefined;
    lalu.current = Date.now();
    const id = setInterval(() => {
      const n = Date.now(); aktif.current += Math.min(1000, n - lalu.current); lalu.current = n;
      const r = (akhir.current - n) / 1000; if (r <= 0) { ke(idx + 1); return; }
      setSisa(r); const c = Math.ceil(r);
      if (c <= 3 && c < tahap[idx].secs && c !== tik.current) { tik.current = c; bunyi(tahap[idx + 1]?.kind === 'work' ? 'tikGerak' : 'tikHenti'); }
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
