import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ClipboardList, Home, MessageCircle, Play, TrendingUp } from 'lucide-react';
import { portalApi, loadDraft, loadSession, saveDraft, saveSession, clearSession } from '@/lib/patientPortal';
import { DEMO_TOKEN, demoApi, demoBranding } from '../design-preview/demoData';
import { apiCoba, panggil, shortName, useData, useExerciseMedia } from './data';
import { getar } from './air';
import SkalaAir from './SkalaAir';
import Beranda from './Beranda';
import Progres from './Progres';
import Latihan, { LembarLatihan } from './Latihan';
import TimerAir from './TimerAir';
import Keluhan from './Keluhan';
import Pesan from './Pesan';
import Jadwal from './Jadwal';
import './air.css';

// Rancangan baru portal pasien ("Air") untuk diuji: /p/<token>/air
// Membaca data asli pasien lewat portalApi yang sama dan masuk dengan tanggal lahir yang sama. Tidak ada aksi yang dikirim
// ke server (lihat apiCoba): nyeri, latihan, chat, dan jadwal hanya berubah di layar ini.
// /p/coba/air: tempel tautan portal pasien untuk membukanya di sini. /p/demo/air memakai data contoh.
const MENU = [['home', 'Beranda', Home], ['prog', 'Progres', TrendingUp], ['lat', 'Latihan', Play], ['kel', 'Keluhan', ClipboardList], ['chat', 'Chat', MessageCircle]];
const ALASAN = { invalid: 'Tautan tidak dikenali. Salin lagi dari tautan portal pasien.', locked: 'Tautan terkunci karena terlalu banyak salah tanggal lahir.', disabled: 'Akses tautan ini dinonaktifkan klinik.', expired: 'Tautan ini sudah kedaluwarsa.' };

const Masuk = ({ branding, notice, masuk }) => {
  const [v, setV] = useState({ d: '', m: '', y: '' }), [galat, setGalat] = useState(notice || ''), [sibuk, setSibuk] = useState(false), ref = [useRef(), useRef(), useRef()];
  const isi = (k, n, i) => (e) => { const x = e.target.value.replace(/\D/g, '').slice(0, n); setV((p) => ({ ...p, [k]: x })); if (x.length === n) ref[i + 1]?.current.focus(); };
  const kirim = async (e) => {
    e.preventDefault(); if (!v.d || !v.m || v.y.length !== 4) { setGalat('Isi tanggal, bulan, dan tahun lahir.'); return; }
    setSibuk(true); const r = await masuk(`${v.y}-${v.m.padStart(2, '0')}-${v.d.padStart(2, '0')}`); setSibuk(false);
    if (!r.ok) setGalat(r.reason === 'mismatch' ? `Tanggal lahir tidak cocok. Sisa percobaan: ${r.remaining}.` : ALASAN[r.reason] || 'Tidak bisa masuk. Coba lagi.');
  };
  return (
    <form className="gerbang" onSubmit={kirim} autoComplete="off">
      {branding.logo_url && <img src={branding.logo_url} alt="" />}<h1>{branding.clinic_name}</h1><b id="air-lahir">Tanggal lahir pasien</b>
      <div role="group" aria-labelledby="air-lahir">{[['d', 'Tanggal', 2, 'TT'], ['m', 'Bulan', 2, 'BB'], ['y', 'Tahun', 4, 'TTTT']].map(([k, l, n, p], i) => <input key={k} ref={ref[i]} inputMode="numeric" value={v[k]} onChange={isi(k, n, i)} aria-label={l} placeholder={p} />)}</div>
      {galat && <p className="galat" role="alert">{galat}</p>}<button className="tombol" disabled={sibuk}>{sibuk ? 'Memeriksa' : 'Masuk'}</button>
    </form>
  );
};

const PilihTautan = () => {
  const nav = useNavigate(), [v, setV] = useState(''), [galat, setGalat] = useState('');
  const kirim = (e) => { e.preventDefault(); const t = (v.match(/\/p\/([\w-]+)/) || v.trim().match(/^([\w-]{12,})$/) || [])[1]; if (t) nav(`/p/${t}/air`); else setGalat('Tautan portal tidak dikenali.'); };
  return (
    <form className="gerbang" onSubmit={kirim}><h1>Uji portal pasien</h1><label htmlFor="air-tautan"><b>Tautan portal pasien</b></label>
      <input id="air-tautan" className="tautan" value={v} onChange={(e) => { setV(e.target.value); setGalat(''); }} placeholder="https://.../p/..." autoComplete="off" />
      {galat && <p className="galat" role="alert">{galat}</p>}<button className="tombol">Buka data pasien</button><button type="button" className="tipis" onClick={() => nav(`/p/${DEMO_TOKEN}/air`)}>Lihat data contoh</button></form>
  );
};

