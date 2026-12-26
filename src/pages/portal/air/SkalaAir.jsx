import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { buatAir, getar, tenang, tinta, warnaAir } from './air';
import { SKALA } from '@/lib/ukuranUtama';

// Wajah yang berubah dari tenang ke kesakitan; membuat angka langsung terbaca sebagai nyeri.
export const Wajah = ({ n, ukuran = 60 }) => {
  const k = n == null ? 0 : 1 - n / 5, tekan = n == null ? 0 : Math.max(0, (n - 5) / 5);
  return (
    <svg className="wajah" width={ukuran} height={ukuran} viewBox="0 0 60 60" aria-hidden="true">
      <circle cx="30" cy="30" r="28" fill="#fff" />
      <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <path d={`M17 ${24 - tekan * 3}L23 ${24 + tekan * 3}`} strokeWidth={5 - tekan} /><path d={`M43 ${24 - tekan * 3}L37 ${24 + tekan * 3}`} strokeWidth={5 - tekan} />
        <path d={`M19 ${(40 - k * 2).toFixed(1)}Q30 ${(40 + k * 10).toFixed(1)} 41 ${(40 - k * 2).toFixed(1)}`} />
      </g>
    </svg>
  );
};

// Penggaris 0-10 mendatar: angka yang dipilih ditandai, ujungnya diberi arti.
export const Penggaris = ({ n, kunci = 'nyeri' }) => (
  <span className="pgr" aria-hidden="true">
    <span className="pgr-a">{SKALA[kunci].kata.map((_, i) => <i key={i} className={i === n ? 'on' : i < (n ?? -1) ? 'lewat' : ''}>{i}</i>)}</span>
    <span className="pgr-k"><span>{SKALA[kunci].kata[0]}</span><span>{SKALA[kunci].kata[10]}</span></span>
  </span>
);

const BAWAH = 158, atas = (H) => (H < 680 ? 122 : 212); // layar pendek: judul lebih kecil, tangga mulai lebih atas

// Skala nyeri layar penuh. dari: kotak asal (DOMRect) supaya tumbuh dari tempat yang diketuk.
const SkalaAir = ({ judul, kunci = 'nyeri', awal = 0, dari, batal = 'Batal', simpan = 'Simpan', catatan = false, onSelesai }) => {
  const { kata: KATA, judul: nama } = SKALA[kunci];
  const akar = useRef(null), p1 = useRef(null), p2 = useRef(null), seret = useRef(null), nilai = useRef(awal), air = useRef(null);
  const [v, setV] = useState(awal), [buka, setBuka] = useState(false), [h, setH] = useState(0), [isi, setIsi] = useState(null);
  const y = (n, H = akar.current?.clientHeight || 800) => H - BAWAH - (n / 10) * (H - BAWAH - atas(H));
  const pilih = (n) => { const x = Math.max(0, Math.min(10, n)); if (x === nilai.current) return; nilai.current = x; setV(x); getar(6); };

  useLayoutEffect(() => {
    const e = akar.current, r = e.getBoundingClientRect(); setH(e.clientHeight);
    e.style.clipPath = dari ? `inset(${Math.max(0, dari.top - r.top)}px ${Math.max(0, r.right - dari.right)}px ${Math.max(0, r.bottom - dari.bottom)}px ${Math.max(0, dari.left - r.left)}px round 28px)` : 'inset(100% 0 0 0 round 40px)';
    e.dataset.asal = e.style.clipPath; e.getBoundingClientRect();
    e.style.clipPath = 'inset(0 0 0 0 round 0px)'; setBuka(true); e.focus();
    const ro = new ResizeObserver(() => setH(e.clientHeight)); ro.observe(e);
    air.current = buatAir({
      lapis1: p1.current, lapis2: p2.current, ukuran: () => [e.clientWidth, e.clientHeight], cepat: () => seret.current != null,
      sasaran: () => seret.current ?? y(nilai.current), warna: (yy) => { const H = e.clientHeight; return warnaAir(((H - BAWAH - yy) / (H - BAWAH - atas(H))) * 10); },
    });
    air.current.A.y = y(awal) + 90; air.current.A.v = -300; air.current.A.a = 20;
    return () => { ro.disconnect(); air.current.henti(); };
  }, []); // hanya saat dibuka

  const tutup = (hasil) => {
    const e = akar.current; if (e.dataset.tutup) return; e.dataset.tutup = '1'; setBuka(false);
    e.style.clipPath = e.dataset.asal;
    setTimeout(() => onSelesai(hasil), tenang() ? 0 : 380);
  };
  const ikut = (e) => {
    const r = akar.current.getBoundingClientRect(), H = r.height, yy = Math.max(y(10, H), Math.min(y(0, H), e.clientY - r.top));
    seret.current = yy; pilih(Math.round(((H - BAWAH - yy) / (H - BAWAH - atas(H))) * 10));
  };
  const lepas = () => { seret.current = null; };
  const tombol = (e) => {
    if (e.target.tagName === 'INPUT') return;
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); pilih(nilai.current + d); } else if (e.key === 'Escape') tutup(null);
  };

  return (
    <div ref={akar} className={`skala${buka ? ' buka' : ''}${h && h < 680 ? ' pendek' : ''}${h && h < 440 ? ' mini' : ''}`} role="dialog" aria-modal="true" aria-label={judul} tabIndex={-1} onKeyDown={tombol} style={{ color: tinta(v) }}>
      <svg className="skala-air" aria-hidden="true"><path ref={p2} opacity=".45" /><path ref={p1} /></svg>
      <div className="skala-sentuh" role="slider" tabIndex={0} aria-label={nama} aria-valuemin={0} aria-valuemax={10} aria-valuenow={v} aria-valuetext={`${v} dari 10, ${KATA[v]}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); ikut(e); }} onPointerMove={(e) => { if (seret.current != null) ikut(e); }} onPointerUp={lepas} onPointerCancel={lepas}>
        {h > 0 && <div className="tangga" aria-hidden="true">{KATA.map((_, i) => <span key={i} className={i === v ? 'on' : ''} style={{ top: y(i, h) }}><i />{i}</span>)}</div>}
        <span className="ujung" style={{ top: y(10, h) }} aria-hidden="true">{KATA[10]}</span>
        <span className="ujung" style={{ top: y(0, h) }} aria-hidden="true">{KATA[0]}</span>
        <div className="besar" aria-hidden="true"><Wajah n={v} ukuran={60} /><span className="besar-a"><b>{v}</b><span>dari 10</span></span><span className="besar-k">{KATA[v]}</span></div>
      </div>
      <div className="skala-atas"><div><span>{nama}</span><h1>{judul}</h1></div><button type="button" onClick={() => tutup(null)}>{batal}</button></div>
      <div className="skala-bawah">
        {catatan && (isi == null ? <button type="button" className="tambah" onClick={() => setIsi('')}>Tambah catatan</button>
          : <input value={isi} maxLength={500} autoFocus onChange={(e) => setIsi(e.target.value)} aria-label="Catatan untuk terapis" placeholder="Misalnya: terasa tertarik" />)}
        <div>
          <button type="button" className="bulat" aria-label="Kurangi" onClick={() => pilih(v - 1)}><Minus size={22} strokeWidth={2.8} /></button>
          <button type="button" className="bulat" aria-label="Tambah" onClick={() => pilih(v + 1)}><Plus size={22} strokeWidth={2.8} /></button>
          <button type="button" className="utama" onClick={() => tutup({ v, catatan: (isi || '').trim() })}>{simpan}</button>
        </div>
      </div>
    </div>
  );
};
export default SkalaAir;
