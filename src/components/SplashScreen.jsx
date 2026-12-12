import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/SupabaseAuthContext";
import { supabase } from "@/lib/customSupabaseClient";

// Shared with App.jsx, which covers the screen with the same backdrop (white) while the
// session is being checked, so there is no colour jump when the splash starts.
export const SPLASH_BACKDROP = '#ffffff';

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

// Product name shown in the small label at the bottom, for every clinic.
const BRAND = 'CLINARA';

// Timeline (ms): background, photo, greeting, then the quote is typed out and held briefly before fading.
const T_GRAD = 200;
const T_AVATAR = 700;
const T_GREET = 1400;
const T_TYPE = 2300;
const TYPE_MS = 32;
const HOLD_MS = 1100;
const FADE_MS = 400;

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
  const [fadeOut, setFadeOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [typed, setTyped] = useState(0);
  const onDoneRef = useRef(onDone);
  const finishedRef = useRef(false);

  onDoneRef.current = onDone;

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setVisible(false);
    onDoneRef.current?.();
  };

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

  const started = !!info;

  const clinic = info?.clinic || null;
  const role = userDetails?.role;
  const roleLabel = info?.relawanNama ? 'Tim Pemenangan'
    : role === 'owner' ? (clinic?.owner_role_label || 'Pemilik Klinik')
    : role === 'admin' ? 'Admin'
    : role === 'therapist' ? 'Fisioterapis' : '';
  const name = firstWord(info?.relawanNama) || firstWord(userDetails?.full_name) || firstWord(userDetails?.name) || firstWord(roleLabel) || firstWord(clinic?.name) || BRAND;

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

  // Timeline: the quote is typed out after the greeting, held a moment, faded out, then done. Tap anywhere to skip.
  useEffect(() => {
    if (!started) return undefined;
    const timers = [];
    let typer = null;
    timers.push(setTimeout(() => {
      let i = 0;
      typer = setInterval(() => {
        i += 1;
        setTyped(i);
        if (i >= quote.length) {
          clearInterval(typer);
          typer = null;
          timers.push(setTimeout(() => setFadeOut(true), HOLD_MS));
          timers.push(setTimeout(finish, HOLD_MS + FADE_MS));
        }
      }, TYPE_MS);
    }, T_TYPE));
    return () => { timers.forEach(clearTimeout); if (typer) clearInterval(typer); };
  }, [started, quote]);

  const skip = () => {
    if (finishedRef.current) return;
    setFadeOut(true);
    setTimeout(finish, 350);
  };

  if (reduceMotion || !visible) return null;

  const typing = typed > 0 && typed < quote.length;

  return (
    <div
      className="sp-root"
      style={{ background: SPLASH_BACKDROP, opacity: fadeOut ? 0 : 1 }}
      onClick={skip}
      role="status"
      aria-label="Memuat"
    >
      <style>{SPLASH_CSS}</style>
      {started && (
        <>
          <div className="sp-grad" />
          <div className="sp-stack">
            <div className="sp-ava">
              <svg viewBox="0 0 104 104" aria-hidden="true"><circle pathLength="1" cx="52" cy="52" r="49" /></svg>
              <div className={`sp-disc${avatar?.logo ? ' sp-logo' : ''}`}>
                {avatar
                  ? <img src={avatar.src} alt="" decoding="async" onError={() => setAvatarFailed(true)} />
                  : name.charAt(0).toUpperCase()}
              </div>
            </div>
            <p className="sp-hi">Selamat {period},</p>
            <h1 className="sp-nm">{name}</h1>
            {roleLabel && <p className="sp-role"><i /><span>{roleLabel}</span></p>}
          </div>
          <p className="sp-quote" aria-label={quote}>
            <span aria-hidden="true">{quote.slice(0, typed)}</span>
            {typing && <span className="sp-caret" aria-hidden="true" />}
          </p>
          <div className="sp-foot">{BRAND}</div>
        </>
      )}
    </div>
  );
}

