import React, { useState } from 'react';
import { Check, ChevronRight, MoveUpRight, Trash2, Undo2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { kenali } from '@/lib/petaTubuh/area';
import { kalimatTitik, LUAS, RASA } from '@/lib/petaTubuh/titik';
import { dariBidang, LETAK, warnaNyeri } from './Tubuh';
import Panggung from './Panggung';
import usePanggung from './usePanggung';
import './petaNyeri.css';

// Layar penuh yang diberikan ke pasien: ketuk bagian yang sakit, isi skala dan rasanya, lalu tunjukkan arah menjalarnya.
// Tidak memuat isi SOAP apa pun.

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
  const [luput, setLuput] = useState(false);
  const t = titik.find((v) => v.id === aktif);
  const fokus = mode === 'ubah' && t ? { kunci: t.id, pandang: t.pandang, x: t.x, y: t.y, lebar: 45 } : null;
  const p = usePanggung({ pandang, fokus });

  const ubah = (id, isi) => setTitik((d) => d.map((v) => (v.id === id ? { ...v, ...(typeof isi === 'function' ? isi(v) : isi) } : v)));
  const cari = (px, py) => {
    const { v, X, Y, s } = p.diBidang(px, py), hasil = kenali(badan, v, ...dariBidang(v, X, Y), Math.max(1, 16 / s / LETAK[v].k));
    return hasil && { pandang: v, ...hasil };
  };
  const ketuk = (px, py) => {
    if (mode === 'lihat' || mode === 'buang') {
      const dekat = titik.find((q) => p.jarakLayar(q, px, py) < 20);
      if (dekat) { buka(dekat); return; }
    }
    const q = cari(px, py); setLuput(!q); if (!q) return;
    if (mode === 'jalur') ubah(aktif, (v) => ({ jalur: [...v.jalur, q] }));
    else if (mode === 'ubah') ubah(aktif, q);
    else { const id = `t${Date.now().toString(36)}`; setTitik((d) => [...d, { id, ...q, nyeri: null, rasa: [], luas: 0, jalur: [] }]); setAktif(id); setPandang(q.pandang); setMode('ubah'); }
  };
  const buka = (q) => { setAktif(q.id); setPandang(q.pandang); setMode('ubah'); };
  const tutup = () => { setAktif(null); setMode('lihat'); };

  const jari = p.jariDi({
    ketuk,
    pegang: (px, py) => mode === 'ubah' && !!t && p.jarakLayar(t, px, py) < 26,
    seret: (px, py) => { const q = cari(px, py); if (q && q.pandang === t.pandang) ubah(aktif, q); },
  });

  const berubah = JSON.stringify(titik) !== JSON.stringify(awal);
  return (
    <div className="flex h-full flex-col bg-white text-slate-800">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-2">
        <h2 className="flex-1 text-lg font-bold">Di mana yang sakit?</h2>
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label="Tutup" onClick={() => (berubah ? (setAktif(null), setMode('buang')) : onBatal())}><X className="h-5 w-5" /></Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
        <Panggung p={p} pandang={pandang} setPandang={setPandang} pilihTampak={mode !== 'ubah'} jari={jari} titik={titik} aktif={aktif} badan={badan} aset={aset} aria-label="Gambar tubuh, ketuk bagian yang sakit" />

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
