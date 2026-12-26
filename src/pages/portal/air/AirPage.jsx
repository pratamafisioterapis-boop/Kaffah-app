import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { portalApi, loadSession, rememberPortal, saveSession, clearSession } from '@/lib/patientPortal';
import { clinicWallToDate, setClinicTimezone } from '@/lib/clinicTime';
import { isHoldExercise } from '@/lib/exerciseTimer';
import { alamatKlinikLain, detectPlatform, ikonPortal, isStandalone, requestPersistentStorage, setPortalManifest } from '@/lib/portalPwa';
import { DEMO_TOKEN, demoApi, demoBranding } from '../design-preview/demoData';
import { LayarMuat } from '@/gaya/merkuri/Merkuri';
import { alasan, apiCoba, panggil, shortName, useData, useDraf, useMedia } from './data';
import { getar } from './air';
import SkalaAir from './SkalaAir';
import { kunciUkuran, SKALA, teksUkuran, ukuranDari, ukuranTerkini } from '@/lib/ukuranUtama';
import Masuk from './Masuk';
import { BarisPasang, LembarPasang, usePasang } from './Pasang';
import Menu from './Menu';
import Beranda from './Beranda';
import Progres from './Progres';
import Latihan, { LembarLatihan } from './Latihan';
import TimerAir from './TimerAir';
import HitungSet from './HitungSet';
import Keluhan from './Keluhan';
import Pesan from './Pesan';
import Jadwal from './Jadwal';
import './air.css';
import './lebar.css';

// Portal pasien, dibuka dari tautan /p/<token> yang dikirim klinik. Tanpa login: pasien memasukkan tanggal lahir, sesinya
// disimpan di perangkat sampai tautan dinonaktifkan. Skema dan RPC: supabase/manual/9_portal_pasien_clinara.sql
// Mode coba (prop coba): /p/<token>/air membaca data asli tetapi tidak mengirim aksi apa pun (lihat apiCoba).
// /p/coba/air: tempel tautan portal untuk membukanya dalam mode coba. /p/demo/air memakai data contoh.
const ALASAN = { invalid: 'Tautan ini tidak dikenali. Minta tautan baru ke klinik Anda.', locked: 'Tautan terkunci karena terlalu banyak salah tanggal lahir. Hubungi klinik untuk membukanya.', disabled: 'Akses ke tautan ini sedang dinonaktifkan. Hubungi klinik Anda.', expired: 'Tautan ini sudah kedaluwarsa. Minta tautan baru ke klinik Anda.' };
const TAB = ['home', 'prog', 'lat', 'kel', 'chat', 'jad'];
// data yang disegarkan setiap tab dibuka
const NYERI = { jenis: 'skala', kunci: 'nyeri', dx: '' };
// skala tinggi yang perlu segera dikabarkan ke terapis
const WASPADA = ['nyeri', 'sesak', 'pusing'];
const SEGAR = { home: ['home', 'goals', 'feedback', 'program'], prog: ['progress', 'goals', 'postop'], lat: ['program'], kel: ['feedback'] };

const PilihTautan = () => {
  const nav = useNavigate(), [v, setV] = useState(''), [galat, setGalat] = useState('');
  const kirim = (e) => { e.preventDefault(); const t = (v.match(/\/p\/([\w-]+)/) || v.trim().match(/^([\w-]{12,})$/) || [])[1]; if (t) nav(`/p/${t}/air`); else setGalat('Tautan portal tidak dikenali.'); };
  return (
    <form className="gerbang" onSubmit={kirim}><h1>Uji portal pasien</h1><label htmlFor="air-tautan"><b>Tautan portal pasien</b></label>
      <input id="air-tautan" className="tautan" value={v} onChange={(e) => { setV(e.target.value); setGalat(''); }} placeholder="https://.../p/..." autoComplete="off" />
      {galat && <p className="galat" role="alert">{galat}</p>}<button className="tombol">Buka data pasien</button><button type="button" className="tipis" onClick={() => nav(`/p/${DEMO_TOKEN}/air`)}>Lihat data contoh</button></form>
  );
};

