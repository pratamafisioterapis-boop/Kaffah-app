import React, { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import AutoGrowTextarea from '@/components/therapist/AutoGrowTextarea';
import { Judul, TombolLain, Wajib } from '@/components/therapist/PlanDaftar';
import { targetSah } from '@/lib/planSoap';

export const MAX_GOALS = 6;
const SARAN_AWAL = 3;

const newGoalId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Target terapi, wajib minimal satu di setiap SOAP (tampil juga di aplikasi pasien). goals: [{ id, text, progress 0-100 }].
 * Id target tetap saat dibawa ke SOAP berikutnya, supaya aplikasi pasien bisa menampilkan perkembangannya per sesi.
 * suggestions: kalimat dari diagnosa + S/O; sekali ketuk menambahkannya. Tidak ada yang terpilih sendiri.
 * previousGoals: target dari SOAP sebelumnya, ditawarkan untuk disalin bila target masih kosong.
 */
const GoalTreatment = ({ goals, onChange, previousGoals, suggestions = [], judul = true, tandai = false, disabled = false }) => {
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
            <label className="flex min-h-[40px] items-center gap-3 text-sm text-slate-600">Tercapai
              <input type="range" min={0} max={100} step={5} value={g.progress ?? 0} disabled={disabled} aria-label={`Tercapai, target ${i + 1}`}
                onChange={(e) => update(g.id, { progress: Number(e.target.value) })} className="h-2 min-w-0 flex-1 accent-app-accent" />
              <span className="w-11 text-right font-semibold tabular-nums text-slate-800">{g.progress ?? 0}%</span>
            </label>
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
