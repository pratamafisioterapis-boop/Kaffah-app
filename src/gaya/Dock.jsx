import React, { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
const W = ['#7f7a9c,#5a5478', '#ffffff,#eceaf0', '#d8b48a,#b98d5e', '#b98f9b,#946876', '#8a94ab,#626d87', '#e0c795,#c0a068', '#a3a5ae,#73757f', '#c99a80,#a47257', '#b5a58f,#8c7b63', '#9d93b8,#756a94', '#ba8d8d,#946464', '#ccae8c,#a88761', '#a98fa8,#826881', '#a5a0b2,#79738a', '#7d7b85,#4d4b55'];
export const warna = (i) => { const [a, b] = W[i % W.length].split(','); return { background: `linear-gradient(180deg, ${a}, ${b})`, color: i % W.length === 1 ? '#5a5478' : '#fff' }; };
// Warna tetap tiap menu (bagian akhir alamat), dipakai menu bawah, menu HP, dan tombol cepat di beranda. Settings dan Keluar sengaja netral.
const NADA = { therapist: 'toska', booking: 'biru', 'pasca-operasi': 'oranye', patients: 'ungu', appointments: 'ungu', records: 'hijau', 'home-program': 'oranye', 'medical-records': 'toska', 'soap-templates': 'toska', leave: 'oranye', 'anatomi-3d': 'ungu', 'analisis-gerak': 'toska', remuneration: 'oranye', 'drive-upload': 'biru', 'review-latihan': 'hijau', 'ilustrasi-latihan': 'oranye', 'clinara-pasien': 'hijau', decrees: 'ungu' };
export const nada = (path) => NADA[String(path || '').replace(/\/$/, '').split('/').pop()];
export const MenuBar = ({ clinic, nama }) => { const [t, setT] = useState(new Date()); useEffect(() => { const x = setInterval(() => setT(new Date()), 15000); return () => clearInterval(x); }, []);
  return (<div className="mk-bar"><b>{clinic}</b><span>Akun terapis</span><span className="mk-kanan">{nama}</span><span>{new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }).format(t)}</span><b>{String(t.getHours()).padStart(2, '0')}.{String(t.getMinutes()).padStart(2, '0')}</b></div>); };
export const Dock = ({ items, iconFor, isActive, go, onLogout }) => (
  <nav className="mk-dock" aria-label="Menu utama">
    {items.map((it, i) => { const I = iconFor(it); const a = !it.onClick && isActive(it); return (<button key={it.label} type="button" onClick={() => go(it)} data-nada={nada(it.path)} aria-label={it.label} aria-current={a ? 'page' : undefined}><span className="mk-tip">{it.label}</span><span className="mk-ik" style={warna(i)}><I /></span></button>); })}
    <hr /><button type="button" onClick={onLogout} aria-label="Keluar Aplikasi"><span className="mk-tip">Keluar</span><span className="mk-ik" style={{ background: 'linear-gradient(180deg,#f6f4f8,#d9d5e0)', color: '#c23a4a' }}><LogOut /></span></button>
  </nav>);
