import React, { useState } from 'react';
import { GERAK_WAJAH, kataWajah, SKALA, TINGKAT_WAJAH, bacaPendamping, bedaWajah, deretUkuran, gerakTerlihat, kabarUkuran, namaUkuran, tinggiUkuran, ukuranTerkini, wajahLengkap } from '@/lib/ukuranUtama';
import { labelStatus, STATUS_AKTIVITAS, ukuranNyata } from '@/lib/aktivitas';
import { tinta, warnaAir } from './air';
import { cap, fmtDate, hariIni } from './data';

// Ukuran utama yang bukan skala 0-10: aktivitas (empat keterangan) dan gerak wajah (lima gerakan, empat tingkat).
// Susunannya sama dengan skala: judul, nilai besar, penggaris dengan dua ujung, lalu tombol isi.
export const sumberNilai = (t) => (t.v == null ? 'Belum diisi' : t.dari === 'terapis' ? `Dicatat terapis${t.at ? ` ${fmtDate(t.at)}` : ''}` : hariIni(t.at) ? 'Diisi hari ini' : `Diisi ${fmtDate(t.at)}`);
const AKT = STATUS_AKTIVITAS.map((s) => s.label), urutan = (k) => STATUS_AKTIVITAS.findIndex((s) => s.key === k);

// awal: tingkat sesi pertama, ditandai garis kecil bila berbeda
const Tangga = ({ nama, nilai, daftar, awal = null, ujung = false, onPilih }) => (
  <>
    <span className="tk" role={onPilih ? 'group' : 'img'} aria-label={onPilih ? nama : `${nama}: ${nilai == null ? 'belum diisi' : daftar[Math.floor(nilai)]}`}>
      {daftar.map((d, i) => {
        const kelas = `${nilai == null ? '' : i === nilai ? 'on' : i < nilai ? 'lewat' : ''}${awal != null && Math.floor(awal) === i ? ' awal' : ''}`;
        return onPilih ? <button type="button" key={d} aria-pressed={nilai === i} aria-label={d} className={kelas} onClick={() => onPilih(i)} /> : <i key={d} className={kelas} />;
      })}
    </span>
    {ujung && <span className="pgr-k" aria-hidden="true"><span>{daftar[0]}</span><span>{daftar.at(-1)}</span></span>}
  </>
);

/** Lima gerakan wajah; dengan onPilih menjadi isian. */
export const Wajah5 = ({ nilai, awal, onPilih }) => (
  <span className="gw">{GERAK_WAJAH.map((g) => (
    <span className="gw-b" key={g.key}><span><b>{g.label}</b><i>{nilai?.[g.key] == null ? (onPilih ? 'Pilih' : 'Belum diisi') : kataWajah(nilai[g.key])}</i></span>
      <Tangga nama={g.label} nilai={nilai?.[g.key]} awal={awal && bedaWajah(awal[g.key], nilai?.[g.key]) !== 0 ? awal[g.key] : null} daftar={TINGKAT_WAJAH} onPilih={onPilih && ((n) => onPilih({ ...(nilai || {}), [g.key]: n }))} /></span>
  ))}{onPilih && <span className="pgr-k" aria-hidden="true"><span>{TINGKAT_WAJAH[0]}</span><span>{TINGKAT_WAJAH[3]}</span></span>}</span>
);
export const Pilihan = ({ teks, status, onPilih }) => (
  <span className="ak" role="group" aria-label={`Kemampuan ${teks}`}>{STATUS_AKTIVITAS.map((s, i) => <button type="button" key={s.key} aria-pressed={status === s.key} onClick={() => onPilih(s.key)}><span className="ak-t" aria-hidden="true">{AKT.map((x, k) => <u key={x} className={k <= i ? 'on' : ''} />)}</span>{s.label}</button>)}</span>
);
export const lengkap = (u, isi) => (u.jenis === 'wajah' ? wajahLengkap(isi) : !!isi?.status);

