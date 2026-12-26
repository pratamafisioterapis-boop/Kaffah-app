import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CalendarPlus, ChevronDown, ChevronRight, Play } from 'lucide-react';
import { buatAir, tinta, warnaAir } from './air';
import { Penggaris, Wajah } from './SkalaAir';
import { HeroUtama, SkalaKecil, sumberNilai, TrenUtama } from './Utama';
import { deretUkuran, kabarUkuran, SKALA } from '@/lib/ukuranUtama';
import { kalimat } from './semangat';
import { cap, daysUntil, fasePemulihan, fmtDate, fmtTime, greeting, hariIni, journeyOf, shortName, takaran, untukHariIni } from './data';
import { JUDUL, saranPasien } from '@/lib/laporanTerapi/saran';

const KELILING = 2 * Math.PI * 46;
export const Cincin = ({ selesai, total }) => (
  <span className="cincin"><svg viewBox="0 0 112 112" role="img" aria-label={`${selesai} dari ${total} latihan selesai`}><circle cx="56" cy="56" r="46" /><circle className="isi" cx="56" cy="56" r="46" style={{ strokeDasharray: KELILING, strokeDashoffset: KELILING * (1 - (total ? selesai / total : 0)) }} /></svg><b>{selesai}/{total}</b></span>
);

// Isinya sama dengan bagian "Setelah pulang" di PDF pasien.
const Panduan = ({ teks, acuan }) => {
  const [buka, setBuka] = useState(false), g = saranPasien(teks, acuan);
  return (
    <section className="k panduan">
      <button type="button" className="jd" aria-expanded={buka} onClick={() => setBuka((b) => !b)}><b>Panduan di rumah</b><ChevronDown size={20} style={{ transform: buka ? 'rotate(180deg)' : undefined }} /></button>
      {buka && [['lakukan', 'ok'], ['hindari', 'awas'], ['kabari', 'kabar']].filter(([b]) => g[b].length).map(([b, c]) => <div key={b} className={`pd ${c}`}><h3>{JUDUL[b]}</h3><ul>{g[b].map((t) => <li key={t}>{t}</li>)}</ul></div>)}
      {buka && g.darurat && <div className="pd kabar"><h3>{JUDUL.darurat}</h3><p className="ket">{g.darurat}</p></div>}
      {buka && g.lain.length > 0 && <p className="ket tks">{g.lain.join('\n')}</p>}
    </section>
  );
};

// Pulau kecil di atas: latihan berikutnya, diketuk untuk membesar.
const Pulau = ({ program, media, mulai, sembunyi }) => {
  const [buka, setBuka] = useState(false);
  useEffect(() => { if (sembunyi) setBuka(false); }, [sembunyi]);
  const kini = untukHariIni(program);
  if (!kini.length) return null;
  const sisa = kini.filter((e) => !e.done_today), e = sisa[0]; const gambar = e && (media.posters[e.exercise_id] || media.images[e.exercise_id]?.[0]?.url);
  return (
    <div className={`pulau${buka && e ? ' buka' : ''}${sembunyi ? ' hilang' : ''}`} inert={sembunyi ? '' : undefined}>
      {buka && e ? (
        <div className="pulau-i"><button type="button" onClick={() => setBuka(false)}><span>Berikutnya</span><ChevronDown size={20} style={{ transform: 'rotate(180deg)' }} /></button>
          <div>{gambar && <img src={gambar} alt="" />}<span><b>{e.title}</b><i>{takaran(e)}</i></span><button type="button" className="mulai" onClick={() => { setBuka(false); mulai(e); }}>Mulai</button></div></div>
      ) : <button type="button" className="pulau-k" onClick={() => e && setBuka(true)} aria-expanded={e ? false : undefined}><i className={e ? '' : 'ok'} />{e ? `${sisa.length} latihan lagi` : 'Latihan hari ini selesai'}</button>}
    </div>
  );
};

