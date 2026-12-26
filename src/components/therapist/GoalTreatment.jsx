import React, { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import AutoGrowTextarea from '@/components/therapist/AutoGrowTextarea';
import { Judul, TombolLain, Wajib } from '@/components/therapist/PlanDaftar';
import { targetSah } from '@/lib/planSoap';
import { PILIHAN_CAPAIAN } from '@/lib/capaianTarget';

export const MAX_GOALS = 6;
const SARAN_AWAL = 3;

const Pilih = ({ label, nilai, disabled, onPilih }) => (
  <div role="group" aria-label={label} className="grid grid-cols-4 gap-1.5">
    {PILIHAN_CAPAIAN.map((p) => <button key={p.persen} type="button" data-noscale="" disabled={disabled} aria-pressed={nilai === p.persen} onClick={() => onPilih(p.persen)} className="sd-opt !px-1">{p.label}</button>)}
  </div>
);
const namaPersen = (n) => PILIHAN_CAPAIAN.find((p) => p.persen === n)?.label.toLowerCase() || `${n}%`;

/** Persen satu target: dihitung dari hasil periksa, atau dipilih terapis bila tidak ada ukurannya. info: hasil susunTarget (capaianTarget.js). */
const Capaian = ({ info, no, tandai, disabled, onUbah }) => {
  const [buka, setBuka] = useState(false);
  const { goal, keadaan, hitung, perlu, lalu } = info, n = goal.progress ?? 0, dipilih = keadaan === 'pilih' || keadaan === 'koreksi';
  const pilih = (persen) => { setBuka(false); onUbah({ progress: persen, cara: hitung ? 'koreksi' : 'pilih' }); };
  if (perlu || keadaan === 'pilih') {
    return (
      <div className="space-y-1.5 pt-1">
        <p className="text-sm text-slate-700">Sudah tercapai?{lalu ? ` Sesi lalu ${namaPersen(lalu.progress ?? 0)}.` : ''}</p>
        <Pilih label={`Capaian target ${no}`} nilai={dipilih ? n : null} disabled={disabled} onPilih={pilih} />
        {tandai && perlu && <p role="alert" className="text-sm font-semibold text-rose-700">Pilih capaian hari ini</p>}
      </div>
    );
  }
  const ket = keadaan === 'koreksi' ? `Dikoreksi terapis${hitung ? `, hitungannya ${hitung.persen}%` : ''}` : keadaan === 'baru' ? 'Target baru' : keadaan === 'otomatis' ? `${hitung.ket}${hitung.hariIni ? '' : ' (hasil sesi lalu)'}` : goal.cara === 'koreksi' ? 'Dikoreksi terapis' : 'Tercatat di SOAP';
  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex min-h-[40px] items-center gap-3 text-sm">
        <span className="shrink-0 text-base font-bold tabular-nums text-slate-900">{n}%</span>
        <span className="min-w-0 flex-1 break-words leading-snug text-slate-600">{ket}</span>
        {keadaan === 'koreksi' && hitung
          ? <button type="button" disabled={disabled} onClick={() => { setBuka(false); onUbah({ progress: hitung.persen, cara: 'otomatis' }); }} className="tap-target shrink-0 text-app-accent-hover underline">Pakai hitungan</button>
          : keadaan !== 'baru' && <button type="button" disabled={disabled} aria-expanded={buka} aria-label={`Koreksi capaian target ${no}`} onClick={() => setBuka((v) => !v)} className="tap-target shrink-0 text-app-accent-hover underline">{buka ? 'Batal' : 'Koreksi'}</button>}
      </div>
      {buka && <Pilih label={`Koreksi capaian target ${no}`} nilai={dipilih ? n : null} disabled={disabled} onPilih={pilih} />}
    </div>
  );
};

