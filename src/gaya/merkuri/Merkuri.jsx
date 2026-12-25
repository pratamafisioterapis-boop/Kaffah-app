import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { pasangMerkuri } from './mesin';
import { JEDA, mulaiTunggu, selesaiTunggu, sisaTunggu, sudahTampak, tandaiTampak, tinggalkanTirai } from './tunggu';
import { halamanMasuk } from '../kaca';
import './merkuri.css';

const Logam = ({ px }) => {
  const ref = useRef(null);
  useLayoutEffect(() => pasangMerkuri(ref.current, px), [px]);
  return <span ref={ref} className="mrk-isi"><img src="/merkuri.webp" alt="" draggable="false" /></span>;
};

/** Tetesan logam cair di dalam kartu. Tempatnya langsung ada, gambarnya menyusul bila lama. */
export const Merkuri = ({ size = 64, luar = 0, className = '', ...sisa }) => {
  const [tampak, setTampak] = useState(false);
  useEffect(() => { const t = setTimeout(() => setTampak(true), JEDA); return () => clearTimeout(t); }, []);
  return (
    <span aria-hidden="true" {...sisa} className={`mrk ${className}`} style={{ width: size, height: size, '--mrk-luar': `${-luar}px` }}>
      {tampak && <Logam px={size + luar * 2} />}
    </span>
  );
};

/** Pemuatan selayar atau sehalaman: satu hitungan tunggu bersama, dan pergantian yang memudar. */
const Tunggu = ({ size, teks, setelah, ...sisa }) => {
  const ref = useRef(null);
  const [tampak, setTampak] = useState(() => sisaTunggu() === 0);
  const [lanjut] = useState(() => sudahTampak(size));
  useLayoutEffect(() => {
    const el = ref.current, sisa = sisaTunggu();
    mulaiTunggu(size);
    const t = setTimeout(() => { tandaiTampak(size); setTampak(true); }, sisa);
    return () => { clearTimeout(t); selesaiTunggu(); tinggalkanTirai(el, size); setelah?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} role="status" aria-busy="true" aria-label="Memuat" {...sisa}>
      {tampak && (
        <div className="mrk-lembut" style={{ animationDelay: `${-Math.round(lanjut)}ms` }}>
          <span className="mrk mx-auto" style={{ width: size, height: size }}><Logam px={size} /></span>
          {teks && <p className="mt-2 text-center text-sm text-slate-500">{teks}</p>}
        </div>
      )}
    </div>
  );
};

/** Layar penuh saat aplikasi dibuka. */
export const LayarMuat = ({ zIndex = 50 }) => <Tunggu size={280} className="mrk-layar" style={{ zIndex }} />;

/** Di tempat isi halaman, saat pindah menu. */
export const HalamanMuat = () => <Tunggu size={136} teks="Memuat" setelah={halamanMasuk} data-mrk-halaman="" className="grid min-h-[60vh] place-items-center" />;
