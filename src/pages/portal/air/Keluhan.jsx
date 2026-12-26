import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { tinta, warnaAir } from './air';
import { kunciUkuran, namaUkuran, SKALA, teksUkuran } from '@/lib/ukuranUtama';
import { Penggaris, Wajah } from './SkalaAir';
import { lengkap, Pilihan, Wajah5 } from './Utama';
import { contohCerita, fmtDate, pilihanKeluhan } from './data';

const NYERI = { jenis: 'skala', kunci: 'nyeri', dx: '' };

const KartuSkala = ({ u, v, onBuka }) => {
  const { judul, kata } = SKALA[u.kunci];
  return (
    <button type="button" className="k kel-n" style={{ color: tinta(v ?? 0), '--air': warnaAir(v ?? 0), '--isi': v == null ? '0%' : `${16 + v * 6}%` }} onClick={(e) => onBuka(u.kunci, e.currentTarget.getBoundingClientRect())}>
      <span className="hero-j"><b>{judul}</b><span>{v == null ? 'Ketuk untuk mengisi' : kata[v]}</span></span>
      {v != null && <span className="hero-n"><b>{v}</b><span className="per">dari 10</span><span className="hero-w"><Wajah n={v} ukuran={42} /></span></span>}
      <Penggaris n={v} kunci={u.kunci} />
    </button>
  );
};
// Kemampuan langsung terlihat pilihannya; gerak wajah dibuka dulu karena perlu cermin.
const KartuUkur = ({ u, v, onUbah }) => {
  const wajah = u.jenis === 'wajah', [buka, setBuka] = useState(!wajah);
  return (
    <section className="k ukur-k" aria-label={namaUkuran(u)}>
      <span className="hero-j"><b>{namaUkuran(u)}</b>{wajah && !buka ? <button type="button" className="isi-k" onClick={() => setBuka(true)}>{v ? 'Ubah' : 'Isi'}</button> : <span>Hari ini</span>}</span>
      {buka && (wajah ? <Wajah5 nilai={v || {}} onPilih={onUbah} /> : <Pilihan teks={v?.teks || u.aktivitas} status={v?.status} onPilih={(status) => onUbah(v?.status === status ? null : { teks: v?.teks || u.aktivitas, status })} />)}
    </section>
  );
};

