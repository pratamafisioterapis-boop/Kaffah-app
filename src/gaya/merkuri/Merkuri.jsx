import React, { useLayoutEffect, useRef } from 'react';
import { pasangMerkuri } from './mesin';
import './merkuri.css';

/** Tetesan logam cair. `luar` = piksel gambar yang boleh melewati kotaknya. */
export const Merkuri = ({ size = 64, luar = 0, className = '', ...sisa }) => {
  const ref = useRef(null);
  useLayoutEffect(() => pasangMerkuri(ref.current, size + luar * 2), [size, luar]);
  return (
    <span ref={ref} aria-hidden="true" {...sisa} className={`mrk ${className}`} style={{ width: size, height: size, '--mrk-luar': `${-luar}px` }}>
      <img src="/merkuri.webp" alt="" draggable="false" />
    </span>
  );
};

/** Layar penuh saat aplikasi dibuka. */
export const LayarMuat = ({ zIndex = 50 }) => (
  <div className="mrk-layar" style={{ zIndex }} role="status" aria-label="Memuat">
    <Merkuri size={280} />
  </div>
);
