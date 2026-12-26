import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X, Search, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { measuresForRegion, groupMeasuresByCategory, formatSinceSurgery } from '@/lib/postop';
import { ukurSalah } from '@/lib/cekSoap';
import { todayWita } from '@/lib/soapFirst';
import { getMeasureDefs, getEpisodeMeasurements } from '@/lib/postopSoapApi';
import IsianEkstensi from '@/components/therapist/IsianEkstensi';
import { adalahEkstensi, kataEkstensi, kataUbah, selisihEkstensi } from '@/lib/romEkstensi';
import { latestByMeasure, measureLine, measureDelta, packForWeek, fmtNum } from '@/lib/postopSoap';

const nprsTone = (n) => (n <= 3 ? 'bg-emerald-500 border-emerald-500 text-white' : n <= 6 ? 'bg-amber-500 border-amber-500 text-white' : 'bg-rose-500 border-rose-500 text-white');
const numeric = (v) => (v === '' || v == null ? NaN : Number(String(v).replace(',', '.')));

/**
 * Objective untuk diagnosa pasca operasi: daftar pengukuran (NPRS, lingkar, ROM, kekuatan, fungsi)
 * menggantikan template teks. Pengukuran sesi lalu otomatis terpilih lagi; perubahan tampil langsung.
 *
 * kartuLain: { kode } pengukuran yang diisi di kartu lain (lingkar tungkai), jadi tidak ditawarkan di sini.
 * Yang sudah tersimpan di sesi ini tanpa titik ukur tetap tampil supaya tidak hilang.
 *
 * wajib: kode yang diminta syarat fase (buktiFase.js), selalu ditampilkan.
 * onChange({ lines, values, defs }): `lines` = baris teks untuk Objective, `values` = isian
 * mentah (disimpan ke postop_measurements oleh form induk setelah SOAP tersimpan).
 */
