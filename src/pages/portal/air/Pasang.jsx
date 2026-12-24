import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Copy, Download, MoreVertical, MoreHorizontal, Share, PlusSquare } from 'lucide-react';
import { detectPlatform, isStandalone } from '@/lib/portalPwa';
import './pasang.css';

// Memasang portal ke layar utama. Android dan komputer: jendela pasang bawaan peramban, sekali ketuk (beforeinstallprompt,
// ditangkap lebih awal di index.html). iPhone: Apple tidak menyediakan pemasangan dari situs, jadi pasien dituntun
// langkah demi langkah. Peramban di dalam aplikasi lain (WhatsApp, Instagram) tidak bisa memasang: dibuka dulu di Chrome atau Safari.
const KUNCI = 'clinara-portal:install-dismissed', HARI = 14;
const baruDitunda = () => { try { const t = Number(window.localStorage.getItem(KUNCI) || 0); return !!t && Date.now() - t < HARI * 86400000; } catch { return false; } };
const tunda = () => { try { window.localStorage.setItem(KUNCI, String(Date.now())); } catch { /* abaikan */ } };

export const usePasang = (aktif) => {
  const [acara, setAcara] = useState(() => window.__clinaraBip || null), [status, setStatus] = useState(''), [plat] = useState(detectPlatform);
  useEffect(() => {
    const tawar = (e) => { e.preventDefault(); window.__clinaraBip = e; setAcara(e); }, jadi = () => { window.__clinaraBip = null; setAcara(null); setStatus('terpasang'); };
    window.addEventListener('beforeinstallprompt', tawar); window.addEventListener('appinstalled', jadi);
    return () => { window.removeEventListener('beforeinstallprompt', tawar); window.removeEventListener('appinstalled', jadi); };
  }, []);
  const pasang = useCallback(async () => {
    const e = window.__clinaraBip; if (!e) return;
    // tiap tawaran hanya bisa dipakai sekali; bila ditolak atau kedaluwarsa, baris di beranda menampilkan panduan
    let hasil = ''; try { await e.prompt(); hasil = (await e.userChoice)?.outcome === 'accepted' ? 'memasang' : 'batal'; } catch { /* panduan */ }
    if (window.__clinaraBip === e) window.__clinaraBip = null;
    setAcara(window.__clinaraBip); setStatus((s) => (s === 'terpasang' ? s : hasil)); if (hasil === 'batal') setTimeout(() => setStatus((s) => (s === 'batal' ? '' : s)), 0);
  }, []);
  const cara = !aktif || isStandalone() ? null : acara ? 'langsung' : plat.inApp ? 'luar' : plat.ios ? 'ios' : plat.android ? 'android' : null;
  return { cara: status === 'terpasang' || status === 'memasang' ? status : cara, batal: status === 'batal', plat, pasang, baruDitunda, tunda };
};

/** Baris di beranda, supaya pemasangan selalu bisa dibuka lagi. */
export const BarisPasang = ({ cara, onBuka }) => (!cara || cara === 'terpasang' || cara === 'memasang' ? null
  : <button type="button" className="k baris-pasang" onClick={onBuka}><i><Download size={20} aria-hidden="true" /></i><span><b>Pasang aplikasi</b><small>Buka tanpa tanggal lahir lagi</small></span><ChevronRight size={18} aria-hidden="true" /></button>);

// Letak tombol peramban mengikuti pengaturan tiap HP dan tidak bisa dibaca situs: sebut ikonnya, jangan posisinya.
// Safari 26 ke atas (dan sebagian pengaturannya) menyembunyikan Bagikan di balik titik tiga.
const langkahIos = () => {
  const baru = Number((navigator.userAgent.match(/Version\/(\d+)/) || [])[1] || 0) >= 26;
  return [[Share, baru ? <>Ketuk <b>Bagikan</b>. Belum terlihat? Ketuk titik tiga <MoreHorizontal size={18} aria-hidden="true" /> dulu</> : <>Ketuk <b>Bagikan</b></>],
    [PlusSquare, <>Geser ke bawah, pilih <b>Tambah ke Layar Utama</b></>], [Check, <>Ketuk <b>Tambah</b></>]];
};
const LANGKAH_ANDROID = [[MoreVertical, <>Ketuk <b>titik tiga</b> di samping alamat</>], [PlusSquare, <>Pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b></>], [Check, <>Ketuk <b>Instal</b></>]];

