import React, { useMemo } from 'react';
import { GAMBAR, lawan, susunLingkar } from '@/lib/lingkarTungkai';
import { cap, fmtDate } from './data';

// Ukuran lingkar kaki pada kasus lutut: tujuh titik terapis diringkas menjadi lutut, paha, dan betis.
// Garis hijau = kaki sehat. Letak bulatan: selisih dengan kaki sehat, 10% lebar per cm.
const letak = (s) => 50 + Math.max(-4.5, Math.min(4.5, s)) * 10;
const Jalur = ({ z, sehat }) => {
  if (z.s == null) return null;
  const x = letak(z.s), a = z.sAwal == null ? x : letak(z.sAwal);
  return (
    <span aria-hidden="true"><span className="lk-j"><s style={{ left: `${Math.min(x, a)}%`, width: `${Math.abs(x - a)}%` }} /><em />{a !== x && <u style={{ left: `${a}%` }} />}<u className="kini" style={{ left: `${x}%` }} /></span>
      <span className="lk-u"><i>Lebih kecil</i><b>Kaki {sehat}</b><i>Lebih besar</i></span></span>
  );
};
const Kaki = ({ k }) => (
  <svg viewBox={`0 0 ${GAMBAR.lebar} ${GAMBAR.tinggi}`} aria-hidden="true"><g transform={k.sisi === 'kiri' ? `translate(${GAMBAR.lebar} 0) scale(-1 1)` : undefined}><image href="/peta-tubuh/tungkai.webp" width={GAMBAR.lebar} height={GAMBAR.tinggi} />
    {k.zona.map((z) => { const [a, b] = GAMBAR.tepi[z.jarak], y = GAMBAR.y(z.jarak) - 2; return <path key={z.jarak} d={`M${a} ${y}Q${(a + b) / 2} ${y + 11} ${b} ${y}`} className={z.keadaan === 'awas' ? 'awas' : ''} />; })}</g></svg>
);

/** entries: sesi episode ini, terlama dulu; `ukur` memuat baris lingkarnya (portal_ukur). */
const Lingkar = ({ entries }) => {
  const daftar = useMemo(() => susunLingkar((entries || []).map((e) => ({ objective: e.ukur, created_at: e.date }))), [entries]);
  return daftar.map((k) => (
    <section className="k lk" key={k.sisi} aria-label={`Ukuran kaki ${k.sisi}`}>
      <div className="lk-a"><Kaki k={k} /><span><b>{k.judul}</b>{k.ket && <i>{k.ket}</i>}<i>Diukur {fmtDate(k.tanggal)}</i></span></div>
      {k.zona.some((z) => z.sAwal != null && z.sAwal !== z.s) && <div className="lk-k" aria-hidden="true"><span>Awal</span><span>Sekarang</span></div>}
      {k.zona.map((z) => <div className="lk-z" key={z.nama}><b>{z.nama}</b><strong>{cap(z.judul)}</strong><p>{z.kalimat}</p><Jalur z={z} sehat={lawan(k.sisi)} /></div>)}
    </section>
  ));
};
/** Pengukuran pasca operasi yang sudah tampil di kartu ini. */
export const adaKartuLingkar = (entries) => susunLingkar((entries || []).map((e) => ({ objective: e.ukur, created_at: e.date }))).length > 0;
export default Lingkar;
