import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { portalApi, loadSession, saveSession, clearSession, rememberPortal } from '@/lib/patientPortal';
import { isStandalone, setPortalManifest, requestPersistentStorage } from '@/lib/portalPwa';
import { loadFontStylesheet } from '@/lib/loadFont';
import './kx.css';
import { Btn, OverlayCtx, Skeleton, useWidth } from './kit';
import { usePreviewData, useExerciseMedia } from './data';
import { PAGES } from './registry';
import { Guard, PortalShell } from './Shell';
import { HomeScreen, ProgressScreen } from './screens-main';
import { EducationScreen, ExerciseScreen, FeedbackScreen, ProgramScreen, TimerScreen, VideoScreen } from './screens-exercise';
import { BookingScreen, ChatScreen, ComplaintScreen } from './screens-care';
import { AuthScreen, NotificationsScreen, ProfileScreen, SettingsScreen } from './screens-account';

// Portal pasien produksi: /p/<token>. Tampilan "Modern Clinical Minimalism" dengan data dan aksi nyata
// (semua lewat portalApi / RPC portal_* yang sama; tidak ada simulasi).
const FONTS = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
const BLOCK_REASONS = {
  invalid: 'Tautan ini tidak dikenali. Minta tautan baru dari klinik Anda.',
  locked: 'Tautan terkunci karena terlalu banyak salah tanggal lahir. Hubungi klinik untuk membukanya.',
  disabled: 'Akses tautan ini dinonaktifkan oleh klinik. Hubungi klinik.',
  expired: 'Tautan ini sudah kedaluwarsa. Minta tautan baru dari klinik.',
};
const SCREENS = { home: HomeScreen, progress: ProgressScreen, program: ProgramScreen, exercise: ExerciseScreen, video: VideoScreen, timer: TimerScreen, feedback: FeedbackScreen, complaint: ComplaintScreen, chat: ChatScreen, booking: BookingScreen, education: EducationScreen, notifications: NotificationsScreen, profile: ProfileScreen, settings: SettingsScreen };

// Tinggi layar yang benar-benar terlihat (Samsung Internet salah menghitung 100dvh saat bilah alamat bergeser).
const useViewportHeight = () => {
  useEffect(() => {
    const root = document.documentElement;
    const fit = () => { root.style.setProperty('--pp-h', `${Math.round(window.visualViewport?.height || window.innerHeight)}px`); if (window.scrollY) window.scrollTo(0, 0); };
    fit();
    const vv = window.visualViewport;
    window.addEventListener('resize', fit); window.addEventListener('orientationchange', fit); vv?.addEventListener('resize', fit);
    root.classList.add('pp-lock');
    return () => { window.removeEventListener('resize', fit); window.removeEventListener('orientationchange', fit); vv?.removeEventListener('resize', fit); root.classList.remove('pp-lock'); root.style.removeProperty('--pp-h'); };
  }, []);
};

const Frame = ({ children }) => <div className="kx" style={{ height: 'var(--pp-h, 100dvh)', overflow: 'hidden' }}>{children}</div>;

