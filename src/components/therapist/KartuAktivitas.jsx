import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { aktivitasDari, bolehAktivitas, contohAktivitas } from '@/lib/aktivitas';
import { keluhanPertama, ukurAktivitas } from '@/lib/ukurAktivitas';
import PilihUkur, { AKTIF, DIAM, PIL } from './PilihUkur';
import { Wajib } from './PlanDaftar';

const namaUkur = (t) => ukurAktivitas(t).nama || t;
// "Mengangkat lengan" dan "Mengangkat tangan" hal yang sama, cukup satu.
const tanpaKembar = (daftar, sudah = []) => { const ada = new Set(sudah.map(namaUkur)); return daftar.filter((t) => t && !ada.has(namaUkur(t)) && ada.add(namaUkur(t))); };

// utama: aktivitas bawaan bila ini ukuran utama diagnosanya. disebut: aktivitas dari cerita pasien, ditawarkan paling atas.
const SatuAktivitas = ({ label, judul, nilai, lalu, utama = '', wajib = false, disebut, tandai, disabled, onUbah }) => {
  const [tulis, setTulis] = useState(false), [ganti, setGanti] = useState(false);
  const teks = nilai?.teks || (ganti ? '' : utama), pilih = !teks || tulis;
  const boleh = (t) => bolehAktivitas(label, t), keluhan = tanpaKembar(disebut.filter(boleh)).slice(0, 5);
  const contoh = tanpaKembar([utama, ...contohAktivitas(label).filter(boleh)], keluhan).slice(0, keluhan.length ? 3 : 5);
  const tombol = (c) => <button key={c} type="button" disabled={disabled} aria-pressed={teks === c} onClick={() => { onUbah({ teks: c }); setTulis(false); setGanti(false); }} className={cn(PIL, teks === c ? AKTIF : DIAM)}>{c}</button>;
  return (
    <div className="space-y-2">
      {judul && <p className="text-sm font-semibold text-slate-900">{label}</p>}
      {pilih ? (
        <>
          {keluhan.length > 0 && <div role="group" aria-label={`Disebut pasien, ${label}`} className="space-y-1.5"><p className="text-sm text-slate-700">Disebut pasien</p><div className="flex flex-wrap gap-1.5">{keluhan.map(tombol)}</div></div>}
          {contoh.length > 0 && <div role="group" aria-label={`Aktivitas, ${label}`} className="space-y-1.5">{keluhan.length > 0 && <p className="text-sm text-slate-700">Lainnya</p>}<div className="flex flex-wrap gap-1.5">{contoh.map(tombol)}</div></div>}
          <label className="block text-sm text-slate-700">Tulis sendiri
            <input type="text" value={teks} maxLength={60} disabled={disabled} onFocus={() => setTulis(true)} onBlur={() => setTulis(false)} onChange={(e) => { setTulis(true); onUbah({ teks: e.target.value }); }}
              className="mt-1 block h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-app-accent" />
          </label>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 break-words text-base font-semibold text-slate-900">{teks}{(utama || wajib) && <> <Wajib /></>}</p>
          <button type="button" disabled={disabled} aria-label={`Ganti aktivitas ${teks}`} onClick={() => { setGanti(true); onUbah({ teks: '' }); }} className="tap-target shrink-0 text-sm text-app-accent-hover underline">Ganti</button>
        </div>
      )}
      {teks && !tulis && <PilihUkur teks={teks} label={label} nilai={nilai} lalu={lalu} disabled={disabled} onPilih={onUbah} />}
      {tandai && (utama || wajib) && !(teks && nilai?.status) && <p role="alert" className="text-sm font-semibold text-rose-700">Pilih yang sesuai hari ini</p>}
    </div>
  );
};

/**
 * Satu aktivitas yang terganggu per keluhan dan ukurannya hari ini. onUbah(label, isian); utama(label): aktivitas wajibnya atau ''.
 * cerita: Subjective hari ini lalu sesi sebelumnya, sumber aktivitas yang ditawarkan. wajib: diagnosa yang aktivitasnya dicatat sesi lalu.
 */
const KartuAktivitas = ({ labels, planData, lalu = null, cerita = [], wajib = [], onUbah, utama, tandai = false, disabled = false }) => (
  <div className="space-y-5">
    {labels.map((l, i) => <SatuAktivitas key={l} label={l} judul={labels.length > 1} nilai={aktivitasDari(planData, l)} lalu={aktivitasDari(lalu, l)} utama={utama?.(l) || ''} wajib={wajib.includes(l)} disebut={keluhanPertama(cerita, i, labels.length)} tandai={tandai} disabled={disabled} onUbah={(p) => onUbah(l, p)} />)}
  </div>
);

export default KartuAktivitas;
