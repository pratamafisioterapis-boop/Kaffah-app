import React, { forwardRef } from 'react';
import Asli from 'lucide-react/dist/esm/icons/loader-2.js';
import { diStaf } from '../staf';
import { Merkuri } from './Merkuri';

const UKURAN = /(?:^|\s)(?:w|h|size)-(\d+(?:\.5)?)(?=\s|$)/;

// Pengganti ikon Loader2 (dipasang lewat ../lucide.js, jadi semua halaman staf ikut tanpa diubah).
// Kecil (tombol, baris): dua tetes sewarna tulisan. Besar (w-8 ke atas): Merkuri.
export const Loader2 = forwardRef(({ className = '', size, ...sisa }, ref) => {
  if (!diStaf() || !/\banimate-spin\b/.test(className)) return <Asli ref={ref} className={className} {...(size ? { size } : {})} {...sisa} />;
  const kelas = className.replace(/\banimate-spin\b/, '');
  const px = Number(UKURAN.exec(className)?.[1] || 0) * 4 || Number(size) || 24;
  if (px >= 32) return <Merkuri size={64} luar={16} className={`mrk-lembut ${kelas.replace(/(^|\s)(w|h|size)-\S+/g, ' ')}`} />;
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={size || 24} height={size || 24} viewBox="0 0 24 24" aria-hidden="true" {...sisa} className={`tts ${kelas}`}>
      <circle cx="12" cy="12" r="6.4" /><circle cx="12" cy="12" r="6.4" />
    </svg>
  );
});
Loader2.displayName = 'Loader2';
