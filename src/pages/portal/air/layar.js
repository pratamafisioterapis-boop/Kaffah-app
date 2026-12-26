import { useEffect } from 'react';

// Dipakai portal pasien dan latihan di klinik (akun terapis): halaman di belakangnya tidak ikut bergulir, dan --ah = tinggi layar
// yang benar-benar terlihat (bilah alamat dan papan ketik HP bergeser). Posisi gulir halaman semula dikembalikan saat ditutup.
export const useKunciLayar = () => {
  useEffect(() => {
    const r = document.documentElement, semula = window.scrollY, f = () => { r.style.setProperty('--ah', `${Math.round(window.visualViewport?.height || window.innerHeight)}px`); if (window.scrollY) window.scrollTo(0, 0); };
    f(); window.addEventListener('resize', f); window.visualViewport?.addEventListener('resize', f); r.classList.add('air-kunci');
    return () => { window.removeEventListener('resize', f); window.visualViewport?.removeEventListener('resize', f); r.classList.remove('air-kunci'); r.style.removeProperty('--ah'); if (semula) window.scrollTo(0, semula); };
  }, []);
};
