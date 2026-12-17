import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';
import { confirmAction } from '@/lib/confirmAction';
import { BookOpen, Loader2, Plus, Trash2, Upload } from 'lucide-react';

export const KINDS = [
  { value: 'diinginkan', label: 'Diinginkan', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', hint: 'Balasan klinik yang ingin ditiru AI.' },
  { value: 'dihindari', label: 'Tidak diinginkan', cls: 'bg-slate-100 text-slate-700 border-slate-300', hint: 'Balasan (biasanya dari AI) yang tidak boleh ditiru.' },
  { value: 'koreksi', label: 'Koreksi', cls: 'bg-red-50 text-red-700 border-red-200', hint: 'AI sudah membalas salah. Tulis balasan yang benar.' },
];

const KIND_INFO = Object.fromEntries(KINDS.map((k) => [k.value, k]));

const emptyForm = (kind = 'diinginkan') => ({
  kind,
  patient_message: '',
  ai_reply: '',
  ideal_reply: '',
  note: '',
  source_log_id: null,
});

// Membaca teks chat yang ditempel: baris "Pasien: ..." dan "Klinik: ..." (juga P:/K:, Saya:/Kami:).
// Baris tanpa awalan dianggap sambungan baris sebelumnya.
const PATIENT_RE = /^\s*(pasien|p|saya|pelanggan|customer)\s*:\s*(.*)$/i;
const CLINIC_RE = /^\s*(klinik|k|admin|kami|cs|ai)\s*:\s*(.*)$/i;

export function parseChatPairs(text) {
  const msgs = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const pm = raw.match(PATIENT_RE);
    const km = !pm && raw.match(CLINIC_RE);
    if (pm) msgs.push({ role: 'p', text: pm[2].trim() });
    else if (km) msgs.push({ role: 'k', text: km[2].trim() });
    else if (raw.trim() && msgs.length) msgs[msgs.length - 1].text += `\n${raw.trim()}`;
  }
  const pairs = [];
  for (let i = 0; i < msgs.length - 1; i += 1) {
    if (msgs[i].role === 'p' && msgs[i + 1].role === 'k' && msgs[i].text && msgs[i + 1].text) {
      pairs.push({ patient: msgs[i].text, clinic: msgs[i + 1].text });
      i += 1;
    }
  }
  return pairs;
}