const Aplikasi = ({ token, session, api, keluar, sesiHabis, pasang, onSiap }) => {
  const { data, status, muat, setData } = useData(session, sesiHabis, api), media = useMedia(token, session, data.program, api), D = api.coba ? 'air-' : ''; // draf mode coba terpisah dari milik pasien
  const [tabIsi, setTab] = useDraf(token, `${D}tab`, 'home'), tab = TAB.includes(tabIsi) ? tabIsi : { fb: 'kel', book: 'jad' }[tabIsi] || 'home';
  const [skala, setSkala] = useState(null), [lembar, setLembar] = useState(null), [timer, setTimer] = useState(null), [waspada, setWaspada] = useState(''), [kabar, setKabar] = useState(''), [izinChat, setIzinChat] = useState(!api.coba || !!api.tinjau);
  const [draf, setDraf] = useDraf(token, `${D}draft-feedback`, { isi: {}, tags: [], msg: '' }), [tulis, setTulis] = useDraf(token, `${D}draft-chat`, ''), [catatanJadwal, setCatatanJadwal] = useDraf(token, `${D}draft-booking-note`, ''), tk = useRef(null), pertama = useRef(true);
  useEffect(() => { muat('home', 'features', 'program', 'goals', 'progress', 'postop', 'feedback'); }, [muat]);
  useEffect(() => { if (tab === 'jad') muat('booking'); if (tab === 'chat' && izinChat) muat('messages'); }, [tab, izinChat, muat]);
  // Hanya di portal asli: data disegarkan saat pindah tab, beranda tiap 30 detik (lencana chat), chat tiap 8 detik.
  useEffect(() => { if (pertama.current) { pertama.current = false; return; } if (!api.coba && SEGAR[tab]) muat(...SEGAR[tab]); }, [tab, api, muat]);
  useEffect(() => { if (api.coba) return undefined; const t = setInterval(() => { if (!document.hidden) muat(tab === 'chat' ? 'messages' : 'home'); }, tab === 'chat' ? 8000 : 30000); return () => clearInterval(t); }, [tab, api, muat]);
  const tutupJadwal = tab === 'jad' && data.features && !data.features.booking_enabled;
  useEffect(() => { if (tutupJadwal) setTab('home'); }, [tutupJadwal, setTab]);
  const beri = (t) => { setKabar(t); clearTimeout(tk.current); tk.current = setTimeout(() => setKabar(''), 2400); };
  const go = useCallback((t) => setTab(t), [setTab]);
  const h = data.home, siap = !!h || status.home === 'gagal';
  useEffect(() => { if (siap) onSiap(); }, [siap, onSiap]);

  // ukuran utama mengikuti diagnosa (ukuranUtama.js). Nilainya: laporan pasien bila lebih baru dari sesi terapis
  const ukuran = useMemo(() => ukuranDari(h?.diagnosa), [h?.diagnosa]);
  const terkini = useCallback((u) => {
    const x = ukuranTerkini(u, data.progress?.entries, data.feedback);
    return x.v == null && u.kunci === 'nyeri' ? { ...x, v: h?.vas_latest ?? null } : x;
  }, [data.feedback, data.progress, h?.vas_latest]);

  const lapor = async (vas, tags, message, ukuranIsi = null) => {
    try { await api.submitFeedback(session, vas, tags, message, ukuranIsi); } catch (e) { if (e.sessionInvalid) sesiHabis(); else beri(alasan(e, 'Laporan gagal dikirim')); return false; }
    setData((d) => ({ ...d, feedback: [{ at: new Date().toISOString(), vas, tags, message, ukuran: ukuranIsi }, ...(d.feedback || [])] })); if (!api.coba) muat('feedback'); return true;
  };
  const isiUkuran = (u, nilai) => (u.kunci === 'nyeri' ? null : { kunci: u.kunci, dx: u.dx, nilai });
  const simpanUkuran = async (u, nilai) => { const ok = await lapor(u.kunci === 'nyeri' ? nilai : null, [], '', isiUkuran(u, nilai)); if (ok) beri('Sudah dicatat'); return ok; };
  // Satu laporan memuat nyeri dan satu ukuran lain; ukuran kedua dikirim lebih dulu sendiri supaya keluhan dan ceritanya tetap satu laporan.
  const kirimKeluhan = async (daftar, tags, msg) => {
    const vas = daftar.find((x) => x.u.kunci === 'nyeri')?.nilai ?? null, [satu, ...sisa] = daftar.filter((x) => x.u.kunci !== 'nyeri');
    for (const x of sisa) { if (!await lapor(null, [], '', isiUkuran(x.u, x.nilai))) return false; setDraf((d) => ({ ...d, isi: { ...(d.isi || {}), [kunciUkuran(x.u)]: null } })); }
    return lapor(vas, tags, msg, satu ? isiUkuran(satu.u, satu.nilai) : null);
  };
  const tandai = async (e, done, detik = null, fb = null, set = null) => {
    try { await api.logExercise(session, e.exercise_id, done, detik, fb, set); } catch (x) { if (x.sessionInvalid) sesiHabis(); else beri(alasan(x, 'Latihan gagal disimpan')); return; }
    setData((d) => ({ ...d, program: d.program.map((x) => (x.exercise_id === e.exercise_id ? { ...x, done_today: done } : x)) }));
    getar(done ? [12, 40, 12] : 8); beri(done ? 'Latihan dicatat selesai' : 'Tanda selesai dibatalkan'); if (!api.coba) muat('program', 'home');
  };
  // Setelah latihan ditanya skala utamanya (misalnya sesak); nyeri bila ukuran utamanya bukan skala. Yang bukan nyeri masuk ke catatan untuk terapis.
  const skalaLatihan = ukuran.find((u) => u.jenis === 'skala') || NYERI;
  const selesaikan = (e, dari, detik = null, set = null) => setSkala({ untuk: 'latihan', kunci: skalaLatihan.kunci, judul: `${SKALA[skalaLatihan.kunci].nama} setelah ${e.title.length > 28 ? 'latihan ini' : e.title}?`, awal: terkini(skalaLatihan).v ?? 0, dari, batal: 'Lewati', catatan: true, e, detik, set });
  const usaiSkala = async (r) => {
    const s = skala; setSkala(null);
    if (s.untuk === 'latihan') { setTimer(null); setLembar(null); await tandai(s.e, true, s.detik, !r ? null : s.kunci === 'nyeri' ? { pain: r.v, note: r.catatan } : { pain: null, note: [teksUkuran({ kunci: s.kunci, nilai: r.v }), r.catatan].filter(Boolean).join('. ') }, s.set); }
    else if (s.untuk === 'harian' && r) await simpanUkuran(ukuran.find((u) => u.kunci === s.kunci) || { ...NYERI, kunci: s.kunci }, r.v); else if (r) setDraf((d) => ({ ...d, isi: { ...(d.isi || {}), [s.kunci]: r.v } }));
    if (r && r.v > 5 && WASPADA.includes(s.kunci || 'nyeri')) setWaspada(s.kunci || 'nyeri');
  };
  const kirimPesan = async (isi) => {
    try { await api.sendMessage(session, isi); } catch (e) { if (e.sessionInvalid) sesiHabis(); return alasan(e, 'Pesan belum terkirim. Coba lagi.'); }
    if (api.coba) { if (izinChat) setData((d) => ({ ...d, messages: [...(d.messages || []), { sender: 'patient', body: isi, at: new Date().toISOString() }] })); else beri('Pesan uji, tidak dikirim'); } else await muat('messages'); return null;
  };
  const pesan = async (tid, tgl, jam, catatan) => { try { await api.book(session, tid, tgl, jam, catatan); const mulai = clinicWallToDate(tgl, jam).toISOString(), lama = h.next_appointment; if (!lama || new Date(lama.appointment_date) > new Date(mulai)) setData((d) => ({ ...d, home: { ...d.home, next_appointment: { appointment_date: mulai } } })); setCatatanJadwal(''); if (!api.coba) muat('home'); return { ok: true }; } catch (e) { if (e.sessionInvalid) sesiHabis(); return { ok: false, pesan: alasan(e, 'Jadwal gagal dibuat. Coba lagi.') }; } };

  if (!h) return status.home === 'gagal' ? <div className="tunggu"><p>Belum bisa terhubung.</p><button type="button" className="tombol" onClick={() => muat('home')}>Coba lagi</button></div> : <LayarMuat />;
  const tutupi = !!(skala || lembar || timer);
  return (
    <>
      <main key={tab} className={`hal h-${tab}`} inert={tutupi ? '' : undefined}>
        {tab === 'home' && <Beranda data={data} status={status} media={media} ukuran={ukuran} terkini={terkini} simpanUkuran={simpanUkuran} skalaTerbuka={skala?.untuk === 'harian'} go={go} keluar={keluar} coba={api.coba && !api.tinjau} pasang={pasang} mulaiLatihan={setLembar}
          bukaSkala={(kunci, dari) => setSkala({ untuk: 'harian', kunci, judul: SKALA[kunci].tanya, awal: terkini({ jenis: 'skala', kunci }).v ?? 0, dari })} />}
        {tab === 'prog' && <Progres data={data} status={status} muat={muat} ukuran={ukuran} />}
        {tab === 'lat' && <Latihan ukuran={ukuran} data={data} status={status} media={media} muat={muat} buka={setLembar} onSelesai={selesaikan} onBatalkan={(e) => tandai(e, false)} />}
        {tab === 'kel' && <Keluhan data={data} ukuran={ukuran} terkini={terkini} draf={draf} setDraf={setDraf} kirim={kirimKeluhan} bukaSkala={(kunci, dari) => setSkala({ untuk: 'keluhan', kunci, judul: SKALA[kunci].tanya, awal: draf.isi?.[kunci] ?? 0, dari })} />}
        {tab === 'chat' && <Pesan ukuran={ukuran} data={data} status={status} coba={api.coba} izin={izinChat} buka={() => setIzinChat(true)} draf={tulis} setDraf={setTulis} kirim={kirimPesan} />}
        {tab === 'jad' && !tutupJadwal && <Jadwal catatan={catatanJadwal} setCatatan={setCatatanJadwal} data={data} status={status} muat={muat} kembali={() => go('home')} pesan={pesan} />}
      </main>
      <Menu tab={tab} go={go} home={h} booking={!!data.features?.booking_enabled} tutupi={tutupi} keluar={keluar} teksKeluar={api.coba && !api.tinjau ? 'Keluar dari halaman uji' : 'Keluar dari perangkat ini'} />
      {lembar && <LembarLatihan e={data.program?.find((x) => x.exercise_id === lembar.exercise_id) || lembar} media={media} diam={!!(timer || skala)} onTutup={() => setLembar(null)} onTimer={setTimer} onSelesai={(e) => selesaikan(e, null)} onBatalkan={(e) => { tandai(e, false); setLembar(null); }} />}
      {timer && (isHoldExercise(timer.exercise_type, timer.dose, timer.timer) ? <TimerAir latihan={timer} media={media} onTutup={() => setTimer(null)} onSelesai={(detik) => selesaikan(timer, null, detik)} />
        : <HitungSet latihan={timer} media={media} onTutup={() => setTimer(null)} onSelesai={(detik, set) => selesaikan(timer, null, detik, set)} />)}
      {skala && <SkalaAir key={skala.untuk} {...skala} onSelesai={usaiSkala} />}
      {waspada && <div className="alas" onClick={() => setWaspada('')}><div className="lapis" role="alertdialog" aria-modal="true" aria-label={`${SKALA[waspada].nama} tinggi`} onClick={(e) => e.stopPropagation()}><b>Hentikan latihan dulu dan kabari {h.therapist ? shortName(h.therapist) : 'terapis'}</b>{waspada === 'sesak' && <p>Kalau sesaknya makin berat, segera ke IGD.</p>}<button type="button" className="tombol" onClick={() => { setWaspada(''); go('chat'); }}>Chat {panggil(h.therapist)}</button><button type="button" className="tipis" onClick={() => setWaspada('')}>Nanti</button></div></div>}
      {kabar && <div className="kabar" role="status">{kabar}</div>}
      {api.coba && !api.tinjau && <span className="coba">Uji coba, tidak ada yang disimpan</span>}
    </>
  );
};

