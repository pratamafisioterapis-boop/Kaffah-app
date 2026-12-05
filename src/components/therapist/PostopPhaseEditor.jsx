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
import { Loader2, Plus, Trash2 } from 'lucide-react';

const lines = (arr) => (arr || []).join('\n');
const toRows = (phases) => (phases || []).map((p) => ({
  key: p.key,
  label: p.label || '',
  from: Array.isArray(p.weeks) ? String(p.weeks[0]) : '',
  to: Array.isArray(p.weeks) ? String(p.weeks[1]) : '',
  goals: lines(p.goals),
  restrictions: lines(p.restrictions),
  criteria: lines((p.criteria || []).map((c) => c.t)),
  _measures: Object.fromEntries((p.criteria || []).filter((c) => c.m).map((c) => [c.t, c.m])),
}));
const splitLines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);

// Terapis mengatur fase dan tonggak (kriteria naik fase) per kasus. Hasil disimpan di
// postop_episodes.custom_phases dan menggantikan template; "Kembalikan" mengosongkannya.
const PostopPhaseEditor = ({ open, onClose, episode, basePhases, templatePhases = [], hasTemplate, onSaved }) => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) setRows(toRows(basePhases)); }, [open, basePhases]);

  const patchRow = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const addRow = () => setRows((r) => [...r, { key: `p${Date.now()}`, label: '', from: '', to: '', goals: '', restrictions: '', criteria: '', _measures: {} }]);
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

  const save = () => {
    const bad = rows.find((r) => !r.label.trim());
    if (bad) { toast({ variant: 'destructive', title: 'Nama fase wajib diisi' }); return; }
    const phases = rows.map((r) => {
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
      };
    });
    persist(phases);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="dlg-sport rounded-[28px] sm:rounded-[28px] max-h-[92vh] overflow-y-auto max-w-xl">
        <DialogHeader>
          <DialogTitle>Atur fase &amp; tonggak</DialogTitle>
          <DialogDescription>Berlaku hanya untuk kasus ini. Satu baris = satu tujuan / kriteria. Minggu boleh dikosongkan.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {rows.map((r, i) => (
            <div key={r.key} className="space-y-2 rounded-app border p-3">
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1"><Label>Nama fase</Label>
                  <Input value={r.label} onChange={(e) => patchRow(i, { label: e.target.value })} /></div>
                <div className="w-16 space-y-1"><Label>Mulai</Label>
                  <Input inputMode="numeric" value={r.from} onChange={(e) => patchRow(i, { from: e.target.value })} /></div>
                <div className="w-16 space-y-1"><Label>Sampai</Label>
                  <Input inputMode="numeric" value={r.to} onChange={(e) => patchRow(i, { to: e.target.value })} /></div>
                <Button variant="ghost" size="icon" aria-label="Hapus fase" onClick={() => removeRow(i)}><Trash2 className="h-4 w-4 text-slate-400" /></Button>
              </div>
              <div className="space-y-1"><Label>Tujuan</Label>
                <Textarea rows={2} value={r.goals} onChange={(e) => patchRow(i, { goals: e.target.value })} /></div>
              <div className="space-y-1"><Label>Kriteria naik fase (tonggak)</Label>
                <Textarea rows={3} value={r.criteria} onChange={(e) => patchRow(i, { criteria: e.target.value })}
                  placeholder="mis. Nyeri ≤ 2/10 saat jalan&#10;ROM penuh tanpa nyeri" /></div>
              <div className="space-y-1"><Label>Batasan / catatan</Label>
                <Textarea rows={2} value={r.restrictions} onChange={(e) => patchRow(i, { restrictions: e.target.value })} /></div>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={addRow}><Plus className="mr-2 h-4 w-4" />Tambah fase</Button>
        </div>

        <DialogFooter className="dlg-foot gap-2">
          {episode.custom_phases && hasTemplate && (
            <Button variant="ghost" onClick={() => persist(null)} disabled={saving}>Kembalikan ke template</Button>
          )}
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PostopPhaseEditor;