/** Kartu utama beranda. terkini: { v, dari, at }; onSimpan(nilai) mengembalikan true bila terkirim. Yang belum pernah dinilai langsung bisa diisi. */
export const HeroUtama = React.forwardRef(({ u, terkini, onSimpan, kartu = false }, ref) => {
  const [ubah, setUbah] = useState(null), [sibuk, setSibuk] = useState(false); // ubah null = hanya melihat
  const wajah = u.jenis === 'wajah', teks = terkini.v?.teks || u.aktivitas, kosong = terkini.v == null, isi = ubah || (kosong && !kartu ? (wajah ? {} : { teks }) : null);
  const simpan = async () => { setSibuk(true); const ok = await onSimpan(isi); setSibuk(false); if (ok) setUbah(null); };
  const batal = ubah && (!kosong || kartu || Object.keys(ubah).length > (wajah ? 0 : 1));
  return (
    <section ref={ref} className={kartu ? 'k ukur-k' : 'hero'} style={{ color: kartu ? undefined : tinta(0) }} aria-label={wajah ? 'Gerak wajah' : teks}>
      <span className="hero-j"><b>{wajah ? 'Gerak wajah Anda' : teks}</b><span>{isi && !kosong ? 'Hari ini' : sumberNilai(terkini)}</span></span>
      {isi && kosong && <span className="hero-s">{wajah ? 'Coba di depan cermin, lalu pilih seberapa jauh bergeraknya.' : 'Bagaimana kemampuan Anda hari ini?'}</span>}
      {isi ? (wajah ? <Wajah5 nilai={isi} onPilih={setUbah} /> : <Pilihan teks={teks} status={isi.status} onPilih={(status) => setUbah({ teks, status })} />)
        : wajah ? <>{!kosong && <span className="hero-n kata"><b>{gerakTerlihat(terkini.v)}</b><span className="per">dari 5 gerakan sudah terlihat</span></span>}<Wajah5 nilai={terkini.v} /></>
          : <><span className="ak-n">{kosong ? 'Belum dinilai' : labelStatus(terkini.v.status)}</span>{!kosong && ukuranNyata(terkini.v) && <span className="hero-s">{ukuranNyata(terkini.v)}</span>}<Tangga nama={teks} nilai={kosong ? null : urutan(terkini.v.status)} daftar={AKT} ujung /></>}
      {isi ? <span className={batal ? 'dua-t' : 'satu-t'}>{batal && <button type="button" className="hero-t" onClick={() => setUbah(null)}>Batal</button>}<button type="button" className="hero-t inti" disabled={!lengkap(u, isi) || sibuk} onClick={simpan}>{sibuk ? 'Mengirim' : 'Simpan'}</button></span>
        : <button type="button" className="hero-t" onClick={() => setUbah(wajah ? {} : { teks })}>{wajah ? 'Isi sambil bercermin' : 'Isi kemampuan hari ini'}</button>}
    </section>
  );
});
HeroUtama.displayName = 'HeroUtama';

/** Skala tambahan di beranda, misalnya nyeri pada pasien yang ukuran utamanya bukan nyeri. */
export const SkalaKecil = ({ u, terkini: { v, ...asal }, onBuka }) => (
  <button type="button" className="k skala-k" onClick={onBuka}><span><b>{SKALA[u.kunci].judul}</b><i>{sumberNilai({ v, ...asal })}</i></span>
    {v == null ? <em>Isi</em> : <em className="isi" style={{ background: warnaAir(v), color: tinta(v) }}>{v}<small>/10</small></em>}</button>
);

/** Ringkasan perubahan di beranda; angka pemeriksaan pendampingnya dipakai bila ukuran utamanya belum dua kali dicatat. */
export const TrenUtama = ({ u, deret, sesi, onBuka }) => {
  const b = bacaPendamping(sesi, u.pendamping).find((x) => x.naik > 0);
  const k = kabarUkuran(u, deret) || (b && { judul: `${u.pendamping === 'spo2' ? 'Oksigen' : `Kekuatan ${b.label.toLowerCase()}`} naik`, isi: `Dari ${b.awal.replace(' dari 5', '')} ke ${b.nilai}`, batang: false });
  if (!k) return null;
  return (
    <button type="button" className="k tren" onClick={onBuka}><span><b>{k.judul}</b><i>{k.isi}</i></span>
      {k.batang !== false && <span className="batang" aria-hidden="true">{deret.slice(-8).map((x, i, l) => <u key={x.no} className={i === l.length - 1 ? 'on' : ''} style={{ height: Math.round(5 + tinggiUkuran(u, x.nilai) * 46) }} />)}</span>}</button>
  );
};

// Isian pasien sendiri yang lebih baru dari catatan terapis terakhir.
const IsianAnda = ({ u, sesi, feedback }) => {
  const t = ukuranTerkini(u, sesi, feedback);
  if (t.v == null || t.dari !== 'pasien') return null;
  return <p className="ket anda">Isian Anda {hariIni(t.at) ? 'hari ini' : fmtDate(t.at)}: <b>{u.jenis === 'wajah' ? `${gerakTerlihat(t.v)} dari 5 gerakan sudah terlihat` : labelStatus(t.v.status).toLowerCase()}</b></p>;
};

