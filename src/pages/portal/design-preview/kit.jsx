import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Database, Inbox, X } from 'lucide-react';

// Komponen dasar sistem desain Kaffah (gaya di kx.css). Dipakai ulang oleh semua layar pratinjau.
export const cx = (...a) => a.filter(Boolean).join(' ');

export const OverlayCtx = createContext(null);

export const Card = ({ className, children, as: Tag = 'section', ...p }) => <Tag className={cx('kx-card', className)} {...p}>{children}</Tag>;

export const CardHead = ({ icon: Icon, title, sub, action }) => (
  <div className="kx-card-head">
    {Icon && <span className="ic"><Icon size={18} strokeWidth={2} aria-hidden="true" /></span>}
    <div className="sp"><h3>{title}</h3>{sub && <p className="t-sm t-2" style={{ marginTop: 2 }}>{sub}</p>}</div>
    {action}
  </div>
);

export const Btn = ({ variant, size, block, icon: Icon, children, className, ...p }) => (
  <button type="button" className={cx('kx-btn', variant, size, block && 'block', className)} {...p}>
    {Icon && <Icon size={size === 'sm' ? 16 : 18} aria-hidden="true" />}{children}
  </button>
);

export const IconBtn = ({ icon: Icon, label, children, ...p }) => (
  <button type="button" className="kx-ibtn" aria-label={label} title={label} {...p}><Icon size={20} aria-hidden="true" />{children}</button>
);

export const Pill = ({ tone, children, icon: Icon }) => <span className={cx('kx-pill', tone)}>{Icon && <Icon size={12} aria-hidden="true" />}{children}</span>;

export const Progress = ({ value, tone, label }) => (
  <div className={cx('kx-bar', tone)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-label={label}>
    <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
);

export const Avatar = ({ name, src, size, navy }) => (
  <span className={cx('kx-avatar', size, navy && 'navy')} aria-hidden="true">
    {src ? <img src={src} alt="" /> : (name || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
  </span>
);

export const Segmented = ({ value, onChange, options, label }) => (
  <div className="kx-seg" role="tablist" aria-label={label}>
    {options.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)}>{l}</button>)}
  </div>
);

export const Tabs = ({ value, onChange, options, label }) => (
  <div className="kx-tabs" role="tablist" aria-label={label}>
    {options.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)}>{l}</button>)}
  </div>
);

export const Chip = ({ on, onClick, children, icon: Icon }) => (
  <button type="button" className="kx-chip" aria-pressed={!!on} onClick={onClick}>{Icon && <Icon size={14} aria-hidden="true" />}{children}</button>
);

// Penanda sumber data (RPC) yang dipakai sebuah blok.
export const Source = ({ fn }) => <span className="kx-src"><Database size={11} aria-hidden="true" />{fn}</span>;

// Keadaan kosong. Bila `source` diberikan, sumber datanya disebut terang-terangan (tanpa nilai karangan).
export const Empty = ({ icon: Icon = Inbox, title, text, source, action }) => (
  <div className="kx-empty">
    <span className="ic"><Icon size={20} aria-hidden="true" /></span>
    <h4>{title}</h4>
    {text && <p className="t-sm t-2" style={{ maxWidth: 380 }}>{text}</p>}
    {source && <Source fn={source} />}
    {action}
  </div>
);

export const Skeleton = ({ h = 16, w = '100%', r }) => <div className="kx-skel" style={{ height: h, width: w, borderRadius: r }} aria-hidden="true" />;

export const Note = ({ tone, icon: Icon, children }) => (
  <div className={cx('kx-note', tone)} role="note">{Icon && <Icon size={18} aria-hidden="true" />}<div>{children}</div></div>
);

export const Field = ({ label, children, hint }) => (
  <div className="kx-field"><label>{label}</label>{children}{hint && <p className="t-xs t-2" style={{ marginTop: 6 }}>{hint}</p>}</div>
);

// Dropdown sederhana yang bisa dioperasikan keyboard (panah, Enter, Escape).
export const Dropdown = ({ value, onChange, options, label, icon: Icon }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  const cur = options.find(([k]) => k === value);
  return (
    <div className="kx-dd" ref={ref}>
      <button type="button" className="kx-dd-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)}>
        {Icon && <Icon size={16} aria-hidden="true" />}<span className="sp trunc">{cur?.[1] || label}</span><ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="kx-dd-menu" role="listbox">
          {options.map(([k, l]) => (
            <button key={k} role="option" aria-selected={k === value} onClick={() => { onChange(k); setOpen(false); }}>
              <span className="sp">{l}</span>{k === value && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// Sheet / dialog: dirender ke lapisan di dalam bingkai perangkat, bukan ke body, supaya ikut ukuran viewport pratinjau.
export const Sheet = ({ open, onClose, title, children }) => {
  const root = useContext(OverlayCtx);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, onClose]);
  if (!open || !root) return null;
  return createPortal(
    <div className="kx-scrim" onClick={onClose}>
      <div className="kx-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="kx-sheet-head"><h2 className="sp">{title}</h2><button type="button" className="kx-ibtn" aria-label="Tutup" onClick={onClose}><X size={20} /></button></div>
        {children}
      </div>
    </div>, root);
};

export const Ring = ({ value, total, size = 84, stroke = 8, label, text }) => {
  const r = (size - stroke) / 2; const C = 2 * Math.PI * r; const pct = total ? value / total : 0;
  return (
    <svg className="kx-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label || `${value} dari ${total}`}>
      <circle className="bg" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
      <circle className="fg" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ "--c": C }} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fontSize={size * (text ? 0.24 : 0.26)}>{text ?? `${value}/${total}`}</text>
    </svg>
  );
};

export const useWidth = () => {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    setW(ref.current.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
};