const Aplikasi = ({ token, session, api, keluar, sesiHabis }) => {
  const { data, status, muat, setData } = useData(session, sesiHabis, api), media = useExerciseMedia(session, data.program, api);
  const [tab, setTab] = useState('home'), [skala, setSkala] = useState(null), [lembar, setLembar] = useState(null), [timer, setTimer] = useState(null), [waspada, setWaspada] = useState(false), [kabar, setKabar] = useState(''), [izinChat, setIzinChat] = useState(!api.coba);
  const [draf, setDraf] = useState(() => loadDraft(token, 'air-keluhan', { vas: null, tags: [], msg: '' })), [tulis, setTulis] = useState(''), tk = useRef(null), [dibaca, setDibaca] = useState(false);
  useEffect(() => { saveDraft(token, 'air-keluhan', draf); }, [token, draf]);
  useEffect(() => { muat('home', 'features', 'program', 'goals', 'progress', 'postop', 'feedback'); }, [muat]);
  useEffect(() => { if (tab === 'jad') muat('booking'); if (tab === 'chat' && izinChat) { muat('messages'); setDibaca(true); } }, [tab, izinChat, muat]);
  const beri = (t) => { setKabar(t); clearTimeout(tk.current); tk.current = setTimeout(() => setKabar(''), 2400); };
  const go = useCallback((t) => setTab(t), []);
  const h = data.home;

  // nyeri terbaru: laporan pasien bila ada dan lebih baru dari sesi terapis; selain itu catatan terapis
  const nyeri = useMemo(() => {
    const f = (data.feedback || []).filter((x) => x.vas != null).sort((a, b) => new Date(b.at) - new Date(a.at))[0], s = [...(data.progress?.entries || [])].reverse().find((e) => e.vas != null);
    if (f && (!s || new Date(f.at) >= new Date(s.date))) return { v: f.vas, dari: 'pasien', at: f.at };
    if (s) return { v: s.vas, dari: 'terapis', at: s.date };
    return { v: h?.vas_latest ?? null, dari: 'terapis', at: null };
  }, [data.feedback, data.progress, h]);

  const lapor = async (vas, tags, message) => {
    try { await api.submitFeedback(session, vas, tags, message); } catch (e) { if (e.sessionInvalid) sesiHabis(); else beri('Laporan gagal dikirim'); return false; }
    setData((d) => ({ ...d, feedback: [{ at: new Date().toISOString(), vas, tags, message }, ...(d.feedback || [])] })); return true;
  };
  const tandai = async (e, done, detik = null, fb = null) => {
    try { await api.logExercise(session, e.exercise_id, done, detik, fb); } catch (x) { if (x.sessionInvalid) sesiHabis(); else beri('Latihan gagal disimpan'); return; }
    setData((d) => ({ ...d, program: d.program.map((x) => (x.exercise_id === e.exercise_id ? { ...x, done_today: done } : x)) }));
    getar(done ? [12, 40, 12] : 8); beri(done ? 'Latihan dicatat selesai' : 'Tanda selesai dibatalkan');
  };
  const selesaikan = (e, dari, detik = null) => setSkala({ untuk: 'latihan', judul: e.title.length > 28 ? 'Nyeri setelah latihan ini?' : `Nyeri setelah ${e.title}?`, awal: nyeri.v ?? 0, dari, batal: 'Lewati', catatan: true, e, detik });
  const usaiSkala = async (r) => {
    const s = skala; setSkala(null);
    if (s.untuk === 'latihan') { setTimer(null); setLembar(null); await tandai(s.e, true, s.detik, r ? { pain: r.v, note: r.catatan } : null); }
    else if (s.untuk === 'harian' && r) { if (await lapor(r.v, [], '')) beri('Skala nyeri dicatat'); } else if (r) setDraf((d) => ({ ...d, vas: r.v }));
    if (r && r.v > 5) setWaspada(true);
  };
  const kirimPesan = async (isi) => {
    try { await api.sendMessage(session, isi); } catch (e) { if (e.sessionInvalid) sesiHabis(); return false; }
    if (api.coba) { if (izinChat) setData((d) => ({ ...d, messages: [...(d.messages || []), { sender: 'patient', body: isi, at: new Date().toISOString() }] })); else beri('Pesan uji, tidak dikirim'); } else await muat('messages'); return true;
  };
  const pesan = async (tid, tgl, jam, catatan) => { try { await api.book(session, tid, tgl, jam, catatan); const mulai = new Date(`${tgl}T${jam}`).toISOString(), lama = h.next_appointment; if (!lama || new Date(lama.appointment_date) > new Date(mulai)) setData((d) => ({ ...d, home: { ...d.home, next_appointment: { appointment_date: mulai } } })); return { ok: true }; } catch (e) { if (e.sessionInvalid) sesiHabis(); return { ok: false, pesan: e.message || 'Jadwal gagal dibuat. Coba lagi.' }; } };

  if (!h) return <div className="tunggu">{status.home === 'gagal' ? <><p>Belum bisa terhubung.</p><button type="button" className="tombol" onClick={() => muat('home')}>Coba lagi</button></> : <><span className="rangka" style={{ height: 40, width: '70%' }} /><span className="rangka" style={{ height: 230 }} /><span className="rangka" style={{ height: 170 }} /></>}</div>;
  const aktif = tab === 'jad' ? 'home' : tab, nomor = MENU.findIndex((m) => m[0] === aktif), tutupi = !!(skala || lembar || timer);
  return (
    <>
      <main key={tab} className={`hal h-${tab}`} inert={tutupi ? '' : undefined}>
        {tab === 'home' && <Beranda data={data} status={status} media={media} nyeri={nyeri} skalaTerbuka={skala?.untuk === 'harian'} go={go} keluar={keluar} coba={api.coba} mulaiLatihan={setLembar}
          bukaSkala={(dari) => setSkala({ untuk: 'harian', judul: 'Seberapa nyeri Anda sekarang?', awal: nyeri.v ?? 0, dari })} />}
        {tab === 'prog' && <Progres data={data} status={status} muat={muat} />}
        {tab === 'lat' && <Latihan data={data} status={status} media={media} muat={muat} buka={setLembar} onSelesai={selesaikan} onBatalkan={(e) => tandai(e, false)} />}
        {tab === 'kel' && <Keluhan data={data} draf={draf} setDraf={setDraf} kirim={lapor} bukaSkala={(dari) => setSkala({ untuk: 'keluhan', judul: 'Seberapa nyeri Anda sekarang?', awal: draf.vas ?? 0, dari })} />}
        {tab === 'chat' && <Pesan data={data} status={status} coba={api.coba} izin={izinChat} buka={() => setIzinChat(true)} draf={tulis} setDraf={setTulis} kirim={kirimPesan} />}
        {tab === 'jad' && <Jadwal data={data} status={status} muat={muat} kembali={() => go('home')} pesan={pesan} />}
      </main>
      <nav className="menu" aria-label="Menu" inert={tutupi ? '' : undefined}>
        <span className={`pil${aktif === 'lat' ? ' hilang' : ''}`} style={{ transform: `translateX(${nomor * 100}%)` }} aria-hidden="true" />
        {MENU.map(([k, l, I]) => <button type="button" key={k} className={k === 'lat' ? 'tengah' : ''} aria-current={aktif === k ? 'page' : undefined} aria-label={k === 'lat' ? 'Latihan' : undefined} onClick={() => go(k)}>{k === 'lat' ? <i><I size={21} fill="currentColor" /></i> : <><I size={21} strokeWidth={2} /><span>{l}</span></>}{k === 'chat' && h.unread_messages > 0 && !dibaca && <em aria-label={`${h.unread_messages} pesan baru`}>{h.unread_messages}</em>}</button>)}
      </nav>
      {lembar && <LembarLatihan e={data.program?.find((x) => x.exercise_id === lembar.exercise_id) || lembar} media={media} diam={!!(timer || skala)} onTutup={() => setLembar(null)} onTimer={setTimer} onSelesai={(e) => selesaikan(e, null)} onBatalkan={(e) => { tandai(e, false); setLembar(null); }} />}
      {timer && <TimerAir latihan={timer} media={media} onTutup={() => setTimer(null)} onSelesai={(detik) => selesaikan(timer, null, detik)} />}
      {skala && <SkalaAir key={skala.untuk} {...skala} onSelesai={usaiSkala} />}
      {waspada && <div className="alas" onClick={() => setWaspada(false)}><div className="lapis" role="alertdialog" aria-modal="true" aria-label="Nyeri tinggi" onClick={(e) => e.stopPropagation()}><b>Hentikan latihan dulu dan kabari {h.therapist ? shortName(h.therapist) : 'terapis'}</b><button type="button" className="tombol" onClick={() => { setWaspada(false); go('chat'); }}>Chat {panggil(h.therapist)}</button><button type="button" className="tipis" onClick={() => setWaspada(false)}>Nanti</button></div></div>}
      {kabar && <div className="kabar" role="status">{kabar}</div>}
      {api.coba && <span className="coba">Uji coba, tidak ada yang disimpan</span>}
    </>
  );
};

