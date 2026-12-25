import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ArrowLeft, Database, Maximize2, Monitor, Smartphone, Tablet, ShieldAlert, Info } from 'lucide-react';
import { portalApi, loadSession, saveSession, clearSession } from '@/lib/patientPortal';
import { loadFontStylesheet } from '@/lib/loadFont';
import './kx.css';
import { Btn, OverlayCtx, Pill, Segmented, Skeleton, useWidth } from './kit';
import { SOURCES, usePreviewData, useExerciseMedia } from './data';
import { DEMO_TOKEN, demoApi, demoBranding } from './demoData';
import { GROUPS, PAGES } from './registry';
import { Guard, PortalShell } from './Shell';
import { HomeScreen, ProgressScreen } from './screens-main';
import { EducationScreen, ExerciseScreen, FeedbackScreen, ProgramScreen, TimerScreen, VideoScreen } from './screens-exercise';
import { BookingScreen, ChatScreen, ComplaintScreen } from './screens-care';
import { AuthScreen, NotificationsScreen, ProfileScreen, SettingsScreen, StatesScreen } from './screens-account';

// Pratinjau desain portal pasien: /p/<token>/design-preview
// Terpisah dari /p/<token> produksi. Memakai sesi pasien yang sah (portal_verify) dan hanya MEMBACA lewat portalApi yang sama.
// Aksi tulis (centang latihan, laporan keluhan, chat) disimulasikan di memori; booking selalu simulasi.
const FONTS = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
const BLOCK_REASONS = {
  invalid: 'Token pada alamat ini tidak dikenali server. Salin token dari tautan portal pasien yang sebenarnya (alamat /p/xxxx yang dikirim klinik).',
  locked: 'Tautan terkunci karena terlalu banyak salah tanggal lahir. Buka kuncinya dari menu tautan portal pasien.',
  disabled: 'Akses tautan ini dinonaktifkan oleh klinik. Aktifkan lagi atau buat tautan baru.',
  expired: 'Tautan ini sudah kedaluwarsa. Buat tautan baru.',
};
const DEVICES = { mobile: { label: 'Mobile', w: 390, h: 844, Icon: Smartphone }, tablet: { label: 'Tablet', w: 768, h: 1024, Icon: Tablet }, desktop: { label: 'Desktop', w: 1440, h: 900, Icon: Monitor } };
const SCREENS = { home: HomeScreen, progress: ProgressScreen, program: ProgramScreen, exercise: ExerciseScreen, video: VideoScreen, timer: TimerScreen, feedback: FeedbackScreen, complaint: ComplaintScreen, chat: ChatScreen, booking: BookingScreen, education: EducationScreen, notifications: NotificationsScreen, profile: ProfileScreen, settings: SettingsScreen, states: StatesScreen };

const DesignPreviewPage = () => {
  const { token } = useParams();
  const [phase, setPhase] = useState('loading'); // loading | retry | blocked | gate | app
  const [branding, setBranding] = useState(null); const [blocked, setBlocked] = useState('invalid');
  const [session, setSession] = useState(null); const [notice, setNotice] = useState('');
  const demo = token === DEMO_TOKEN;
  useEffect(() => { loadFontStylesheet('kx-fonts', FONTS); }, []);

  const backToGate = useCallback((msg) => { clearSession(token); setSession(null); setNotice(msg || ''); setPhase('gate'); }, [token]);
  const onInvalid = useCallback(() => backToGate('Sesi Anda berakhir. Masukkan tanggal lahir lagi.'), [backToGate]);

  useEffect(() => {
    if (demo) { setBranding(demoBranding); setSession('demo'); setPhase('app'); return undefined; }
    let alive = true;
    (async () => {
      try {
        const b = await portalApi.branding(token);
        if (!alive) return;
        if (b.status === 'invalid') { setBlocked('invalid'); setPhase('blocked'); return; }
        setBranding(b);
        if (b.status !== 'active') { setBlocked(b.status); setPhase('blocked'); return; }
        const saved = loadSession(token);
        if (!saved) { setPhase('gate'); return; }
        try { await portalApi.home(saved); if (!alive) return; setSession(saved); setPhase('app'); }
        catch (e) { if (!alive) return; if (e.sessionInvalid) { clearSession(token); setPhase('gate'); } else setPhase('retry'); }
      } catch { if (alive) setPhase('retry'); }
    })();
    return () => { alive = false; };
  }, [token, demo]);

  const verify = async (dob) => {
    try { const res = await portalApi.verify(token, dob); if (res.ok) { saveSession(token, res.session); setSession(res.session); setNotice(''); setPhase('app'); } return res; }
    catch { return { ok: false, reason: 'error' }; }
  };

  const head = <Helmet><title>Pratinjau desain · Portal pasien</title><meta name="robots" content="noindex,nofollow" /></Helmet>;
  const full = (children) => <div className="kx kg" style={{ display: 'block', height: '100dvh' }}>{head}{children}</div>;
  if (phase === 'loading') return full(<div style={{ padding: 32, maxWidth: 480, margin: '0 auto' }} className="kx stack"><Skeleton h={28} w="60%" /><Skeleton h={120} r={18} /></div>);
  if (phase === 'retry') return full(<div className="kx" style={{ padding: 48, textAlign: 'center' }}><h2>Belum bisa terhubung</h2><p className="t-body t-2" style={{ margin: '8px 0 16px' }}>Periksa koneksi internet Anda.</p><Btn onClick={() => window.location.reload()}>Coba lagi</Btn></div>);
  if (phase === 'blocked') return full(<div className="kx" style={{ padding: 48, textAlign: 'center' }}><h2>Tautan tidak bisa dipakai</h2><p className="t-body t-2" style={{ marginTop: 8 }}>{BLOCK_REASONS[blocked] || BLOCK_REASONS.invalid}</p><p className="t-xs t-2" style={{ marginTop: 16 }}>Alamat pratinjau: <code>/p/&lt;token-dari-tautan-pasien&gt;/design-preview</code>. Ganti bagian token dengan kode asli (tanpa tanda &lt; &gt;). Status dari server: <b>{blocked}</b></p></div>);
  if (phase === 'gate') return full(<LiveGate branding={branding} verify={verify} notice={notice || 'Masuk dengan tanggal lahir pasien untuk membuka pratinjau dengan data asli.'} />);
  return <Gallery token={token} session={session} branding={branding} onInvalid={onInvalid} head={head} demo={demo} />;
};