const AiExamplesManager = ({ clinicId, canEdit, prefill, onPrefillConsumed }) => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [importText, setImportText] = useState('');
  const [importKind, setImportKind] = useState('diinginkan');
  const [filter, setFilter] = useState('semua');

  const load = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('wa_ai_examples')
      .select('*')
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) toast({ variant: 'destructive', title: 'Gagal memuat contoh', description: error.message });
    setRows(data || []);
    setLoading(false);
  }, [clinicId, toast]);

  useEffect(() => { load(); }, [load]);

  // Dari tombol "Koreksi" di riwayat balasan AI.
  useEffect(() => {
    if (!prefill) return;
    setForm({ ...emptyForm('koreksi'), ...prefill });
    document.getElementById('ai-examples')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onPrefillConsumed?.();
  }, [prefill, onPrefillConsumed]);

  const needsAi = form.kind === 'dihindari' || form.kind === 'koreksi';
  const needsIdeal = form.kind === 'diinginkan' || form.kind === 'koreksi';

  const handleSave = async () => {
    if (!canEdit) return;
    if (!form.patient_message.trim()) return toast({ variant: 'destructive', title: 'Isi pesan pasien dulu' });
    if (needsAi && !form.ai_reply.trim()) return toast({ variant: 'destructive', title: 'Isi balasan yang tidak diinginkan' });
    if (needsIdeal && !form.ideal_reply.trim()) return toast({ variant: 'destructive', title: 'Isi balasan yang diinginkan' });
    setSaving(true);
    const { error } = await supabase.from('wa_ai_examples').insert({
      clinic_id: clinicId,
      kind: form.kind,
      patient_message: form.patient_message.trim(),
      ai_reply: needsAi ? form.ai_reply.trim() : null,
      ideal_reply: needsIdeal ? form.ideal_reply.trim() : null,
      note: form.note.trim() || null,
      source_log_id: form.source_log_id || null,
    });
    setSaving(false);
    if (error) return toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message });
    toast({ title: 'Contoh tersimpan', description: 'Berlaku untuk balasan AI berikutnya.' });
    setForm(emptyForm(form.kind));
    load();
  };

  const handleImport = async () => {
    if (!canEdit) return;
    const pairs = parseChatPairs(importText);
    if (!pairs.length) {
      return toast({ variant: 'destructive', title: 'Tidak ada pasangan', description: 'Pastikan tiap baris diawali Pasien: dan Klinik:.' });
    }
    if (pairs.length > 100) {
      return toast({ variant: 'destructive', title: 'Terlalu banyak', description: 'Impor maksimal 100 pasangan sekali waktu.' });
    }
    const payload = pairs.map((p) => ({
      clinic_id: clinicId,
      kind: importKind,
      patient_message: p.patient,
      ai_reply: importKind === 'dihindari' ? p.clinic : null,
      ideal_reply: importKind === 'diinginkan' ? p.clinic : null,
    }));
    setSaving(true);
    const { error } = await supabase.from('wa_ai_examples').insert(payload);
    setSaving(false);
    if (error) return toast({ variant: 'destructive', title: 'Gagal mengimpor', description: error.message });
    toast({ title: `${pairs.length} pasangan diimpor` });
    setImportText('');
    load();
  };

  const toggleActive = async (row) => {
    if (!canEdit) return;
    const { error } = await supabase.from('wa_ai_examples').update({ active: !row.active, updated_at: new Date().toISOString() }).eq('id', row.id);
    if (error) return toast({ variant: 'destructive', title: 'Gagal mengubah', description: error.message });
    load();
  };

  const remove = async (row) => {
    if (!canEdit) return;
    const ok = await confirmAction('Hapus contoh ini? AI tidak lagi memakainya.');
    if (!ok) return;
    const { error } = await supabase.from('wa_ai_examples').delete().eq('id', row.id);
    if (error) return toast({ variant: 'destructive', title: 'Gagal menghapus', description: error.message });
    load();
  };

  const shown = filter === 'semua' ? rows : rows.filter((r) => r.kind === filter);

  return (
    <Card id="ai-examples">
      <CardContent className="p-4 sm:p-6 space-y-6">
        <div className="flex items-start gap-3">
          <BookOpen className="w-6 h-6 text-indigo-600 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-800">Contoh percakapan AI</h3>
            <p className="text-xs text-slate-500">
              Ajarkan AI dengan contoh nyata dari klinik Anda. Contoh aktif ikut dibaca AI pada setiap balasan.
              Koreksi tidak menarik pesan yang sudah terkirim; kirim balasan yang benar ke pasien secara manual bila perlu.
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="rounded-app-sm border border-slate-200 p-4 space-y-4">
            <div className="flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <button
                  key={k.value}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, kind: k.value }))}
                  className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${form.kind === k.value ? k.cls : 'bg-white text-slate-500 border-slate-200'}`}
                >
                  {k.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">{KIND_INFO[form.kind].hint}</p>

            <div className="space-y-2">
              <Label htmlFor="ex-patient">Pesan pasien</Label>
              <Textarea id="ex-patient" rows={2} placeholder="Tempel pesan pasien persis seperti di WhatsApp"
                value={form.patient_message} onChange={(e) => setForm((f) => ({ ...f, patient_message: e.target.value }))} />
            </div>
            {needsAi && (
              <div className="space-y-2">
                <Label htmlFor="ex-ai">Balasan AI yang {form.kind === 'koreksi' ? 'salah' : 'tidak diinginkan'}</Label>
                <Textarea id="ex-ai" rows={2} value={form.ai_reply}
                  onChange={(e) => setForm((f) => ({ ...f, ai_reply: e.target.value }))} />
              </div>
            )}
            {needsIdeal && (
              <div className="space-y-2">
                <Label htmlFor="ex-ideal">Balasan yang diinginkan</Label>
                <Textarea id="ex-ideal" rows={3} placeholder="Balasan seperti yang biasa dikirim admin klinik"
                  value={form.ideal_reply} onChange={(e) => setForm((f) => ({ ...f, ideal_reply: e.target.value }))} />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="ex-note">Catatan (opsional)</Label>
              <Input id="ex-note" placeholder="Mis. pasien lama, jangan sebut tarif tambahan" value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2">
              {form.source_log_id && (
                <Button type="button" variant="ghost" onClick={() => setForm(emptyForm(form.kind))}>Batal koreksi</Button>
              )}
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                Simpan contoh
              </Button>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-2">
              <Label htmlFor="ex-import">Impor dari chat WhatsApp</Label>
              <p className="text-xs text-slate-500">
                Tempel percakapan dengan tiap baris diawali <code>Pasien:</code> dan <code>Klinik:</code>. Pasangan berurutan dibaca otomatis.
              </p>
              <Textarea id="ex-import" rows={5} placeholder={'Pasien: Besok masih ada jadwal kosong kak?\nKlinik: Masih ada kak, jam 14.00 tersedia.'}
                value={importText} onChange={(e) => setImportText(e.target.value)} />
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-end">
                <select className="h-9 rounded-md border border-slate-200 px-2 text-sm" value={importKind} onChange={(e) => setImportKind(e.target.value)}>
                  <option value="diinginkan">Jadikan contoh yang diinginkan</option>
                  <option value="dihindari">Jadikan contoh yang tidak diinginkan</option>
                </select>
                <Button variant="outline" onClick={handleImport} disabled={saving || !importText.trim()}>
                  <Upload className="w-4 h-4 mr-2" /> Impor pasangan
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {['semua', ...KINDS.map((k) => k.value)].map((v) => (
              <button key={v} type="button" onClick={() => setFilter(v)}
                className={`text-xs px-2.5 py-1 rounded-full border ${filter === v ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'}`}>
                {v === 'semua' ? 'Semua' : KIND_INFO[v].label} ({v === 'semua' ? rows.length : rows.filter((r) => r.kind === v).length})
              </button>
            ))}
          </div>
          {loading && <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>}
          {!loading && shown.length === 0 && <p className="text-sm text-slate-500 py-4">Belum ada contoh.</p>}
          {shown.map((r) => (
            <div key={r.id} className={`rounded-md border p-3 space-y-1.5 ${r.active ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-60'}`}>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline" className={KIND_INFO[r.kind]?.cls}>{KIND_INFO[r.kind]?.label}</Badge>
                <div className="flex items-center gap-3 text-xs">
                  {canEdit && (
                    <>
                      <button type="button" className="text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline" onClick={() => toggleActive(r)}>
                        {r.active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button type="button" className="text-slate-400 hover:text-red-600" onClick={() => remove(r)} aria-label="Hapus contoh">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <p className="text-sm text-slate-800 whitespace-pre-line"><span className="font-semibold">Pasien:</span> {r.patient_message}</p>
              {r.ai_reply && <p className="text-sm text-red-700 whitespace-pre-line"><span className="font-semibold">{r.kind === 'koreksi' ? 'AI salah:' : 'Tidak diinginkan:'}</span> {r.ai_reply}</p>}
              {r.ideal_reply && <p className="text-sm text-emerald-800 whitespace-pre-line"><span className="font-semibold">{r.kind === 'koreksi' ? 'Yang benar:' : 'Diinginkan:'}</span> {r.ideal_reply}</p>}
              {r.note && <p className="text-xs text-slate-500">Catatan: {r.note}</p>}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default AiExamplesManager;
