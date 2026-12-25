import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { AKAR, HASIL, motorikDari, SISI } from '@/lib/petaTubuh/dermatom';
import { DERMATOM } from '@/lib/petaTubuh/petaDermatom';
import { dariBidang, keBidang, LETAK, lengkung, ruasJalur } from './Tubuh';
import { PilihRaba } from './KartuDermatom';
import Panggung from './Panggung';
import usePanggung from './usePanggung';

// Layar penuh untuk terapis: ketuk area dermatom di gambar tubuh, lalu catat rasa raba kanan dan kiri.
// Tanda nyeri dari pasien ikut terlihat supaya sebarannya bisa dibandingkan dengan dermatom.

// Dua nada per kelompok akar saraf supaya area bersebelahan mudah dibedakan. Hasil uji memakai warnanya sendiri.
const NADA = { V: ['#cbd5e1', '#e2e8f0'], C: ['#93c5fd', '#bfdbfe'], T: ['#99d5cf', '#c5e8e4'], L: ['#c4b5fd', '#ddd6fe'], S: ['#f5b8cf', '#fbd5e3'] };
const nada = (kode) => NADA[kode[0]][parseInt(kode.slice(1), 10) % 2];
const warnaHasil = (h) => HASIL.find((q) => q.kode === h)?.warna;
const sisiDi = (pandang, x) => ((pandang === 'belakang' ? x > 0 : x < 0) ? 'kanan' : 'kiri');
const arah = (pandang, sisi) => (sisiDi(pandang, 1) === sisi ? 1 : -1);
// tampak tempat titik uji berada; akar lain di tampak depan
const tampakUji = (kode) => (/^(C2|C6|C7|C8|S)/.test(kode) ? 'belakang' : 'depan');

const kanvas = () => document.createElement('canvas').getContext('2d');

