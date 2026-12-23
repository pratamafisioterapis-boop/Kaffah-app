import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/SupabaseAuthContext";
import { supabase } from "@/lib/customSupabaseClient";
import { bukaCincin, pasangMerkuri } from "@/gaya/merkuri/mesin";
import "@/gaya/merkuri/merkuri.css";

// Same as .mrk-layar, which covers the screen while the session is being checked, so there is
// no colour jump when the splash starts.
const SPLASH_BACKDROP = '#f5f5f7';

const dailyQuotes = [
  "🤲 Semoga Allah mudahkan setiap ikhtiar hari ini.",
  "🌿 Hari yang baik dimulai dengan niat yang baik.",
  "✨ Sedikit demi sedikit, hasil besar akan mengikuti.",
  "💙 Senyum yang tulus adalah awal pelayanan terbaik.",
  "🌙 Awali dengan doa, akhiri dengan syukur.",
  "🤍 Semoga setiap langkah hari ini bernilai ibadah.",
  "☀️ Semoga hari ini lebih baik dari kemarin.",
  "🌸 Kebaikan kecil dapat memberi dampak yang besar.",
  "🌿 Bekerja dengan hati, melayani dengan empati.",
  "✨ Semoga dimudahkan dalam setiap urusan.",
  "🤲 Rezeki terbaik datang bersama keberkahan.",
  "💙 Jadilah alasan seseorang merasa lebih baik hari ini.",
  "🌙 Tetap rendah hati dalam setiap pencapaian.",
  "🌿 Kesabaran adalah kekuatan yang tidak terlihat.",
  "✨ Fokus pada proses, hasil akan mengikuti.",
  "🌾 Padi menguning di tengah sawah, semoga hari ini penuh berkah.",
  "🕊️ Burung terbang ke atas awan, semoga urusan dimudahkan Tuhan.",
  "🌿 Jalan pagi melihat embun, semoga hati selalu tenang dan santun.",
  "☀️ Matahari terbit memberi cahaya, semoga lancar segala upaya.",
  "🌸 Bunga mekar di tepi taman, semoga hari ini penuh kenyamanan.",
  "🌊 Ombak tenang di laut biru, semoga rezeki datang bertemu.",
  "🍃 Angin sejuk berhembus pelan, semoga pekerjaan berjalan nyaman.",
  "🌙 Bulan bersinar ditemani bintang, semoga langkah hari ini semakin gemilang.",
  "🌱 Menanam benih dengan sabar, hasil baik akan datang menyebar.",
  "🕌 Awali hari dengan doa, semoga Allah menjaga setiap langkah kita.",
  "🤲 Niat baik membawa manfaat, kerja ikhlas membawa keberkahan.",
  "✨ Jangan lelah berbuat baik, karena kebaikan selalu menemukan jalannya.",
  "💙 Senyum sederhana bisa menjadi penyemangat bagi banyak orang.",
  "🌿 Setiap pelayanan yang tulus adalah bentuk amal yang bernilai.",
  "☀️ Hari baru adalah kesempatan baru untuk menjadi lebih baik."
];

const getPeriod = () => {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
};

const getTodayQuote = () => {
  const dayOfYear = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  return dailyQuotes[dayOfYear % dailyQuotes.length];
};

// Last clinic row seen on this device, so a slow lookup does not fall back to the generic role label.
const clinicCacheKey = (id) => `clinara:splash-clinic:${id}`;
const readCachedClinic = (id) => {
  try { return JSON.parse(localStorage.getItem(clinicCacheKey(id)) || 'null'); } catch { return null; }
};
const writeCachedClinic = (id, data) => {
  try { localStorage.setItem(clinicCacheKey(id), JSON.stringify(data)); } catch { /* cache is optional */ }
};

const firstWord = (s) => (s || '').trim().split(/\s+/)[0] || '';

// Timeline (ms): liquid metal, it opens into a ring around the photo, greeting, name, quote, then the photo
// flies to its place in the app (account button, or the therapist's session island) and the app is revealed.
const T_RING = 800;
const T_GREET = 1550;
const T_NAME = 1950;
const T_QUOTE = 2500;
const T_LAND = 4200;
const LAND_MS = 800;
const ISLAND_MS = 650;

// Ring metal per role: platinum for the owner, dark titanium for therapists, blue silver for everyone else.
const METAL = { owner: 'platinum', therapist: 'titanium' };