// Grafik empat tingkat, segaya dengan grafik skala di Progres.
const GrafikTahap = ({ deret }) => {
  const [sel, setSel] = useState(null), W = 330, H = 132, p = deret.slice(-12), X = (i) => (p.length === 1 ? W / 2 : 14 + (i * (W - 28)) / (p.length - 1)), Y = (k) => 12 + ((3 - k) / 3) * (H - 24);
  const s = Math.min(sel ?? p.length - 1, p.length - 1), n = p.map((x) => urutan(x.nilai.status)), naik = n.at(-1) - n[0];
  const garis = n.map((k, i) => { if (!i) return `M${X(0)} ${Y(k)}`; const m = (X(i - 1) + X(i)) / 2; return `C${m} ${Y(n[i - 1])} ${m} ${Y(k)} ${X(i)} ${Y(k)}`; }).join('');
  return (
    <>
      <div className="graf-n kata"><span><b>{AKT[n[s]]}</b>{ukuranNyata(p[s].nilai) && <i>{ukuranNyata(p[s].nilai)}</i>}<i>Sesi {p[s].no}, {fmtDate(p[s].date)}{naik > 0 && s === p.length - 1 ? `. Awalnya ${AKT[n[0]].toLowerCase()}` : ''}</i></span></div>
      {p.length > 1 ? (
        <div className="graf tahap4">
          <span className="graf-y" aria-hidden="true">{['Lancar', 'Sulit', 'Dibantu', 'Belum'].map((x) => <i key={x}>{x}</i>)}</span>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Dari ${AKT[n[0]].toLowerCase()} ke ${AKT[n.at(-1)].toLowerCase()} dalam ${p.length} sesi`}
            onPointerDown={(ev) => { const r = ev.currentTarget.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * W; setSel(p.reduce((a, _, i) => (Math.abs(X(i) - x) < Math.abs(X(a) - x) ? i : a), 0)); }}>
            {[0, 1, 2, 3].map((k) => <line key={k} x1="0" x2={W} y1={Y(k)} y2={Y(k)} />)}
            <path d={`${garis}L${X(p.length - 1)} ${H}L${X(0)} ${H}Z`} fill="rgb(169,204,255)" opacity=".38" /><path d={garis} className="gr" />
            {p.map((q, i) => <circle key={q.no} cx={X(i)} cy={Y(n[i])} r={i === s ? 7 : 4} className={i === s ? 'on' : ''} />)}
          </svg>
        </div>
      ) : <Tangga nama="Kemampuan" nilai={n[0]} daftar={AKT} ujung />}
    </>
  );
};

/** Kartu di tab Progres untuk ukuran yang bukan skala. */
export const ProgresUtama = ({ u, sesi, feedback }) => {
  const deret = deretUkuran(sesi, u), akhir = deret.at(-1), awal = deret.length > 1 ? deret[0] : null, wajah = u.jenis === 'wajah', anda = <IsianAnda u={u} sesi={sesi} feedback={feedback} />;
  if (!akhir) return <section className="k"><b className="jdl">{namaUkuran(u)}</b><p className="ket">Dicatat terapis mulai sesi berikutnya.</p>{anda}</section>;
  if (wajah) {
    const beda = awal && GERAK_WAJAH.some((g) => bedaWajah(awal.nilai[g.key], akhir.nilai[g.key]) !== 0);
    return (
      <section className="k"><span className="jd"><b>Gerak wajah</b><i>Sesi {akhir.no}, {fmtDate(akhir.date)}</i></span>
        <div className="graf-n"><b style={{ color: tinta(0) }}>{gerakTerlihat(akhir.nilai)}</b><span><b>dari 5 gerakan sudah terlihat</b>{awal && <i>{`Awalnya ${gerakTerlihat(awal.nilai)}, ${fmtDate(awal.date)}`}</i>}</span></div>
        <Wajah5 nilai={akhir.nilai} awal={awal?.nilai} />{beda && <p className="ket tanda"><u />Sesi pertama</p>}{anda}
      </section>
    );
  }
  return <section className="k"><b className="jdl">{cap(akhir.nilai.teks)}</b><GrafikTahap key={akhir.nilai.teks} deret={deret.filter((x) => x.nilai.teks === akhir.nilai.teks)} />{anda}</section>;
};

export const Pendamping = ({ u, sesi }) => {
  const isi = bacaPendamping(sesi, u.pendamping);
  if (!isi.length) return null;
  return <section className="k"><b className="jdl">{u.pendamping === 'spo2' ? 'Oksigen' : 'Kekuatan otot'}</b>{isi.map((x) => <div className="ukur" key={x.label}><span><b>{x.label}</b>{x.awal && <i>Awalnya {x.awal}</i>}</span><span><b className={x.naik > 0 ? 'naik' : ''}>{x.nilai}</b></span></div>)}</section>;
};
