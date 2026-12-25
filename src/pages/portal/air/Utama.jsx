import React, { useState } from 'react';
import { GERAK_WAJAH, kataWajah, SKALA, TINGKAT_WAJAH, bacaPendamping, bedaWajah, deretUkuran, kabarUkuran, wajahLengkap } from '@/lib/ukuranUtama';
import { labelStatus, STATUS_AKTIVITAS } from '@/lib/aktivitas';
import { tinta, warnaAir } from './air';
import { cap, fmtDate, hariIni } from './data';

// Ukuran utama yang bukan skala 0-10: aktivitas (empat keterangan) dan gerak wajah (lima gerakan, empat tingkat).
export const sumberNilai = (t) => (t.v == null ? 'Belum diisi' : t.dari === 'terapis' ? `Dicatat terapis${t.at ? ` ${fmtDate(t.at)}` : ''}` : hariIni(t.at) ? 'Diisi hari ini' : `Diisi ${fmtDate(t.at)}`);

const Tangga = ({ nama, nilai, daftar, onPilih }) => (
  <span className="tk" role={onPilih ? 'group' : 'img'} aria-label={onPilih ? nama : `${nama}: ${nilai == null ? 'belum diisi' : daftar[Math.floor(nilai)]}`}>
    {daftar.map((d, i) => {
      const kelas = nilai == null ? '' : i === nilai ? 'on' : i < nilai ? 'lewat' : '';
      return onPilih ? <button type="button" key={d} aria-pressed={nilai === i} aria-label={d} className={kelas} onClick={() => onPilih(i)} /> : <i key={d} className={kelas} />;
    })}
  </span>
);

const Wajah5 = ({ nilai, onPilih }) => (
  <span className="gw">{GERAK_WAJAH.map((g) => (
    <span className="gw-b" key={g.key}><span><b>{g.label}</b><i>{nilai?.[g.key] == null ? 'Belum diisi' : kataWajah(nilai[g.key])}</i></span>
      <Tangga nama={g.label} nilai={nilai?.[g.key]} daftar={TINGKAT_WAJAH} onPilih={onPilih && ((n) => onPilih({ ...(nilai || {}), [g.key]: n }))} /></span>
  ))}</span>
);

/** Kartu utama beranda. terkini: { v, dari, at }; onSimpan(nilai) mengembalikan true bila terkirim. */
export const HeroUtama = React.forwardRef(({ u, terkini, onSimpan, kartu = false }, ref) => {
  const [isi, setIsi] = useState(null), [sibuk, setSibuk] = useState(false); // isi null = hanya melihat
  const wajah = u.jenis === 'wajah', teks = terkini.v?.teks || u.aktivitas;
  const siap = wajah ? wajahLengkap(isi) : !!isi?.status;
  const simpan = async () => { setSibuk(true); const ok = await onSimpan(isi); setSibuk(false); if (ok) setIsi(null); };
  return (
    <section ref={ref} className={kartu ? 'k ukur-k' : 'hero'} style={{ color: kartu ? undefined : tinta(0) }} aria-label={wajah ? 'Gerak wajah' : teks}>
      <span className="hero-j"><b>{wajah ? 'Gerak wajah Anda' : teks}</b><span>{isi ? 'Hari ini' : sumberNilai(terkini)}</span></span>
      {wajah ? <Wajah5 nilai={isi || terkini.v} onPilih={isi && setIsi} /> : isi ? (
        <span className="ak" role="group" aria-label={`Kemampuan ${teks}`}>{STATUS_AKTIVITAS.map((s) => <button type="button" key={s.key} aria-pressed={isi.status === s.key} onClick={() => setIsi({ teks, status: s.key })}>{s.label}</button>)}</span>
      ) : <><span className="ak-n">{terkini.v ? labelStatus(terkini.v.status) : 'Belum dinilai'}</span><Tangga nama={teks} nilai={terkini.v ? STATUS_AKTIVITAS.findIndex((s) => s.key === terkini.v.status) : null} daftar={STATUS_AKTIVITAS.map((s) => s.label)} /></>}
      {isi ? <span className="dua-t"><button type="button" className="hero-t" onClick={() => setIsi(null)}>Batal</button><button type="button" className="hero-t inti" disabled={!siap || sibuk} onClick={simpan}>{sibuk ? 'Mengirim' : 'Simpan'}</button></span>
        : <button type="button" className="hero-t" onClick={() => setIsi(wajah ? {} : { teks })}>{wajah ? 'Isi sambil bercermin' : 'Isi kemampuan hari ini'}</button>}
    </section>
  );
});
HeroUtama.displayName = 'HeroUtama';

