import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft } from 'lucide-react';
import { cap, dayOf, dotTime, fmtDate, HARI, initials, shortName } from './data';

const Jadwal = ({ data, status, muat, kembali, pesan }) => {
  const B = data.booking; const [tid, setTid] = useState(null), [tgl, setTgl] = useState(null), [jam, setJam] = useState(null), [catatan, setCatatan] = useState(''), [sibuk, setSibuk] = useState(false), [galat, setGalat] = useState(''), [jadi, setJadi] = useState(null);
  const ter = useMemo(() => [...(B?.opsi?.therapists || [])].sort((a, b) => (b.id === B.opsi.last_therapist_id) - (a.id === B.opsi.last_therapist_id)), [B]);
  const slot = B?.slot || [], hari = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d.toLocaleDateString('sv-SE'); });
  const pertama = (id) => slot.filter((x) => x.therapist_id === id).map((x) => x.date).sort()[0] || null;
  useEffect(() => { if (!B || tid) return; const id = [B.opsi.last_therapist_id, ...ter.map((t) => t.id)].find((x) => x && slot.some((s) => s.therapist_id === x)) || ter[0]?.id || null; setTid(id); setTgl(pertama(id)); }, [B, tid]); // pilihan awal
  const kepala = <div className="kepala"><button type="button" onClick={kembali} aria-label="Kembali"><ChevronLeft size={24} /></button><h1 className="judul">Buat jadwal</h1></div>;
  if (jadi) return <div className="gl"><div className="kolom"><section className="k sukses"><span><Check size={30} strokeWidth={2.8} /></span><b>Jadwal dibuat</b><p>{cap(fmtDate(`${tgl}T00:00:00`, { weekday: 'long', day: 'numeric', month: 'long' }))}, {dotTime(jam)}<br />{shortName(ter.find((t) => t.id === tid)?.name)}</p><button type="button" className="tombol" onClick={kembali}>Kembali ke beranda</button></section></div></div>;
  if (!B) return <div className="gl"><div className="kolom">{kepala}{status.booking === 'gagal' ? <section className="k"><p>Jadwal belum bisa dimuat. Periksa internet.</p><button type="button" className="tombol" onClick={() => muat('booking')}>Coba lagi</button></section> : <><span className="rangka" style={{ height: 88 }} /><span className="rangka" style={{ height: 240 }} /></>}</div></div>;
  const milik = slot.filter((x) => x.therapist_id === tid), ada = milik.filter((x) => x.date === tgl).sort((a, b) => a.start.localeCompare(b.start));
  const buat = async () => { setSibuk(true); setGalat(''); const r = await pesan(tid, tgl, jam, catatan.trim()); setSibuk(false); if (r.ok) setJadi(true); else { setGalat(r.pesan); setJam(null); muat('booking'); } };
  return (
    <>
      <div className="gl"><div className="kolom" style={{ paddingBottom: jam ? 210 : undefined }}>
        {kepala}
        <div className="ter" role="group" aria-label="Terapis">{ter.map((t) => <button type="button" key={t.id} className="k" aria-pressed={t.id === tid} onClick={() => { setTid(t.id); setJam(null); if (!slot.some((x) => x.therapist_id === t.id && x.date === tgl)) setTgl(pertama(t.id)); }}><span className="av">{t.avatar_url ? <img src={t.avatar_url} alt="" /> : initials(shortName(t.name))}</span><span><b>{shortName(t.name)}</b><i>{t.id === B.opsi.last_therapist_id ? 'Terapis Anda' : t.specialization || 'Fisioterapis'}</i></span></button>)}</div>
        <section className="k"><div className="tgl" role="group" aria-label="Tanggal">{hari.map((d) => { const n = milik.filter((x) => x.date === d).length, t = dayOf(d); return <button type="button" key={d} disabled={!n} aria-pressed={d === tgl} onClick={() => { setTgl(d); setJam(null); }}><i>{HARI[t.getDay()]}</i><b>{t.getDate()}</b><i>{n ? `${n} jam` : 'Penuh'}</i></button>; })}</div>
          {ada.length ? <><b className="jdl">{fmtDate(`${tgl}T00:00:00`, { weekday: 'long', day: 'numeric', month: 'long' })}</b><div className="jam">{ada.map((x) => <button type="button" key={x.start} aria-pressed={jam === x.start} onClick={() => { setJam(x.start); setGalat(''); }}>{dotTime(x.start)}</button>)}</div></> : <p className="ket">Dua minggu ke depan penuh. Pilih terapis lain atau hubungi lewat Chat.</p>}
        </section>
        {galat && <p className="galat" role="alert">{galat}</p>}
      </div></div>
      {jam && <div className="lb-bawah atas-nav"><div className="tumpuk"><input value={catatan} maxLength={500} onChange={(e) => setCatatan(e.target.value)} aria-label="Catatan untuk terapis" placeholder="Catatan untuk terapis (opsional)" /><button type="button" className="tombol" disabled={sibuk} onClick={buat}>{sibuk ? 'Memproses' : `Buat jadwal ${fmtDate(`${tgl}T00:00:00`, { weekday: 'short', day: 'numeric', month: 'short' })}, ${dotTime(jam)}`}</button></div></div>}
    </>
  );
};
export default Jadwal;