// Gerbang login sungguhan (portal_verify) dengan tata letak mengikuti lebar jendela.
const LiveGate = ({ branding, verify, notice }) => {
  const [ref, w] = useWidth();
  return (
    <div className="kx" style={{ height: '100dvh', overflow: 'auto' }}>
      <div className="kx-app" ref={ref} data-bp={w && w < 640 ? 'sm' : w < 1024 ? 'md' : 'xl'} style={{ minHeight: '100%', height: 'auto', display: 'block' }}>
        <AuthScreen live branding={branding} onVerify={verify} notice={notice} />
      </div>
    </div>
  );
};

const Gallery = ({ token, session, branding, onInvalid, head, demo }) => {
  const api = demo ? demoApi : portalApi;
  const { data, status, reload } = usePreviewData(session, onInvalid, api);
  const media = useExerciseMedia(session, data.program, api);
  const [route, setRoute] = useState({ id: 'home' });
  const [device, setDevice] = useState('desktop'); const [fit, setFit] = useState(true); const [showData, setShowData] = useState(false);
  const [live, setLive] = useState(false); const [confirmLive, setConfirmLive] = useState(false);
  const [localDone, setLocalDone] = useState({}); const [localFb, setLocalFb] = useState([]); const [localMsgs, setLocalMsgs] = useState([]);
  const [toast, setToast] = useState(''); const [overlay, setOverlay] = useState(null);
  const mainRef = useRef(null); const stageRef = useRef(null); const [stage, setStage] = useState({ w: 1000, h: 700 });
  const toastT = useRef(null);

  useEffect(() => {
    if (!stageRef.current) return undefined;
    const ro = new ResizeObserver(([e]) => setStage({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(stageRef.current); return () => ro.disconnect();
  }, []);

  const flash = useCallback((m) => { setToast(m); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 2200); }, []);
  const nav = useCallback((id, extra = {}) => { setRoute({ id: PAGES[id] ? id : 'home', ...extra }); mainRef.current?.scrollTo({ top: 0, behavior: 'auto' }); }, []);

  // Chat dibaca ulang saat dibuka (baca saja), seperti polling di portal produksi.
  useEffect(() => { if (route.id !== 'chat') return undefined; reload('messages'); const t = setInterval(() => reload('messages'), 15000); return () => clearInterval(t); }, [route.id, reload]);

  const isDone = useCallback((e) => (localDone[e.exercise_id] ?? e.done_today) === true, [localDone]);
  const doneCount = (data.program || []).filter(isDone).length;
  const feedbackList = useMemo(() => [...(data.feedback || []), ...localFb].sort((a, b) => new Date(b.at) - new Date(a.at)), [data.feedback, localFb]);
  const messageList = useMemo(() => [...(data.messages || []), ...localMsgs], [data.messages, localMsgs]);

  const guard = (e, fallback) => { if (e.sessionInvalid) onInvalid(); else flash(fallback); return false; };
  const act = useMemo(() => ({
    toggleExercise: async (id, done, secs = null, fb = null) => {
      if (live) { try { await portalApi.logExercise(session, id, done, secs, fb); } catch (e) { return guard(e, 'Gagal menyimpan. Coba lagi.'); } reload(['program', 'home']); }
      setLocalDone((m) => ({ ...m, [id]: done }));
      flash(done ? `Latihan dicatat selesai${live ? '' : ' (simulasi)'}` : 'Tanda selesai dibatalkan');
      return true;
    },
    submitFeedback: async (vas, tags, message) => {
      if (live) { try { await portalApi.submitFeedback(session, vas, tags, message); } catch (e) { return guard(e, e.message || 'Gagal mengirim.'); } reload('feedback'); return true; }
      setLocalFb((l) => [...l, { at: new Date().toISOString(), vas, tags, message, local: true }]); flash('Laporan disimulasikan (tidak tersimpan)'); return true;
    },
    sendMessage: async (body) => {
      if (live) { try { await portalApi.sendMessage(session, body); } catch (e) { return guard(e, e.message || 'Gagal mengirim.'); } reload('messages'); return true; }
      setLocalMsgs((l) => [...l, { sender: 'patient', body, at: new Date().toISOString(), local: true }]); return true;
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [live, session, reload, flash]);

  const c = { data, status, reload, media, nav, route, act, flash, isDone, doneCount, feedbackList, messageList, toast, mainRef, canBook: data.features?.booking_enabled === true };
  const page = PAGES[route.id]; const Screen = page.screen === 'auth' ? null : SCREENS[page.screen];
  const dev = DEVICES[device];
  const availW = Math.max(240, stage.w - 48), availH = Math.max(300, stage.h - 48);
  const scale = fit ? Math.min(1, availW / (dev.w + (device === 'mobile' ? 20 : 0)), device === 'desktop' ? 9 : availH / dev.h) : 1;
  const devH = device === 'desktop' ? Math.max(560, Math.round(availH / scale)) : dev.h;

  const pageStatus = (id) => {
    const src = PAGES[id].sources; if (!src.length) return null;
    const st = src.filter((k) => k !== 'media').map((k) => status[k]);
    return st.includes('error') ? 'err' : st.includes('loading') || st.some((x) => x === undefined) ? 'load' : st.every((x) => x === 'empty') ? 'empty' : 'ok';
  };
  const DOT = { ok: '#2FA77A', err: '#E46F76', load: '#E8A23B', empty: '#C3CFDB' };
  const setLiveOn = () => { setConfirmLive(false); setLocalDone({}); setLocalFb([]); setLocalMsgs([]); setLive(true); };

  return (
    <div className="kx kg">
      {head}
      <aside className="kg-side">
        <div className="hd">
          <a href={demo ? '/' : `/p/${token}`} className="kx-btn line" style={{ width: '100%', textDecoration: 'none' }}><ArrowLeft size={16} />{demo ? 'Kembali ke beranda' : 'Kembali ke portal'}</a>
          <h2 style={{ marginTop: 16, fontSize: 18 }}>Pratinjau desain portal</h2>
          <p className="t-sm t-2" style={{ marginTop: 2 }}>Modern Clinical Minimalism · {Object.keys(PAGES).length} layar</p>
        </div>
        <div className="scroll">
          {GROUPS.map(([label, ids]) => (
            <div key={label}><div className="kg-grp">{label}</div>
              {ids.map((id) => { const p = PAGES[id]; const s = pageStatus(id); return (
                <button key={id} className="kg-item" aria-current={route.id === id ? 'page' : undefined} onClick={() => nav(id)}><span className="n">{p.no}</span><span className="sp">{p.title}</span>{s && <span className="s" style={{ background: DOT[s] }} title={`Data: ${s}`} />}</button>); })}</div>))}
        </div>
      </aside>
      <div className="kg-main">
        <div className="kg-bar">
          <Segmented value={device} onChange={setDevice} label="Ukuran layar" options={Object.entries(DEVICES).map(([k, d]) => [k, `${d.label} ${d.w}`])} />
          <button className="kx-btn line" aria-pressed={!fit} onClick={() => setFit((f) => !f)}><Maximize2 size={14} />{fit ? 'Muat layar' : 'Skala 100%'}</button>
          <span className="sp" />
          <button className="kx-btn line" aria-pressed={showData} onClick={() => setShowData((s) => !s)}><Database size={14} />Sumber data</button>
          {!demo && <label className="row t-sm" style={{ gap: 8, cursor: 'pointer' }}><input type="checkbox" checked={live} onChange={(e) => (e.target.checked ? setConfirmLive(true) : (setLive(false), setLocalDone({}), setLocalFb([]), setLocalMsgs([])))} />Tulis ke data nyata</label>}
        </div>
        {demo
          ? <div className="kg-banner live"><Info size={16} />MODE DEMO: seluruh data (nama, nyeri, ROM, jadwal, chat) adalah DATA CONTOH fiktif, bukan data pasien. Untuk data asli buka /p/&lt;token&gt;/design-preview.</div>
          : live
          ? <div className="kg-banner live"><ShieldAlert size={16} />Mode tulis AKTIF: centang latihan, laporan keluhan, dan chat tersimpan ke data pasien nyata. Booking tetap simulasi.</div>
          : <div className="kg-banner"><Info size={16} />Mode pratinjau: aksi (centang latihan, kirim laporan, chat, booking) hanya disimulasikan di layar dan tidak mengubah data pasien. Semua angka dan teks dibaca dari data asli pasien ini.</div>}
        <div className="kg-stage" ref={stageRef}>
          <div className="kg-wrap" style={{ width: (dev.w + (device === 'mobile' ? 20 : 0)) * scale, height: (devH + (device === 'mobile' ? 20 : 0)) * scale }}>
            <div className={`kg-device${device === 'mobile' ? ' phone' : ''}`} style={{ width: dev.w, height: devH, transform: `scale(${scale})`, margin: device === 'mobile' ? 10 : 0 }}>
              <OverlayCtx.Provider value={overlay}>
                <div className="kx" style={{ height: '100%' }}>
                  <Guard k={route.id}>
                    {page.screen === 'auth' ? (
                      <div className="kx-app" data-bp={device === 'mobile' ? 'sm' : device === 'tablet' ? 'md' : 'xl'} style={{ overflow: 'auto' }}><AuthScreen branding={branding} live={false} /></div>
                    ) : (
                      <PortalShell c={c} route={route} branding={branding} setOverlay={setOverlay}>
                        <Guard k={route.id + (route.ex || '')}><Screen key={route.id + (route.ex || '')} c={c} params={page.params} token={token} branding={branding} /></Guard>
                      </PortalShell>
                    )}
                  </Guard>
                </div>
              </OverlayCtx.Provider>
            </div>
          </div>
          {showData && (
            <div className="kg-data" role="complementary" aria-label="Sumber data halaman ini">
              <h3 style={{ marginBottom: 4 }}>Sumber data: {page.title}</h3>
              <p className="t-xs t-2" style={{ marginBottom: 12 }}>RPC yang sama dengan portal produksi, dibaca dengan sesi pasien ini.</p>
              {page.sources.length === 0 && <p className="t-sm t-2">Halaman ini tidak membaca data pasien.</p>}
              <div className="stack-s">{page.sources.map((k) => { const s = status[k]; const v = data[k]; const n = Array.isArray(v) ? v.length : v ? 1 : 0; return (
                <div key={k} className="row" style={{ gap: 8 }}><div className="sp"><b className="t-sm" style={{ display: 'block' }}>{SOURCES[k].label}</b><code className="t-xs t-2">{SOURCES[k].fn}</code></div>
                  {k === 'media' ? <Pill tone={media.state === 'ok' ? 'ok' : media.state === 'error' ? 'err' : 'mute'}>{media.state === 'ok' ? 'dimuat' : media.state}</Pill> : <Pill tone={s === 'ok' ? 'ok' : s === 'error' ? 'err' : 'mute'}>{s === 'ok' ? `ada${Array.isArray(v) ? ` · ${n}` : ''}` : s === 'empty' ? 'kosong' : s || 'memuat'}</Pill>}</div>); })}</div>
            </div>
          )}
          {confirmLive && (
            <div style={{ position: 'absolute', inset: 0, background: 'rgba(21,54,83,.4)', display: 'grid', placeItems: 'center', zIndex: 50, padding: 16 }}>
              <div className="kx-card stack" style={{ maxWidth: 420 }} role="alertdialog" aria-label="Konfirmasi mode tulis">
                <h3>Aktifkan mode tulis?</h3><p className="t-body t-2">Centang latihan, laporan keluhan, dan pesan chat akan benar-benar tersimpan pada data pasien ini dan terlihat oleh terapis. Booking tetap disimulasikan.</p>
                <div className="row"><Btn variant="line" block onClick={() => setConfirmLive(false)}>Batal</Btn><Btn variant="danger" block onClick={setLiveOn}>Aktifkan</Btn></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DesignPreviewPage;
