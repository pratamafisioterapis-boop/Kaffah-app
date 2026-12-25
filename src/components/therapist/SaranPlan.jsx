import React, { useEffect, useState } from 'react';
import { Check, Loader2, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ambilSaran } from '@/lib/saranPlan';

const cache = new Map();

/** Saran untuk diagnosa terpilih; dimuat saat panelnya dibuka. diagnosa: [{ id, label }]. */
export const useSaranPlan = (diagnosa, region, clinicId, aktif) => {
  const [grup, setGrup] = useState(null);
  const kunci = JSON.stringify([clinicId, diagnosa, region || null]);
  useEffect(() => {
    if (!aktif || !diagnosa.length) return undefined;
    let alive = true;
    setGrup(cache.get(kunci) || null);
    if (cache.has(kunci)) return undefined;
    Promise.all(diagnosa.map(async (d) => ({ label: d.label, ...(await ambilSaran({ ...d, region, clinicId })) })))
      .then((hasil) => { cache.set(kunci, hasil); if (alive) setGrup(hasil); })
      .catch(() => { if (alive) setGrup([]); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci, aktif]);
  return diagnosa.length ? grup : [];
};

const Chip = ({ on, onClick, children }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cn('inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-left text-sm font-medium leading-tight', on ? 'border-app-accent bg-app-accent text-white' : 'border-slate-300 bg-white text-slate-800')}>
    {on ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />}{children}
  </button>
);

/** Panel saran di atas Plan. Ketuk untuk memasukkan, ketuk lagi untuk mengeluarkan. */
const SaranPlan = ({ grup, data, namaLatihan, onEpa, onManual, onLatihan }) => {
  if (!grup) return <div className="flex min-h-[44px] items-center gap-2 rounded-app-lg bg-app-soft px-3 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Memuat saran</div>;
  const terisi = grup.filter((g) => g.epa.length + g.manual.length + g.exercises.length > 0);
  return (
    <section aria-label="Saran tindakan" className="space-y-3 rounded-app-lg bg-app-soft p-3">
      {terisi.length === 0 && <p className="text-sm text-slate-600">Belum ada saran untuk diagnosa ini.</p>}
      {terisi.map((g) => (
        <div key={g.label} className="space-y-2">
          <p className="text-sm font-semibold text-slate-800">Paling sering untuk {g.label}</p>
          {[['Modalitas', g.epa, (x) => x, (x) => data.epa.includes(x), onEpa],
            ['Manual therapy', g.manual, (x) => x, (x) => data.manual.includes(x), onManual],
            ['Exercise', g.exercises.filter(namaLatihan), namaLatihan, (x) => !!data.exercises[x], onLatihan]].map(([judul, list, nama, on, ubah]) => list.length > 0 && (
            <div key={judul} role="group" aria-label={judul}>
              <p className="mb-1 text-xs text-slate-600">{judul}</p>
              <div className="flex flex-wrap gap-1.5">{list.map((x) => <Chip key={x} on={on(x)} onClick={() => ubah(x, on(x))}>{nama(x)}</Chip>)}</div>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
};

export default SaranPlan;
