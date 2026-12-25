import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ClipboardList, Dumbbell, Home, LogOut, MessageCircle, Play, TrendingUp } from 'lucide-react';
import { initials } from './data';

const MENU = [['home', 'Beranda', Home], ['prog', 'Progres', TrendingUp], ['lat', 'Latihan', Play], ['kel', 'Keluhan', ClipboardList], ['chat', 'Chat', MessageCircle]];
// Tablet (tegak dan mendatar) dan komputer. HP yang direbahkan tetap memakai tampilan HP. Syarat ini harus sama dengan lebar.css.
const LEBAR = '(min-width:700px) and (min-height:500px),(min-width:960px)';
const useLebar = () => {
  const [ya, setYa] = useState(() => window.matchMedia(LEBAR).matches);
  useEffect(() => { const m = window.matchMedia(LEBAR), f = () => setYa(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return ya;
};
const Baru = ({ n }) => (n > 0 ? <em aria-label={`${n} pesan baru`}>{n}</em> : null);

const Akun = ({ nama, klinik, keluar, teksKeluar }) => {
  const [buka, setBuka] = useState(false), ref = useRef(null);
  useEffect(() => {
    if (!buka) return undefined;
    const luar = (e) => { if (!ref.current?.contains(e.target)) setBuka(false); }, esc = (e) => { if (e.key === 'Escape') { setBuka(false); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', luar); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', luar); document.removeEventListener('keydown', esc); };
  }, [buka]);
  return (
    <div className="akun" ref={ref}>
      <button type="button" className="akun-b" aria-label="Akun" aria-expanded={buka} onClick={() => setBuka((b) => !b)}><span className="av">{initials(String(nama || '').replace(/^(bapak|ibu|pak|bu|kakak|kak|mas|mbak|adik|dik|an\.?|tn\.?|ny\.?|nn\.?)\s+/i, '')) || 'P'}</span><ChevronDown size={18} aria-hidden="true" /></button>
      {buka && <div className="akun-i"><b>{nama}</b>{klinik && <span>{klinik}</span>}<button type="button" onClick={() => { setBuka(false); keluar(); }}><LogOut size={18} aria-hidden="true" />{teksKeluar}</button></div>}
    </div>
  );
};

/** HP: menu bawah. Layar lebar: ikon di kanan atas, ditambah Buat jadwal dan akun. */
const Menu = ({ tab, go, home, booking, tutupi, keluar, teksKeluar }) => {
  const lebar = useLebar(), baru = tab === 'chat' ? 0 : home.unread_messages, inert = tutupi ? '' : undefined;
  if (lebar) {
    const isi = MENU.map((m) => (m[0] === 'lat' ? ['lat', 'Latihan', Dumbbell] : m)); if (booking) isi.push(['jad', 'Buat jadwal', CalendarDays]);
    return (
      <nav className="menu-l" aria-label="Menu" inert={inert}>
        <div className="menu-i"><span className="pil" style={{ '--n': isi.findIndex((m) => m[0] === tab) }} aria-hidden="true" />
          {isi.map(([k, l, I]) => <button type="button" key={k} aria-label={l} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}><I size={23} strokeWidth={1.9} aria-hidden="true" /><small aria-hidden="true">{l}</small>{k === 'chat' && <Baru n={baru} />}</button>)}</div>
        <Akun nama={home.first_name} klinik={home.clinic?.name} keluar={keluar} teksKeluar={teksKeluar} />
      </nav>
    );
  }
  const aktif = tab === 'jad' ? 'home' : tab, nomor = MENU.findIndex((m) => m[0] === aktif);
  return (
    <nav className="menu" aria-label="Menu" inert={inert}>
      <span className={`pil${aktif === 'lat' ? ' hilang' : ''}`} style={{ transform: `translateX(${nomor * 100}%)` }} aria-hidden="true" />
      {MENU.map(([k, l, I]) => <button type="button" key={k} className={k === 'lat' ? 'tengah' : ''} aria-current={aktif === k ? 'page' : undefined} aria-label={k === 'lat' ? 'Latihan' : undefined} onClick={() => go(k)}>{k === 'lat' ? <i><I size={21} fill="currentColor" /></i> : <><I size={21} strokeWidth={2} /><span>{l}</span></>}{k === 'chat' && <Baru n={baru} />}</button>)}
    </nav>
  );
};
export default Menu;
