import React, { useEffect, useRef, useState } from 'react';
import { Check, Play, Vibrate, Volume2, VolumeX, X } from 'lucide-react';
import { fmtClock, JEDA_SET, jedaSet, parseReps } from '@/lib/exerciseTimer';
import { buatAir } from './air';
import { useIsyarat, useLayarNyala } from './isyarat';
import { useLatar } from './latar';
import { GETAR } from './suara';
import { Media, TINTA, WARNA } from './TimerAir';

// Latihan repetisi: pasien bergerak dengan temponya sendiri dan mengetuk tiap set selesai; hanya istirahat antarset yang dihitung.
const BATAS_FASE = 300; // satu set lebih dari 5 menit berarti HP ditinggal, jadi tidak ikut dihitung

const HitungSet = ({ latihan, media, onTutup, onSelesai, onMulai = null }) => {
  const [dosis] = useState(() => parseReps(latihan.dose)), { sets, reps, waktu } = dosis, [jeda] = useState(() => jedaSet(latihan.timer) || (dosis.sets ? 0 : JEDA_SET)); // tanpa jumlah set, tombol selesai ada di layar istirahat
  const [fase, setFase] = useState('gerak'), [ke, setKe] = useState(1), [sisa, setSisa] = useState(0), [tanya, setTanya] = useState(false);
  const { pilihan, ubahPilihan, bunyi, getarkan } = useIsyarat(), latar = useLatar(latihan, media);
  const akar = useRef(null), p1 = useRef(null), p2 = useRef(null), acuan = useRef(null), akhir = useRef(0), penuh = useRef(jeda), mulai = useRef(Date.now()), detik = useRef(0), tik = useRef(-1);
  const istirahat = fase === 'istirahat', selesai = istirahat ? ke : ke - 1; // set yang sudah dikerjakan
  useLayarNyala(fase !== 'selesai');
  useEffect(() => { onMulai?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- sekali saat latihan dibuka
  acuan.current = { fase, ke };

  useEffect(() => {
    const e = akar.current; e.focus();
    const a = buatAir({
      lapis1: p1.current, lapis2: p2.current, ukuran: () => [e.clientWidth, e.clientHeight],
      // gerakan: air setinggi set yang sudah dikerjakan; istirahat: surut sampai set berikutnya
      sasaran: () => {
        const { fase: f, ke: k } = acuan.current, H = e.clientHeight; if (f === 'selesai') return H + 60;
        const isi = f === 'istirahat' ? Math.max(0, Math.min(1, (akhir.current - Date.now()) / 1000 / penuh.current)) : sets ? (k - 0.5) / sets : 0.4;
        const m = e.querySelector('.tm-media'), puncak = (m?.offsetHeight ? m.offsetTop + m.offsetHeight : 90) + 16;
        return H - 40 - isi * (H - 40 - puncak);
      },
      warna: () => WARNA[acuan.current.fase === 'istirahat' ? 'rest' : 'work'],
    });
    return a.henti;
  }, [sets]);

  const pindah = (f, n) => { const kini = Date.now(); detik.current += Math.min(BATAS_FASE, (kini - mulai.current) / 1000); mulai.current = kini; setFase(f); setKe(n); };
  const akhiri = (n) => { setTanya(false); pindah('selesai', n); bunyi('selesai'); getarkan(GETAR.selesai); onSelesai(Math.round(detik.current), { selesai: n, target: sets }); };
  const setBaru = (n) => { pindah('gerak', n); bunyi('work'); getarkan(GETAR.work); };
  // ketukan ganda tidak boleh ikut menekan tombol layar berikutnya
  const ketuk = (f) => () => { if (Date.now() - mulai.current > 500) f(); };
  const setSelesai = () => {
    if (sets && ke >= sets) { akhiri(ke); return; }
    if (!jeda) { setBaru(ke + 1); return; }
    akhir.current = Date.now() + jeda * 1000; penuh.current = jeda; tik.current = -1; setSisa(jeda);
    pindah('istirahat', ke); bunyi('setrest'); getarkan(GETAR.setrest);
  };
  const tambah = () => { akhir.current += 15000; penuh.current = Math.max(penuh.current, (akhir.current - Date.now()) / 1000); setSisa((akhir.current - Date.now()) / 1000); };

  const hitung = useRef(null);
  hitung.current = () => {
    const r = (akhir.current - Date.now()) / 1000; if (r <= 0) { setBaru(ke + 1); return; }
    setSisa(r); const c = Math.ceil(r); if (c <= 3 && c !== tik.current) { tik.current = c; bunyi('tikGerak'); }
  };
  const berhenti = !istirahat || tanya; // pertanyaan "akhiri latihan" menahan pergantian set
  useEffect(() => { if (berhenti) return undefined; const id = setInterval(() => hitung.current(), 200); return () => clearInterval(id); }, [berhenti]);

  const tutup = () => { if (selesai > 0) setTanya(true); else onTutup(); };
  const nomor = (n) => `Set ${n}${sets ? ` dari ${sets}` : ''}`;
  const angka = reps ?? waktu?.n, ket = reps != null ? [dosis.satuan, dosis.per, waktu && `(${waktu.n} ${waktu.satuan})`] : [waktu?.satuan, dosis.per];

  return (
    <>
      <div ref={akar} className={`tm ${fase === 'selesai' ? 'selesai' : istirahat ? 'jalan rehat' : 'jalan'}`} role="dialog" aria-modal="true" aria-label={`Latihan ${latihan.title}`} tabIndex={-1} inert={tanya ? '' : undefined}
        onKeyDown={(e) => { if (e.key === 'Escape') tutup(); }} style={{ '--lv': latar.warna, color: TINTA[istirahat ? 'rest' : 'work'] }}>
        <svg className="skala-air" aria-hidden="true"><path ref={p2} opacity=".45" /><path ref={p1} /></svg>
        <header>
          <button type="button" className="tm-ik" onClick={tutup} aria-label="Tutup latihan"><X size={20} /></button>
          <div><b>{latihan.title}</b><span>{latihan.dose}</span></div>
          <button type="button" className={`tm-ik${pilihan.getar ? '' : ' mati'}`} onClick={() => ubahPilihan('getar')} aria-label="Getar" aria-pressed={pilihan.getar}><Vibrate size={20} /></button>
          <button type="button" className="tm-ik" onClick={() => ubahPilihan('bunyi')} aria-label={pilihan.bunyi ? 'Matikan suara' : 'Nyalakan suara'}>{pilihan.bunyi ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
        </header>
        {sets > 1 && <div className="tm-ruas" aria-hidden="true">{Array.from({ length: sets }, (_, i) => <i key={i} style={{ flexGrow: 1 }}><b style={{ width: i < selesai ? '100%' : 0 }} /></i>)}</div>}
        <div className={`tm-media jalan${latar.kartu ? ' kartu' : ''}`}><Media latihan={latihan} media={media} jalan={!istirahat} putar={!istirahat} /></div>
        <div className="tm-pusat">
          <h1 key={`${fase}${ke}`} role="status">{istirahat ? 'Istirahat' : angka != null ? nomor(ke) : 'Set'}</h1>
          <span className="tm-jam">{istirahat ? (sisa > 59.5 ? fmtClock(sisa) : Math.max(1, Math.ceil(sisa))) : angka ?? ke}</span>
          <p>{istirahat ? `Berikutnya ${nomor(ke + 1).toLowerCase()}` : angka != null ? ket.filter(Boolean).join(' ') : sets ? `dari ${sets}` : ''}</p>
        </div>
        <footer>
          {istirahat ? (
            <>
              <button type="button" className="tombol" onClick={ketuk(() => setBaru(ke + 1))}><Play size={18} fill="currentColor" />Mulai set {ke + 1}</button>
              <div className="tm-dua"><button type="button" onClick={ketuk(tambah)}>Tambah 15 detik</button>{sets ? <button type="button" onClick={ketuk(() => setBaru(ke))}>Ulangi set {ke}</button> : <button type="button" onClick={ketuk(() => akhiri(ke))}>Selesaikan latihan</button>}</div>
            </>
          ) : <button type="button" className="tombol" onClick={ketuk(setSelesai)}><Check size={20} strokeWidth={2.6} />{sets === 1 ? 'Selesai' : `Set ${ke} selesai`}</button>}
        </footer>
      </div>
      {tanya && <div className="alas"><div className="lapis" role="alertdialog" aria-modal="true" aria-label="Akhiri latihan"><b>Akhiri latihan? {selesai}{sets ? ` dari ${sets}` : ''} set sudah dikerjakan</b><button type="button" className="tombol" autoFocus onClick={() => setTanya(false)}>Lanjutkan latihan</button><button type="button" className="tipis" onClick={() => akhiri(selesai)}>Catat {selesai} set, lalu akhiri</button><button type="button" className="tipis" onClick={onTutup}>Keluar tanpa mencatat</button></div></div>}
    </>
  );
};
export default HitungSet;
