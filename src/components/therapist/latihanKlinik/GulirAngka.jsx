import React, { useLayoutEffect, useRef } from 'react';
import { getar } from '@/pages/portal/air/air';

const T = 46; // tinggi satu angka, sama dengan --t di latihanKlinik.css

// Pemilih angka yang digulir dengan jempol; angka di atas dan bawahnya juga bisa diketuk. Penggeser tak terlihat di atasnya dipakai
// pembaca layar dan papan ketik. daftar wajib memuat nilai (pilihanAngka, pilihanKg).
const GulirAngka = ({ label, satuan, daftar, nilai, tulis = String, onUbah, mati = false }) => {
  const kotak = useRef(null), isi = useRef(daftar), di = useRef(-1);
  if (!isi.current.includes(nilai)) isi.current = daftar;
  const i = isi.current.indexOf(nilai);
  // Hanya digeser bila nilainya diubah dari luar; selama jempol menggulir, letaknya tidak disentuh.
  useLayoutEffect(() => { if (di.current !== i) { di.current = i; kotak.current.scrollTop = i * T; } }, [i]);
  const gulir = () => {
    const j = Math.min(isi.current.length - 1, Math.max(0, Math.round(kotak.current.scrollTop / T)));
    if (j === di.current) return;
    di.current = j; getar(6); onUbah(isi.current[j]);
  };
  return (
    <div className={`lk-roda${mati ? ' mati' : ''}`} inert={mati ? '' : undefined}>
      <span aria-hidden="true">{label}</span>
      <div className="lk-putar">
        <div ref={kotak} onScroll={gulir} aria-hidden="true">
          {isi.current.map((n, k) => <b key={n} className={k === i ? 'kini' : undefined} onClick={() => kotak.current.scrollTo({ top: k * T, behavior: 'smooth' })}>{tulis(n)}</b>)}
        </div>
        <input type="range" min={0} max={isi.current.length - 1} step={1} value={i} disabled={mati} aria-label={label} aria-valuetext={[tulis(nilai), satuan].filter(Boolean).join(' ')} onChange={(e) => onUbah(isi.current[Number(e.target.value)])} />
      </div>
      <i aria-hidden="true">{satuan}</i>
    </div>
  );
};
export default GulirAngka;
