import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import Sendi3D from '@/components/portal/sendi3d/Sendi3D';
import { bagianKeluhan, bagianTubuh, sisiKiri, ukuranTekuk, warnaNyeri } from '@/components/portal/sendi3d/bagian';
import { KATA, tinta, warnaAir } from './air';
import { Pendamping, ProgresUtama } from './Utama';
import Lingkar, { adaKartuLingkar } from './Lingkar';
import { KODE_POSTOP } from '@/lib/lingkarTungkai';
import { deretUkuran, nilaiAwal, nyeriUtama, SKALA } from '@/lib/ukuranUtama';
import { cap, fasePemulihan, fmtDate, fmtVal, journeyOf } from './data';
import { susunSetelah } from '@/lib/setelahTerapi';
import { kemajuanAktivitas } from '@/lib/aktivitas';
import { adalahEkstensi, kataEkstensi, kataUbah, ubahEkstensi } from '@/lib/romEkstensi';

const sehatEks = (points) => [...points].reverse().find((p) => p.contra != null)?.contra;

const Tubuh = ({ data }) => {
  const po = data.postop, kini = (data.progress?.history || []).find((x) => x.is_current)?.label;
  const bagian = useMemo(() => bagianKeluhan(data.progress?.area, po?.procedure_name, kini, data.home?.complaint), [po, kini, data.home, data.progress]);
  const ukur = ukuranTekuk(po, bagian), kiri = sisiKiri(po, kini, data.home?.complaint, bagian?.area);
  const sesi = useMemo(() => (data.progress?.entries || []).filter((e) => e.vas != null), [data.progress]);
  // satu bingkai = satu pengukuran tekuk, atau satu sesi bernilai nyeri
  const bingkai = useMemo(() => (ukur ? ukur.points.filter((p) => p.op != null).map((p) => ({ d: p.d, sudut: Number(p.op), sehat: p.contra == null ? null : Number(p.contra), nyeri: [...sesi].reverse().find((e) => e.date <= p.d)?.vas ?? null }))
    : sesi.map((e) => ({ d: e.date, sudut: null, sehat: null, nyeri: e.vas }))), [ukur, sesi]);
  const [i, setI] = useState(null), [putar, setPutar] = useState(false), t = useRef(null);
  const n = bingkai.length, x = Math.min(i ?? n - 1, n - 1), b = bingkai[x];
  useEffect(() => { if (!putar) return undefined; t.current = setTimeout(() => { if (x >= n - 1) setPutar(false); else setI(x + 1); }, 1100); return () => clearTimeout(t.current); }, [putar, x, n]);
  if (!bagian || !b) return null;
  const sehat = b.sehat ?? [...bingkai].reverse().find((q) => q.sehat != null)?.sehat ?? null, nama = bagian.nama.toLowerCase();
  const kata = b.nyeri == null ? null : KATA[b.nyeri];
  return (
    <section className="k tubuh">
      <div className="tubuh-j">
        {b.sudut != null ? <><span><b>{bagian.nama} menekuk</b><i>{sehat != null ? `Sisi sehat ${fmtVal(sehat)}°` : fmtDate(b.d, { day: 'numeric', month: 'long' })}</i></span><strong>{fmtVal(b.sudut)}°</strong></>
          : <><span><b>Nyeri {nama}</b><i>{kata}</i></span><strong>{b.nyeri}<small>dari 10</small></strong></>}
      </div>
      <Sendi3D bagian={bagian} kiri={kiri} sudut={b.sudut} sehat={sehat} nyeri={b.nyeri ?? 0} tinggi={300}
        label={b.sudut != null ? `Gambar anatomi ${nama} menekuk ${fmtVal(b.sudut)} derajat` : `Gambar anatomi ${nama}, nyeri ${b.nyeri} dari 10`} />
      <div className="legenda">
        {b.sudut != null && <span><i className="biru" />Sekarang bisa menekuk</span>}{sehat != null && <span><i className="hijau" />Sisi sehat</span>}{b.nyeri > 0 && !bagian.tanpaLetak && <span><i className="nyala" style={{ background: warnaNyeri(b.nyeri) }} />Daerah nyeri</span>}
      </div>
      {n > 1 && (
        <div className="waktu">
          <button type="button" aria-label={putar ? 'Jeda' : 'Putar perkembangan'} onClick={() => { if (!putar && x >= n - 1) setI(0); setPutar((p) => !p); }}>{putar ? <Pause size={20} fill="currentColor" strokeWidth={1} /> : <Play size={20} fill="currentColor" />}</button>
          <input type="range" min="0" max={n - 1} step="1" value={x} aria-label="Pilih tanggal" aria-valuetext={fmtDate(b.d)} style={{ '--p': `${(x / (n - 1)) * 100}%` }} onChange={(e) => { setPutar(false); setI(Number(e.target.value)); }} />
          <span>{fmtDate(b.d)}</span>
        </div>
      )}
    </section>
  );
};

