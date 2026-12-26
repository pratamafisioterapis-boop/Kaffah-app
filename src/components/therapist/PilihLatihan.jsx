import React, { useMemo, useState } from 'react';
import { ArrowLeft, Loader2, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { MUSCLE_REGIONS } from '@/data/muscles';
import { PHASE_TITLES } from '@/data/planModalities';
import { KartuLatihan } from '@/components/therapist/MediaLatihan';
import { faseLatihan, urutHasil } from '@/lib/pilihLatihan';

const CHIP = 'inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors';
const chip = (on) => cn(CHIP, on ? 'border-app-accent bg-app-accent text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-app-soft');
const Memuat = ({ children }) => <p className="flex min-h-[44px] items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {children}</p>;
const Chips = ({ label, daftar, nilai, onPilih, angka = {} }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {daftar.map((x) => <button key={x} type="button" data-noscale="" aria-pressed={x === nilai} onClick={() => onPilih(x)} className={chip(x === nilai)}>{x}{angka[x] != null && <span className="font-normal tabular-nums">{angka[x]}</span>}</button>)}
  </div>
);

/**
 * Isi lembar "Latihan lain": saran diagnosanya per fase, satu kolom cari untuk nama dan otot, lalu cari menurut otot.
 * Hanya tampilan; pengambilan data ada di PlanChecklist.
 * awal: { fase, nyeri } dari faseAwal(). template: { label, items: [{ id, dose, onPilih }] } protokol pasca operasi, atau null.
 * otot: { cocok, aktif, wilayah, items, angka, memuat, gagal, onPilih, onWilayah }.
 */
const PilihLatihan = ({
  adaDiagnosa, memuat, gagal, onUlang, phases, lib, awal, nyeri, template, tab, onTab,
  query, onQuery, mencari, hasil, gagalCari, otot, dipilih, onTambah, onLepas, onLihat, adaVideo, formSendiri, onSendiri,
}) => {
  const [menurutOtot, setMenurutOtot] = useState(false);
  const [jenis, setJenis] = useState('Semua');
  const cari = query.trim().length >= 2;

  const kartu = (id, { dosis, pilih, tanda } = {}) => {
    const ex = lib[id], on = !!dipilih[id], tambah = pilih || (() => onTambah(id));
    if (!ex) return null;
    return <KartuLatihan key={id} id={id} nama={ex.n} dosis={dosis || ex.d} tanda={tanda} video={adaVideo(id)} dipilih={on} onUbah={() => (on ? onLepas(id) : tambah())} onLihat={() => onLihat(id, tambah)} />;
  };
  const grid = (isi) => <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,136px),1fr))] gap-2 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))]">{isi}</div>;

  // Hasil cari nama dan hasil menurut otot menjadi satu daftar; yang disarankan untuk diagnosanya tampil dulu.
  const ids = useMemo(() => {
    const utama = otot.items.filter(({ ex }) => (ex.mp || []).includes(otot.aktif)).map((x) => x.id);
    return urutHasil([...utama, ...(cari ? hasil : []), ...otot.items.map((x) => x.id)], phases).filter((id) => lib[id]);
  }, [otot.items, otot.aktif, cari, hasil, phases, lib]);
  const daftarJenis = useMemo(() => {
    const n = {};
    ids.forEach((id) => { const g = lib[id].g; if (g) n[g] = (n[g] || 0) + 1; });
    return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 5);
  }, [ids, lib]);
  const jenisAktif = daftarJenis.includes(jenis) ? jenis : 'Semua';
  const tampil = ids.filter((id) => jenisAktif === 'Semua' || lib[id].g === jenisAktif);
  const tandaDari = (id) => {
    const f = faseLatihan(id, phases);
    if (f >= 0) return `Fase ${f + 1}`;
    return otot.aktif && otot.items.some((x) => x.id === id && !(x.ex.mp || []).includes(otot.aktif)) ? 'Otot pendukung' : null;
  };
  const sedang = (cari && mencari) || otot.memuat;
  const daftarHasil = (
    <>
      {ids.length > 8 && daftarJenis.length > 1 && <Chips label="Jenis latihan" daftar={['Semua', ...daftarJenis]} nilai={jenisAktif} onPilih={setJenis} />}
      {sedang && <Memuat>Mencari latihan</Memuat>}
      {!sedang && (otot.gagal || (cari && gagalCari)) && <p role="alert" className="text-sm text-rose-700">Pencarian gagal. Periksa internet lalu ketik lagi.</p>}
      {!sedang && !otot.gagal && !gagalCari && ids.length === 0 && (cari || otot.aktif) && <p className="text-sm text-slate-600">Tidak ada latihan yang cocok.</p>}
      {tampil.length > 0 && grid(tampil.map((id) => kartu(id, { tanda: tandaDari(id) })))}
    </>
  );

  const tabs = [...(template?.items.length ? [{ key: 't', nama: 'Template', n: template.items.length }] : []), ...phases.map((x, i) => ({ key: i, nama: `Fase ${i + 1}`, n: x.length })).filter((x) => x.n > 0)];
  const aktif = tabs.some((x) => x.key === tab) ? tab : (tabs[0]?.key === 't' ? 't' : awal.fase);
  const saranDiagnosa = (
    <>
      {memuat && <Memuat>Memuat latihan</Memuat>}
      {!memuat && gagal && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">Latihan sesuai diagnosa gagal dimuat. <Button type="button" variant="outline" className="h-10" onClick={onUlang}>Coba lagi</Button></div>}
      {!memuat && !gagal && tabs.length === 0 && <p className="text-sm text-slate-600">{adaDiagnosa ? 'Belum ada saran untuk diagnosa ini.' : 'Pilih diagnosa atau cari latihan.'}</p>}
      {tabs.length > 0 && (
        <>
          <div role="group" aria-label="Fase latihan" className="sd-seg" style={{ '--n': tabs.length }}>
            {tabs.map((x) => <button key={x.key} type="button" data-noscale="" aria-pressed={x.key === aktif} onClick={() => onTab(x.key)} className="sd-opt gap-1.5">{x.nama}<span className="text-xs font-normal tabular-nums">{x.n}</span></button>)}
          </div>
          <p className="text-sm text-slate-700">
            {aktif === 't' ? template.label : PHASE_TITLES[aktif]}
            {awal.nyeri && aktif === awal.fase && <span className="font-semibold"> · sesuai nyeri hari ini {nyeri}/10</span>}
          </p>
          {grid(aktif === 't' ? template.items.map((it) => kartu(it.id, { dosis: it.dose, pilih: it.onPilih })) : (phases[aktif] || []).map((id) => kartu(id)))}
        </>
      )}
    </>
  );

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <Input value={query} onChange={(e) => { onQuery(e.target.value); setJenis('Semua'); }} placeholder="Mis. bridging atau hamstring" aria-label="Cari nama latihan atau otot" className="h-11 rounded-[11px] border-[#b7c6d6] bg-white pl-9 text-base" />
      </div>
      {formSendiri || (cari ? (
        <>
          {otot.cocok.length > 1 && <Chips label="Otot" daftar={otot.cocok} nilai={otot.aktif} onPilih={otot.onPilih} />}
          {daftarHasil}
        </>
      ) : menurutOtot ? (
        <>
          <button type="button" onClick={() => { setMenurutOtot(false); otot.onPilih(''); setJenis('Semua'); }} className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-app-accent-hover hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kembali ke saran diagnosa</button>
          <Chips label="Bagian tubuh" daftar={MUSCLE_REGIONS.map((r) => r.name)} nilai={otot.wilayah} onPilih={(r) => { otot.onWilayah(r); setJenis('Semua'); }} />
          {otot.wilayah && <div className="border-t border-slate-200 pt-3"><Chips label={`Otot ${otot.wilayah}`} daftar={MUSCLE_REGIONS.find((r) => r.name === otot.wilayah).muscles} angka={otot.angka} nilai={otot.aktif} onPilih={(m) => { otot.onPilih(m === otot.aktif ? '' : m); setJenis('Semua'); }} /></div>}
          {otot.aktif && daftarHasil}
        </>
      ) : saranDiagnosa)}
      {!formSendiri && (
        <div className={cn('grid gap-2', !cari && !menurutOtot && 'grid-cols-2')}>
          {!cari && !menurutOtot && <button type="button" data-noscale="" onClick={() => setMenurutOtot(true)} className="sd-opt sd-lain !col-auto"><Search className="h-4 w-4 shrink-0" aria-hidden="true" /> Cari menurut otot</button>}
          <button type="button" data-noscale="" onClick={onSendiri} className="sd-opt sd-lain !col-auto"><Plus className="h-4 w-4 shrink-0" aria-hidden="true" /> Tambah latihan sendiri</button>
        </div>
      )}
    </div>
  );
};

export default PilihLatihan;
