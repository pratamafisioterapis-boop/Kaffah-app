import React from 'react';
import { Merkuri } from '@/gaya/merkuri/Merkuri';

// Ditampilkan di tempat isi halaman selama kode halamannya diunduh (pindah menu).
const PageSkeleton = () => (
  <div role="status" aria-busy="true" className="mrk-lembut flex min-h-[60vh] flex-col items-center justify-center gap-2">
    <Merkuri size={136} />
    <span className="text-sm text-slate-500">Memuat</span>
  </div>
);

export default PageSkeleton;
