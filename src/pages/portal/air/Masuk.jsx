import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, PlayCircle, Delete, MessageCircle, TrendingUp } from 'lucide-react';
import { pasangMasuk } from './mesinMasuk';
import { getar } from './air';
import './masuk.css';

// Layar masuk portal pasien: sapaan (menjelaskan tautan ini aplikasi apa), lalu tanggal lahir. Angka mengisi cincin; bila
// cocok, cincin melebar dan membuka beranda di belakangnya (siap = beranda sudah punya isi).
const ISI = [[PlayCircle, 'Latihan di rumah dengan video'], [TrendingUp, 'Nyeri dan kemajuan Anda'], [CalendarDays, 'Jadwal terapi berikutnya'], [MessageCircle, 'Chat dengan terapis Anda']];
const KELOMPOK = [['Tanggal', 0, 2], ['Bulan', 2, 4], ['Tahun', 4, 8]];

// satu angka: 7 otomatis menjadi 07, angka yang mustahil ditolak sebelum memakai jatah percobaan
const tambah = (d, k) => {
  const n = d.length, baru = d + ((n === 0 && +k > 3) || (n === 2 && +k > 1) ? `0${k}` : k), t = +baru.slice(0, 2), b = +baru.slice(2, 4);
  if (baru.length === 2 && (t < 1 || t > 31)) return { galat: 'Tanggal 01 sampai 31' };
  if (baru.length === 4 && (b < 1 || b > 12)) return { galat: 'Bulan 01 sampai 12' };
  if (n >= 4 && !/^(1|19\d*|2|20\d*)$/.test(baru.slice(4))) return { galat: 'Tahun dimulai 19 atau 20' };
  if (baru.length === 8) { const w = new Date(+baru.slice(4), b - 1, t); if (w.getMonth() !== b - 1 || w > new Date()) return { galat: 'Tanggal itu tidak ada' }; }
  return { baru };
};

const Nama = ({ branding }) => {
  const nama = branding.clinic_name || 'Portal pasien';
  // lambang K dari logo Kaffah menjadi huruf pertama namanya
  if (/^kaffah physiotherapy$/i.test(nama.trim())) return <p className="msk-nama kaffah" role="img" aria-label="Kaffah Physiotherapy"><img src="/kaffah-k.webp" alt="" width="25" height="45" /><span aria-hidden="true">affah Physiotherapy</span></p>;
  return <p className={`msk-nama${nama.length > 20 ? ' panjang' : ''}`}>{branding.logo_url && <img src={branding.logo_url} alt="" />}<span>{nama}</span></p>;
};

