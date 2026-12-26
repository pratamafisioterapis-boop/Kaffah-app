import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

// Submenu menu HP (owner, admin, super admin): begitu satu grup dipilih, isinya turun ke
// tengah bawah layar supaya terjangkau satu jempol, kanan maupun kiri. `asal` = tinggi grup
// yang diketuk (px dari atas layar), titik awal gerak turunnya.
const SubmenuHP = ({ grup, iconMap, pathname, asal = 0, onPilih, onKembali }) => {
  const diam = useReducedMotion();
  const kotak = useRef(null);
  // Tombol grup yang tadi diketuk sudah tersembunyi, jadi fokus dipindah ke submenu.
  useEffect(() => { kotak.current?.focus({ preventScroll: true }); }, []);

  // Menu panjang (klinik yang menunya belum dikelompokkan): baris lebih rapat supaya tetap rendah.
  const rapat = grup.submenu.length > 7;
  const Ikon = iconMap[grup.icon] || iconMap.Home;
  const geser = diam ? 0 : Math.max(-200, Math.min(80, asal - window.innerHeight * 0.65));
  const pegas = diam ? { duration: 0.01 } : { type: 'spring', damping: 30, stiffness: 340 };

  return (
    <div className="lg:hidden" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onKembali(); } }}>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[79] bg-slate-950/40" />
      <div className="pointer-events-none fixed inset-x-4 bottom-[88px] z-[80] flex justify-center">
        <motion.nav
          ref={kotak}
          tabIndex={-1}
          aria-label={grup.label}
          initial={{ opacity: 0, y: geser }}
          animate={{ opacity: 1, y: 0 }}
          transition={pegas}
          className="pointer-events-auto flex max-h-[calc(100dvh-104px)] w-fit max-w-full flex-col items-end overflow-y-auto overscroll-contain outline-none"
        >
          <button type="button" onClick={onKembali} aria-expanded="true" className="flex shrink-0 items-center gap-2">
            <span className="flex items-center gap-1 whitespace-nowrap rounded-app-sm border border-slate-200 bg-white px-3 py-2 text-[13px] font-medium text-slate-700 shadow-sm">
              {grup.label}
              <ChevronDown className="h-3 w-3 rotate-180" aria-hidden="true" />
            </span>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white shadow-md">
              <Ikon className="h-[18px] w-[18px] text-slate-600" aria-hidden="true" />
            </span>
          </button>

          <div className="relative flex shrink-0 flex-col items-end pt-1">
            {/* Garis penghubung, segaris dengan tengah ikon grup (44px) */}
            <span aria-hidden="true" className="absolute inset-y-0 right-[21px] w-0.5 bg-white/50" />
            {grup.submenu.map((sub) => {
              const aktif = pathname === sub.path;
              return (
                <button
                  key={sub.path || sub.label}
                  type="button"
                  aria-current={aktif ? 'page' : undefined}
                  onClick={() => onPilih(sub)}
                  className={cn(
                    'relative flex shrink-0 items-center gap-2 whitespace-nowrap text-white active:opacity-70',
                    rapat ? 'min-h-[44px] text-[15px]' : 'min-h-[48px] text-base',
                    aktif ? 'font-bold' : 'font-medium'
                  )}
                >
                  {sub.label}
                  <span aria-hidden="true" className="flex w-11 shrink-0 items-center justify-center">
                    <span className={cn('rounded-full', aktif ? 'h-4 w-4 border-[3px] border-white bg-app-accent' : 'h-2.5 w-2.5 bg-white')} />
                  </span>
                </button>
              );
            })}
          </div>
        </motion.nav>
      </div>

      {/* Sebaris dengan tombol tutup, di tengah: pindah grup tanpa menjangkau ke atas. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center">
        <button
          type="button"
          onClick={onKembali}
          className="pointer-events-auto flex h-12 items-center gap-1.5 rounded-full border border-white/30 bg-white/15 pl-3.5 pr-5 text-sm font-medium text-white active:scale-95"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          Menu lain
        </button>
      </div>
    </div>
  );
};

export default SubmenuHP;
