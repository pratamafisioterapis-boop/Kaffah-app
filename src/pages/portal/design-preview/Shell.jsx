import React from 'react';
import { ArrowLeft, Bell, CalendarPlus, ChevronRight, ClipboardList, Dumbbell, Home, MessageCircle, Settings, TrendingUp, User } from 'lucide-react';
import { Avatar, Btn, Card, IconBtn, Pill, Ring, useWidth } from './kit';
import { MAIN_NAV, PAGES } from './registry';
import { buildNotifications, daysUntil, fmtDate, fmtTime, shortName } from './data';
import { TherapistCard } from './screens-care';

const ICONS = { home: Home, progress: TrendingUp, program: Dumbbell, complaint: ClipboardList, chat: MessageCircle };
const PARENT = { exercise: 'program', video: 'exercise', timer: 'exercise', feedback: 'program', booking: 'home', therapist: 'home', 'booking-confirm': 'home', education: 'home', states: 'home', profile: 'home', notifications: 'home', settings: 'home' };
const NO_CTX = ['auth', 'chat', 'timer', 'states'];

export class Guard extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidUpdate(p) { if (p.k !== this.props.k && this.state.err) this.setState({ err: null }); }
  render() {
    if (this.state.err) return <div className="kx-card" role="alert"><h3>Layar ini gagal ditampilkan</h3><p className="t-sm t-2" style={{ marginTop: 6 }}>{String(this.state.err.message || this.state.err)}</p></div>;
    return this.props.children;
  }
}

const ContextPanel = ({ c, id }) => {
  const h = c.data.home;
  if (!h) return null;
  if (id === 'chat') return <TherapistCard c={c} />;
  const na = h.next_appointment; const total = (c.data.program || []).length || h.program_total || 0;
  return (
    <>
      <div><p className="t-over">Sesi berikutnya</p>
        {na ? (<Card className="tint flat" style={{ marginTop: 10 }}><b className="t-body" style={{ display: 'block' }}>{fmtDate(na.appointment_date, { weekday: 'long', day: 'numeric', month: 'long' })}</b><p className="t-sm t-2">{fmtTime(na.appointment_date)} · {daysUntil(na.appointment_date)}{na.therapist ? ` · ${shortName(na.therapist)}` : ''}</p></Card>)
          : <p className="t-sm t-2" style={{ marginTop: 10 }}>Belum ada jadwal.</p>}
        {c.canBook && <Btn variant="line" block size="sm" icon={CalendarPlus} style={{ marginTop: 10 }} onClick={() => c.nav('booking')}>Booking jadwal</Btn>}
      </div>
      {total > 0 && <div><p className="t-over">Latihan hari ini</p><div className="row" style={{ marginTop: 10 }}><Ring value={c.doneCount} total={total} size={56} stroke={6} /><div className="sp"><b className="t-body" style={{ display: 'block' }}>{total - c.doneCount === 0 ? 'Semua selesai' : `${total - c.doneCount} tersisa`}</b><button className="t-sm" style={{ color: 'var(--blue)', fontWeight: 600 }} onClick={() => c.nav('program')}>Buka program</button></div></div></div>}
      {h.latest_note && <div><p className="t-over">Catatan terapis</p><p className="t-sm" style={{ marginTop: 10, lineHeight: '20px' }}>“{h.latest_note}”</p></div>}
      <div><p className="t-over">Terapis</p><div className="row" style={{ marginTop: 10 }}><Avatar name={shortName(h.therapist)} navy size="sm" /><span className="t-sm sp">{h.therapist ? shortName(h.therapist) : '–'}</span></div></div>
    </>
  );
};

