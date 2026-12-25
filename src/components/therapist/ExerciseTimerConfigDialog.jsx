import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { parseDose, sanitizeTimerCfg, totalSeconds, fmtClock } from '@/lib/exerciseTimer';
import { geser, useTahanUlang } from '@/hooks/useTahanUlang';

// Angka terakhir = langkah saat tombol ditahan lama; sekali ketuk selalu 1.
const FIELDS = [
  ['prepare', 'Prepare (persiapan)', 's', 0, 60, 5],
  ['work', 'Work (kerja)', 's', 1, 600, 5],
  ['rest', 'Rest (istirahat)', 's', 0, 300, 5],
  ['cycles', 'Cycles (siklus)', 'x', 1, 99, 1],
  ['sets', 'Sets', 'x', 1, 20, 1],
  ['setRest', 'Rest between sets', 's', 0, 300, 5],
  ['cooldown', 'Cool down', 's', 0, 300, 5],
];

// Terapis mengatur timer per latihan (menggantikan tebakan dari teks dosis). Tersimpan di plan_data.exTimer[kode]
// dan dipakai timer di portal Clinara; kosong = timer mengikuti dosis.
const ExerciseTimerConfigDialog = ({ exercise, dose, value, onSave, onClose }) => {
  const [cfg, setCfg] = useState(null);
  useEffect(() => {
    if (exercise) setCfg(sanitizeTimerCfg(value) || parseDose(dose));
  }, [exercise, value, dose]);
  const tombol = useTahanUlang((d, k, lo, hi) => setCfg((c) => ({ ...c, [k]: geser(c[k], d, lo, hi), ...(k === 'work' ? { reps: 0 } : {}) })));
  if (!exercise || !cfg) return null;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Timer: {exercise.name}</DialogTitle>
          <DialogDescription>Dari dosis{dose ? ` (${dose})` : ''}. Pasien bisa menyesuaikan sendiri.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          {FIELDS.map(([k, label, unit, lo, hi, inc]) => (
            <div key={k} className="flex items-center justify-between rounded-app border bg-slate-50 px-3 py-1.5">
              <span className="text-sm text-slate-700">{label}</span>
              <div className="flex items-center gap-1">
                <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label={`Kurangi ${label}`} {...tombol(-1, inc, k, lo, hi)}><Minus className="h-4 w-4" /></Button>
                <b className="w-16 text-center tabular-nums">{unit === 's' ? fmtClock(cfg[k]) : cfg[k]}</b>
                <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label={`Tambah ${label}`} {...tombol(1, inc, k, lo, hi)}><Plus className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500">Total waktu {fmtClock(totalSeconds(cfg))}{cfg.reps > 0 ? ` · ${cfg.reps} repetisi per set` : ''}.</p>
        <div className="flex flex-wrap justify-end gap-2">
          {value && <Button variant="ghost" onClick={() => onSave(null)}>Ikuti dosis</Button>}
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button onClick={() => onSave(cfg)}>Simpan timer</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ExerciseTimerConfigDialog;
