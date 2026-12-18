import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { todayWita } from '@/lib/soapFirst';
import { REGIONS, proceduresFor, episodeWords, LATERALITY_OPTIONS } from '@/lib/postop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Loader2 } from 'lucide-react';

const initialFrom = (e) => {
  const inList = proceduresFor(e.episode_type, e.region).some((p) => p.code === e.procedure_code);
  return {
    region: e.region,
    procedure_code: inList ? e.procedure_code : 'other',
    procedure_name: e.procedure_name || '',
    laterality: e.laterality || 'right',
    surgery_date: e.surgery_date || '',
    surgeon: e.surgeon || '',
  };
};

// Ubah data operasi (tanggal operasi, prosedur, sisi, operator). Bila prosedur berganti,
// template fase ditautkan ulang dan fase aktual direset.
const PostopEpisodeEditDialog = ({ open, onClose, episode, onSaved }) => {
  const { toast } = useToast();
  const [form, setForm] = useState(() => initialFrom(episode));
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) setForm(initialFrom(episode)); }, [open, episode]);

  const words = episodeWords(episode);
  const procedures = proceduresFor(episode.episode_type, form.region);
  const isOther = form.procedure_code === 'other' || procedures.length === 0;

  const setRegion = (region) => {
    const first = proceduresFor(episode.episode_type, region)[0];
    setForm((f) => ({
      ...f, region,
      procedure_code: first ? first.code : 'other',
      procedure_name: first ? first.name : '',
      laterality: region === 'spine' ? 'midline' : (f.laterality === 'midline' ? 'right' : f.laterality),
    }));
  };
  const setProcedure = (code) => {
    if (code === 'other') { setForm((f) => ({ ...f, procedure_code: 'other', procedure_name: '' })); return; }
    const p = procedures.find((x) => x.code === code);
    setForm((f) => ({ ...f, procedure_code: code, procedure_name: p?.name || '' }));
  };

  const save = async () => {
    if (!form.surgery_date) { toast({ variant: 'destructive', title: `${words.date} wajib diisi` }); return; }
    if (!form.procedure_name.trim()) { toast({ variant: 'destructive', title: 'Nama prosedur wajib diisi' }); return; }
    setSaving(true);
    const patch = {
      region: form.region,
      procedure_code: form.procedure_code,
      procedure_name: form.procedure_name.trim(),
      laterality: form.laterality || null,
      surgery_date: form.surgery_date,
      surgeon: form.surgeon.trim() || null,
      updated_at: new Date().toISOString(),
    };
    if (form.procedure_code !== episode.procedure_code) {
      const { data: tpl } = await supabase.from('postop_protocol_templates')
        .select('id, clinic_id').eq('procedure_code', form.procedure_code).eq('is_active', true);
      patch.template_id = (tpl || []).find((t) => t.clinic_id === episode.clinic_id)?.id
        || (tpl || []).find((t) => t.clinic_id == null)?.id || null;
      patch.phase_key = null;
    }
    const { error } = await supabase.from('postop_episodes').update(patch).eq('id', episode.id);
    setSaving(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message }); return; }
    toast({ title: 'Data kasus diperbarui' });
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="dlg-sport rounded-[28px] sm:rounded-[28px] max-h-[92vh] overflow-y-auto max-w-xl">
        <DialogHeader>
          <DialogTitle>Ubah data kasus</DialogTitle>
          <DialogDescription>Perbaiki tanggal atau nama kasus yang salah. Pengukuran yang sudah dicatat tidak berubah.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>Regio</Label>
            <Select value={form.region} onValueChange={setRegion}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{REGIONS.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Prosedur</Label>
            {procedures.length > 0 ? (
              <Select value={form.procedure_code} onValueChange={setProcedure}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {procedures.map((p) => <SelectItem key={p.code} value={p.code}>{p.name}</SelectItem>)}
                  <SelectItem value="other">Lainnya (tulis sendiri)</SelectItem>
                </SelectContent>
              </Select>
            ) : <div className="pt-2 text-xs text-slate-500">Tulis nama prosedur di bawah.</div>}
          </div>
          {isOther && (
            <div className="col-span-2 space-y-1">
              <Label>Nama prosedur</Label>
              <Input value={form.procedure_name} onChange={(e) => setForm({ ...form, procedure_name: e.target.value })} />
            </div>
          )}
          <div className="space-y-1">
            <Label>Sisi</Label>
            <Select value={form.laterality} onValueChange={(v) => setForm({ ...form, laterality: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{LATERALITY_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{words.date}</Label>
            <Input type="date" value={form.surgery_date} max={todayWita()} onChange={(e) => setForm({ ...form, surgery_date: e.target.value })} />
          </div>
          <div className="col-span-2 space-y-1">
            <Label>Operator</Label>
            <Input value={form.surgeon} onChange={(e) => setForm({ ...form, surgeon: e.target.value })} />
          </div>
          {form.procedure_code !== episode.procedure_code && (
            <p className="col-span-2 rounded-app-sm bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Prosedur berganti: template fase ikut diganti dan fase aktual direset. Tetapkan lagi fase aktual setelah ini.
            </p>
          )}
        </div>
        <DialogFooter className="dlg-foot">
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PostopEpisodeEditDialog;