// tinjau: { token, sesi, branding, api, habis, keluar } dari halaman review owner (../tinjau): sesi dan datanya sudah siap, tanpa aksi apa pun.
const AirPage = ({ coba: uji = false, tinjau = null, bilah = null }) => {
  const coba = uji || !!tinjau, params = useParams(), token = tinjau ? tinjau.token : params.token, nav = useNavigate(), pilih = coba && token === 'coba', demo = coba && token === DEMO_TOKEN, [fase, setFase] = useState('muat'), [branding, setBranding] = useState(null), [session, setSession] = useState(null), [ket, setKet] = useState(''), [ulang, setUlang] = useState(0);
  const [tirai, setTirai] = useState(false), [siap, setSiap] = useState(false), [ajak, setAjak] = useState(false), pasangan = usePasang(!coba); // tirai: layar masuk masih menutupi beranda
  const api = useMemo(() => (tinjau ? tinjau.api : coba ? apiCoba(demo ? demoApi : portalApi) : portalApi), [tinjau, coba, demo]);
  const sesiHabis = useCallback(() => { if (tinjau) { tinjau.habis(); return; } clearSession(token); setSession(null); setKet('Sesi berakhir. Masukkan tanggal lahir lagi.'); setFase('masuk'); }, [token, tinjau]);
  useEffect(() => {
    let hidup = true; setSession(null); setFase('muat');
    if (tinjau) { setBranding(tinjau.branding); setSession(tinjau.sesi); setFase('app'); return undefined; }
    if (pilih) { setFase('pilih'); return undefined; }
    if (demo) { setBranding(demoBranding); setSession('demo'); setFase('app'); return undefined; }
    (async () => {
      try {
        const b = await portalApi.branding(token); if (!hidup) return; const pindah = alamatKlinikLain(b); if (pindah) { window.location.replace(pindah); return; } if (b.timezone) setClinicTimezone(b.timezone); setBranding(b);
        if (b.status !== 'active') { setKet(ALASAN[b.status] || ALASAN.invalid); setFase('tutup'); return; }
        let s = loadSession(token);
        // Aplikasi terpasang dibuka pertama kali dengan kode serah-terima (?h=): tukar jadi sesi tanpa tanggal lahir.
        const q = new URLSearchParams(window.location.search), kode = q.get('h');
        if (kode || q.has('src')) { q.delete('h'); q.delete('src'); const sisa = q.toString(); window.history.replaceState(window.history.state, '', `${window.location.pathname}${sisa ? `?${sisa}` : ''}${window.location.hash}`); }
        if (!s && kode && !coba) {
          try { const r = await portalApi.redeemHandoff(token, kode); if (r?.ok && r.session) { saveSession(token, r.session); s = r.session; requestPersistentStorage(); } } catch { /* lanjut ke tanggal lahir */ }
          if (!hidup) return;
        }
        setSession(s); setFase(s ? 'app' : 'masuk');
      } catch { if (hidup) setFase('gagal'); }
    })();
    return () => { hidup = false; };
  }, [token, demo, pilih, coba, ulang, tinjau]);
  // Manifest aplikasi mengikuti tautan ini. Kode serah-terima membuat aplikasi di layar utama (penyimpanannya terpisah di
  // iPhone) langsung masuk tanpa tanggal lahir. Android memakai penyimpanan yang sama dengan Chrome: kode tidak perlu, dan mengganti
  // manifest di sana membatalkan tawaran pasang yang sudah siap.
  useEffect(() => {
    if (coba || !branding || branding.status === 'invalid') return undefined;
    let hidup = true; const dasar = { token, name: branding.clinic_name, color: branding.brand_color, ikon: ikonPortal(token, branding, 180) };
    setPortalManifest(dasar);
    if (session) { rememberPortal(token); if (!isStandalone() && !detectPlatform().android) portalApi.issueHandoff(session).then((h) => { if (hidup && h) setPortalManifest({ ...dasar, handoff: h }); }).catch(() => {}); }
    return () => { hidup = false; };
  }, [coba, branding, token, session]);
  // tinggi layar yang benar-benar terlihat (bilah alamat HP bergeser)
  useEffect(() => {
    const r = document.documentElement, f = () => { r.style.setProperty('--ah', `${Math.round(window.visualViewport?.height || window.innerHeight)}px`); if (window.scrollY) window.scrollTo(0, 0); };
    f(); window.addEventListener('resize', f); window.visualViewport?.addEventListener('resize', f); r.classList.add('air-kunci');
    return () => { window.removeEventListener('resize', f); window.visualViewport?.removeEventListener('resize', f); r.classList.remove('air-kunci'); r.style.removeProperty('--ah'); };
  }, []);
  const masuk = async (lahir) => { try { const r = await portalApi.verify(token, lahir); if (r.ok) { saveSession(token, r.session); setSiap(false); setTirai(true); setSession(r.session); setKet(''); setFase('app'); requestPersistentStorage(); } return r; } catch { return { ok: false }; } };
  // Portal asli: sesi di perangkat ini dimatikan di server. Mode coba tidak menyentuh sesi server.
  const keluar = async () => {
    if (tinjau) { tinjau.keluar(); return; }
    if (coba) { if (!demo) clearSession(token); setSession(null); setKet(''); nav('/p/coba/air'); return; }
    try { await portalApi.logout(session); } catch { /* tetap keluar di perangkat ini */ }
    clearSession(token); setSession(null); setKet('Anda sudah keluar dari perangkat ini.'); setFase('masuk');
  };
  const onSiap = useCallback(() => setSiap(true), []), onUsai = useCallback(() => setTirai(false), []);
  const { cara, baruDitunda, tunda } = pasangan, tutupAjakan = useCallback(() => { tunda(); setAjak(false); }, [tunda]);
  // Ajakan pasang muncul sendiri begitu beranda terbuka, sekali per 14 hari; batal bila pasien keburu mengetuk sesuatu.
  const ajakan = fase === 'app' && siap && !tirai && !!cara;
  useEffect(() => {
    if (!ajakan || baruDitunda()) return undefined;
    const t = setTimeout(() => setAjak(true), 1100), batal = () => clearTimeout(t); window.addEventListener('pointerdown', batal, { once: true });
    return () => { batal(); window.removeEventListener('pointerdown', batal); };
  }, [ajakan, baruDitunda]);
  const pasang = <BarisPasang cara={cara} onBuka={() => setAjak(true)} />;
  return (
    <div className="air">
      <Helmet><title>{!coba && branding?.clinic_name ? `${branding.clinic_name} · Clinara` : 'Portal pasien'}</title><meta name="robots" content="noindex,nofollow" /><meta name="theme-color" content="#ffffff" /></Helmet>
      {bilah}
      {fase === 'muat' && <LayarMuat />}
      {fase === 'app' && session && <Aplikasi key={token} token={token} session={session} api={api} sesiHabis={sesiHabis} keluar={keluar} pasang={pasang} onSiap={onSiap} />}
      {fase === 'app' && ajak && <LembarPasang pasangan={pasangan} branding={branding} ikon={ikonPortal(token, branding)} onTutup={tutupAjakan} />}
      {fase === 'pilih' && <PilihTautan />}
      {(fase === 'masuk' || tirai) && <Masuk branding={branding} notice={ket} masuk={masuk} siap={siap} onUsai={onUsai} alasan={ALASAN} />}
      {fase === 'tutup' && <div className="tunggu"><h1 className="judul">Tautan tidak bisa dipakai<span>{branding?.clinic_name}</span></h1><p>{ket}</p></div>}
      {fase === 'gagal' && <div className="tunggu"><p>Belum bisa terhubung. Periksa internet.</p><button type="button" className="tombol" onClick={() => { setFase('muat'); setUlang((n) => n + 1); }}>Coba lagi</button></div>}
    </div>
  );
};
export default AirPage;