const PetaDermatom = ({ badan = 'pria', awal = {}, nyeri = [], lalu = [], onSelesai, onBatal, aset }) => {
  const zona = DERMATOM[badan];
  const [uji, setUji] = useState(awal);
  const [aktif, setAktif] = useState(null); // { kode, pandang, x, y }
  const [buang, setBuang] = useState(false);
  const [pandang, setPandang] = useState(nyeri[0]?.pandang || 'depan');
  const [luput, setLuput] = useState(false);
  const p = usePanggung({ pandang, fokus: aktif && { kunci: `${aktif.kode}${aktif.pandang}${aktif.x}`, pandang: aktif.pandang, x: aktif.x, y: aktif.y, lebar: 62 } });

  const cariKode = useMemo(() => {
    const c = kanvas(), jalan = Object.fromEntries(Object.entries(zona).map(([v, Z]) => [v, Z.map(([kode, d]) => [kode, new Path2D(d)])]));
    return (v, x, y) => jalan[v].find(([, d]) => c.isPointInPath(d, Math.abs(x) * 10, -y * 10))?.[0] || null;
  }, [zona]);
  // akar saraf yang areanya memuat tanda nyeri pasien
  const kena = useMemo(() => {
    const ada = new Map();
    nyeri.flatMap((t) => [t, ...(t.jalur || [])]).forEach((q) => { const kode = cariKode(q.pandang, q.x, q.y), sisi = sisiDi(q.pandang, q.x); if (kode && !ada.has(`${kode} ${sisi}`)) ada.set(`${kode} ${sisi}`, { kode, sisi, pandang: q.pandang, x: q.x, y: q.y }); });
    return [...ada.values()];
  }, [nyeri, cariKode]);

  const pilih = (q) => { setBuang(false); setLuput(false); setAktif(q); setPandang(q.pandang); };
  const keAkar = (kode, sisi = 'kanan') => { // dari daftar atau tombol sebelum / sesudah: ke tampak titik ujinya
    const v = tampakUji(kode), [, , x, y] = zona[v].find(([k]) => k === kode) || [];
    if (x != null) pilih({ kode, pandang: v, x: x * arah(v, sisi), y });
  };
  const ketuk = (px, py) => {
    const { v, X, Y } = p.diBidang(px, py), [x, y] = dariBidang(v, X, Y), kode = cariKode(v, x, y);
    if (kode) pilih({ kode, pandang: v, x, y }); else setLuput(true);
  };
  const isi = (sisi, h) => setUji((d) => { const n = `${aktif.kode} ${sisi}`, { [n]: lama, ...sisa } = d; return !h || lama === h ? sisa : { ...sisa, [n]: h }; });

  const lapisan = (v) => {
    const [a, b] = keBidang(v, 0, 0), k = LETAK[v].k / 10;
    return SISI.map((sisi) => (
      <g key={sisi} transform={`translate(${a} ${b}) scale(${k * arah(v, sisi)} ${k})`} strokeLinejoin="round">
        {zona[v].map(([kode, d]) => { const h = uji[`${kode} ${sisi}`]; return <path key={kode} d={d} fill={h ? warnaHasil(h) : nada(kode)} fillOpacity={h ? 0.85 : 0.72} stroke="#fff" strokeWidth="2.5" />; })}
        {aktif && zona[v].filter(([kode]) => kode === aktif.kode).map(([kode, d]) => <path key={`${kode}a`} d={d} fill="none" stroke="#0f172a" strokeWidth={26 / p.kam.s} />)}
      </g>
    ));
  };
  const atas = (v) => {
    const px = 1 / p.kam.s;
    return (
      <g pointerEvents="none">
        {nyeri.map((t) => ruasJalur(t).filter((r) => r.v === v && r.p.length > 1).map((r, i) => <path key={`${t.id}${i}`} d={lengkung(r.p.map((q) => keBidang(v, q.x, q.y)))} fill="none" stroke="#b91c1c" strokeWidth={3 * px} strokeDasharray={`${7 * px} ${5 * px}`} strokeLinecap="round" />))}
        {nyeri.flatMap((t) => [t, ...(t.jalur || [])].map((q, i) => ({ q, i, t }))).filter(({ q }) => q.pandang === v).map(({ q, i, t }) => { const [x, y] = keBidang(v, q.x, q.y); return <circle key={`${t.id}${i}`} cx={x} cy={y} r={(i ? 4 : 7) * px} fill="#b91c1c" stroke="#fff" strokeWidth={2 * px} />; })}
        {zona[v].flatMap(([kode, , lx, ly, r]) => (r * LETAK[v].k * p.kam.s < (kode.length > 2 ? 6.5 : 5.5) ? [] : SISI.map((sisi) => {
          const [x, y] = keBidang(v, lx * arah(v, sisi), ly), h = uji[`${kode} ${sisi}`];
          return <text key={kode + sisi} x={x} y={y} dy=".36em" textAnchor="middle" fontSize={Math.min(14, Math.max(9, r * LETAK[v].k * p.kam.s * 1.1)) * px} fontWeight="700" fill={h && h !== 'menurun' ? '#fff' : '#0f172a'}>{kode}</text>;
        })))}
      </g>
    );
  };

  const akar = aktif && AKAR.find((a) => a.kode === aktif.kode), no = AKAR.indexOf(akar), terisi = AKAR.filter(({ kode }) => SISI.some((s) => uji[`${kode} ${s}`]));
  const motorik = akar && motorikDari(akar.kode);
  const berubah = JSON.stringify(uji) !== JSON.stringify(awal);
  return (
    <div className="flex h-full flex-col bg-white text-slate-800">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-2">
        <h2 className="flex-1 text-lg font-bold">Rasa raba per dermatom</h2>
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label="Tutup" onClick={() => (berubah ? (setAktif(null), setBuang(true)) : onBatal())}><X className="h-5 w-5" /></Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
        <Panggung p={p} pandang={pandang} setPandang={(v) => { setAktif(null); setPandang(v); }} pilihTampak={!aktif} jari={p.jariDi({ ketuk })} titik={[]} badan={badan} aset={aset} lapisan={lapisan} atas={atas} aria-label="Peta dermatom, ketuk area yang diuji" />

        <section className="max-h-[58%] shrink-0 overflow-y-auto border-t border-slate-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] landscape:max-h-none landscape:w-[340px] landscape:border-l landscape:border-t-0 lg:landscape:w-[380px]" aria-live="polite">
          {buang ? (
            <>
              <p className="font-semibold">Buang hasil yang belum disimpan?</p>
              <div className="mt-4 flex gap-2">
                <Button type="button" variant="outline" className="h-12 flex-1" onClick={onBatal}>Buang</Button>
                <Button type="button" className="h-12 flex-1" onClick={() => setBuang(false)}>Lanjut memeriksa</Button>
              </div>
            </>
          ) : akar ? (
            <>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" aria-label={no > 0 ? `Ke ${AKAR[no - 1].kode}` : 'Sebelumnya'} disabled={no <= 0} onClick={() => keAkar(AKAR[no - 1].kode, sisiDi(aktif.pandang, aktif.x))}><ChevronLeft className="h-4 w-4" /></Button>
                <h3 className="flex-1 text-center text-2xl font-bold">{akar.kode}</h3>
                <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" aria-label={AKAR[no + 1] ? `Ke ${AKAR[no + 1].kode}` : 'Berikutnya'} disabled={!AKAR[no + 1]} onClick={() => keAkar(AKAR[no + 1].kode, sisiDi(aktif.pandang, aktif.x))}><ChevronRight className="h-4 w-4" /></Button>
              </div>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-slate-600">Titik uji</dt><dd className="font-medium">{akar.titik}</dd>
                {akar.gerak && <><dt className="text-slate-600">Gerak uji</dt><dd className="font-medium">{akar.gerak}</dd></>}
                {motorik && <><dt className="text-slate-600">Bisa lemah</dt><dd className="font-medium">{motorik.lemah}</dd></>}
                {motorik?.refleks && <><dt className="text-slate-600">Refleks</dt><dd className="font-medium">{motorik.refleks.charAt(0).toUpperCase() + motorik.refleks.slice(1)} bisa menurun</dd></>}
              </dl>
              {motorik?.rujuk && <p className="mt-2 text-sm font-semibold text-rose-700">Tanyakan BAK dan BAB. Bila terganggu, rujuk segera.</p>}
              {SISI.map((sisi) => (
                <div key={sisi} className="mt-4">
                  <div className="mb-2 text-sm font-semibold text-slate-700"><span className="capitalize">{sisi}</span>{lalu.filter((x) => x.nama === `${akar.kode} ${sisi}`).map((x) => <span key={x.nama} className="font-normal text-slate-600"> · lalu {x.hasil}</span>)}</div>
                  <PilihRaba label={`Rasa raba ${akar.kode} ${sisi}`} nilai={uji[`${akar.kode} ${sisi}`]} onPilih={(h) => isi(sisi, h)} />
                </div>
              ))}
              <Button type="button" className="mt-4 h-12 w-full" onClick={() => setAktif(null)}>Lanjut</Button>
            </>
          ) : (
            <>
              <p className={cn('font-semibold', terisi.length > 0 && 'text-sm text-slate-600')}>{luput ? 'Ketuk tepat di gambar tubuhnya.' : terisi.length ? 'Ketuk area lain yang diuji.' : 'Ketuk area yang diuji di gambar.'}</p>
              {kena.length > 0 && (
                <div className="mt-3">
                  <div className="mb-2 text-sm text-slate-600">Tanda nyeri pasien ada di area:</div>
                  <div className="flex flex-wrap gap-2">
                    {kena.map((q) => <button key={q.kode + q.sisi} type="button" onClick={() => pilih(q)} className="min-h-[40px] rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-red-700" aria-hidden="true" />{q.kode} {q.sisi}</button>)}
                  </div>
                </div>
              )}
              {terisi.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {terisi.map(({ kode }) => (
                    <li key={kode}>
                      <button type="button" onClick={() => keAkar(kode, SISI.find((s) => uji[`${kode} ${s}`]))} className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left">
                        <span className="w-10 shrink-0 font-bold">{kode}</span>
                        <span className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1 text-sm">{SISI.filter((s) => uji[`${kode} ${s}`]).map((s) => <span key={s} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: warnaHasil(uji[`${kode} ${s}`]) }} aria-hidden="true" /><span className="capitalize">{s}</span> {uji[`${kode} ${s}`]}</span>)}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {(terisi.length > 0 || berubah) && <Button type="button" className="mt-4 h-12 w-full text-base" onClick={() => onSelesai(uji)}><Check className="mr-2 h-4 w-4" />Selesai</Button>}
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default PetaDermatom;
