import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

const LAMA = 280; // ms
const HALUS = 'cubic-bezier(.32,.72,0,1)';
const kurangiGerak = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Submenu menu HP (owner, admin, super admin): grup yang diketuk meluncur dari tempatnya (`asal`,
// px dari atas layar) ke tepat di atas tombol tutup, tetap di kolom kanan yang sama, dan isinya
// terbuka di sepanjang garis. Geraknya transisi CSS transform dan opacity, jadi bisa disela kapan
// saja dan berbalik dari posisi terakhir. `buka` = false memutar baliknya, lalu `onSelesai`.
const SubmenuHP = ({ grup, iconMap, pathname, asal, buka, onPilih, onKembali, onBuka, onSelesai }) => {
  const kotak = useRef(null);
  const [geser, setGeser] = useState(null); // null = belum diukur
  const [siap, setSiap] = useState(false);
  const [lama] = useState(() => (kurangiGerak() ? 0 : LAMA));

  useLayoutEffect(() => {
    if (geser === null) {
      setGeser(lama ? Math.round(asal - kotak.current.getBoundingClientRect().top) : 0);
      return;
    }
    void kotak.current.offsetHeight; // titik awal tercatat dulu, baru transisinya jalan
    setSiap(true);
  }, [geser, asal, lama]);

  // Tombol grup di daftar sedang tersembunyi, jadi fokus dipindah ke sini.
  useEffect(() => { kotak.current?.focus({ preventScroll: true }); }, []);

  const selesai = useRef(onSelesai);
  selesai.current = onSelesai;
  useEffect(() => {
    if (buka) return undefined;
    const t = setTimeout(() => selesai.current(), lama);
    return () => clearTimeout(t);
  }, [buka, lama]);

  const terbuka = siap && buka;
  const Ikon = iconMap[grup.icon] || iconMap.Home;
  const gerak = (jeda = 0) => (siap && lama
    ? `transform ${lama}ms ${HALUS} ${terbuka ? jeda : 0}ms, opacity ${terbuka ? 200 : 120}ms ease-out ${terbuka ? jeda : 0}ms`
    : 'none');

  return (
    <div className="lg:hidden" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onKembali(); } }}>
      <nav
        ref={kotak}
        tabIndex={-1}
        aria-label={grup.label}
        style={{ transform: terbuka || geser === null ? 'none' : `translateY(${geser}px)`, transition: gerak(), willChange: 'transform' }}
        className={cn(
          'fixed bottom-[84px] right-4 z-[80] flex max-h-[calc(100dvh-100px)] flex-col items-end overscroll-contain pr-1 outline-none',
          terbuka ? 'overflow-y-auto' : 'pointer-events-none overflow-visible',
          siap && buka && 'pointer-events-auto'
        )}
      >
        {/* Bentuk dan ukurannya sama persis dengan tombol grup di daftar menu. */}
        <button
          type="button"
          onClick={buka ? onKembali : onBuka}
          aria-expanded={buka}
          className="pointer-events-auto flex shrink-0 items-center gap-2"
        >
          <span className="flex items-center gap-1 whitespace-nowrap rounded-app-sm border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm">
            {grup.label}
            <ChevronDown className="h-3 w-3" style={{ transform: terbuka ? 'rotate(180deg)' : 'none', transition: gerak() }} aria-hidden="true" />
          </span>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white shadow-md">
            <Ikon className="h-4 w-4 text-slate-600" aria-hidden="true" />
          </span>
        </button>

        <div className="relative flex shrink-0 flex-col items-end">
          {/* Garis penghubung, segaris dengan tengah ikon grup (40px) */}
          <span
            aria-hidden="true"
            className="absolute inset-y-0 right-[19px] w-0.5 origin-top bg-white/50"
            style={{ transform: terbuka ? 'none' : 'scaleY(0)', transition: gerak() }}
          />
          {grup.submenu.map((sub, i) => {
            const aktif = pathname === sub.path;
            return (
              <button
                key={sub.path || sub.label}
                type="button"
                aria-current={aktif ? 'page' : undefined}
                onClick={() => onPilih(sub)}
                style={{ opacity: terbuka ? 1 : 0, transform: terbuka ? 'none' : 'translateY(-14px)', transition: gerak(40 + Math.min(i * 12, 72)) }}
                className={cn(
                  'relative flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap text-sm text-white active:opacity-70',
                  aktif ? 'font-bold' : 'font-medium'
                )}
              >
                {sub.label}
                <span aria-hidden="true" className="flex w-10 shrink-0 items-center justify-center">
                  <span className={cn('rounded-full', aktif ? 'h-4 w-4 border-[3px] border-white bg-app-accent' : 'h-2.5 w-2.5 bg-white')} />
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Tepat di kiri tombol tutup: pindah grup tanpa menjangkau ke atas. */}
      <button
        type="button"
        onClick={onKembali}
        style={{ opacity: terbuka ? 1 : 0, transition: gerak() }}
        className={cn(
          'fixed bottom-6 right-[76px] z-[80] flex h-12 items-center gap-1.5 rounded-full border border-white/30 bg-white/15 pl-3 pr-4 text-sm font-medium text-white',
          !buka && 'pointer-events-none'
        )}
      >
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        Menu lain
      </button>
    </div>
  );
};

export default SubmenuHP;