const Langkah = ({ isi }) => <ol className="ps-langkah" style={{ '--n': isi.length }}>{isi.map(([I, t], i) => <li key={i} style={{ '--i': i }}><i><I size={21} aria-hidden="true" /></i><span>{t}</span></li>)}</ol>;

// ikon yang sama dengan yang nanti muncul di layar utama (api/portal-manifest.js)
const Ikon = ({ jadi }) => {
  const kaffah = /(^|\.)kaffahphysio\.id$/.test(window.location.hostname);
  return <div className={`ps-ikon${jadi ? ' jadi' : ''}`} aria-hidden="true"><img src={kaffah ? '/logo192.png' : '/clinara-icon-app.png'} alt="" />{jadi && <u><Check size={18} strokeWidth={3} /></u>}</div>;
};

/** Lembar pemasangan, muncul sendiri setelah pasien pertama kali masuk. */
export const LembarPasang = ({ pasangan, branding, onTutup }) => {
  const { cara, plat, pasang, batal } = pasangan, [salin, setSalin] = useState(''), ref = useRef(null), nama = branding?.clinic_name || 'klinik';
  useEffect(() => { ref.current?.focus({ preventScroll: true }); const f = (e) => { if (e.key === 'Escape') onTutup(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onTutup]);
  // peramban tidak selalu mengabari saat pemasangan selesai
  const [lama, setLama] = useState(false);
  useEffect(() => { if (cara !== 'memasang') return undefined; const t = setTimeout(() => setLama(true), 12000); return () => clearTimeout(t); }, [cara]);
  useEffect(() => { if (!cara || batal) onTutup(); }, [cara, batal, onTutup]);
  if (!cara) return null;
  const jadi = cara === 'terpasang' || (cara === 'memasang' && lama), alamat = `${window.location.origin}${window.location.pathname}`;
  const salinTautan = async () => { try { await navigator.clipboard.writeText(alamat); setSalin('Tautan disalin'); } catch { setSalin('Belum tersalin. Tekan lama tautan di chat, lalu salin.'); } };
  return (
    <div className="alas ps-alas" onClick={onTutup}>
      <div ref={ref} tabIndex={-1} className="lapis ps" role="dialog" aria-modal="true" aria-labelledby="ps-judul" onClick={(e) => e.stopPropagation()}>
        <Ikon jadi={jadi} />
        <h2 id="ps-judul">{jadi ? 'Aplikasi terpasang' : cara === 'memasang' ? 'Sedang dipasang' : 'Pasang aplikasi'}<span>{jadi ? `Buka ${nama} dari layar utama.` : cara === 'memasang' ? 'Tunggu sebentar.' : 'Buka dari layar utama, tanpa tanggal lahir lagi.'}</span></h2>
        {cara === 'langsung' && <button type="button" className="tombol" onClick={pasang}><Download size={19} aria-hidden="true" />Pasang sekarang</button>}
        {cara === 'android' && <Langkah isi={LANGKAH_ANDROID} />}
        {cara === 'ios' && <Langkah isi={langkahIos()} />}
        {cara === 'luar' && (plat.android
          ? <a className="tombol" href={`intent://${window.location.host}${window.location.pathname}#Intent;scheme=https;package=com.android.chrome;end`}>Buka di Chrome</a>
          : <><p className="ket">Pemasangan hanya bisa dari Safari. Salin tautan, lalu tempel di Safari.</p><button type="button" className="tombol" onClick={salinTautan}><Copy size={18} aria-hidden="true" />Salin tautan</button><p className="ket" role="status">{salin}</p></>)}
        {cara !== 'memasang' || jadi ? <button type="button" className={jadi ? 'tombol' : 'ps-nanti'} onClick={onTutup}>{jadi ? 'Selesai' : 'Nanti'}</button> : <span className="ps-jalan" role="progressbar" aria-label="Memasang aplikasi" />}
      </div>
    </div>
  );
};
