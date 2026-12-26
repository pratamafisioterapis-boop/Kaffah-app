import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { SKALA } from '@/lib/ukuranUtama';
import { fmtDate, fmtTime, initials, panggil, shortName } from './data';

const Pesan = ({ data, ukuran, status, coba, buka, izin, draf, setDraf, kirim }) => {
  const kotak = useRef(null), [galat, setGalat] = useState(''); const m = data.messages, t = data.home?.therapist;
  useEffect(() => { if (kotak.current) kotak.current.scrollTop = kotak.current.scrollHeight; }, [m?.length]);
  const kirimkan = async (e, cepat) => { e?.preventDefault(); const isi = (cepat || draf).trim(); if (!isi) return; if (!cepat) setDraf(''); setGalat(''); const gagal = await kirim(isi); if (gagal) { setGalat(gagal); if (!cepat) setDraf(isi); } };
  let hari = '';
  return (
    <div className="chat">
      <header><span className="av">{initials(shortName(t || data.home?.clinic?.name || 'K').replace(/^Ft\.?\s*/i, ''))}</span><span><b>{t ? shortName(t) : 'Terapis Anda'}</b><i>Dibalas saat terapis bertugas</i></span></header>
      <div className="gl chat-i" ref={kotak}>
        {coba && !izin ? <section className="k"><p>Membuka chat akan menandai pesan terapis sebagai sudah dibaca pasien ini.</p><button type="button" className="tombol" onClick={buka}>Tampilkan chat asli</button></section>
          : !m ? <p className="ket">{status.messages === 'gagal' ? 'Chat belum bisa dimuat.' : 'Memuat'}</p> : m.length === 0 ? <p className="ket tengah">Belum ada pesan.</p>
            : m.map((x, i) => { const h = fmtDate(x.at, { weekday: 'long', day: 'numeric', month: 'short' }), baru = h !== hari; hari = h; return <React.Fragment key={i}>{baru && <span className="chat-h">{h}</span>}<div className={`gb ${x.sender === 'patient' ? 'saya' : ''}`}>{x.otomatis && <em>Asisten Kaffah, jawaban otomatis</em>}{x.body}<i>{fmtTime(x.at)}</i></div></React.Fragment>; })}
      </div>
      {galat && <p className="galat" role="alert">{galat}</p>}
      <div className="cepat">{[`${ukuran?.[0]?.jenis === 'skala' ? SKALA[ukuran[0].kunci].nama : 'Keluhan'} bertambah`, 'Tanya soal latihan', 'Minta ubah jadwal'].map((q) => <button type="button" key={q} onClick={() => kirimkan(null, q)}>{q}</button>)}</div>
      <form onSubmit={kirimkan}><input value={draf} maxLength={2000} aria-label="Pesan" placeholder={`Tulis untuk ${panggil(t)}`} onChange={(e) => setDraf(e.target.value)} /><button aria-label="Kirim" disabled={!draf.trim()}><ArrowUp size={24} strokeWidth={2.6} /></button></form>
    </div>
  );
};
export default Pesan;