const SPLASH_CSS = `
.sp-root, .sp-root * { box-sizing: border-box; }
.sp-root { position: fixed; inset: 0; z-index: 999999; overflow: hidden; transition: opacity .4s ease; cursor: pointer; -webkit-tap-highlight-color: transparent;
  font-family: "Inter Tight", Inter, system-ui, sans-serif;
  /* One reference width everything below scales from, so the avatar and the text grow together and stay in proportion. */
  --sp-w: min(100vw, 62vh, 560px); }

/* blue wash from the top that fades to white at the bottom */
.sp-grad { position: absolute; inset: 0; opacity: 0; transform: translateY(-6%);
  background: linear-gradient(180deg, #5aa4ff 0%, #2f6bf2 22%, #1a45dc 44%, #2c5be6 60%, rgba(70,110,240,.35) 74%, rgba(255,255,255,0) 90%);
  animation: sp-gin 1.1s cubic-bezier(.22,1,.36,1) ${T_GRAD}ms forwards; }

.sp-stack { position: absolute; left: 0; right: 0; top: 50%; transform: translateY(-62%); display: flex; flex-direction: column; align-items: center; text-align: center; padding: 0 24px; }
.sp-ava { position: relative; width: calc(var(--sp-w) * .4); height: calc(var(--sp-w) * .4); opacity: 0; transform: scale(.8); filter: blur(8px);
  animation: sp-ain .9s cubic-bezier(.22,1,.36,1) ${T_AVATAR}ms forwards; }
.sp-ava svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
.sp-ava circle { fill: none; stroke: #fff; stroke-width: 2.4; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1;
  animation: sp-draw 1.2s cubic-bezier(.65,0,.35,1) ${T_AVATAR + 100}ms forwards; }
.sp-disc { position: absolute; inset: 8.7%; border-radius: 50%; overflow: hidden; background: #0f1a3d; display: grid; place-items: center; color: #fff; font-size: calc(var(--sp-w) * .15); font-weight: 800; }
.sp-disc img { width: 100%; height: 100%; object-fit: cover; display: block; }
.sp-disc.sp-logo { background: #fff; }
.sp-disc.sp-logo img { object-fit: contain; padding: 20%; }


.sp-hi { margin: calc(var(--sp-w) * .05) 0 0; font: italic 400 calc(var(--sp-w) * .068)/1.2 "Instrument Serif", Georgia, serif; color: #dbe8ff; opacity: 0; transform: translateY(8px);
  animation: sp-up .6s cubic-bezier(.22,1,.36,1) ${T_GREET}ms forwards; }
.sp-nm { margin: calc(var(--sp-w) * .006) 0 0; max-width: 100%; font-size: calc(var(--sp-w) * .125); font-weight: 800; line-height: 1.05; letter-spacing: -.03em; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: 0; transform: translateY(10px);
  animation: sp-up .6s cubic-bezier(.22,1,.36,1) ${T_GREET + 120}ms forwards; }

.sp-role { display: flex; align-items: center; justify-content: center; gap: calc(var(--sp-w) * .02); max-width: 100%; margin: calc(var(--sp-w) * .035) 0 0; font: 500 calc(var(--sp-w) * .033)/1.2 "DM Sans", Inter, sans-serif; letter-spacing: .16em; text-transform: uppercase; color: #cfe0ff; opacity: 0; transform: translateY(8px);
  animation: sp-up .6s cubic-bezier(.22,1,.36,1) ${T_GREET + 300}ms forwards; }
.sp-role i { width: calc(var(--sp-w) * .015); height: calc(var(--sp-w) * .015); border-radius: 50%; background: #fff; flex: none; }

.sp-quote { position: absolute; left: 28px; right: 28px; bottom: 15%; margin: 0 auto; max-width: calc(var(--sp-w) * 1.05); min-height: calc(var(--sp-w) * .3); text-align: center; font-size: calc(var(--sp-w) * .05); font-weight: 500; line-height: 1.45; letter-spacing: -.01em; color: #141a2b; }
.sp-caret { display: inline-block; width: 2px; height: 1em; margin-left: 2px; vertical-align: -2px; background: #2c5be6; animation: sp-blink .8s steps(1) infinite; }
.sp-foot { position: absolute; left: 0; right: 0; bottom: 22px; text-align: center; font: 500 calc(var(--sp-w) * .026)/1 "DM Sans", Inter, sans-serif; letter-spacing: .24em; color: #8a93a6; opacity: 0; animation: sp-fin .8s ease ${T_TYPE}ms forwards; }

/* short screens (phone landscape): sizes already scale with the height, only the positions change */
@media (max-height: 560px) {
  .sp-stack { top: 46%; transform: translateY(-58%); }
  .sp-quote { bottom: 7%; }
  .sp-foot { display: none; }
}

@keyframes sp-gin { to { opacity: 1; transform: none; } }
@keyframes sp-ain { to { opacity: 1; transform: none; filter: none; } }
@keyframes sp-draw { to { stroke-dashoffset: 0; } }
@keyframes sp-up { to { opacity: 1; transform: none; } }
@keyframes sp-fin { to { opacity: 1; } }
@keyframes sp-blink { 50% { opacity: 0; } }
`;
