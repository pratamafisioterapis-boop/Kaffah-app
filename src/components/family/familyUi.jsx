import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

// Di layar kecil, gulir ke panel yang baru dipilih supaya tidak perlu mencari ke bawah.
export const scrollIntoViewOnMobile = (el) => {
  if (!el || typeof window === 'undefined' || window.innerWidth >= 1024) return;
  requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
};

// Bagian bersama menu Keluarga Pasien. Warna aksen dari token tema klinik
// (app-*), warna status tetap (hijau, kuning, abu).

export const STATUS = {
  aktif: { label: 'Masih terapi', dot: 'bg-emerald-500', text: 'text-emerald-700', soft: 'bg-emerald-50', hex: '#28a95a' },
  jeda: { label: 'Jeda 1 sampai 4 bulan', dot: 'bg-amber-400', text: 'text-amber-700', soft: 'bg-amber-50', hex: '#f59a00' },
  lama: { label: 'Lebih dari 4 bulan', dot: 'bg-slate-300', text: 'text-slate-500', soft: 'bg-slate-50', hex: '#CBD5E1' },
};

export const rupiah = (n) => {
  const v = Number(n || 0);
  if (v >= 1e9) return `Rp ${(v / 1e9).toFixed(1).replace('.', ',')} M`;
  if (v >= 1e6) return `Rp ${(v / 1e6).toFixed(1).replace('.', ',')} jt`;
  if (v >= 1e3) return `Rp ${Math.round(v / 1e3)} rb`;
  return `Rp ${v}`;
};
export const num = (n) => Number(n || 0).toLocaleString('id-ID');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const monthLabel = (iso) => (iso ? `${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}` : '');
export const dateLabel = (iso) => (iso
  ? `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
  : 'belum pernah');
export const agoLabel = (days) => {
  if (days === null || days === undefined) return 'belum pernah datang';
  if (days <= 0) return 'hari ini';
  if (days < 31) return `${days} hari lalu`;
  if (days < 365) return `${Math.round(days / 30)} bulan lalu`;
  return `${(days / 365).toFixed(1).replace('.', ',')} tahun lalu`;
};

// Angka yang naik dari 0 saat pertama tampil.
export const CountUp = ({ value, format = num, duration = 1100 }) => {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const raf = useRef();
  useEffect(() => {
    if (reduce) { setShown(value); return undefined; }
    const start = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - start) / duration);
      setShown(value * (1 - (1 - k) ** 3));
      if (k < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value, duration, reduce]);
  return <>{format(Math.round(shown))}</>;
};

export const Card = React.forwardRef(({ className, children, delay = 0, ...rest }, ref) => (
  <motion.section
    ref={ref}
    initial={{ opacity: 0, y: 14 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1], delay }}
    className={cn(
      'min-w-0 rounded-[20px] border border-app-border bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,47,82,0.04),0_18px_40px_-28px_rgba(16,47,82,0.28)]',
      className,
    )}
    {...rest}
  >
    {children}
  </motion.section>
));
Card.displayName = 'FamilyCard';

export const CardTitle = ({ children, hint, right }) => (
  <div className="mb-4 flex items-start justify-between gap-3">
    <div className="min-w-0">
      <h3 className="text-[15px] font-bold text-app-ink">{children}</h3>
      {hint && <p className="mt-0.5 text-xs text-app-muted">{hint}</p>}
    </div>
    {right}
  </div>
);

export const Avatar = ({ member, size = 36, ring = true }) => {
  const st = STATUS[member.status] || STATUS.lama;
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white',
        member.gender && /^p|female|perempuan/i.test(member.gender) ? 'bg-gradient-to-br from-app-accent-bright to-app-accent' : 'bg-gradient-to-br from-app-accent to-app-ink',
        ring && 'ring-2 ring-white',
      )}
      style={{ width: size, height: size, fontSize: size * 0.34 }}
      title={member.name}
    >
      {member.ini}
      <span className={cn('absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-white', st.dot)} style={{ width: size * 0.3, height: size * 0.3 }} />
    </span>
  );
};

export const StatusPill = ({ status }) => {
  const st = STATUS[status] || STATUS.lama;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold', st.soft, st.text)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', st.dot)} />
      {status === 'aktif' ? 'Aktif' : status === 'jeda' ? 'Jeda' : 'Lama'}
    </span>
  );
};

export const Chip = ({ active, onClick, children, className }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
      active ? 'border-app-accent bg-app-accent text-white shadow-sm' : 'border-app-border bg-white text-app-ink hover:bg-app-soft',
      className,
    )}
  >
    {children}
  </button>
);

export const KindBadge = ({ kind }) => {
  const map = {
    keluarga: 'bg-app-soft text-app-accent',
    teman: 'bg-violet-50 text-violet-700',
    kolega: 'bg-teal-50 text-teal-700',
  };
  const label = { keluarga: 'Keluarga', teman: 'Teman', kolega: 'Kolega' }[kind] || 'Keluarga';
  return <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', map[kind] || map.keluarga)}>{label}</span>;
};