const newGoalId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Target terapi, wajib minimal satu di setiap SOAP (tampil juga di aplikasi pasien). goals: [{ id, text, progress 0-100 }].
 * Id target tetap saat dibawa ke SOAP berikutnya, supaya aplikasi pasien bisa menampilkan perkembangannya per sesi.
 * suggestions: kalimat dari diagnosa + S/O; sekali ketuk menambahkannya. Tidak ada yang terpilih sendiri.
 * capaian: susunTarget(goals), persen tiap target dari hasil periksa hari ini. Persennya tidak digeser; terapis hanya memilih yang tidak ada ukurannya atau mengoreksi.
 * previousGoals: target dari SOAP sebelumnya, ditawarkan untuk disalin bila target masih kosong.
 */
const GoalTreatment = ({ goals, onChange, previousGoals, capaian = [], suggestions = [], judul = true, tandai = false, disabled = false }) => {
  const [semua, setSemua] = useState(false);
  const list = Array.isArray(goals) ? goals : [];
  const update = (id, patch) => onChange(list.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const taken = new Set(list.map((g) => String(g.text || '').trim()));
  const open = suggestions.filter((t) => !taken.has(t));
  const tampil = semua ? open : open.slice(0, SARAN_AWAL);
  const add = (text) => onChange([...list, { id: newGoalId(), text, progress: 0 }]);
  const canCopy = list.length === 0 && Array.isArray(previousGoals) && previousGoals.length > 0;
  const penuh = list.length >= MAX_GOALS;

  return (
    <section aria-label="Target terapi">
      {judul && <Judul jumlah={list.length}>Target terapi <Wajib /></Judul>}
      {tandai && !list.some(targetSah) && <p role="alert" className="pb-2 text-sm font-semibold text-rose-700">Target terapi belum diisi</p>}
      <div className="space-y-2">
        {list.map((g, i) => (
          <div key={g.id} className="sd-target">
            <div className="flex items-start gap-2">
              <AutoGrowTextarea rows={1} value={g.text || ''} maxLength={200} disabled={disabled} onChange={(e) => update(g.id, { text: e.target.value.replace(/\n/g, ' ') })}
                placeholder="Mis. berjalan 500 m tanpa nyeri" aria-label={`Target terapi ${i + 1}`} className="min-h-[44px] flex-1 resize-none overflow-hidden rounded-[11px] border-[#b7c6d6] bg-white px-3 py-2.5 text-base leading-snug" />
              <button type="button" data-noscale="" disabled={disabled} onClick={() => onChange(list.filter((x) => x.id !== g.id))} aria-label={`Hapus target ${i + 1}`} className="sd-opt w-11 shrink-0">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {capaian[i] && targetSah(g) && <Capaian key={capaian[i].keadaan} info={capaian[i]} no={i + 1} tandai={tandai} disabled={disabled} onUbah={(p) => update(g.id, p)} />}
          </div>
        ))}
        {canCopy && (
          <button type="button" data-noscale="" disabled={disabled} className="sd-opt w-full gap-1.5 !font-semibold"
            onClick={() => onChange(previousGoals.map((g) => ({ id: g.id, text: g.text, progress: g.progress ?? 0 })))}>
            <Copy className="h-4 w-4" aria-hidden="true" /> Salin target SOAP sebelumnya
          </button>
        )}
        {!penuh && tampil.length > 0 && (
          <div role="group" aria-label="Saran target" className="space-y-2">
            {tampil.map((t) => (
              <button key={t} type="button" data-noscale="" disabled={disabled} onClick={() => add(t)} className="sd-opt w-full !justify-start gap-2 !px-3 !text-left">
                <Plus className="h-4 w-4 shrink-0 text-app-accent" aria-hidden="true" />{t}
              </button>
            ))}
          </div>
        )}
        {!penuh && !disabled && (
          <div className="flex flex-wrap gap-2">
            {open.length > SARAN_AWAL && <button type="button" data-noscale="" aria-expanded={semua} onClick={() => setSemua((v) => !v)} className="sd-opt flex-1 basis-32 !font-semibold">{semua ? 'Ringkas saran' : `Saran lain (${open.length - SARAN_AWAL})`}</button>}
            <TombolLain className="flex-1 basis-32" onClick={() => add('')}>Tulis sendiri</TombolLain>
          </div>
        )}
      </div>
    </section>
  );
};

export default GoalTreatment;
