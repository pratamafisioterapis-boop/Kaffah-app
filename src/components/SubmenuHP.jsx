import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

// Submenu menu HP (owner, admin, super admin): begitu satu grup dipilih, isinya turun ke
// tengah bawah layar supaya terjangkau satu jempol, kanan maupun kiri. `asal` = tinggi grup
// yang diketuk (px dari atas layar), titik awal gerak turunnya.
const SubmenuHP = ({ grup, iconMap, pathname, asal = 0, onPilih, onKembali }) => {
  const diam = useReducedMotion();
  const kotak = useRef(null);
  // Tombol grup yang tadi diketuk sudah tersembunyi, jadi fokus dipindah ke submenu.
  useEffect(() => { kotak.current?.focus({ preventScroll: true }); }, []);

  // Menu panjang (klinik yang menunya belum dikelompokkan) dibuat dua kolom supaya tetap rendah.
  const duaKolom = grup.submenu.length > 5;
  const Ikon = iconMap[grup.icon] || iconMap.Home;
  const geser = diam ? 0 : Math.max(-200, Math.min(80, asal - window.innerHeight * 0.65));
  const pegas = diam ? { duration: 0.01 } : { type: 'spring', damping: 30, stiffness: 340 };

  return (
    <div onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onKembali(); } }}>
      <motion.nav
        ref={kotak}
        tabIndex={-1}
        aria-label={grup.label}
        initial={{ opacity: 0, y: geser }}
        animate={{ opacity: 1, y: 0 }}
        transition={pegas}
        className="lg:hidden fixed inset-x-4 bottom-[84px] z-[80] mx-auto max-w-sm max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-app-lg bg-white p-2 shadow-2xl outline-none"
      >
        <p className="flex items-center gap-2 px-3 pb-1.5 pt-1.5 text-xs font-semibold text-app-muted">
          <Ikon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {grup.label}
        </p>
        <div className={cn('grid gap-1', duaKolom ? 'grid-cols-2' : 'grid-cols-1')}>
          {grup.submenu.map((sub) => {
            const aktif = pathname === sub.path;
            const IkonSub = iconMap[sub.icon] || iconMap.Home;
            return (
              <button
                key={sub.path || sub.label}
                type="button"
                aria-current={aktif ? 'page' : undefined}
                onClick={() => onPilih(sub)}
                className={cn(
                  'flex min-h-[48px] w-full min-w-0 items-center rounded-app text-left leading-tight active:bg-app-soft',
                  duaKolom ? 'gap-2 px-2 text-[13px]' : 'gap-3 px-3 text-[15px]',
                  aktif ? 'bg-app-soft font-bold text-app-accent' : 'font-medium text-app-ink'
                )}
              >
                <IkonSub className={cn('h-5 w-5 shrink-0', aktif ? 'text-app-accent' : 'text-app-muted')} aria-hidden="true" />
                <span className="min-w-0 break-words">{sub.label}</span>
              </button>
            );
          })}
        </div>
      </motion.nav>

      {/* Sebaris dengan tombol tutup, di tengah: pindah grup tanpa menjangkau ke atas. */}
      <div className="lg:hidden pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center">
        <button
          type="button"
          onClick={onKembali}
          className="pointer-events-auto flex h-12 items-center gap-1.5 rounded-full bg-white pl-3.5 pr-5 text-sm font-semibold text-slate-700 shadow-lg active:scale-95"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          Menu lain
        </button>
      </div>
    </div>
  );
};

export default SubmenuHP;