// Where the photo lands. Null when that element is not on screen (yet): the splash then simply fades out.
const findLanding = (role) => {
  const island = role === 'therapist';
  const all = [...document.querySelectorAll(island ? '.pl:not([data-buka])' : '[aria-label="Pindah akun"], [aria-label="Pindah ke akun terapis"]')];
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 20 && r.height > 20 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth) return { el, r, island };
  }
  return null;
};

export default function SplashScreen({ onDone }) {
  const { userDetails } = useAuth();
  const reduceMotion = useMemo(() => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
  }, []);
  const userId = userDetails?.id;
  const clinicId = userDetails?.clinic_id;
  const userRole = userDetails?.role;
  const userAvatar = userDetails?.avatar_url;
  const [info, setInfo] = useState(null); // null until the lookups settle, then the timeline starts
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false); // first frame of the liquid metal is on screen
  const [step, setStep] = useState(0);
  const [landing, setLanding] = useState(null);
  const [fadeOut, setFadeOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [avatarShown, setAvatarShown] = useState(false);
  const onDoneRef = useRef(onDone);
  const finishedRef = useRef(false);
  const metalRef = useRef(null);
  const ringRef = useRef(null);
  const hiddenRef = useRef(null);

  onDoneRef.current = onDone;

  const showIsland = () => { if (hiddenRef.current) hiddenRef.current.style.visibility = ''; hiddenRef.current = null; };
  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    showIsland();
    setVisible(false);
    onDoneRef.current?.();
  };
  useEffect(() => showIsland, []);

  // People who asked their device to reduce motion go straight in.
  useEffect(() => {
    if (reduceMotion) finish();
  }, [reduceMotion]);

  // One round of lookups (clinic, relawan, therapist photo). The timeline only starts once they settle,
  // so nothing re-renders mid-animation. A timeout keeps a slow network from holding the splash back.
  useEffect(() => {
    if (reduceMotion) return undefined;
    let active = true;
    const timeout = setTimeout(() => { if (active) setInfo((prev) => prev || { clinic: null, relawanNama: null, therapistAvatar: null }); }, 1500);

    const run = async () => {
      if (!userId) return;
      const out = { clinic: clinicId ? readCachedClinic(clinicId) : null, relawanNama: null, therapistAvatar: null };
      const tasks = [];
      if (clinicId) {
        tasks.push(supabase.from('clinics').select('name, logo_url, owner_role_label').eq('id', clinicId).single()
          .then(({ data }) => { if (data) { out.clinic = data; writeCachedClinic(clinicId, data); } }));
      }
      tasks.push(supabase.from('pemilih_relawan').select('nama').eq('user_id', userId).maybeSingle()
        .then(({ data }) => { out.relawanNama = data?.nama || null; }));
      if (userRole === 'therapist' && !userAvatar) {
        tasks.push(supabase.from('physiotherapists').select('avatar_url').eq('user_id', userId).maybeSingle()
          .then(({ data }) => { out.therapistAvatar = data?.avatar_url || null; }));
      }
      await Promise.race([Promise.allSettled(tasks), new Promise((resolve) => setTimeout(resolve, 1200))]);
      if (active) setInfo({ ...out });
    };
    run();
    return () => { active = false; clearTimeout(timeout); };
  }, [userId, clinicId, userRole, userAvatar, reduceMotion]);

  // The role is known as soon as the greeting has someone to greet, so the metal is picked once.
  useLayoutEffect(() => {
    if (reduceMotion || !metalRef.current) return undefined;
    const late = setTimeout(() => setReady(true), 1200);
    const remove = pasangMerkuri(metalRef.current, metalRef.current.offsetWidth || 240, { cincin: METAL[userRole] || 'biru', siap: () => setReady(true) });
    return () => { clearTimeout(late); remove(); };
  }, [reduceMotion, userRole]);

  const started = !!info && ready;

  const clinic = info?.clinic || null;
  const role = userDetails?.role;
  const roleLabel = info?.relawanNama ? 'Tim Pemenangan'
    : role === 'owner' ? (clinic?.owner_role_label || 'Pemilik Klinik')
    : role === 'admin' ? 'Admin'
    : role === 'therapist' ? 'Fisioterapis' : '';
  const name = firstWord(info?.relawanNama) || firstWord(userDetails?.full_name) || firstWord(userDetails?.name) || firstWord(roleLabel) || firstWord(clinic?.name);

  // Custom photo always wins; owners and admins fall back to the clinic logo, therapists to their own photo.
  const avatar = useMemo(() => {
    if (!info || avatarFailed) return null;
    if (userDetails?.avatar_url) return { src: userDetails.avatar_url, logo: false };
    if ((role === 'owner' || role === 'admin') && clinic?.logo_url) return { src: clinic.logo_url, logo: true };
    if (role === 'therapist' && info.therapistAvatar) return { src: info.therapistAvatar, logo: false };
    return null;
  }, [info, avatarFailed, userDetails?.avatar_url, role, clinic?.logo_url]);

  const period = useMemo(getPeriod, []);
  const quote = useMemo(() => getTodayQuote().replace(/^[^A-Za-z0-9]+/, '').trim(), []);

  const land = () => {
    const spot = findLanding(role);
    const ring = ringRef.current?.getBoundingClientRect();
    if (!spot || !ring) { setFadeOut(true); return setTimeout(finish, 400); }
    const { el, r, island } = spot;
    if (island) { el.style.visibility = 'hidden'; hiddenRef.current = el; }
    setLanding({
      island: island ? { left: r.left + r.width / 2, top: r.top, height: r.height, width: r.width } : null,
      x: r.left + r.width / 2 - (ring.left + ring.width / 2),
      y: r.top + r.height / 2 - (ring.top + ring.height / 2),
      // The photo is 68% of the ring; on the island it stays a little smaller than the pill.
      scale: (Math.min(r.width, r.height) * (island ? 0.82 : 1)) / (ring.width * 0.684),
    });
    return setTimeout(() => { setStep(6); setTimeout(finish, island ? ISLAND_MS : 300); }, LAND_MS);
  };
  const landRef = useRef(land);
  landRef.current = land;

  useEffect(() => {
    if (!started) return undefined;
    const timers = [
      setTimeout(() => { setStep(1); bukaCincin(metalRef.current); }, T_RING),
      setTimeout(() => setStep(2), T_GREET),
      setTimeout(() => setStep(3), T_NAME),
      setTimeout(() => setStep(4), T_QUOTE),
      setTimeout(() => { if (!finishedRef.current) landRef.current(); }, T_LAND),
    ];
    return () => timers.forEach(clearTimeout);
  }, [started]);

  // Tap anywhere to skip.
  const skip = () => {
    if (finishedRef.current || landing) return;
    setFadeOut(true);
    setTimeout(finish, 350);
  };

  if (reduceMotion || !visible) return null;

  const cls = ['sp-root', started && 'sp-on', landing && 'sp-land', ...[1, 2, 3, 4, 6].map((n) => step >= n && `sp-${n}`)].filter(Boolean).join(' ');
  return (
    <div
      className={cls}
      style={{ backgroundColor: landing ? 'rgb(245 245 247 / 0)' : SPLASH_BACKDROP, opacity: fadeOut ? 0 : 1, ...(landing && { '--x': `${landing.x}px`, '--y': `${landing.y}px`, '--s': landing.scale }) }}
      onClick={skip}
      role="status"
      aria-label="Memuat"
    >
      <style>{SPLASH_CSS}</style>
      {landing?.island && <div className="sp-island" style={{ ...landing.island, '--w': `${landing.island.width}px`, '--h': `${landing.island.height}px`, width: undefined }} />}
      <div className="sp-stack">
        <div ref={ringRef} className="sp-ring">
          <div className={`sp-disc${avatar?.logo ? ' sp-logo' : ''}`}>
            {avatar
              ? <img src={avatar.src} alt="" decoding="async" style={{ opacity: avatarShown ? 1 : 0 }} onLoad={() => setAvatarShown(true)} onError={() => setAvatarFailed(true)} />
              : name.charAt(0).toUpperCase()}
          </div>
          <span ref={metalRef} className="mrk-isi"><img src="/merkuri.webp" alt="" draggable="false" /></span>
        </div>
        <p className="sp-t sp-hi">Selamat {period}</p>
        <h1 className="sp-t sp-nm" style={{ '--k': Math.max(0.5, Math.min(1, 12 / (name.length || 1))) }}>{name}</h1>
        <p className="sp-t sp-role">{roleLabel}</p>
      </div>
      <p className="sp-t sp-quote">{quote}</p>
    </div>
  );
}