const PostopObjectiveBuilder = ({ episode, region, surgeryDate, recapId, disabled = false, cekBatas = false, wajib = [], kartuLain = null, sudahDiKartu = () => false, onDefs, onChange }) => {
  const [defs, setDefs] = useState([]);
  const [history, setHistory] = useState(null); // null = belum dimuat
  const [sesiIni, setSesiIni] = useState({}); // SOAP yang dibuka lagi: pengukuran yang sudah tersimpan untuk sesi ini
  const [order, setOrder] = useState([]);
  const [values, setValues] = useState({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [q, setQ] = useState('');
  const seeded = useRef(false);

  useEffect(() => { getMeasureDefs().then(({ data }) => setDefs(data || [])); }, []);
  useEffect(() => {
    let alive = true;
    if (!episode?.id) { setHistory({}); return undefined; }
    getEpisodeMeasurements(episode.id).then(({ data }) => {
      if (!alive) return;
      setSesiIni(recapId ? latestByMeasure((data || []).filter((m) => m.value_json?.recap_id === recapId)) : {});
      setHistory(latestByMeasure(data || [], recapId));
    });
    return () => { alive = false; };
  }, [episode?.id, recapId]);

  const defMap = useMemo(() => Object.fromEntries(defs.map((d) => [d.code, d])), [defs]);
  const available = useMemo(() => {
    const regional = measuresForRegion(defs, region);
    return (regional.length ? regional : defs).filter((d) => !kartuLain || !(d.code in kartuLain));
  }, [defs, region, kartuLain]);

  const weeks = surgeryDate ? formatSinceSurgery(surgeryDate, todayWita()).weeks : null;
  const pack = packForWeek(weeks);

  // Pilihan awal: pengukuran sesi lalu; bila belum ada, paket sesuai minggu pasca operasi.
  useEffect(() => {
    if (seeded.current || defs.length === 0 || history === null) return;
    seeded.current = true;
    const prevCodes = Object.keys(history).filter((c) => defMap[c] && !(kartuLain && c in kartuLain));
    const tersimpan = Object.keys(sesiIni).filter((c) => defMap[c] && !(kartuLain && c in kartuLain && sudahDiKartu(c)));
    const awal = tersimpan.length ? tersimpan : prevCodes.length ? prevCodes : pack.codes.filter((c) => available.some((d) => d.code === c));
    const codes = [...awal, ...wajib.filter((c) => defMap[c] && !awal.includes(c))];
    setOrder(codes);
    if (tersimpan.length) {
      const teks = (n) => (n == null ? '' : String(n).replace('.', ','));
      const isi = Object.fromEntries(tersimpan.map((c) => [c, { operated: teks(sesiIni[c].operated), contralateral: teks(sesiIni[c].contralateral), single: teks(sesiIni[c].single) }]));
      setValues(isi);
      emit(isi, codes);
    } else onDefs?.(defs); // titik di kartu lain bisa tersimpan walau daftar ini tidak diisi
  }, [defs, history, defMap, pack, available, sesiIni]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fase kasusnya selesai dimuat belakangan: pengukuran yang diminta fase itu ditambahkan.
  const kunciWajib = wajib.join();
  useEffect(() => {
    if (seeded.current) setOrder((prev) => [...prev, ...wajib.filter((c) => defMap[c] && !prev.includes(c))]);
  }, [kunciWajib]); // eslint-disable-line react-hooks/exhaustive-deps

  // Teks lama hasil salinan SOAP sebelumnya dibuang: blok pengukuran selalu dari isian sesi ini.
  useEffect(() => {
    onChange?.({ lines: [], values: {}, defs, reset: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = (nextValues, nextOrder) => {
    const lines = nextOrder.map((code) => {
      const def = defMap[code];
      if (!def) return null;
      const v = nextValues[code] || {};
      const h = history?.[code];
      return measureLine(def, v, h ? { operated: h.operated, single: h.single } : null);
    }).filter(Boolean);
    onChange?.({ lines, values: Object.fromEntries(nextOrder.map((c) => [c, nextValues[c] || {}])), defs });
  };

  const setField = (code, field, val) => {
    const next = { ...values, [code]: { ...(values[code] || {}), [field]: val } };
    setValues(next);
    emit(next, order);
  };
  const setOrderAndEmit = (nextOrder) => { setOrder(nextOrder); emit(values, nextOrder); };
  const removeMeasure = (code) => setOrderAndEmit(order.filter((c) => c !== code));
  const addPack = () => {
    const add = pack.codes.filter((c) => available.some((d) => d.code === c) && !order.includes(c));
    if (add.length) setOrderAndEmit([...order, ...add]);
  };
  const reuse = (code) => {
    const h = history?.[code];
    if (!h) return;
    const next = { ...values, [code]: { operated: h.operated ?? '', contralateral: h.contralateral ?? '', single: h.single ?? '' } };
    setValues(next);
    emit(next, order);
  };

  const filled = order.filter((c) => {
    const v = values[c] || {};
    return Number.isFinite(numeric(v.operated)) || Number.isFinite(numeric(v.single)) || Number.isFinite(numeric(v.contralateral));
  }).length;

  const groups = groupMeasuresByCategory(available.filter((d) => d.name.toLowerCase().includes(q.toLowerCase())));
  const packMissing = pack.codes.filter((c) => available.some((d) => d.code === c) && !order.includes(c)).length;

  return (
    <div className="mb-3 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span className="font-semibold uppercase tracking-wider">Pengukuran</span>
        <span>{filled} dari {order.length} terisi</span>
        {history && Object.keys(history).length > 0 && <span className="rounded-full bg-app-soft px-2 py-0.5 text-app-accent">pengukuran sesi lalu sudah terpilih</span>}
      </div>

      {order.map((code) => {
        const def = defMap[code];
        if (!def) return null;
        const v = values[code] || {};
        const h = history?.[code];
        const dOp = measureDelta(def, def.bilateral ? v.operated : v.single, def.bilateral ? h?.operated : h?.single, v.contralateral || h?.contralateral);
        const eks = adalahEkstensi(def);
        const o = numeric(v.operated); const c = numeric(v.contralateral);
        const showGap = def.bilateral && Number.isFinite(o) && Number.isFinite(c);
        const salah = cekBatas ? ukurSalah(def, v) : '';
        return (
          <div key={code} className="rounded-app border border-slate-200 bg-white px-3 py-2.5">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-800">{def.name}</div>
                {def.unit && !def.scale_max && !eks && <div className="text-xs text-slate-500">{def.unit}</div>}
              </div>
              <button type="button" disabled={disabled} onClick={() => removeMeasure(code)} aria-label={`Hapus ${def.name}`} className="-mr-1 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>

            {code === 'nprs' ? (
              <div className="mt-2 grid grid-cols-11 gap-1">
                {Array.from({ length: 11 }, (_, n) => (
                  <button key={n} type="button" disabled={disabled} aria-pressed={numeric(v.single) === n} aria-label={`NPRS ${n}`}
                    onClick={() => setField(code, 'single', numeric(v.single) === n ? '' : String(n))}
                    className={cn('h-11 rounded-lg border text-[13px] tabular-nums transition-colors active:scale-[0.97]', numeric(v.single) === n ? cn(nprsTone(n), 'font-semibold') : 'border-slate-200 bg-white text-slate-600')}
                  >{n}</button>
                ))}
              </div>
            ) : eks ? (
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <IsianEkstensi label="Sisi operasi" disabled={disabled} value={v.operated} lalu={h?.operated} onChange={(x) => setField(code, 'operated', x)} />
                <IsianEkstensi label="Sisi sehat" disabled={disabled} value={v.contralateral} lalu={h?.contralateral} onChange={(x) => setField(code, 'contralateral', x)} />
              </div>
            ) : def.bilateral ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="block text-xs text-slate-500">Sisi operasi
                  <input type="number" inputMode="decimal" step="0.1" disabled={disabled} value={v.operated ?? ''} placeholder={h?.operated != null ? fmtNum(h.operated) : ''} onChange={(e) => setField(code, 'operated', e.target.value)} className="mt-1 block h-12 w-full rounded-app border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-app-accent-bright focus:ring-2 focus:ring-app-accent/15" />
                </label>
                <label className="block text-xs text-slate-500">Sisi sehat
                  <input type="number" inputMode="decimal" step="0.1" disabled={disabled} value={v.contralateral ?? ''} placeholder={h?.contralateral != null ? fmtNum(h.contralateral) : ''} onChange={(e) => setField(code, 'contralateral', e.target.value)} className="mt-1 block h-12 w-full rounded-app border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-app-accent-bright focus:ring-2 focus:ring-app-accent/15" />
                </label>
              </div>
            ) : (
              <input type="number" inputMode="decimal" step="0.1" disabled={disabled} value={v.single ?? ''} placeholder={h?.single != null ? fmtNum(h.single) : ''} onChange={(e) => setField(code, 'single', e.target.value)} className="mt-2 block h-12 w-full rounded-app border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-app-accent-bright focus:ring-2 focus:ring-app-accent/15" />
            )}

            {salah && <p role="alert" className="mt-1.5 text-sm font-semibold text-rose-700">{salah}</p>}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              {h && (
                <span className={eks ? 'leading-6' : 'inline-flex items-center gap-1.5'}>
                  Sesi lalu: <strong className="text-slate-700">{eks ? [h.operated != null && `operasi ${kataEkstensi(h.operated, '°')}`, h.contralateral != null && `sehat ${kataEkstensi(h.contralateral, '°')}`].filter(Boolean).join(', ') : def.bilateral ? `${fmtNum(h.operated)} / ${fmtNum(h.contralateral)}` : fmtNum(h.single)}</strong>
                  <button type="button" disabled={disabled} onClick={() => reuse(code)} className={cn(eks && 'ml-1.5 whitespace-nowrap', 'rounded-md bg-app-soft px-2 py-0.5 text-app-accent')}>pakai lagi</button>
                </span>
              )}
              {dOp && (
                <span className={cn('font-semibold', dOp.diff === 0 ? 'text-slate-500' : dOp.better === true ? 'text-emerald-700' : dOp.better === false ? 'text-rose-700' : 'text-slate-600')}>
                  {dOp.diff === 0 ? '= sama seperti sesi lalu' : eks ? `${kataUbah(dOp.diff, '°')}${dOp.better === true ? ', membaik' : dOp.better === false ? ', memburuk' : ''}` : `${dOp.diff > 0 ? '▲ +' : '▼ −'}${fmtNum(Math.abs(dOp.diff))}${dOp.better === true ? ' membaik' : dOp.better === false ? ' memburuk' : ''}`}
                </span>
              )}
              {showGap && def.category === 'swelling' && <span>Selisih operasi vs sehat: <strong className="text-slate-700">{fmtNum(Math.abs(o - c))} cm</strong></span>}
              {showGap && eks && <span>Selisih kedua sisi: <strong className="text-slate-700">{fmtNum(selisihEkstensi(o, c))}°</strong></span>}
              {showGap && !eks && def.category !== 'swelling' && def.higher_is_better != null && o !== 0 && c !== 0 && (
                <span>Simetri (LSI): <strong className="text-slate-700">{Math.round((def.higher_is_better ? o / c : c / o) * 100)}%</strong></span>
              )}
            </div>
          </div>
        );
      })}

      {order.length === 0 && <p className="rounded-app bg-slate-50 px-3 py-3 text-sm text-slate-500">Belum ada pengukuran.</p>}

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled} onClick={() => setPickerOpen(true)} className="inline-flex h-11 items-center gap-1.5 rounded-full border border-app-accent px-4 text-sm font-semibold text-app-accent hover:bg-app-soft">
          <Plus className="h-4 w-4" /> Tambah pengukuran
        </button>
        {packMissing > 0 && (
          <button type="button" disabled={disabled} onClick={addPack} className="inline-flex h-11 items-center rounded-full bg-app-soft px-4 text-sm font-medium text-app-accent">
            Paket {pack.label.toLowerCase()} (+{packMissing})
          </button>
        )}
      </div>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Pilih pengukuran</DialogTitle>
            <DialogDescription>Bisa pilih beberapa.</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari: lingkar, NPRS, kekuatan…" className="h-11 w-full rounded-app border border-slate-200 pl-9 pr-3 text-base outline-none focus:border-app-accent-bright" />
          </div>
          {groups.map((g) => (
            <div key={g.category}>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">{g.label}</div>
              <div className="flex flex-wrap gap-1.5">
                {g.items.map((d) => {
                  const on = order.includes(d.code);
                  return (
                    <button key={d.code} type="button" aria-pressed={on} onClick={() => setOrderAndEmit(on ? order.filter((c) => c !== d.code) : [...order, d.code])}
                      className={cn('inline-flex min-h-[40px] items-center gap-1 rounded-full border px-3 py-1.5 text-left text-sm', on ? 'border-app-accent bg-app-accent text-white' : 'border-slate-200 bg-white text-slate-700')}
                    >{on && <Check className="h-3.5 w-3.5" />}{d.name}</button>
                  );
                })}
              </div>
            </div>
          ))}
          {groups.length === 0 && <p className="text-sm text-slate-500">Tidak ditemukan.</p>}
          <button type="button" onClick={() => setPickerOpen(false)} className="h-12 w-full rounded-[16px] bg-app-accent text-[15px] font-extrabold text-white">Selesai ({order.length})</button>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PostopObjectiveBuilder;
