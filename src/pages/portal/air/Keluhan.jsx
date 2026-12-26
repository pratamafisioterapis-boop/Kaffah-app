import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { tinta, warnaAir } from './air';
import { SKALA, teksUkuran } from '@/lib/ukuranUtama';
import { Penggaris, Wajah } from './SkalaAir';
import { fmtDate, TAG } from './data';

const Keluhan = ({ data, ukuran, draf, setDraf, bukaSkala, kirim }) => {
  // skala utamanya bila ada; ukuran lain diisi di beranda, jadi di sini nyeri menjadi tambahan yang boleh kosong
  const u = ukuran.find((x) => x.jenis === 'skala'), kunci = u?.kunci || 'nyeri', { judul, kata } = SKALA[kunci];
  const [sibuk, setSibuk] = useState(false), [terkirim, setTerkirim] = useState(false);
  const { vas = null, tags = [], msg = '' } = draf || {}, r = [...(data.feedback || [])].sort((a, b) => new Date(b.at) - new Date(a.at));
  const ubah = (o) => setDraf((d) => ({ ...d, ...o }));
  const siap = vas != null || (!u && (tags.length > 0 || msg.trim() !== ''));
  const simpan = async (e) => { e.preventDefault(); if (!siap) return; setSibuk(true); const ok = await kirim(vas, tags, msg.trim(), u); setSibuk(false); if (ok) { setDraf({ vas: null, tags: [], msg: '' }); setTerkirim(true); } };
  return (
    <div className="gl"><div className="kolom dua">
      <h1 className="judul">Keluhan<span>Dibaca terapis sebelum sesi berikutnya.</span></h1>
      <div className="lajur">
      {terkirim ? <section className="k sukses"><span><Check size={26} strokeWidth={2.8} /></span><b>Laporan terkirim</b><button type="button" className="tipis" onClick={() => setTerkirim(false)}>Kirim laporan lain</button></section> : (
        <form onSubmit={simpan}>
          <button type="button" className="k kel-n" style={{ color: tinta(vas ?? 0), '--air': warnaAir(vas ?? 0), '--isi': vas == null ? '0%' : `${16 + vas * 6}%` }} onClick={(e) => bukaSkala(kunci, e.currentTarget.getBoundingClientRect())}>
            <span className="hero-j"><b>{judul}{!u && ' (opsional)'}</b><span>{vas == null ? 'Ketuk untuk mengisi' : kata[vas]}</span></span>
            {vas != null && <span className="hero-n"><b>{vas}</b><span className="per">dari 10</span><span className="hero-w"><Wajah n={vas} ukuran={42} /></span></span>}
            <Penggaris n={vas} kunci={kunci} />
          </button>
          <section className="k"><b className="jdl" id="air-tag">Yang Anda rasakan</b><div className="pilih" role="group" aria-labelledby="air-tag">{TAG.map((t) => <button type="button" key={t} aria-pressed={tags.includes(t)} onClick={() => ubah({ tags: tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t] })}>{t}</button>)}</div>
            <label className="jdl" htmlFor="air-msg">Cerita singkat (opsional)</label><textarea id="air-msg" rows={3} maxLength={2000} value={msg} onChange={(e) => ubah({ msg: e.target.value })} placeholder="Misalnya: nyeri setelah menyetir 1 jam" /></section>
          <button type="submit" className="tombol" disabled={sibuk || !siap}>{sibuk ? 'Mengirim' : !siap && u ? `Isi ${judul.toLowerCase()} dulu` : 'Kirim ke terapis'}</button>
        </form>
      )}
      </div>
      <section className="k"><b className="jdl">Riwayat laporan</b>{r.length === 0 && <p className="ket">Belum ada laporan.</p>}
        {r.map((f) => {
          const n = f.vas ?? (typeof f.ukuran?.nilai === 'number' ? f.ukuran.nilai : null), k = f.vas != null ? 'nyeri' : f.ukuran?.kunci;
          return <div className="riw" key={f.at}>{n != null && <span className="riw-n" style={{ background: warnaAir(n), color: tinta(n) }}>{n}</span>}<span><b>{n != null && SKALA[k] ? SKALA[k].kata[n] : teksUkuran(f.ukuran) || 'Cerita'}</b><i>{fmtDate(f.at, { weekday: 'short', day: 'numeric', month: 'short' })}</i>{(f.tags?.length > 0 || f.message) && <p>{[(f.tags || []).join(', '), f.message].filter(Boolean).join('. ')}</p>}</span></div>;
        })}
      </section>
    </div></div>
  );
};
export default Keluhan;
