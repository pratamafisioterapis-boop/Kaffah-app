import React, { useEffect, useRef, useState } from 'react';
import { Activity, Check, ChevronLeft, ChevronRight, Pause, Play, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { isHoldExercise } from '@/lib/exerciseTimer';
import { ukur, useLatar } from './latar';
import { Cincin } from './Beranda';
import { fmtDate, panggil, shortName, takaran, toSteps, untukHariIni } from './data';

const Gambar = ({ e, media }) => {
  const id = e.exercise_id, g = e.has_video ? media.posters[id] : media.images[id]?.[0]?.url;
  return <span className="thumb">{g ? <img src={g} alt="" decoding="async" /> : e.has_video && g === null && media.urls[id] ? <video src={`${media.urls[id]}#t=0.5`} muted playsInline preload="metadata" tabIndex={-1} /> : <Activity size={23} strokeWidth={1.7} />}{e.has_video && <i><Play size={12} fill="currentColor" /></i>}</span>;
};

// Video tanpa bilah kontrol bawaan browser (hitam), supaya menyatu dengan latar halaman.
const Video = ({ url, poster, judul, diam, gagal }) => {
  const v = useRef(null), [putar, setPutar] = useState(false), [bisu, setBisu] = useState(true);
  useEffect(() => { if (diam) v.current?.pause(); }, [diam]);
  const ganti = () => { const x = v.current; if (x.paused) x.play().catch(() => {}); else x.pause(); };
  return (
    <>
      <video ref={v} src={url} poster={poster} autoPlay loop muted={bisu} playsInline preload="metadata" onLoadedMetadata={ukur} onError={gagal} onPlay={() => setPutar(true)} onPause={() => setPutar(false)} onClick={ganti} />
      <span className="vd"><button type="button" aria-label={putar ? `Jeda video ${judul}` : `Putar video ${judul}`} onClick={ganti}>{putar ? <Pause size={20} fill="currentColor" strokeWidth={1} /> : <Play size={20} fill="currentColor" />}</button>
        <button type="button" aria-label={bisu ? 'Nyalakan suara video' : 'Matikan suara video'} onClick={() => setBisu((b) => !b)}>{bisu ? <VolumeX size={20} /> : <Volume2 size={20} />}</button></span>
    </>
  );
};

// children: bagian tambahan di bawah nama latihan (dosis di klinik, src/components/therapist/latihanKlinik).
export const LembarLatihan = ({ e, media, diam, onTutup, onTimer, onSelesai, onBatalkan, children }) => {
  const [i, setI] = useState(0), latar = useLatar(e, media); const id = e.exercise_id, url = media.urls[id], g = media.images[id] || [], langkah = toSteps(e.how_to), tahan = isHoldExercise(e.exercise_type, e.dose, e.timer);
  useEffect(() => { const f = (ev) => ev.key === 'Escape' && onTutup(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onTutup]);
  // Gambar tahap berikutnya diunduh lebih dulu, jadi langsung tampil saat digeser.
  useEffect(() => { if (!e.has_video) g.slice(1).forEach((x) => { new Image().src = x.url; }); }, [e.has_video, g]);
  return (
    <div className="lembar" role="dialog" aria-modal="true" aria-label={e.title} style={{ '--lv': latar.warna }}>
      <div className="gl"><div className="kolom">
        <div className="lajur">
        <div className={`lb-media${latar.kartu ? ' kartu' : ''}`}>
          {e.has_video ? (url ? <Video key={url} url={url} poster={media.posters[id] || undefined} judul={e.title} diam={diam} gagal={() => media.ulang(id)} /> : <span>{url === null ? 'Video belum bisa diputar' : 'Memuat video'}</span>)
            : g.length ? <img key={g[i].url} src={g[i].url} alt={`${e.title}, tahap ${i + 1}`} onLoad={ukur} /> : <span><Activity size={44} strokeWidth={1.5} /></span>}
        </div>
        {!e.has_video && g.length > 1 && <div className="tahap"><button type="button" aria-label="Tahap sebelumnya" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft size={22} /></button><span>Tahap {i + 1} dari {g.length}</span><button type="button" aria-label="Tahap berikutnya" disabled={i === g.length - 1} onClick={() => setI(i + 1)}><ChevronRight size={22} /></button></div>}
        </div>
        <button type="button" className="tutup" onClick={onTutup} aria-label="Tutup"><X size={22} /></button>
        <div className="lajur">
        <h1 className="judul">{e.title}<span>{children ? null : takaran(e)}</span></h1>
        {children}
        {e.how_to && (langkah ? <ol className="langkah">{langkah.map((x, k) => <li key={k}>{x}</li>)}</ol> : <p className="tks">{e.how_to}</p>)}
        {e.caution && <section className="k batas"><b className="jdl">Perhatian</b><p className="tks">{e.caution}</p></section>}
        {e.progression && <section className="k"><b className="jdl">Jika sudah terasa ringan</b><p className="tks">{e.progression}</p></section>}
        </div>
      </div></div>
      <div className="lb-bawah"><div>
        <button type="button" className={e.done_today ? 'tipis' : 'tombol'} onClick={() => onTimer(e)}>{tahan ? <Timer size={20} /> : <Play size={18} fill="currentColor" />}{tahan ? 'Mulai timer' : 'Mulai latihan'}</button>
        {e.done_today ? <button type="button" className="tipis" onClick={() => onBatalkan(e)}>Belum selesai</button> : <button type="button" className="tipis" onClick={() => onSelesai(e)}><Check size={20} strokeWidth={2.6} />Tandai selesai</button>}
      </div></div>
    </div>
  );
};

// aksi: pengganti tombol centang (mode hapus di klinik).
export const BarisLatihan = ({ e, media, buka, ket, onCentang, aksi }) => (
  <div className={`k lat${e.done_today ? ' ok' : ''}`}>
    <button type="button" className="lat-b" onClick={() => buka(e)}><Gambar e={e} media={media} /><span><b>{e.title}</b><i>{takaran(e)}</i>{ket}</span></button>
    {aksi || <button type="button" className="centang" aria-pressed={!!e.done_today} aria-label={`Tandai ${e.title} selesai`} onClick={(ev) => onCentang(e, ev.currentTarget.getBoundingClientRect())}><Check size={20} strokeWidth={3} /></button>}
  </div>
);

const Latihan = ({ data, status, media, ukuran = [], buka, onSelesai, onBatalkan, muat }) => {
  const batas = ukuran.find((u) => ['sesak', 'pusing'].includes(u.kunci))?.kunci;
  const p = data.program, kini = untukHariIni(p), lain = (p || []).filter((e) => !kini.includes(e)), selesai = kini.filter((e) => e.done_today).length;
  const pesan = p?.[0]?.program_note, sampai = p?.[0]?.program_until;
  const baris = (e) => <BarisLatihan key={e.exercise_id} e={e} media={media} buka={buka} onCentang={(x, dari) => (x.done_today ? onBatalkan(x) : onSelesai(x, dari))} />;
  return (
    <div className="gl"><div className="kolom daftar">
      <h1 className="judul">Latihan<span>{p?.length ? `Berhenti bila ${batas ? `${batas} atau nyeri` : 'nyeri'} lebih dari 5, lalu kabari ${panggil(data.home?.therapist)}.` : ''}</span></h1>
      {!p && status.program !== 'gagal' && [0, 1, 2].map((i) => <span key={i} className="rangka" style={{ height: 96 }} />)}
      {status.program === 'gagal' && <section className="k"><p>Latihan belum bisa dimuat. Periksa internet.</p><button type="button" className="tombol" onClick={() => muat('program')}>Coba lagi</button></section>}
      {p && p.length === 0 && <section className="k"><p>Terapis belum memberi latihan.</p></section>}
      {p?.length > 0 && <section className="k lat-r">{kini.length > 0 && <Cincin selesai={selesai} total={kini.length} />}<b>{!kini.length ? 'Tidak ada latihan hari ini' : selesai === kini.length ? 'Latihan hari ini selesai' : `${kini.length - selesai} latihan lagi hari ini`}</b></section>}
      {(pesan || sampai) && <section className="k lat-p"><b className="jdl">{pesan ? `Pesan ${data.home?.therapist ? shortName(data.home.therapist) : 'terapis'}` : 'Masa program'}</b>{pesan && <p className="tks">{pesan}</p>}{sampai && <p className="ket">Program sampai {fmtDate(sampai)}</p>}</section>}
      {kini.map(baris)}
      {lain.length > 0 && <><h2 className="sub">Tidak dijadwalkan hari ini</h2>{lain.map(baris)}</>}
    </div></div>
  );
};
export default Latihan;
