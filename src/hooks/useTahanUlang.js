import { useEffect, useMemo, useRef } from 'react';

// Tombol tambah / kurang: sekali ketuk berubah 1. Ditahan: terus berubah 1, lalu per `cepat` agar nilai besar tidak lama.
// Pemakaian: const tombol = useTahanUlang(ubah); <button {...tombol(arah, cepat, ...argumenUbah)}>
// `ubah(besar, ...argumen)` wajib memakai setState bentuk fungsi, karena dipanggil berulang selama ditahan.
const TUNGGU = 450, JEDA = 110, SEBELUM_CEPAT = 15;

// Naik / turun ke kelipatan `cepat` berikutnya saat ditahan lama (17 → 20 → 25), selain itu tepat 1.
export const geser = (nilai, besar, lo, hi) => {
  const n = Math.abs(besar);
  const baru = n <= 1 ? nilai + besar : besar > 0 ? (Math.floor(nilai / n) + 1) * n : (Math.ceil(nilai / n) - 1) * n;
  return Math.min(hi, Math.max(lo, baru));
};

export const useTahanUlang = (ubah) => {
  const fn = useRef(ubah); fn.current = ubah;
  const jam = useRef(null), berulang = useRef(false);
  const henti = () => { clearTimeout(jam.current); jam.current = null; };
  useEffect(() => henti, []);
  return useMemo(() => (arah, cepat, ...arg) => ({
    onPointerDown: (e) => {
      henti(); berulang.current = false;
      if (e.button) return;
      let kali = 0;
      const ulang = () => {
        berulang.current = true; kali += 1;
        fn.current(arah * (kali > SEBELUM_CEPAT ? cepat : 1), ...arg);
        jam.current = setTimeout(ulang, JEDA);
      };
      jam.current = setTimeout(ulang, TUNGGU);
    },
    onPointerUp: henti, onPointerLeave: henti, onPointerCancel: henti,
    onContextMenu: (e) => e.preventDefault(),
    // Klik setelah ditahan diabaikan; klik dari papan ketik (detail 0) selalu dihitung.
    onClick: (e) => { henti(); if (berulang.current && e.detail) { berulang.current = false; return; } fn.current(arah, ...arg); },
    style: { touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' },
  }), []);
};