/** terkini(u) dipakai untuk nama aktivitas yang sudah diganti terapis. kirim(daftar, tags, msg): daftar = [{ u, nilai }]. */
const Keluhan = ({ data, ukuran, terkini, draf, setDraf, bukaSkala, kirim }) => {
  const [sibuk, setSibuk] = useState(false), [terkirim, setTerkirim] = useState(false);
  const { isi = {}, tags = [], msg = '' } = draf || {}, r = [...(data.feedback || [])].sort((a, b) => new Date(b.at) - new Date(a.at));
  const ubah = (o) => setDraf((d) => ({ ...d, ...o })), nilai = (u) => isi[kunciUkuran(u)] ?? null, pasang = (u, n) => setDraf((d) => ({ ...d, isi: { ...(d.isi || {}), [kunciUkuran(u)]: n } }));
  const utama = ukuran.map((u) => { const t = u.jenis === 'aktivitas' && terkini(u).v?.teks; return t ? { ...u, aktivitas: t } : u; }), tambahan = ukuran.some((u) => u.kunci === 'nyeri') ? [] : [NYERI];
  const daftar = [...utama, ...tambahan].filter((u) => (u.jenis === 'skala' ? nilai(u) != null : lengkap(u, nilai(u)))).map((u) => ({ u, nilai: nilai(u) }));
  // ukuran utama berupa skala tetap wajib; kemampuan dan gerak wajah boleh dilewati bila hanya ingin bercerita
  const skala = utama.filter((u) => u.jenis === 'skala'), perlu = skala.length > 0 && !skala.some((u) => nilai(u) != null) ? skala[0] : null;
  const siap = !perlu && (daftar.length > 0 || tags.length > 0 || msg.trim() !== '');
  const simpan = async (e) => { e.preventDefault(); if (!siap) return; setSibuk(true); const ok = await kirim(daftar, tags, msg.trim()); setSibuk(false); if (ok) { setDraf({ isi: {}, tags: [], msg: '' }); setTerkirim(true); } };
  return (
    <div className="gl"><div className="kolom dua">
      <h1 className="judul">Keluhan<span>Dibaca terapis sebelum sesi berikutnya.</span></h1>
      <div className="lajur">
      {terkirim ? <section className="k sukses"><span><Check size={26} strokeWidth={2.8} /></span><b>Laporan terkirim</b><button type="button" className="tipis" onClick={() => setTerkirim(false)}>Kirim laporan lain</button></section> : (
        <form onSubmit={simpan}>
          {utama.map((u) => (u.jenis === 'skala' ? <KartuSkala key={u.kunci} u={u} v={nilai(u)} onBuka={bukaSkala} /> : <KartuUkur key={kunciUkuran(u)} u={u} v={nilai(u)} onUbah={(n) => pasang(u, n)} />))}
          {tambahan.map((u) => { const v = nilai(u); return <button type="button" key={u.kunci} className="k skala-k" onClick={(e) => bukaSkala(u.kunci, e.currentTarget.getBoundingClientRect())}><span><b>{SKALA[u.kunci].judul}</b><i>{v == null ? 'Bila ada' : SKALA[u.kunci].kata[v]}</i></span>{v == null ? <em>Isi</em> : <em className="isi" style={{ background: warnaAir(v), color: tinta(v) }}>{v}<small>/10</small></em>}</button>; })}
          <section className="k"><b className="jdl" id="air-tag">Yang Anda rasakan</b><div className="pilih" role="group" aria-labelledby="air-tag">{pilihanKeluhan(ukuran).map((t) => <button type="button" key={t} aria-pressed={tags.includes(t)} onClick={() => ubah({ tags: tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t] })}>{t}</button>)}</div>
            <label className="jdl" htmlFor="air-msg">Cerita singkat (opsional)</label><textarea id="air-msg" rows={3} maxLength={2000} value={msg} onChange={(e) => ubah({ msg: e.target.value })} placeholder={`Misalnya: ${contohCerita(ukuran)}`} /></section>
          <button type="submit" className="tombol" disabled={sibuk || !siap}>{sibuk ? 'Mengirim' : perlu ? `Isi ${SKALA[perlu.kunci].judul.toLowerCase()} dulu` : 'Kirim ke terapis'}</button>
        </form>
      )}
      </div>
      <section className="k"><b className="jdl">Riwayat laporan</b>{r.length === 0 && <p className="ket">Belum ada laporan.</p>}
        {r.map((f) => {
          const angka = [SKALA[f.ukuran?.kunci] && [f.ukuran.kunci, f.ukuran.nilai], f.vas != null && ['nyeri', f.vas]].filter(Boolean), [k, n] = angka[0] || [];
          const judul = angka.length === 1 && (!f.ukuran || SKALA[f.ukuran.kunci]) ? `${SKALA[k].nama}, ${SKALA[k].kata[n].toLowerCase()}` : [teksUkuran(f.ukuran), f.vas != null && `Nyeri ${f.vas}/10`].filter(Boolean).join(', ');
          return <div className="riw" key={f.at}>{n != null && <span className="riw-n" style={{ background: warnaAir(n), color: tinta(n) }}>{n}</span>}<span><b>{judul || 'Cerita'}</b><i>{fmtDate(f.at, { weekday: 'short', day: 'numeric', month: 'short' })}</i>{(f.tags?.length > 0 || f.message) && <p>{[(f.tags || []).join(', '), f.message].filter(Boolean).join('. ')}</p>}</span></div>;
        })}
      </section>
    </div></div>
  );
};
export default Keluhan;
