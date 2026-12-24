import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Minus, MoveUpRight, Plus, Trash2, Undo2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { kenali } from '@/lib/petaTubuh/area';
import { kalimatTitik, LUAS, PANDANG, RASA } from '@/lib/petaTubuh/titik';
import Tubuh, { dariBidang, keBidang, kotakBidang, LETAK, warnaNyeri } from './Tubuh';
import './petaNyeri.css';

// Layar penuh yang diberikan ke pasien: ketuk bagian yang sakit, isi skala dan rasanya, lalu tunjukkan arah menjalarnya.
// Tidak memuat isi SOAP apa pun.

const jepit = (v, a, b) => Math.min(b, Math.max(a, v));
const LEBAR = 640; // panggung selebar ini memuat semua tampak
const tenang = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const Judul = ({ children }) => <div className="mb-2 text-sm font-semibold text-slate-700">{children}</div>;
const Pilih = ({ aktif, className, ...p }) => (
  <button type="button" aria-pressed={aktif} {...p}
    className={cn('min-h-[40px] rounded-full border px-4 text-sm font-semibold transition-colors', aktif ? 'border-app-accent bg-app-accent text-white' : 'border-slate-200 bg-white text-slate-700', className)} />
);

const PetaNyeri = ({ badan = 'pria', awal = [], onSelesai, onBatal, aset }) => {
  const [titik, setTitik] = useState(awal);
  const [aktif, setAktif] = useState(null);
  const [mode, setMode] = useState('lihat'); // lihat | ubah | jalur | buang
  const [pandang, setPandang] = useState(awal[0]?.pandang || 'depan');
  const [uk, setUk] = useState(null);
  const [kam, setKam] = useState(null);
  const [luput, setLuput] = useState(false);
  const panggung = useRef(null), kamRef = useRef(null), raf = useRef(0), jari = useRef(new Map()), gerak = useRef(null), svg = useRef(null), tampil = useRef(pandang);
  const t = titik.find((v) => v.id === aktif);
  const semua = uk && uk.w >= LEBAR; // layar lebar: semua tampak terlihat sekaligus

  const terbang = useCallback((ke, langsung) => {
    cancelAnimationFrame(raf.current);
    const dari = kamRef.current, mulai = performance.now(), pasang = (k) => { kamRef.current = k; setKam(k); };
    if (!dari || langsung || tenang()) { pasang(ke); return; }
    const langkah = (now) => {
      const k = jepit((now - mulai) / 380, 0, 1), e = 1 - (1 - k) ** 3;
      const s = dari.s * (ke.s / dari.s) ** e;
      pasang({ x: dari.x + (ke.x - dari.x) * e, y: dari.y + (ke.y - dari.y) * e, s });
      if (k < 1) raf.current = requestAnimationFrame(langkah);
    };
    raf.current = requestAnimationFrame(langkah);
  }, []);
  const utuh = useCallback(({ w, h }, v) => {
    const k = (w >= LEBAR ? Object.keys(LETAK) : [v]).map(kotakBidang), x0 = Math.min(...k.map((q) => q.x)), x1 = Math.max(...k.map((q) => q.x + q.w)), y0 = Math.min(...k.map((q) => q.y)), y1 = Math.max(...k.map((q) => q.y + q.h));
    const atas = v === 'telapak' && w < LEBAR ? 14 : 0; // ruang untuk tulisan Kanan / Kiri di atas jari kaki
    return { x: (x0 + x1) / 2, y: (y0 - atas + y1) / 2, s: Math.min(w / (x1 - x0 + 4), h / (y1 - y0 + atas + 4)) };
  }, []);

  // jaga gambar tetap mengisi layar: tepi layar tidak melewati tepi tubuh
  const batasi = (k) => {
    const u = utuh(uk, pandang), s = jepit(k.s, u.s, u.s * 6), b = semua ? { x: -36, y: -174, w: 212, h: 176 } : kotakBidang(pandang);
    const sumbu = (v, a, p, layar) => { const r = layar / s / 2 - 2; return p <= 2 * r ? a + p / 2 : jepit(v, a + r, a + p - r); };
    return { s, x: sumbu(k.x, b.x, b.w, uk.w), y: sumbu(k.y, b.y, b.h, uk.h) };
  };

  useLayoutEffect(() => {
    const el = panggung.current, ukur = () => el.clientWidth && el.clientHeight && setUk({ w: el.clientWidth, h: el.clientHeight });
    ukur(); const ro = new ResizeObserver(ukur); ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(raf.current); };
  }, []);

  // kamera mengikuti keadaan: mendekat ke titik yang sedang diisi, mundur untuk memilih tempat baru
  const pusat = mode === 'ubah' && t ? `${t.id}` : '';
  useEffect(() => {
    if (!uk) return;
    const u = utuh(uk, pandang), ganti = !semua && tampil.current !== pandang; tampil.current = pandang; // ganti tampak: langsung, tanpa terbang
    if (pusat) { const q = titik.find((v) => v.id === pusat), [x, y] = keBidang(q.pandang, q.x, q.y); terbang(batasi({ x, y, s: jepit(Math.min(uk.w, uk.h) / 45, u.s, u.s * 4) }), ganti); } else terbang(u, ganti);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uk, pandang, pusat, mode, terbang, utuh]);

  const zum = (f, px = uk.w / 2, py = uk.h / 2, langsung) => {
    const k = kamRef.current, s = batasi({ ...k, s: k.s * f }).s, X = k.x + (px - uk.w / 2) / k.s, Y = k.y + (py - uk.h / 2) / k.s;
    const u = utuh(uk, pandang); terbang(s <= u.s * 1.001 ? u : batasi({ s, x: X - (px - uk.w / 2) / s, y: Y - (py - uk.h / 2) / s }), langsung);
  };
  useEffect(() => { // roda tetikus; didaftarkan sendiri agar preventDefault berlaku
    const el = svg.current; if (!el) return undefined;
    const roda = (e) => { e.preventDefault(); const r = el.getBoundingClientRect(); zum(Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top, true); };
    el.addEventListener('wheel', roda, { passive: false }); return () => el.removeEventListener('wheel', roda);
  });

  const ubah = (id, isi) => setTitik((d) => d.map((v) => (v.id === id ? { ...v, ...(typeof isi === 'function' ? isi(v) : isi) } : v)));
  const cari = (px, py) => {
    const k = kamRef.current, X = k.x + (px - uk.w / 2) / k.s, Y = k.y + (py - uk.h / 2) / k.s;
    const v = semua ? Object.keys(LETAK).sort((a, b) => { const j = (n) => { const q = kotakBidang(n); return Math.abs(X - q.x - q.w / 2) / q.w; }; return j(a) - j(b); })[0] : pandang;
    const hasil = kenali(badan, v, ...dariBidang(v, X, Y), Math.max(1, 16 / k.s / LETAK[v].k));
    return hasil && { pandang: v, ...hasil };
  };
  const ketuk = (px, py) => {
    const k = kamRef.current;
    if (mode === 'lihat' || mode === 'buang') {
      const dekat = titik.find((q) => { const [x, y] = keBidang(q.pandang, q.x, q.y); return Math.hypot((x - k.x) * k.s + uk.w / 2 - px, (y - k.y) * k.s + uk.h / 2 - py) < 20; });
      if (dekat) { buka(dekat); return; }
    }
    const q = cari(px, py); setLuput(!q); if (!q) return;
    if (mode === 'jalur') ubah(aktif, (v) => ({ jalur: [...v.jalur, q] }));
    else if (mode === 'ubah') ubah(aktif, q);
    else { const id = `t${Date.now().toString(36)}`; setTitik((d) => [...d, { id, ...q, nyeri: null, rasa: [], luas: 0, jalur: [] }]); setAktif(id); setPandang(q.pandang); setMode('ubah'); }
  };
  const buka = (q) => { setAktif(q.id); setPandang(q.pandang); setMode('ubah'); };
  const tutup = () => { setAktif(null); setMode('lihat'); };

  const letak = (e) => { const r = svg.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const turun = (e) => {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId); const p = letak(e); jari.current.set(e.pointerId, p);
    const k = kamRef.current; let pegang = false;
    if (mode === 'ubah' && t) { const [x, y] = keBidang(t.pandang, t.x, t.y); pegang = Math.hypot((x - k.x) * k.s + uk.w / 2 - p[0], (y - k.y) * k.s + uk.h / 2 - p[1]) < 26; }
    gerak.current = jari.current.size > 1 ? { cubit: true, geser: true } : { awal: p, akhir: p, pegang, geser: false };
  };
  const pindah = (e) => {
    if (!jari.current.has(e.pointerId) || !gerak.current) return;
    const lama = [...jari.current.values()], p = letak(e); jari.current.set(e.pointerId, p); const g = gerak.current;
    if (g.cubit) {
      const baru = [...jari.current.values()]; if (baru.length < 2) return;
      const j = (q) => Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); zum(j(baru) / Math.max(1, j(lama)), (baru[0][0] + baru[1][0]) / 2, (baru[0][1] + baru[1][1]) / 2, true); return;
    }
    if (!g.geser && Math.hypot(p[0] - g.awal[0], p[1] - g.awal[1]) < 9) return;
    g.geser = true;
    if (g.pegang) { const q = cari(...p); if (q && q.pandang === t.pandang) ubah(aktif, q); } else { const k = kamRef.current; if (k.s > utuh(uk, pandang).s * 1.01) terbang(batasi({ s: k.s, x: k.x - (p[0] - g.akhir[0]) / k.s, y: k.y - (p[1] - g.akhir[1]) / k.s }), true); }
    g.akhir = p;
  };
  const lepas = (e) => {
    const g = gerak.current, ada = jari.current.delete(e.pointerId); if (!ada || !g) return;
    if (jari.current.size === 0) { gerak.current = null; if (!g.geser && e.type === 'pointerup') ketuk(...letak(e)); }
  };

  const berubah = JSON.stringify(titik) !== JSON.stringify(awal);
  const dekat = kam && uk && kam.s > utuh(uk, pandang).s * 1.02;
  return (
    <div className="flex h-full flex-col bg-white text-slate-800">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-2">
        <h2 className="flex-1 text-lg font-bold">Di mana yang sakit?</h2>
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label="Tutup" onClick={() => (berubah ? (setAktif(null), setMode('buang')) : onBatal())}><X className="h-5 w-5" /></Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
        <div className="relative flex min-h-0 flex-1 flex-col bg-slate-50">
          {!semua && mode !== 'ubah' && (
            <div className="mx-4 mt-3 flex rounded-full bg-slate-200/70 p-1" role="group" aria-label="Tampak tubuh">
              {Object.entries(PANDANG).map(([v, p]) => (
                <button key={v} type="button" aria-pressed={pandang === v} onClick={() => setPandang(v)}
                  className={cn('min-h-[40px] flex-1 rounded-full px-2 text-sm font-semibold transition-colors', pandang === v ? 'bg-white text-app-accent shadow-sm' : 'text-slate-600')}>{p.label}</button>
              ))}
            </div>
          )}
          <div ref={panggung} className="relative min-h-0 flex-1 overflow-hidden">
            {kam && uk && (
              <Tubuh ref={svg} w={uk.w} h={uk.h} kam={kam} titik={titik} aktif={aktif} badan={badan} hanya={semua ? null : pandang} aset={aset} role="img" aria-label="Gambar tubuh, ketuk bagian yang sakit"
                className="absolute inset-0 cursor-pointer touch-none select-none" onPointerDown={turun} onPointerMove={pindah} onPointerUp={lepas} onPointerCancel={lepas} />
            )}
            <div className="absolute bottom-3 right-3 flex flex-col gap-2">
              <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-full bg-white" aria-label="Perbesar" onClick={() => zum(1.7)}><Plus className="h-4 w-4" /></Button>
              <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-full bg-white" aria-label="Perkecil" disabled={!dekat} onClick={() => zum(1 / 1.7)}><Minus className="h-4 w-4" /></Button>
            </div>
          </div>
        </div>

        <section className="max-h-[58%] shrink-0 overflow-y-auto border-t border-slate-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] landscape:max-h-none landscape:w-[340px] landscape:border-l landscape:border-t-0 lg:landscape:w-[380px]" aria-live="polite">
          {mode === 'buang' && (
            <>
              <p className="font-semibold">Buang tanda yang belum disimpan?</p>
              <div className="mt-4 flex gap-2">
                <Button type="button" variant="outline" className="h-12 flex-1" onClick={onBatal}>Buang</Button>
                <Button type="button" className="h-12 flex-1" onClick={() => setMode('lihat')}>Lanjut menandai</Button>
              </div>
            </>
          )}

          {mode === 'lihat' && (
            <>
              <p className={cn('font-semibold', titik.length > 0 && 'text-sm text-slate-600')}>{luput ? 'Ketuk tepat di gambar tubuhnya.' : titik.length ? 'Ada bagian lain yang sakit? Ketuk lagi di gambar.' : 'Ketuk bagian yang sakit di gambar.'}</p>
              {titik.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {titik.map((q, i) => (
                    <li key={q.id}>
                      <button type="button" onClick={() => buka(q)} className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ background: warnaNyeri(q.nyeri) }}>{i + 1}</span>
                        <span className="min-w-0 flex-1 text-sm font-medium">{kalimatTitik(q)}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {(titik.length > 0 || awal.length > 0) && <Button type="button" className="mt-4 h-12 w-full text-base" onClick={() => onSelesai(titik)}><Check className="mr-2 h-4 w-4" />Selesai</Button>}
            </>
          )}

          {mode === 'jalur' && t && (
            <>
              <p className="font-semibold">{luput ? 'Ketuk tepat di gambar tubuhnya.' : 'Menjalar sampai mana? Ketuk di gambar.'}</p>
              {t.jalur.length > 0 && <p className="mt-2 text-sm text-slate-600">{[t.nama, ...t.jalur.map((j) => j.nama)].join(' → ')}</p>}
              <div className="mt-4 flex gap-2">
                <Button type="button" variant="outline" className="h-12 flex-1" disabled={!t.jalur.length} onClick={() => ubah(aktif, (v) => ({ jalur: v.jalur.slice(0, -1) }))}><Undo2 className="mr-2 h-4 w-4" />Urungkan</Button>
                <Button type="button" className="h-12 flex-1" onClick={() => { setPandang(t.pandang); setMode('ubah'); }}>{t.jalur.length ? 'Lanjut' : 'Tidak menjalar'}</Button>
              </div>
            </>
          )}

          {mode === 'ubah' && t && (
            <div className="space-y-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg font-bold leading-snug first-letter:uppercase">{t.nama}</h3>
                  <p className="text-sm text-slate-600">Kurang pas? Ketuk lagi di gambar.</p>
                </div>
                <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 text-red-600" aria-label="Hapus tanda ini" onClick={() => { setTitik((d) => d.filter((v) => v.id !== aktif)); tutup(); }}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <div>
                <Judul>Seberapa sakit?</Judul>
                <div className="grid grid-cols-11 gap-1" role="group" aria-label="Skala nyeri 0 sampai 10">
                  {Array.from({ length: 11 }, (_, n) => (
                    <button key={n} type="button" aria-pressed={t.nyeri === n} onClick={() => ubah(aktif, { nyeri: t.nyeri === n ? null : n })}
                      className={cn('h-11 rounded-lg border text-sm font-bold tabular-nums transition-colors', t.nyeri === n ? 'border-transparent text-white' : 'border-slate-200 bg-white text-slate-700')} style={t.nyeri === n ? { background: warnaNyeri(n) } : undefined}>{n}</button>
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-xs text-slate-600"><span>Tidak sakit</span><span>Paling sakit</span></div>
              </div>
              <div>
                <Judul>Rasanya seperti apa?</Judul>
                <div className="flex flex-wrap gap-2">
                  {RASA.map((r) => <Pilih key={r} aktif={t.rasa.includes(r)} onClick={() => ubah(aktif, (v) => ({ rasa: v.rasa.includes(r) ? v.rasa.filter((q) => q !== r) : [...v.rasa, r] }))}>{r}</Pilih>)}
                </div>
              </div>
              <div>
                <Judul>Seberapa luas?</Judul>
                <div className="flex gap-2">{LUAS.map((l, i) => <Pilih key={l.label} aktif={t.luas === i} className="flex-1" onClick={() => ubah(aktif, { luas: i })}>{l.label}</Pilih>)}</div>
              </div>
              <div className="sticky bottom-[calc(-1*max(1rem,env(safe-area-inset-bottom)))] -mx-4 -mb-[max(1rem,env(safe-area-inset-bottom))] flex gap-2 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
                <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => setMode('jalur')}><MoveUpRight className="mr-2 h-4 w-4" />{t.jalur.length ? 'Ubah jalur' : 'Menjalar'}</Button>
                <Button type="button" className="h-12 flex-1" onClick={tutup}>Lanjut</Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default PetaNyeri;
