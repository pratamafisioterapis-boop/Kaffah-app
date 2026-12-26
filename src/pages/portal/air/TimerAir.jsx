import React, { useEffect, useRef, useState } from 'react';
import { Minus, Pause, Play, Plus, SkipBack, SkipForward, Vibrate, Volume2, VolumeX, X } from 'lucide-react';
import { fmtClock } from '@/lib/exerciseTimer';
import { geser, useTahanUlang } from '@/hooks/useTahanUlang';
import { buatAir } from './air';
import { ukur, useLatar } from './latar';
import { NAMA_TAHAP, useTimer } from './useTimer';

// Timer latihan: air naik selama gerakan dan surut saat istirahat, jadi sisa waktu terlihat dari jauh.
export const WARNA = { prepare: '#ffd08a', work: '#ff9a8c', rest: '#a9e3c4', setrest: '#a9e3c4', cooldown: '#cdd6e4' };
export const TINTA = { prepare: '#5a3200', work: '#6b0f0a', rest: '#0f4a2c', setrest: '#0f4a2c', cooldown: '#26313f' };
// Angka kelima = langkah saat tombol ditahan lama; sekali ketuk selalu 1.
const ISIAN = [['work', 'Lama gerakan', 1, 3600, 5, true], ['rest', 'Istirahat', 0, 300, 5, true], ['cycles', 'Ulangan', 1, 99, 1], ['sets', 'Set', 1, 20, 1], ['setRest', 'Istirahat antarset', 0, 300, 5, true], ['prepare', 'Bersiap', 0, 60, 5, true], ['cooldown', 'Pendinginan', 0, 300, 5, true]];
const CEPAT = [['3×30 detik', { work: 30, rest: 15, cycles: 3, sets: 1, reps: 0 }], ['10× tahan 5 detik', { work: 5, rest: 3, cycles: 10, sets: 1, reps: 0 }], ['3 set × 10', { work: 30, rest: 0, cycles: 1, sets: 3, setRest: 45, reps: 10 }], ['10 menit', { work: 600, rest: 0, cycles: 1, sets: 1, setRest: 0, reps: 0 }]];
const lama = (d) => { const m = Math.floor(d / 60), s = Math.round(d % 60); return [m && `${m} menit`, (s || !m) && `${s} detik`].filter(Boolean).join(' '); };

export const Media = ({ latihan, media, jalan, putar }) => {
  const vid = useRef(null), [i, setI] = useState(0); const id = latihan.exercise_id, url = media.urls[id], gambar = media.images[id] || [];
  useEffect(() => { const v = vid.current; if (!v) return; if (putar) v.play?.().catch(() => {}); else v.pause?.(); }, [putar, url]);
  useEffect(() => { if (gambar.length < 2 || !jalan) return undefined; const t = setInterval(() => setI((n) => n + 1), 2200); return () => clearInterval(t); }, [gambar.length, jalan]);
  if (latihan.has_video && url) return <video ref={vid} src={url} poster={media.posters[id] || undefined} muted loop playsInline preload="metadata" onLoadedMetadata={ukur} onError={() => media.ulang(id)} />;
  if (gambar.length) return <img src={gambar[i % gambar.length].url} alt="" onLoad={ukur} />;
  return <span className="tm-kosong">{!latihan.has_video ? 'Belum ada contoh gerakan' : url === undefined ? 'Memuat video' : 'Video belum bisa diputar'}</span>;
};