const Grafik = ({ entries, kunci = 'nyeri' }) => {
  const { nama, judul, kata } = SKALA[kunci], p = deretUkuran(entries, { jenis: 'skala', kunci }).slice(-12); const [sel, setSel] = useState(null);
  if (!p.length) return <section className="k"><b className="jdl">{judul} per sesi</b><p className="ket">Tampil setelah terapis mencatatnya.</p></section>;
  const W = 330, H = 150, X = (i) => (p.length === 1 ? W / 2 : 14 + (i * (W - 28)) / (p.length - 1)), Y = (v) => 14 + (1 - v / 10) * (H - 28);
  const s = Math.min(sel ?? p.length - 1, p.length - 1), e = p[s], turun = p[0].nilai - p[p.length - 1].nilai;
  const garis = p.map((q, i) => { if (!i) return `M${X(0)} ${Y(q.nilai)}`; const m = (X(i - 1) + X(i)) / 2; return `C${m} ${Y(p[i - 1].nilai)} ${m} ${Y(q.nilai)} ${X(i)} ${Y(q.nilai)}`; }).join('');
  return (
    <section className="k">
      <span className="jd"><b>{judul} per sesi</b>{turun > 0 && <i className="ok">Turun {turun} poin</i>}</span>
      <div className="graf-n"><b style={{ color: tinta(e.nilai) }}>{e.nilai}</b><span><b>dari 10, {kata[e.nilai].toLowerCase()}</b><i>Sesi {e.no}, {fmtDate(e.date)}</i></span></div>
      <div className="graf">
        <span className="graf-y" aria-hidden="true"><i>10</i><i>5</i><i>0</i></span>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${nama} dari ${p[0].nilai} ke ${p[p.length - 1].nilai} dalam ${p.length} sesi`}
          onPointerDown={(ev) => { const r = ev.currentTarget.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * W; setSel(p.reduce((a, _, i) => (Math.abs(X(i) - x) < Math.abs(X(a) - x) ? i : a), 0)); }}>
          <defs><linearGradient id={`air-${kunci}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={warnaAir(p[p.length - 1].nilai)} stopOpacity=".75" /><stop offset="1" stopColor={warnaAir(p[p.length - 1].nilai)} stopOpacity=".05" /></linearGradient></defs>
          {[0, 5, 10].map((v) => <line key={v} x1="0" x2={W} y1={Y(v)} y2={Y(v)} />)}
          {p.length > 1 && <><path d={`${garis}L${X(p.length - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z`} fill={`url(#air-${kunci})`} /><path d={garis} className="gr" /></>}
          {p.map((q, i) => <circle key={q.no} cx={X(i)} cy={Y(q.nilai)} r={i === s ? 7 : 4} className={i === s ? 'on' : ''} />)}
        </svg>
      </div>
    </section>
  );
};