// Cangkang aplikasi di dalam bingkai: sidebar (desktop), rail (tablet), bottom nav (mobile). Layout mengikuti lebar bingkai.
export const PortalShell = ({ c, route, branding, setOverlay, children }) => {
  const [ref, w] = useWidth();
  const bp = w === 0 ? 'lg' : w < 640 ? 'sm' : w < 1024 ? 'md' : w < 1280 ? 'lg' : 'xl';
  const page = PAGES[route.id]; const activeNav = page?.nav;
  const h = c.data.home; const notes = buildNotifications(c.data, c.doneCount);
  const parent = PARENT[route.id];
  const name = branding?.clinic_name || h?.clinic?.name || 'Klinik';
  const ctxOn = bp === 'xl' && !NO_CTX.includes(route.id) && h;
  const chat = route.id === 'chat';
  const badge = (k) => (k === 'chat' && h?.unread_messages > 0 ? h.unread_messages : 0);
  const side = [['notifications', 'Notifikasi', Bell], ['profile', 'Profil', User], ['settings', 'Pengaturan', Settings]];
  return (
    <div className="kx-app" data-bp={bp} ref={ref}>
      {bp !== 'sm' && (
        <nav className="kx-side" aria-label="Menu utama">
          <div className="kx-brand"><span className="mk">{branding?.logo_url ? <img src={branding.logo_url} alt="" /> : name[0]}</span><span className="tx"><b className="t-body trunc" style={{ display: 'block', maxWidth: 160 }}>{name}</b><span className="t-xs t-2">Portal pasien</span></span></div>
          {MAIN_NAV.map(([id, label]) => { const I = ICONS[id]; const n = badge(id); return (
            <button key={id} className="kx-nav" aria-current={activeNav === id ? 'page' : undefined} onClick={() => c.nav(id)}><I size={20} /><span>{label}</span>{n > 0 && <span className="bd">{n}</span>}</button>); })}
          <span className="grow" /><div className="t-over lbl">Akun</div>
          {side.map(([id, label, I]) => (<button key={id} className="kx-nav" aria-current={route.id === id ? 'page' : undefined} onClick={() => c.nav(id)}><I size={20} /><span>{label}</span>{id === 'notifications' && notes.length > 0 && bp !== 'md' && <span className="bd">{notes.length}</span>}</button>))}
        </nav>
      )}
      <div className="kx-col">
        <header className="kx-top">
          {parent ? <IconBtn icon={ArrowLeft} label="Kembali" onClick={() => c.nav(parent)} />
            : bp === 'sm' && <span className="kx-brand" style={{ padding: 0 }}><span className="mk">{branding?.logo_url ? <img src={branding.logo_url} alt="" /> : name[0]}</span></span>}
          <h2 className="sp trunc">{route.id === 'home' && bp === 'sm' ? name : bp === 'sm' ? (page?.short || page?.title) : page?.title}</h2>
          {bp === 'sm' && c.canBook && !parent && <IconBtn icon={CalendarPlus} label="Booking jadwal" onClick={() => c.nav('booking')} />}
          <IconBtn icon={Bell} label="Notifikasi" onClick={() => c.nav('notifications')}>{notes.length > 0 && <span className="dot" />}</IconBtn>
          <button className="kx-ibtn" aria-label="Profil" onClick={() => c.nav('profile')}><Avatar name={h?.first_name} size="sm" navy /></button>
        </header>
        <div className="kx-shell">
          <main className={`kx-main${chat ? ' fill' : ''}`} ref={c.mainRef} id="kx-main">
            <div className="kx-page">{children}</div>
          </main>
          {ctxOn && <aside className="kx-ctx" aria-label="Informasi pendamping"><ContextPanel c={c} id={route.id} /></aside>}
        </div>
        {bp === 'sm' && (
          <nav className="kx-tab" aria-label="Menu utama">
            {MAIN_NAV.map(([id, label]) => { const I = ICONS[id]; const n = badge(id); return (
              <button key={id} aria-current={activeNav === id ? 'page' : undefined} onClick={() => c.nav(id)}><I size={22} /><span>{label}</span>{n > 0 && <span className="bd">{n}</span>}</button>); })}
          </nav>
        )}
      </div>
      <div ref={setOverlay} style={{ position: 'absolute', inset: 0, zIndex: 60, pointerEvents: 'none' }} className="kx-overlay" />
      {c.toast && <div className="kx-toast" role="status">{c.toast}</div>}
    </div>
  );
};