const SPLASH_CSS = `
.sp-root, .sp-root * { box-sizing: border-box; }
.sp-root { position: fixed; inset: 0; z-index: 999999; overflow: hidden; color: #1d1d1f; cursor: pointer; -webkit-tap-highlight-color: transparent;
  transition: opacity .35s ease, background-color .4s ease; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, system-ui, sans-serif;
  /* 1/390 of a reference phone width: everything below scales from it, so the ring and the text stay in proportion. */
  --u: calc(min(100vw, 46vh, 520px) / 390); }
.sp-land { pointer-events: none; }
.sp-stack { position: absolute; left: 0; right: 0; top: 46%; transform: translateY(-50%); display: flex; flex-direction: column; align-items: center; text-align: center; padding: 0 24px; }

.sp-ring { position: relative; z-index: 1; width: calc(var(--u) * 240); height: calc(var(--u) * 240); opacity: 0; transition: opacity .35s ease, transform ${LAND_MS}ms cubic-bezier(.5,0,.15,1); }
.sp-on .sp-ring { opacity: 1; }
.sp-disc { position: absolute; inset: 15.8%; border-radius: 50%; overflow: hidden; background: linear-gradient(160deg, #f1f3f6, #c9ced8); color: #2b3240; display: grid; place-items: center; font-size: calc(var(--u) * 64); font-weight: 700; opacity: 0; transform: scale(.6); transition: opacity .5s ease, transform .8s cubic-bezier(.2,1,.3,1); }
.sp-1 .sp-disc { opacity: 1; transform: none; transition-delay: .45s; }
.sp-disc img { width: 100%; height: 100%; object-fit: cover; display: block; transition: opacity .3s ease; }
.sp-disc.sp-logo { background: #fff; }
.sp-disc.sp-logo img { object-fit: contain; padding: 18%; }

/* No WebGL: the still picture gives way to a plain metal ring. */
.sp-ring .mrk-isi[data-diam]::after { content: ""; position: absolute; inset: 9%; border-radius: 50%; opacity: 0; transform: scale(.7); transition: opacity .5s ease, transform .8s cubic-bezier(.2,1,.3,1);
  background: conic-gradient(from 210deg, #8fa3bd, #fff, #6f86a6, #eef4fb, #8fa3bd); -webkit-mask: radial-gradient(closest-side, transparent 88%, #000 89%); mask: radial-gradient(closest-side, transparent 88%, #000 89%); }
.sp-1 .mrk-isi[data-diam]::after { opacity: 1; transform: none; }
.sp-ring .mrk-isi > img { transition: opacity .4s ease; }
.sp-1 .mrk-isi[data-diam] > img, .sp-1 .mrk-isi:not([data-hidup]) > img { opacity: 0; }

.sp-t { margin: 0; max-width: 100%; opacity: 0; filter: blur(6px); transform: translateY(12px); transition: opacity .6s ease, filter .6s ease, transform .8s cubic-bezier(.2,1,.3,1); }
.sp-2 .sp-hi, .sp-3 .sp-nm, .sp-3 .sp-role, .sp-4 .sp-quote { opacity: 1; filter: none; transform: none; }
.sp-3 .sp-role { transition-delay: .12s; }
.sp-hi { margin-top: calc(var(--u) * 28); font-size: max(14px, calc(var(--u) * 20)); line-height: 1.3; color: #6e6e73; }
.sp-nm { margin-top: 2px; font-size: calc(var(--u) * 46 * var(--k)); line-height: 1.1; font-weight: 700; letter-spacing: -.03em; overflow-wrap: anywhere; }
.sp-role { margin-top: calc(var(--u) * 8); min-height: 1.3em; font-size: max(13px, calc(var(--u) * 17)); line-height: 1.3; font-weight: 500; color: #6e6e73; }
.sp-quote { position: absolute; left: 0; right: 0; bottom: calc(9% + env(safe-area-inset-bottom)); margin: 0 auto; padding: 0 32px; max-width: calc(var(--u) * 390); text-align: center; font-size: max(15px, calc(var(--u) * 17)); line-height: 1.45; color: #6e6e73; }

.sp-land .sp-t { opacity: 0; transition: opacity .16s ease; transition-delay: 0s; }
.sp-land .sp-ring { transform: translate(var(--x), var(--y)) scale(var(--s)); }
.sp-land .mrk-isi { opacity: 0; transition: opacity .3s ease .45s; }
.sp-6 .sp-ring { opacity: 0; transition: opacity .28s ease; }
/* Therapist: the photo turns into the black session island, which then widens to the real one below it. */
.sp-island { position: absolute; width: var(--h); border-radius: 999px; background: #000; transform: translateX(-50%); opacity: 0; animation: sp-pil .25s ease ${LAND_MS - 300}ms forwards; transition: width ${ISLAND_MS - 150}ms cubic-bezier(.2,1.2,.35,1); }
.sp-6 .sp-island { width: var(--w); }
@keyframes sp-pil { to { opacity: 1; } }

/* short screens (phone landscape) */
@media (max-height: 560px) { .sp-root { --u: calc(min(100vw, 78vh) / 390); } .sp-stack { top: 50%; } .sp-quote { display: none; } }
`;