const Progres = ({ data, status, muat, ukuran }) => {
  const [semua, setSemua] = useState(false);
  if (status.progress === 'gagal') return <div className="gl"><div className="kolom"><h1 className="judul">Progres</h1><section className="k"><p>Progres belum bisa dimuat. Periksa internet.</p><button type="button" className="tombol" onClick={() => muat('progress', 'goals', 'postop')}>Coba lagi</button></section></div></div>;
  if (!data.progress || data.goals === undefined || data.postop === undefined && status.postop !== 'gagal') return <div className="gl"><div className="kolom"><h1 className="judul">Progres</h1><span className="rangka" style={{ height: 420 }} /><span className="rangka" style={{ height: 220 }} /></div></div>;
  const po = data.postop, e = data.progress.entries || [], catatan = [...e].reverse().filter((x) => x.update), j = journeyOf(data.goals), pf = po?.phase_info;
  const bagian = bagianTubuh(po?.procedure_name), ut = ukuranTekuk(po, bagian);
  const adaLingkar = adaKartuLingkar(e);
  const lain = (po?.measures || []).filter((m) => m !== ut && !(adaLingkar && m.code in KODE_POSTOP) && m.points?.some((p) => p.op != null));
  const hari = po?.surgery_date ? Math.floor((Date.now() - new Date(`${po.surgery_date}T00:00:00`)) / 86400000) : -1;
  const riwayat = (data.progress.history || []).filter((h) => !h.is_current);
  // layar lebar: catatan ikut kolom kanan bila kolom itu pendek, selain itu menjadi baris sendiri di bawah
  const penuh = (po?.restrictions ? 2 : 0) + lain.length + (data.goals?.length || 0) + (pf ? 1 : j ? 4 : 0) > 7;
  const cat = catatan.length > 0 && <section className="k"><b className="jdl">Catatan sesi</b>{catatan.slice(0, semua ? 50 : 3).map((x) => <div className="cat" key={x.no}><span>Sesi {x.no}, {fmtDate(x.date)}</span><p className="tks">{cap(x.update)}</p></div>)}{!semua && catatan.length > 3 && <button type="button" className="tipis" onClick={() => setSemua(true)}>Lihat semua</button>}</section>;
  const sesudah = [...e].reverse().filter((x) => x.vas_after != null || x.utama_after?.length);
  const hasil = sesudah.length > 0 && <section className="k"><b className="jdl">Sebelum dan setelah terapi</b>{sesudah.slice(0, 3).map((x) => <div className="cat" key={x.no}><span>Sesi {x.no}, {fmtDate(x.date)}</span>{susunSetelah({ nyeri: x.vas_after, temuan: x.after, utama: x.utama_after }, { nyeri: x.vas, utama: nilaiAwal(x.utama_after, { objective: x.ukur, plan_data: { aktivitas: x.aktivitas } }) }).map((b) => <span className="ub" key={b.label}><b>{b.label}</b><em>{b.awal && b.awal !== b.kini && <><i>{b.awal}</i><ArrowRight size={15} aria-label="menjadi" /></>}<strong className={b.arah === 'baik' ? 'naik' : ''}>{b.kini}</strong></em></span>)}</div>)}</section>;
  const utama = ukuran.map((u) => (u.jenis === 'skala' ? <Grafik key={u.kunci} entries={e} kunci={u.kunci} /> : <ProgresUtama key={`${u.kunci}${u.dx}`} u={u} sesi={e} feedback={data.feedback} />));
  // gambar anatomi dan grafik nyeri: pertama bila nyeri ukuran diagnosa pertamanya, selain itu di bawah dan hanya bila nyerinya memang dicatat
  const nyeriDulu = ukuran.some((u) => u.kunci === 'nyeri'), adaNyeri = nyeriDulu || e.some((x) => x.vas > 0), tubuh = (nyeriDulu || ut) && <Tubuh data={data} />;
  const giat = kemajuanAktivitas(e).filter((a) => !ukuran.some((u) => u.jenis === 'aktivitas' && deretUkuran(e, u).at(-1)?.nilai.teks === a.teks));
  const kegiatan = giat.length > 0 && <section className="k"><b className="jdl">Aktivitas sehari-hari</b>{giat.map((a) => <div className="ukur" key={a.teks}><span><b>{cap(a.teks)}</b>{a.mula && <i>{`Awalnya ${a.mula.toLowerCase()}`}</i>}</span><span><b>{a.status}</b>{a.ukur && <i>{a.ukur}</i>}</span></div>)}</section>;
  const riw = riwayat.length > 0 && <section className="k"><b className="jdl">Riwayat sebelumnya</b>{riwayat.map((h) => <div className="cat" key={h.no}><b>{h.label || 'Diagnosa belum dicatat'}</b><span>{fmtDate(h.started_on, { month: 'short', year: 'numeric' })}, {h.sessions} sesi{nyeriUtama([h.label]) && h.vas_first != null && h.vas_last != null && `, nyeri ${h.vas_first} ke ${h.vas_last}`}</span></div>)}</section>;
  return (
    <div className="gl"><div className="kolom dua">
      <h1 className="judul">Progres<span>{[data.home?.complaint, hari >= 0 && `${hari < 7 ? `${hari} hari` : `minggu ke-${Math.floor(hari / 7)}`} setelah ${po.episode_type === 'conservative' ? 'cedera' : 'operasi'}`].filter(Boolean).join(', ')}</span></h1>
      <div className="lajur">{ukuran[0].kunci === 'nyeri' && tubuh}{utama}{ukuran.map((u) => <Pendamping key={`p${u.dx}`} u={u} sesi={e} />)}{ukuran[0].kunci !== 'nyeri' && tubuh}{!nyeriDulu && adaNyeri && <Grafik entries={e} />}<Lingkar entries={e} />{kegiatan}{hasil}</div>
      <div className="lajur">
      {po?.restrictions && <section className="k batas"><b className="jdl">Batasan dari dokter atau terapis</b><p className="tks">{po.restrictions}</p></section>}
      {lain.length > 0 && (
        <section className="k"><b className="jdl">Hasil pengukuran</b>{lain.map((m) => { const eks = adalahEkstensi(m), q = m.points.filter((p) => p.op != null), a = q[0], z = q[q.length - 1], u = /deraj|deg|°/i.test(m.unit || '') ? '°' : m.scale_max ? ` dari ${m.scale_max}` : m.unit ? ` ${m.unit}` : ''; const beda = Number(z.op) - Number(a.op), baik = eks ? ubahEkstensi(z.op, a.op, sehatEks(m.points))?.better : m.higher_is_better ? beda > 0 : beda < 0, tulis = (n) => (eks ? kataEkstensi(n, '°') : `${fmtVal(n)}${u}`);
          return <div className="ukur" key={m.code}><span><b>{m.name}</b><i>{fmtDate(z.d)}{z.contra != null && `, sisi sehat ${tulis(z.contra)}`}</i></span><span><b>{cap(tulis(z.op))}</b>{beda !== 0 && eks && <i className={baik ? 'ok' : baik === false ? 'awas' : undefined}>{kataUbah(beda, '°')}</i>}{beda !== 0 && !eks && <i className={baik ? 'ok' : 'awas'}>{beda > 0 ? 'Naik' : 'Turun'} {fmtVal(Math.abs(beda))}{u.startsWith(' dari') ? '' : u}</i>}</span></div>; })}</section>
      )}
      {data.goals?.length > 0 && <section className="k"><b className="jdl">Target terapi</b>{data.goals.map((g) => { const r = g.history || [], naik = r.length > 1 ? g.progress - r[r.length - 2].progress : 0; return <div className="target" key={g.id}><span><b>{g.text}</b><i>{g.progress}%</i></span><u><b style={{ width: `${g.progress}%` }} /></u>{naik > 0 && <i className="ok">Naik {naik} poin sejak sesi lalu</i>}</div>; })}</section>}
      {(pf || j) && <section className="k"><b className="jdl">Fase pemulihan</b>{pf ? <p className="tks">Fase {pf.no} dari {pf.total}{pf.label && `, ${pf.label}`}</p> : <ol className="jalan">{fasePemulihan(ukuran).map(([t, d], i) => <li key={t} className={i < j.idx || j.done ? 'lewat' : i === j.idx ? 'kini' : ''}><b>{t}</b><i>{d}</i></li>)}</ol>}</section>}
        {!penuh && cat}{!penuh && riw}
      </div>
      {penuh && cat}{penuh && riw}
    </div></div>
  );
};
export default Progres;
