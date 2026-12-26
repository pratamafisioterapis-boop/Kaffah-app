import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { LayarMuat } from '@/gaya/merkuri/Merkuri';
import { setClinicTimezone } from '@/lib/clinicTime';
import { clearSession } from '@/lib/patientPortal';
import AirPage from '../air/AirPage';
import Bilah from './Bilah';
import TinjauPdf from './TinjauPdf';
import { apiTinjau, panggil } from './data';
import { bacaTelegram, bersihkanAlamat, kirimTelegram } from './telegram';
import './tinjau.css';

// Review portal dan PDF pasien oleh owner, dibuka dari grup Telegram tanpa tanggal lahir (docs/TINJAU_PORTAL.md).
// Layar pasiennya komponen yang sama dengan /p/<token>; datanya hanya dibaca, tidak ada aksi yang dikirim.
const ALASAN = {
  luar: 'Halaman ini hanya bisa dibuka dari grup review di aplikasi Telegram.',
  bukan_owner: 'Halaman ini hanya untuk owner klinik.',
  tidak_ada: 'SOAP ini sudah tidak ada.',
  tanda_masuk: 'Tanda masuknya sudah lama. Buka lagi dari grup Telegram.',
  terpakai: 'Tanda masuknya sudah dipakai. Buka lagi dari grup Telegram.',
  berakhir: 'Sudah 30 menit atau ditutup. Buka lagi dari grup Telegram.',
};
const UMUR = 29 * 60000, kunci = (kode) => `tinjau:${kode}`;
// Sesi hanya diingat selama jendela Telegram ini terbuka, supaya memuat ulang halaman tidak meminta masuk lagi.
const ingat = (kode, isi) => { try { if (isi) window.sessionStorage.setItem(kunci(kode), JSON.stringify(isi)); else window.sessionStorage.removeItem(kunci(kode)); } catch { /* mode privat */ } };
const ingatan = (kode) => { try { const x = JSON.parse(window.sessionStorage.getItem(kunci(kode)) || 'null'); return x && x.sampai > Date.now() ? x : null; } catch { return null; } };

const TinjauPage = () => {
  const [awal] = useState(bacaTelegram), { kode, init } = awal, token = `tinjau-${kode}`;
  const [buka, setBuka] = useState(awal.buka), [masuk, setMasuk] = useState(null), [kartu, setKartu] = useState(null), [tolak, setTolak] = useState(''), [ulang, setUlang] = useState(0);
  useEffect(() => { kirimTelegram('web_app_ready'); kirimTelegram('web_app_expand'); kirimTelegram('web_app_setup_swipe_behavior', { allow_vertical_swipe: false }); }, []);
  useEffect(() => {
    let hidup = true; setTolak('');
    clearSession(token); // draf dan tab dari review sebelumnya
    (async () => {
      const lama = ingatan(kode); let r = lama;
      if (!r) {
        if (!kode || !init) { setTolak('luar'); return; }
        try { r = { ...await panggil('masuk', { kode, init_data: init }), sampai: Date.now() + UMUR }; } catch (e) { if (hidup) setTolak(e.alasan || 'gagal'); return; }
        ingat(kode, r);
      }
      if (!hidup) return; bersihkanAlamat(kode, awal.buka); if (r.branding?.timezone) setClinicTimezone(r.branding.timezone); setKartu(r.kartu); setMasuk(r);
    })();
    return () => { hidup = false; clearSession(token); };
  }, [awal, kode, init, token, ulang]);
  const habis = useCallback(() => { ingat(kode, null); setMasuk(null); setTolak('berakhir'); }, [kode]);
  const ubahKartu = useCallback((k) => { setKartu(k); setMasuk((m) => { if (m) ingat(kode, { ...m, kartu: k }); return m; }); }, [kode]);
  const sesi = masuk?.sesi, tinjau = useMemo(() => (sesi ? { token, sesi, branding: masuk.branding, api: apiTinjau(sesi), habis, keluar: () => kirimTelegram('web_app_close') } : null), [sesi]); // eslint-disable-line react-hooks/exhaustive-deps

  const bilah = kartu && <Bilah buka={buka} setBuka={setBuka} sesi={sesi} kartu={kartu} setKartu={ubahKartu} habis={habis} />;
  const kepala = <Helmet><title>Review portal pasien</title><meta name="robots" content="noindex,nofollow" /><meta name="referrer" content="no-referrer" /></Helmet>;
  if (tolak) return <div className="air">{kepala}<div className="tunggu"><h1 className="judul">Belum bisa dibuka</h1><p>{ALASAN[tolak] || 'Belum bisa terhubung. Periksa internet.'}</p>{!ALASAN[tolak] && <button type="button" className="tombol" onClick={() => setUlang((n) => n + 1)}>Coba lagi</button>}</div></div>;
  if (!tinjau) return <div className="air">{kepala}<LayarMuat /></div>;
  if (buka === 'pdf') return <div className="air">{kepala}{bilah}<main className="hal"><TinjauPdf sesi={sesi} habis={habis} /></main></div>;
  return <AirPage tinjau={tinjau} bilah={bilah} />;
};
export default TinjauPage;