const Masuk = ({ branding, notice, masuk, siap, onUsai, alasan }) => {
  const [layar, setLayar] = useState('sapa'), [d, setD] = useState(''), [fase, setFase] = useState('isi'), [pesan, setPesan] = useState(''), [putus, setPutus] = useState(false), [terkunci, setTerkunci] = useState(false), [goyang, setGoyang] = useState(0);
  const akar = useRef(null), alas = useRef(null), kv = useRef(null), kt = useRef(null), po = useRef(null), cad = useRef(null), rs = useRef(null), ri = useRef(null), mesin = useRef(null), jeda = useRef([]), judul = useRef(null), mulai = useRef(null);
  const kini = useRef({}); kini.current = { d, fase, layar, onUsai };
  const nanti = (ms, f) => jeda.current.push(setTimeout(f, ms));

  useLayoutEffect(() => {
    mesin.current = pasangMasuk({ akar: akar.current, kanvas: kv.current, kanvasTulang: kt.current, poster: po.current, cadangan: cad.current, alas: alas.current, ruang: (l) => (l === 'sapa' ? rs : ri).current });
    const j = jeda.current; return () => { j.forEach(clearTimeout); mesin.current.bongkar(); mesin.current = null; };
  }, []);

  const tolak = (p) => { setPesan(p); setGoyang((g) => g + 1); mesin.current.tolak(); getar([14, 40, 14]); };
  const periksa = useCallback(async (isi) => {
    setPutus(false); setPesan(''); setFase('cek'); mesin.current?.fase('cek');
    const [r] = await Promise.all([masuk(`${isi.slice(4)}-${isi.slice(2, 4)}-${isi.slice(0, 2)}`), new Promise((ok) => { setTimeout(ok, 700); })]);
    if (!mesin.current) return;
    if (r.ok) { setFase('ok'); return; }
    getar([14, 40, 14]); setGoyang((g) => g + 1); mesin.current.fase('salah');
    if (!r.reason) { setPesan('Belum bisa terhubung. Periksa internet.'); setPutus(true); setFase('isi'); mesin.current.fase('isi'); return; }
    setPesan(r.reason === 'mismatch' ? `Tanggal lahir tidak cocok. Sisa percobaan: ${r.remaining}.` : alasan[r.reason] || 'Tidak bisa masuk. Coba lagi.');
    setFase('salah'); setTerkunci(r.reason !== 'mismatch');
    if (r.reason === 'mismatch') nanti(900, () => { setD(''); mesin.current?.isi(0); setFase('isi'); mesin.current?.fase('isi'); });
  }, [masuk, alasan]);

  // Beranda dibuka setelah isinya ada, paling lama 4 detik (sesudah itu layar muat biasa yang tampil).
  useEffect(() => {
    if (fase !== 'ok') return undefined;
    const buka = () => { setFase('buka'); mesin.current?.buka(() => kini.current.onUsai()); }, t = setTimeout(buka, siap ? 0 : 4000);
    return () => clearTimeout(t);
  }, [fase, siap]);

  const tekan = useCallback((k) => {
    const s = kini.current; if (s.layar !== 'isi' || s.fase !== 'isi' || s.d.length >= 8) return;
    const { baru, galat } = tambah(s.d, k); if (galat) { tolak(galat); return; }
    kini.current.d = baru; setD(baru); setPesan(''); setPutus(false); mesin.current.isi(baru.length); getar(4);
    if (baru.length === 8) nanti(500, () => { if (kini.current.d === baru && kini.current.fase === 'isi') periksa(baru); });
  }, [periksa]);
  const hapus = useCallback(() => { const s = kini.current; if (s.layar !== 'isi' || s.fase !== 'isi' || !s.d) return; const baru = s.d.slice(0, -1); kini.current.d = baru; setD(baru); setPesan(''); setPutus(false); mesin.current.isi(baru.length); }, []);
  const lanjut = () => { setLayar('isi'); mesin.current.layar('isi'); setTimeout(() => judul.current?.focus({ preventScroll: true }), 60); };
  const kembali = useCallback(() => { if (kini.current.fase !== 'isi' && kini.current.fase !== 'salah') return; setLayar('sapa'); setD(''); setPesan(''); setPutus(false); setTerkunci(false); setFase('isi'); mesin.current.fase('isi'); mesin.current.layar('sapa'); setTimeout(() => mulai.current?.focus({ preventScroll: true }), 60); }, []);

  // papan ketik komputer
  useEffect(() => {
    const f = (e) => { if (kini.current.layar !== 'isi' || e.ctrlKey || e.metaKey || e.altKey) return; if (/^\d$/.test(e.key)) tekan(e.key); else if (e.key === 'Backspace') { e.preventDefault(); hapus(); } else if (e.key === 'Escape') kembali(); };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [tekan, hapus, kembali]);

  const seret = { onPointerDown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); mesin.current.pegang(e.clientX); }, onPointerMove: (e) => mesin.current.seret(e.clientX), onPointerUp: () => mesin.current.lepas(), onPointerCancel: () => mesin.current.lepas() };
  const selesai = fase === 'ok' || fase === 'buka';
  return (
    <div ref={akar} className={`msk l-${layar}${fase === 'buka' ? ' buka' : ''}`}>
      <div ref={alas} className="msk-alas" aria-hidden="true" />
      <canvas ref={kt} className="msk-tulang" width="528" height="528" aria-hidden="true" /><img ref={po} hidden className="msk-tulang" src="/anatomi3d/tulang-masuk.webp" alt="" />
      <canvas ref={kv} className="msk-cincin" aria-hidden="true" /><div ref={cad} hidden className="msk-cad" aria-hidden="true" />
      <section className="msk-lap sapa" inert={layar === 'sapa' && !selesai ? undefined : ''}>
        <Nama branding={branding} /><div ref={rs} className="msk-ruang putar" {...seret} />
        <h1>Aplikasi pemulihan Anda</h1>
        <ul>{ISI.map(([I, t]) => <li key={t}><i><I size={20} strokeWidth={1.8} aria-hidden="true" /></i>{t}</li>)}</ul>
        <div className="msk-kaki">{notice && <p role="status">{notice}</p>}<button type="button" ref={mulai} className="msk-mulai" onClick={lanjut}>Masuk dengan tanggal lahir</button></div>
      </section>
      <section className="msk-lap isian" inert={layar === 'isi' && !selesai ? undefined : ''}>
        <header><button type="button" onClick={kembali} aria-label="Kembali"><ChevronLeft size={28} aria-hidden="true" /></button><h1 ref={judul} tabIndex={-1}>Tanggal lahir Anda</h1></header>
        <div ref={ri} className="msk-ruang"><div className="msk-angka">
          {KELOMPOK.map(([l, x, y]) => <div key={l} role="img" aria-label={`${l}: ${d.slice(x, y) || 'belum diisi'}`}><span>{Array.from({ length: y - x }, (_, i) => <i key={i} className={d[x + i] ? 'ada' : ''}><b>{d[x + i] || ''}</b></i>)}</span><small>{l}</small></div>)}
        </div></div>
        <div className="msk-pesan" role="status"><p key={goyang}>{pesan}{fase === 'cek' && <span className="msk-baca">Memeriksa</span>}</p>{putus && <button type="button" onClick={() => periksa(d)}>Coba lagi</button>}</div>
        <div className="msk-papan" inert={terkunci ? '' : undefined}>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((k) => <button type="button" key={k} onClick={() => tekan(`${k}`)}>{k}</button>)}<button type="button" className="polos" onClick={hapus} aria-label="Hapus satu angka"><Delete size={24} strokeWidth={1.7} aria-hidden="true" /></button></div>
      </section>
    </div>
  );
};
export default Masuk;
