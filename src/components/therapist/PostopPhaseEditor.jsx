import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { confirmAction } from '@/lib/confirmAction';
import { getPlanExercisesByIds, searchPlanExercises } from '@/lib/api';
import { Loader2, Plus, Trash2, Search } from 'lucide-react';

const lines = (arr) => (arr || []).join('\n');
const toRows = (phases) => (phases || []).map((p) => ({
  key: p.key,
  label: p.label || '',
  from: Array.isArray(p.weeks) ? String(p.weeks[0]) : '',
  to: Array.isArray(p.weeks) ? String(p.weeks[1]) : '',
  goals: lines(p.goals),
  restrictions: lines(p.restrictions),
  criteria: lines((p.criteria || []).map((c) => c.t)),
  exercises: (p.exercises || []).map((e) => ({ id: e.id, dose: e.dose || '' })),
  _measures: Object.fromEntries((p.criteria || []).filter((c) => c.m).map((c) => [c.t, c.m])),
}));
const splitLines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);

// Daftar latihan per fase: cari dari perpustakaan latihan, atur dosis (mis. "3×10", "3×30 dtk").
const PhaseExercises = ({ items, names, onNames, onChange }) => {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState({});
  useEffect(() => {
    const t = setTimeout(async () => {
      if (q.trim().length < 2) { setHits({}); return; }
      const { data } = await searchPlanExercises(q);
      setHits(data || {});
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const add = (id, ex) => {
    if (items.some((e) => e.id === id)) return;
    onNames({ [id]: ex.n });
    onChange([...items, { id, dose: ex.d || '' }]);
    setQ('');
  };
  return (
    <div className="space-y-2">
      <Label>Latihan fase ini</Label>
      {items.map((e, i) => (
        <div key={e.id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm">{names[e.id] || e.id}</span>
          <Input className="h-8 w-24 shrink-0" placeholder="Dosis" value={e.dose}
            onChange={(ev) => onChange(items.map((x, j) => (j === i ? { ...x, dose: ev.target.value } : x)))} />
          <Button type="button" variant="ghost" size="icon" aria-label="Hapus latihan"
            className="shrink-0" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-slate-400" /></Button>
        </div>
      ))}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
        <Input className="pl-8" placeholder="Cari latihan untuk ditambahkan…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {Object.keys(hits).length > 0 && (
        <div className="max-h-44 overflow-y-auto rounded-app-sm border">
          {Object.entries(hits).map(([id, ex]) => (
            <button key={id} type="button" disabled={items.some((e) => e.id === id)}
              className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-app-soft disabled:opacity-40"
              onClick={() => add(id, ex)}>
              <span className="truncate">{ex.n}</span><span className="shrink-0 text-xs text-slate-400">{ex.g}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// Terapis mengatur fase dan tonggak (kriteria naik fase) per kasus. Hasil disimpan di
// postop_episodes.custom_phases dan menggantikan template; "Kembalikan" mengosongkannya.
const PostopPhaseEditor = ({ open, onClose, episode, basePhases, templatePhases = [], hasTemplate, baseTemplate = null, onTemplateChanged, onSaved }) => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [names, setNames] = useState({});

  useEffect(() => {
    if (!open) return;
    const r = toRows(basePhases);
    setRows(r);
    const ids = [...new Set(r.flatMap((x) => x.exercises.map((e) => e.id)))];
    getPlanExercisesByIds(ids).then(({ data }) => setNames((n) => ({ ...n, ...Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [k, v.n])) })));
  }, [open, basePhases]);

  const patchRow = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const addRow = () => setRows((r) => [...r, { key: `p${Date.now()}`, label: '', from: '', to: '', goals: '', restrictions: '', criteria: '', exercises: [], _measures: {} }]);
  const removeRow = (i) => setRows((r) => r.filter((_, j) => j !== i));

  const persist = async (phases) => {
    setSaving(true);
    const patch = { custom_phases: phases, updated_at: new Date().toISOString() };
    // Fase aktual harus ada di daftar fase yang berlaku (hasil atur terapis, atau template saat dikembalikan).
    const effective = phases || templatePhases;
    if (episode.phase_key && !effective.some((p) => p.key === episode.phase_key)) patch.phase_key = null;
    const { error } = await supabase.from('postop_episodes').update(patch).eq('id', episode.id);
    setSaving(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message }); return; }
    toast({ title: phases ? 'Fase & tonggak disimpan' : 'Kembali ke template' });
    onSaved(patch);
  };

  const buildPhases = () => {
    const bad = rows.find((r) => !r.label.trim());
    if (bad) { toast({ variant: 'destructive', title: 'Nama fase wajib diisi' }); return null; }
    return rows.map((r) => {
      const from = r.from === '' ? null : Number(r.from);
      const to = r.to === '' ? null : Number(r.to);
      const timed = from != null && to != null && !Number.isNaN(from) && !Number.isNaN(to) && to > from;
      return {
        key: r.key,
        label: r.label.trim(),
        ...(timed ? { weeks: [from, to] } : {}),
        goals: splitLines(r.goals),
        restrictions: splitLines(r.restrictions),
        criteria: splitLines(r.criteria).map((t) => (r._measures[t] ? { t, m: r._measures[t] } : { t })),
        ...(r.exercises.length ? { exercises: r.exercises.map((e) => ({ id: e.id, ...(e.dose.trim() ? { dose: e.dose.trim() } : {}) })) } : {}),
      };
    });
  };
  const save = () => { const phases = buildPhases(); if (phases) persist(phases); };

  // Simpan sebagai template klinik: dipakai kasus baru dan kasus lain yang belum disesuaikan terapis.
  const clinicOwn = !!baseTemplate?.clinic_id && baseTemplate.clinic_id === episode.clinic_id;
  const saveClinicTemplate = async () => {
    const phases = buildPhases();
    if (!phases) return;
    setSaving(true);
    const now = new Date().toISOString();
    let row = null;
    let error = null;
    if (clinicOwn) {
      ({ data: row, error } = await supabase.from('postop_protocol_templates').update({ phases, updated_at: now }).eq('id', baseTemplate.id).select('id').single());
    } else {
      ({ data: row, error } = await supabase.from('postop_protocol_templates').insert({
        clinic_id: episode.clinic_id, region: episode.region, procedure_code: episode.procedure_code,
        name: baseTemplate?.name || episode.procedure_name, note: baseTemplate?.note || null,
        source_refs: baseTemplate?.source_refs || [], phases, review_status: 'draft', is_active: true,
      }).select('id').single());
    }
    if (!error && row) {
      const patch = { template_id: row.id, custom_phases: null, updated_at: now };
      if (episode.phase_key && !phases.some((p) => p.key === episode.phase_key)) patch.phase_key = null;
      ({ error } = await supabase.from('postop_episodes').update(patch).eq('id', episode.id));
    }
    setSaving(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan template klinik', description: error.message }); return; }
    toast({ title: 'Template klinik disimpan', description: 'Dipakai untuk kasus baru dan kasus lain yang belum disesuaikan.' });
    onTemplateChanged?.();
  };
  const removeClinicTemplate = async () => {
    if (!clinicOwn) return;
    if (!(await confirmAction('Hapus template klinik ini? Kasus akan kembali memakai template bawaan.'))) return;
    setSaving(true);
    const { error } = await supabase.from('postop_protocol_templates').delete().eq('id', baseTemplate.id);
    setSaving(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menghapus', description: error.message }); return; }
    toast({ title: 'Kembali ke template bawaan' });
    onTemplateChanged?.();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="dlg-sport rounded-[28px] sm:rounded-[28px] max-h-[92vh] overflow-y-auto overflow-x-hidden max-w-xl [&_*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Atur fase &amp; tonggak</DialogTitle>
          <DialogDescription>"Simpan untuk kasus ini" hanya mengubah kasus ini; "Simpan sebagai template klinik" dipakai semua kasus prosedur yang sama di klinik Anda. Satu baris = satu tujuan / kriteria. Isi "Minggu mulai" dan "Sampai" bila fase punya perkiraan waktu; kosongkan bila fase hanya ditentukan oleh kriteria (fase itu tidak akan muncul sebagai "Menurut jadwal").</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {rows.map((r, i) => (
            <div key={r.key} className="space-y-2 rounded-app border p-3">
              <div className="space-y-1"><Label>Nama fase</Label>
                <Input value={r.label} onChange={(e) => patchRow(i, { label: e.target.value })} /></div>
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1"><Label>Minggu mulai</Label>
                  <Input inputMode="numeric" value={r.from} onChange={(e) => patchRow(i, { from: e.target.value })} /></div>
                <div className="flex-1 space-y-1"><Label>Sampai</Label>
                  <Input inputMode="numeric" value={r.to} onChange={(e) => patchRow(i, { to: e.target.value })} /></div>
                <Button variant="ghost" size="icon" className="shrink-0" aria-label="Hapus fase" onClick={() => removeRow(i)}><Trash2 className="h-4 w-4 text-slate-400" /></Button>
              </div>
              <div className="space-y-1"><Label>Tujuan</Label>
                <Textarea rows={2} value={r.goals} onChange={(e) => patchRow(i, { goals: e.target.value })} /></div>
              <div className="space-y-1"><Label>Kriteria naik fase (tonggak)</Label>
                <Textarea rows={3} value={r.criteria} onChange={(e) => patchRow(i, { criteria: e.target.value })}
                  placeholder="mis. Nyeri ≤ 2/10 saat jalan&#10;ROM penuh tanpa nyeri" /></div>
              <div className="space-y-1"><Label>Batasan / catatan</Label>
                <Textarea rows={2} value={r.restrictions} onChange={(e) => patchRow(i, { restrictions: e.target.value })} /></div>
              <PhaseExercises items={r.exercises} names={names}
                onNames={(n) => setNames((x) => ({ ...x, ...n }))}
                onChange={(exercises) => patchRow(i, { exercises })} />
            </div>
          ))}
          <Button type="button" variant="outline" onClick={addRow}><Plus className="mr-2 h-4 w-4" />Tambah fase</Button>
        </div>

        <DialogFooter className="dlg-foot gap-2">
          {episode.custom_phases && hasTemplate && (
            <Button variant="ghost" onClick={() => persist(null)} disabled={saving}>Kembalikan ke template</Button>
          )}
          {clinicOwn && <Button variant="ghost" onClick={removeClinicTemplate} disabled={saving}>Hapus template klinik</Button>}
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button variant="outline" onClick={saveClinicTemplate} disabled={saving}>Simpan sebagai template klinik</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan untuk kasus ini</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PostopPhaseEditor;