const PortalApp = () => {
  const { token } = useParams();
  const [phase, setPhase] = useState('loading'); // loading | retry | blocked | gate | app
  const [branding, setBranding] = useState(null); const [blocked, setBlocked] = useState('invalid');
  const [session, setSession] = useState(null); const [notice, setNotice] = useState(''); const [attempt, setAttempt] = useState(0);
  useEffect(() => { loadFontStylesheet('kx-fonts', FONTS); }, []);
  useViewportHeight();

  const backToGate = useCallback((msg) => { clearSession(token); setSession(null); setNotice(msg || ''); setPhase('gate'); }, [token]);
  const onInvalid = useCallback(() => backToGate('Sesi Anda berakhir. Masukkan tanggal lahir lagi.'), [backToGate]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const b = await portalApi.branding(token);
        if (!alive) return;
        if (b.status === 'invalid') { setBlocked('invalid'); setPhase('blocked'); return; }
        setBranding(b);
        if (b.status !== 'active') { setBlocked(b.status); setPhase('blocked'); return; }
        let saved = loadSession(token);
        // Aplikasi terpasang dibuka pertama kali dengan kode serah-terima (?h=): tukar jadi sesi tanpa tanggal lahir.
        const qs = new URLSearchParams(window.location.search); const code = qs.get('h');
        if (code || qs.has('src')) { qs.delete('h'); qs.delete('src'); const rest = qs.toString(); window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`); }
        if (!saved && code) {
          try { const r = await portalApi.redeemHandoff(token, code); if (r?.ok && r.session) { saveSession(token, r.session); saved = r.session; requestPersistentStorage(); } } catch { /* lanjut ke layar tanggal lahir */ }
          if (!alive) return;
        }
        if (!saved) { setPhase('gate'); return; }
        try { await portalApi.home(saved); if (!alive) return; setSession(saved); setPhase('app'); }
        // Hanya sesi yang benar-benar tidak berlaku yang dihapus; gangguan jaringan tidak boleh mengeluarkan pasien.
        catch (e) { if (!alive) return; if (e.sessionInvalid) { clearSession(token); setPhase('gate'); } else setPhase('retry'); }
      } catch { if (alive) setPhase('retry'); }
    })();
    return () => { alive = false; };
  }, [token, attempt]);

  // Manifest aplikasi mengikuti tautan ini; saat sesi aktif dan belum terpasang, sertakan kode serah-terima.
  useEffect(() => {
    if (!branding) return undefined;
    let alive = true;
    const base = { token, name: branding.clinic_name, color: branding.brand_color };
    setPortalManifest(base);
    if (phase === 'app' && session && !isStandalone()) portalApi.issueHandoff(session).then((code) => { if (alive && code) setPortalManifest({ ...base, handoff: code }); }).catch(() => {});
    return () => { alive = false; };
  }, [branding, token, phase, session]);

  const verify = async (dob) => {
    try { const res = await portalApi.verify(token, dob); if (res.ok) { saveSession(token, res.session); setSession(res.session); setNotice(''); requestPersistentStorage(); setPhase('app'); } return res; }
    catch { return { ok: false, reason: 'error' }; }
  };

  const head = <Helmet><title>{branding?.clinic_name ? `${branding.clinic_name} · Clinara` : 'Clinara'}</title><meta name="robots" content="noindex,nofollow" /></Helmet>;
  if (phase === 'loading') return <Frame>{head}<div style={{ padding: 32, maxWidth: 480, margin: '0 auto' }} className="stack"><Skeleton h={28} w="60%" /><Skeleton h={120} r={18} /></div></Frame>;
  if (phase === 'retry') return <Frame>{head}<div style={{ padding: 48, textAlign: 'center' }}><h2>Belum bisa terhubung</h2><p className="t-body t-2" style={{ margin: '8px 0 16px' }}>Periksa koneksi internet Anda. Data Anda tetap aman tersimpan.</p><Btn onClick={() => { setPhase('loading'); setAttempt((n) => n + 1); }}>Coba lagi</Btn></div></Frame>;
  if (phase === 'blocked') return <Frame>{head}<div style={{ padding: 48, textAlign: 'center' }}><h2>Tautan tidak bisa dipakai</h2><p className="t-body t-2" style={{ marginTop: 8 }}>{BLOCK_REASONS[blocked] || BLOCK_REASONS.invalid}</p></div></Frame>;
  if (phase === 'gate') return <Frame>{head}<Gate branding={branding} verify={verify} notice={notice} /></Frame>;
  return <Frame>{head}<Portal token={token} session={session} branding={branding} onInvalid={onInvalid} backToGate={backToGate} /></Frame>;
};

const Gate = ({ branding, verify, notice }) => {
  const [ref, w] = useWidth();
  return (
    <div className="kx" style={{ height: '100%', overflow: 'auto' }}>
      <div className="kx-app" ref={ref} data-bp={w && w < 640 ? 'sm' : w < 1024 ? 'md' : 'xl'} style={{ minHeight: '100%', height: 'auto', display: 'block' }}>
        <AuthScreen live branding={branding} onVerify={verify} notice={notice} />
      </div>
    </div>
  );
};

const Portal = ({ token, session, branding, onInvalid, backToGate }) => {
  const { data, status, reload } = usePreviewData(session, onInvalid, portalApi);
  const media = useExerciseMedia(session, data.program, portalApi);
  const [route, setRoute] = useState({ id: 'home' });
  const [localDone, setLocalDone] = useState({});
  const [toast, setToast] = useState(''); const [overlay, setOverlay] = useState(null);
  const mainRef = useRef(null); const toastT = useRef(null);

  const flash = useCallback((m) => { setToast(m); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 2200); }, []);
  const nav = useCallback((id, extra = {}) => { setRoute({ id: PAGES[id] ? id : 'home', ...extra }); mainRef.current?.scrollTo({ top: 0, behavior: 'auto' }); }, []);
  useEffect(() => { rememberPortal(token); }, [token]);

  // Beranda disegarkan berkala (lencana pesan, jadwal); chat dibaca ulang saat dibuka.
  useEffect(() => { const t = setInterval(() => reload('home'), 30000); return () => clearInterval(t); }, [reload]);
  useEffect(() => { if (route.id !== 'chat') return undefined; reload('messages'); const t = setInterval(() => reload('messages'), 15000); return () => clearInterval(t); }, [route.id, reload]);

  const isDone = useCallback((e) => (localDone[e.exercise_id] ?? e.done_today) === true, [localDone]);
  const doneCount = (data.program || []).filter(isDone).length;
  const feedbackList = data.feedback || []; const messageList = data.messages || [];

  const guard = (e, fallback) => { if (e.sessionInvalid) onInvalid(); else flash(fallback); return false; };
  const act = useMemo(() => ({
    toggleExercise: async (id, done, secs = null, fb = null) => {
      try { await portalApi.logExercise(session, id, done, secs, fb); } catch (e) { return guard(e, 'Gagal menyimpan. Coba lagi.'); }
      setLocalDone((m) => ({ ...m, [id]: done })); reload(['program', 'home']);
      flash(done ? 'Latihan dicatat selesai' : 'Tanda selesai dibatalkan'); return true;
    },
    submitFeedback: async (vas, tags, message) => {
      try { await portalApi.submitFeedback(session, vas, tags, message); } catch (e) { return guard(e, e.message || 'Gagal mengirim.'); }
      reload('feedback'); return true;
    },
    sendMessage: async (body) => {
      try { await portalApi.sendMessage(session, body); } catch (e) { return guard(e, e.message || 'Gagal mengirim.'); }
      reload('messages'); return true;
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [session, reload, flash]);

  const logout = async () => { try { await portalApi.logout(session); } catch { /* tetap keluar di perangkat ini */ } backToGate('Anda sudah keluar dari perangkat ini.'); };
  const c = { live: true, session, onInvalid, logout, data, status, reload, media, nav, route, act, flash, isDone, doneCount, feedbackList, messageList, toast, mainRef, canBook: data.features?.booking_enabled === true };
  const page = PAGES[route.id]; const Screen = SCREENS[page.screen] || HomeScreen;
  return (
    <OverlayCtx.Provider value={overlay}>
      <Guard k={route.id}>
        <PortalShell c={c} route={route} branding={branding} setOverlay={setOverlay}>
          <Guard k={route.id + (route.ex || '')}><Screen key={route.id + (route.ex || '')} c={c} params={page.params} token={token} branding={branding} /></Guard>
        </PortalShell>
      </Guard>
    </OverlayCtx.Provider>
  );
};

export default PortalApp;