/** Skala tambahan di beranda, misalnya nyeri pada pasien yang ukuran utamanya bukan nyeri. */
export const SkalaKecil = ({ u, terkini: { v, ...asal }, onBuka }) => (
  <button type="button" className="k skala-k" onClick={onBuka}><span><b>{SKALA[u.kunci].judul}</b><i>{sumberNilai({ v, ...asal })}</i></span>
    {v == null ? <em>Isi</em> : <em className="isi" style={{ background: warnaAir(v), color: tinta(v) }}>{v}<small>/10</small></em>}</button>
);

/** Ringkasan perubahan di beranda. */
export const TrenUtama = ({ u, deret, onBuka }) => {
  const k = kabarUkuran(u, deret);
  if (!k) return null;
  return (
    <button type="button" className="k tren" onClick={onBuka}><span><b>{k.judul}</b><i>{k.isi}</i></span>
      {u.jenis === 'skala' && <span className="batang" aria-hidden="true">{deret.slice(-8).map((x, i, l) => <u key={x.no} className={i === l.length - 1 ? 'on' : ''} style={{ height: 5 + x.nilai * 4.6 }} />)}</span>}</button>
  );
};

/** Kartu di tab Progres untuk ukuran yang bukan skala. */
export const ProgresUtama = ({ u, sesi }) => {
  const deret = deretUkuran(sesi, u), akhir = deret.at(-1), awal = deret.length > 1 ? deret[0] : null;
  if (!akhir) return <section className="k"><b className="jdl">{u.jenis === 'wajah' ? 'Gerak wajah' : u.aktivitas}</b><p className="ket">Tampil setelah terapis mencatatnya.</p></section>;
  if (u.jenis === 'wajah') {
    return (
      <section className="k"><span className="jd"><b>Gerak wajah</b><i>{fmtDate(akhir.date)}</i></span>
        {GERAK_WAJAH.filter((g) => akhir.nilai[g.key] != null).map((g) => {
          const d = bedaWajah(awal?.nilai[g.key], akhir.nilai[g.key]);
          return <div className="ukur" key={g.key}><span><b>{g.label}</b>{d !== 0 && <i>{`Awalnya ${kataWajah(awal.nilai[g.key]).toLowerCase()}`}</i>}</span><span><b className={d > 0 ? 'naik' : ''}>{kataWajah(akhir.nilai[g.key])}</b></span></div>;
        })}
      </section>
    );
  }
  const jalan = deret.filter((x) => x.nilai.teks === akhir.nilai.teks).slice(-8);
  return (
    <section className="k"><span className="jd"><b>{cap(akhir.nilai.teks)}</b><i>{fmtDate(akhir.date)}</i></span>
      <span className="tahap-ak">{[...STATUS_AKTIVITAS].reverse().map((s) => (
        <span key={s.key}><i>{s.label}</i><span>{jalan.map((x) => <u key={x.no} className={x.nilai.status === s.key ? 'on' : ''} />)}</span></span>
      ))}</span>
      {jalan.length > 1 && <p className="ket">Sesi {jalan[0].no} sampai {jalan.at(-1).no}</p>}
    </section>
  );
};

export const Pendamping = ({ u, sesi }) => {
  const isi = bacaPendamping(sesi, u.pendamping);
  if (!isi.length) return null;
  return <section className="k"><b className="jdl">{u.pendamping === 'spo2' ? 'Oksigen' : 'Kekuatan otot'}</b>{isi.map((x) => <div className="ukur" key={x.label}><span><b>{x.label}</b></span><span><b>{x.nilai}</b></span></div>)}</section>;
};