const AirPage = () => {
  const { token } = useParams(), nav = useNavigate(), pilih = token === 'coba', demo = token === DEMO_TOKEN, [fase, setFase] = useState('muat'), [branding, setBranding] = useState(null), [session, setSession] = useState(null), [ket, setKet] = useState(''), [ulang, setUlang] = useState(0);
  const api = useMemo(() => apiCoba(demo ? demoApi : portalApi), [demo]);
  const sesiHabis = useCallback(() => { clearSession(token); setSession(null); setKet('Sesi berakhir. Masukkan tanggal lahir lagi.'); setFase('masuk'); }, [token]);
  useEffect(() => {
    let hidup = true; setSession(null); setFase('muat');
    if (pilih) { setFase('pilih'); return undefined; }
    if (demo) { setBranding(demoBranding); setSession('demo'); setFase('app'); return undefined; }
    (async () => {
      try {
        const b = await portalApi.branding(token); if (!hidup) return; setBranding(b);
        if (b.status !== 'active') { setKet(ALASAN[b.status] || ALASAN.invalid); setFase('tutup'); return; }
        const s = loadSession(token); setSession(s); setFase(s ? 'app' : 'masuk');
      } catch { if (hidup) setFase('gagal'); }
    })();
    return () => { hidup = false; };
  }, [token, demo, pilih, ulang]);
  // tinggi layar yang benar-benar terlihat (bilah alamat HP bergeser)
  useEffect(() => {
    const r = document.documentElement, f = () => r.style.setProperty('--ah', `${Math.round(window.visualViewport?.height || window.innerHeight)}px`);
    f(); window.addEventListener('resize', f); window.visualViewport?.addEventListener('resize', f); r.classList.add('air-kunci');
    return () => { window.removeEventListener('resize', f); window.visualViewport?.removeEventListener('resize', f); r.classList.remove('air-kunci'); r.style.removeProperty('--ah'); };
  }, []);
  const masuk = async (lahir) => { try { const r = await portalApi.verify(token, lahir); if (r.ok) { saveSession(token, r.session); setSession(r.session); setKet(''); setFase('app'); } return r; } catch { return { ok: false }; } };
  return (
    <div className="air">
      <Helmet><title>Portal pasien</title><meta name="robots" content="noindex,nofollow" /><meta name="theme-color" content="#ffffff" /></Helmet>
      {fase === 'app' && session && <Aplikasi key={token} token={token} session={session} api={api} sesiHabis={sesiHabis} keluar={() => { if (!demo) clearSession(token); setSession(null); setKet(''); nav('/p/coba/air'); }} />}
      {fase === 'pilih' && <PilihTautan />}
      {fase === 'masuk' && <Masuk branding={branding} notice={ket} masuk={masuk} />}
      {fase === 'tutup' && <div className="tunggu"><p>{ket}</p></div>}
      {fase === 'gagal' && <div className="tunggu"><p>Belum bisa terhubung. Periksa internet.</p><button type="button" className="tombol" onClick={() => { setFase('muat'); setUlang((n) => n + 1); }}>Coba lagi</button></div>}
    </div>
  );
};
export default AirPage;