// onUbah: di klinik dosis hanya diubah lewat "Ubah dosis", supaya yang tercatat sama dengan yang dijalankan. Layar atur tinggal menampilkannya.
const TimerAir = ({ latihan, media, onTutup, onSelesai, onUbah = null, onMulai = null }) => {
  const T = useTimer({ dose: latihan.dose, timerCfg: latihan.timer }); const { cfg, setCfg, kini, layar } = T;
  const latar = useLatar(latihan, media), kelas = latar.kartu ? ' kartu' : '';
  const akar = useRef(null), p1 = useRef(null), p2 = useRef(null), acuan = useRef(null), selesai = useRef(onSelesai); selesai.current = onSelesai;
  const [lain, setLain] = useState(false);
  acuan.current = { layar, kini, sisa: T.sisaHalus };
  useEffect(() => {
    const e = akar.current; e.focus();
    const a = buatAir({
      lapis1: p1.current, lapis2: p2.current, ukuran: () => [e.clientWidth, e.clientHeight],
      sasaran: () => {
        const { layar: l, kini: k, sisa } = acuan.current, H = e.clientHeight; if (l !== 'jalan' || !k) return H + 60;
        const x = Math.max(0, Math.min(1, sisa() / k.secs)), penuh = k.kind === 'work' || k.kind === 'cooldown' ? 1 - x : x;
        const m = e.querySelector('.tm-media'), puncak = (m ? m.offsetTop + m.offsetHeight : 90) + 16; // air berhenti di bawah video
        return H - 40 - penuh * (H - 40 - puncak);
      },
      warna: () => WARNA[acuan.current.kini?.kind] || WARNA.work,
    });
    return a.henti;
  }, []);
  useEffect(() => { if (layar === 'selesai') selesai.current(T.detikAktif()); }, [layar]); // sekali saat timer habis

  const tombol = useTahanUlang((d, k, lo, hi) => setCfg((c) => ({ ...c, [k]: geser(c[k], d, lo, hi), ...(k === 'work' ? { reps: 0 } : {}) })));
  const nama = kini?.kind === 'work' && cfg.reps ? `${cfg.reps} repetisi` : kini?.kind === 'work' && /tahan/i.test(latihan.dose || '') ? 'Tahan' : NAMA_TAHAP[kini?.kind];
  const suara = <button type="button" className="tm-ik" onClick={() => T.ubahPilihan('bunyi')} aria-label={T.pilihan.bunyi ? 'Matikan suara' : 'Nyalakan suara'}>{T.pilihan.bunyi ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>;
  const sesuai = JSON.stringify(cfg) === JSON.stringify(T.awal);

  return (
    <div ref={akar} className={`tm ${layar}`} role="dialog" aria-modal="true" aria-label={`Timer ${latihan.title}`} tabIndex={-1} style={{ '--lv': latar.warna, color: layar === 'jalan' ? TINTA[kini?.kind] : undefined }}>
      <svg className="skala-air" aria-hidden="true"><path ref={p2} opacity=".45" /><path ref={p1} /></svg>
      <header>
        <button type="button" className="tm-ik" onClick={onTutup} aria-label="Tutup timer"><X size={20} /></button>
        <div><b>{latihan.title}</b><span>{latihan.dose}</span></div>
        {layar === 'atur' && <button type="button" className={`tm-ik${T.pilihan.getar ? '' : ' mati'}`} onClick={() => T.ubahPilihan('getar')} aria-label="Getar" aria-pressed={T.pilihan.getar}><Vibrate size={20} /></button>}
        {suara}
      </header>
      {layar === 'atur' && (
        <>
          <div className="tm-isi">
            <div className={`tm-media${kelas}`}><Media latihan={latihan} media={media} jalan putar /></div>
            {!onUbah && <div className="tm-cepat">{(latihan.dose || latihan.timer) && <button type="button" aria-pressed={sesuai} onClick={() => setCfg(T.awal)}>Sesuai terapis</button>}{CEPAT.map(([l, c]) => <button type="button" key={l} aria-pressed={!sesuai && Object.entries(c).every(([k, v]) => cfg[k] === v)} onClick={() => setCfg((x) => ({ ...x, ...c }))}>{l}</button>)}</div>}
            <div className="k tm-baris">
              {onUbah && ISIAN.filter(([k]) => ({ rest: cfg.cycles > 1, setRest: cfg.sets > 1, prepare: false, cooldown: cfg.cooldown > 0 }[k] ?? true)).map(([k, l, , , , detik]) => <div key={k}><span>{l}</span><b>{detik ? fmtClock(cfg[k]) : cfg[k]}</b></div>)}
              {!onUbah && ISIAN.slice(0, lain ? 7 : 4).map(([k, l, lo, hi, d, detik]) => (
                <div key={k}><span>{l}</span><button type="button" aria-label={`Kurangi ${l}`} {...tombol(-1, d, k, lo, hi)}><Minus size={17} strokeWidth={2.6} /></button><b>{detik ? fmtClock(cfg[k]) : cfg[k]}</b><button type="button" aria-label={`Tambah ${l}`} {...tombol(1, d, k, lo, hi)}><Plus size={17} strokeWidth={2.6} /></button></div>
              ))}
              {onUbah ? <button type="button" className="tm-lain" onClick={onUbah}>Ubah dosis</button> : !lain && <button type="button" className="tm-lain" onClick={() => setLain(true)}>Pengaturan lain</button>}
            </div>
          </div>
          <footer><button type="button" className="tombol" onClick={() => { T.mulai(); onMulai?.(); }}><Play size={20} fill="currentColor" />Mulai, {lama(T.total)}</button></footer>
        </>
      )}
      {layar === 'jalan' && kini && (
        <>
          <div className="tm-ruas" aria-hidden="true">{T.tahap.map((t, i) => <i key={i} style={{ flexGrow: t.secs }}><b style={{ width: `${i < T.idx ? 100 : i === T.idx ? (1 - T.sisa / t.secs) * 100 : 0}%` }} /></i>)}</div>
          <div className={`tm-media jalan${kelas}`}><Media latihan={latihan} media={media} jalan={T.jalan} putar={T.jalan} /></div>
          <div className="tm-pusat">
            <h1 key={T.idx}>{nama}</h1>
            <span className="tm-jam">{T.sisa > 59.5 ? fmtClock(T.sisa) : Math.max(1, Math.ceil(T.sisa))}</span>
            <p>{kini.set != null && [cfg.cycles > 1 && kini.cycle != null && `Ulangan ${kini.cycle} dari ${cfg.cycles}`, cfg.sets > 1 && `Set ${kini.set} dari ${cfg.sets}`].filter(Boolean).join(' · ')}</p>
          </div>
          <footer>
            <div className="tm-info"><span>Berikutnya<b>{T.berikut ? `${NAMA_TAHAP[T.berikut.kind]}, ${lama(T.berikut.secs)}` : 'Selesai'}</b></span><span>Sisa total<b>{fmtClock(Math.max(0, T.total - T.lewat))}</b></span></div>
            <div className="tm-kendali">
              <button type="button" onClick={() => T.langkah(-1)} aria-label="Tahap sebelumnya"><SkipBack size={21} fill="currentColor" /></button>
              <button type="button" className="inti" onClick={T.jedaLanjut} aria-label={T.jalan ? 'Jeda' : 'Lanjut'}>{T.jalan ? <Pause size={29} fill="currentColor" strokeWidth={1} /> : <Play size={29} fill="currentColor" />}</button>
              <button type="button" onClick={() => T.langkah(1)} aria-label="Tahap berikutnya"><SkipForward size={21} fill="currentColor" /></button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
};
export default TimerAir;