const Beranda = ({ data, status, media, ukuran, terkini, simpanUkuran, bukaSkala, skalaTerbuka, go, mulaiLatihan, keluar, coba, pasang }) => {
  const h = data.home, g = data.goals, gulung = useRef(null), p1 = useRef(null), p2 = useRef(null), hero = useRef(null), acuan = useRef({});
  const kini = untukHariIni(data.program), total = data.program ? kini.length : h.program_total || 0, selesai = data.program ? kini.filter((e) => e.done_today).length : h.program_done_today || 0;
  const adaProgram = total > 0 || data.program?.length > 0;
  const [u, ...lain] = ukuran, kini1 = terkini(u), skala = u.jenis === 'skala' ? SKALA[u.kunci] : null, n = skala ? kini1.v : null, fase = data.postop?.phase_info?.no ? null : journeyOf(g), pf = data.postop?.phase_info;
  acuan.current = { n: n ?? 0 };
  const latar = useRef(null), [turun, setTurun] = useState(false);
  useLayoutEffect(() => {
    const e = latar.current;
    const a = buatAir({
      lapis1: p1.current, lapis2: p2.current, ukuran: () => [e.clientWidth, e.clientHeight],
      // permukaan ikut isi halaman saat digulir; di luar layar = tidak digambar
      sasaran: () => { const r = hero.current?.getBoundingClientRect(); return r ? r.top - e.getBoundingClientRect().top + 46 - acuan.current.n * 5 : null; },
      warna: () => warnaAir(acuan.current.n), saat: (A) => { const r = hero.current?.getBoundingClientRect(); if (r && gulung.current?.dataset.g) { A.y = r.top - e.getBoundingClientRect().top + 46 - acuan.current.n * 5; A.v = 0; } },
    });
    return a.henti;
  }, []);
  useEffect(() => { const e = gulung.current; let t; const f = () => { e.dataset.g = '1'; setTurun(e.scrollTop > 24); clearTimeout(t); t = setTimeout(() => { delete e.dataset.g; }, 120); }; e.addEventListener('scroll', f, { passive: true }); return () => { e.removeEventListener('scroll', f); clearTimeout(t); }; }, []);

  const entri = data.progress?.entries, seri = deretUkuran(entri, u);
  // nyeri tetap bisa diisi sebagai tambahan bila bukan ukuran utama
  const tambahan = ukuran.some((x) => x.kunci === 'nyeri') ? lain : [...lain, { jenis: 'skala', kunci: 'nyeri', dx: '' }];
  const janji = h.next_appointment;
  const semangat = kalimat({ n, selesai, total, seri: skala ? seri.map((x) => x.nilai) : [], nama: skala?.nama, kabar: skala ? null : kabarUkuran(u, seri), beruntun: h.streak_days, sesi: janji && hariIni(janji.appointment_date) && new Date(janji.appointment_date) > new Date() ? fmtTime(janji.appointment_date) : null });
  return (
    <>
      <div className="latar" ref={latar} aria-hidden="true"><svg className="skala-air"><path ref={p2} opacity=".45" /><path ref={p1} /></svg></div>
      <Pulau program={data.program} media={media} mulai={mulaiLatihan} sembunyi={skalaTerbuka || turun} />
      <div className="gl" ref={gulung}><div className="kolom beranda">
        <h1 className="salam">{greeting()}, {h.first_name}</h1>
        <p className="semangat">{semangat}</p>
        {skala ? (
          <button type="button" ref={hero} className="hero" style={{ color: tinta(n ?? 0), visibility: skalaTerbuka ? 'hidden' : undefined }} onClick={(e) => bukaSkala(u.kunci, e.currentTarget.getBoundingClientRect())} aria-label={n == null ? `${skala.judul} belum diisi. Ketuk untuk mengisi` : `${skala.judul} ${n} dari 10, ${skala.kata[n]}. Ketuk untuk mengubah`}>
            <span className="hero-j"><b>{skala.judul} Anda</b><span>{sumberNilai(kini1)}</span></span>
            {n != null && <span className="hero-n"><b>{n}</b><span className="per">dari 10</span><span className="hero-w"><Wajah n={n} ukuran={46} /><span>{skala.kata[n]}</span></span></span>}
            <Penggaris n={n} kunci={u.kunci} />
            <span className="hero-t">{hariIni(kini1.at || 0) && kini1.dari !== 'terapis' ? `Ubah ${skala.judul.toLowerCase()}` : `Isi ${skala.nama.toLowerCase()} hari ini`}</span>
          </button>
        ) : <HeroUtama ref={hero} u={u} terkini={kini1} onSimpan={(v) => simpanUkuran(u, v)} />}
        <div className="kisi">
          <button type="button" className="k kotak" onClick={() => go('lat')}>{total ? <><Cincin selesai={selesai} total={total} /><b>Latihan hari ini</b></> : <><span className="ik-b"><Play size={22} fill="currentColor" /></span><b>{adaProgram ? 'Tidak ada latihan hari ini' : 'Belum ada latihan'}</b></>}</button>
          {janji ? (
            <button type="button" className="k kotak kal" onClick={() => go('jad')} disabled={!data.features?.booking_enabled}><span>{fmtDate(janji.appointment_date, { weekday: 'long' })}</span><b>{fmtDate(janji.appointment_date, { day: 'numeric' })}</b><span className="kal-b"><b>Sesi {fmtTime(janji.appointment_date)}</b><i>{cap(daysUntil(janji.appointment_date))}</i></span></button>
          ) : (
            <button type="button" className="k kotak" onClick={() => go(data.features?.booking_enabled ? 'jad' : 'chat')}><span className="ik-b"><CalendarPlus size={24} /></span><b>{data.features?.booking_enabled ? 'Buat jadwal' : 'Minta jadwal'}</b></button>
          )}
        </div>
        <div className="lajur">
        <TrenUtama u={u} deret={seri} sesi={entri} onBuka={() => go('prog')} />
        {tambahan.map((x) => (x.jenis === 'skala' ? <SkalaKecil key={x.kunci} u={x} terkini={terkini(x)} onBuka={(e) => bukaSkala(x.kunci, e.currentTarget.getBoundingClientRect())} />
          : <HeroUtama key={`${x.kunci}${x.dx}`} kartu u={x} terkini={terkini(x)} onSimpan={(v) => simpanUkuran(x, v)} />))}
        {(pf || fase) && (
          <button type="button" className="k fase" onClick={() => go('prog')}>
            <span className="jd"><b>{pf ? pf.label || `Fase ${pf.no}` : fasePemulihan(ukuran)[fase.idx][0]}</b><i>Fase {pf ? pf.no : fase.idx + 1} dari {pf ? pf.total : 4}</i></span>
            <span className="ruas" aria-hidden="true">{Array.from({ length: pf ? pf.total : 4 }, (_, i) => <u key={i}><b style={{ width: pf ? `${i < pf.no ? 100 : 0}%` : `${i < fase.idx ? 100 : i === fase.idx ? fase.pct : 0}%` }} /></u>)}</span>
          </button>
        )}
        {h.week?.length > 0 && adaProgram && (
          <section className="k"><span className="jd"><b>Minggu ini</b>{h.streak_days > 1 && <i>{h.streak_days} hari berturut-turut</i>}</span>
            <div className="minggu">{h.week.map((d) => { const ok = d.done || (d.today && selesai > 0); return <span key={d.date} className={`${ok ? 'ok' : ''}${d.today ? ' kini' : ''}`}><i>{fmtDate(d.date, { weekday: 'short' })}</i><b aria-label={ok ? 'Latihan dilakukan' : 'Tidak ada latihan'}>{new Date(`${d.date}T00:00:00`).getDate()}</b></span>; })}</div></section>
        )}
        </div>
        <div className="lajur">
        {h.latest_note && <section className="k"><b className="jdl">Catatan untuk pasien</b><p className="tks">{h.latest_note}</p>{h.therapist && <p className="ket">Dari {shortName(h.therapist)}</p>}</section>}
        {h.latest_education && <Panduan teks={h.latest_education} acuan={h.edukasi_acuan} />}
        {status.program === 'gagal' && <p className="ket">Sebagian data belum bisa dimuat. Periksa internet.</p>}
        {pasang}
        </div>
        <button type="button" className="keluar" onClick={keluar}>{coba ? 'Keluar dari halaman uji' : 'Keluar dari perangkat ini'}<ChevronRight size={18} /></button>
      </div></div>
    </>
  );
};
export default Beranda;
