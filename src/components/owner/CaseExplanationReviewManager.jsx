import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, ExternalLink, Loader2, Pencil, RotateCcw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { getCaseExplanationsForReview, updateCaseExplanation } from '@/lib/api';
import { useAuth } from '@/contexts/SupabaseAuthContext';

const FILTERS = [
  { value: 'draft', label: 'Belum direview' },
  { value: 'reviewed', label: 'Sudah direview' },
  { value: 'all', label: 'Semua' },
];

const toLines = (arr) => (arr || []).join('\n');
const fromLines = (text) => text.split('\n').map((t) => t.trim()).filter(Boolean);

const CaseExplanationReviewManager = () => {
  const { toast } = useToast();
  const { userDetails, user } = useAuth();
  const reviewer = userDetails?.full_name || userDetails?.name || user?.email || 'Owner';

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('draft');
  const [service, setService] = useState('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState({});
  const [busyKey, setBusyKey] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ overview: '', mechanism: '', causes: '', risks: '' });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await getCaseExplanationsForReview();
    if (error) toast({ variant: 'destructive', title: 'Gagal memuat penjelasan kasus', description: error.message });
    setRows(data || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const services = useMemo(() => [...new Set(rows.map((r) => r.service))].sort(), [rows]);
  const counts = useMemo(() => ({
    draft: rows.filter((r) => r.status === 'draft').length,
    reviewed: rows.filter((r) => r.status === 'reviewed').length,
  }), [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (service !== 'all' && r.service !== service) return false;
      if (q && !`${r.display_name} ${r.diagnosis_key}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, filter, service, query]);

  const patchLocal = (key, patch) => setRows((prev) => prev.map((r) => (r.diagnosis_key === key ? { ...r, ...patch } : r)));

  const setStatus = async (row, status) => {
    setBusyKey(row.diagnosis_key);
    const patch = status === 'reviewed'
      ? { status, reviewed_by: reviewer, reviewed_at: new Date().toISOString() }
      : { status, reviewed_by: null, reviewed_at: null };
    const { data, error } = await updateCaseExplanation(row.diagnosis_key, patch);
    setBusyKey(null);
    if (error || !data) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error?.message || 'Tidak ada baris yang berubah. Periksa hak akses.' });
      return;
    }
    patchLocal(row.diagnosis_key, patch);
    toast({ title: status === 'reviewed' ? 'Ditandai sudah direview' : 'Dikembalikan ke draft', description: row.display_name });
  };

  const startEdit = (row) => {
    setEditing(row);
    setForm({
      overview: row.overview || '',
      mechanism: row.mechanism || '',
      causes: toLines(row.causes),
      risks: toLines(row.risk_factors),
    });
  };

  const saveEdit = async () => {
    if (!form.overview.trim()) {
      toast({ variant: 'destructive', title: 'Ringkasan tidak boleh kosong' });
      return;
    }
    setSaving(true);
    // Mengubah isi membatalkan status "reviewed": teks yang baru perlu diperiksa ulang.
    const patch = {
      overview: form.overview.trim(),
      mechanism: form.mechanism.trim() || null,
      causes: fromLines(form.causes),
      risk_factors: fromLines(form.risks),
      status: 'draft',
      reviewed_by: null,
      reviewed_at: null,
    };
    const { data, error } = await updateCaseExplanation(editing.diagnosis_key, patch);
    setSaving(false);
    if (error || !data) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error?.message || 'Tidak ada baris yang berubah. Periksa hak akses.' });
      return;
    }
    patchLocal(editing.diagnosis_key, patch);
    setEditing(null);
    toast({ title: 'Perubahan disimpan', description: 'Status dikembalikan ke draft; tandai sudah direview setelah diperiksa.' });
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-slate-900">Review Penjelasan Kasus</h3>
        <p className="text-sm text-slate-500">
          Penjelasan kasus (definisi, penyebab, faktor risiko) disusun dari abstrak PubMed dan masih berstatus draft.
          Hanya yang ditandai sudah direview yang tampil di laporan PDF pasien.
        </p>
        <div className="flex flex-wrap gap-2 mt-2">
          <Badge variant="outline">Belum direview: {counts.draft}</Badge>
          <Badge variant="outline" className="border-green-300 text-green-700">Sudah direview: {counts.reviewed}</Badge>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari diagnosa..." className="pl-9" />
        </div>
        <select
          value={service}
          onChange={(e) => setService(e.target.value)}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="all">Semua layanan</option>
          {services.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <div className="flex gap-1">
          {FILTERS.map((f) => (
            <Button key={f.value} size="sm" variant={filter === f.value ? 'default' : 'outline'} onClick={() => setFilter(f.value)}>
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-slate-500 py-8 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Memuat...</div>
      ) : visible.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-8">Tidak ada data untuk filter ini.</p>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-slate-500">{visible.length} diagnosa</p>
          {visible.map((r) => {
            const isOpen = !!open[r.diagnosis_key];
            const busy = busyKey === r.diagnosis_key;
            return (
              <div key={r.diagnosis_key} className="border rounded-lg bg-white">
                <div className="flex items-center gap-2 px-3 py-2">
                  <button type="button" className="flex items-center gap-2 flex-1 text-left" onClick={() => setOpen((o) => ({ ...o, [r.diagnosis_key]: !isOpen }))}>
                    {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                    <span className="font-medium text-sm text-slate-900">{r.display_name}</span>
                    <span className="text-xs text-slate-400 hidden md:inline">{r.service}</span>
                  </button>
                  {r.status === 'reviewed'
                    ? <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Direview</Badge>
                    : <Badge variant="outline">Draft</Badge>}
                </div>
                {isOpen && (
                  <div className="px-4 pb-3 space-y-3 text-sm text-slate-700 border-t pt-3">
                    <div><p className="text-xs font-semibold text-slate-500 uppercase">Ringkasan</p><p className="whitespace-pre-line">{r.overview}</p></div>
                    {r.mechanism && <div><p className="text-xs font-semibold text-slate-500 uppercase">Mekanisme</p><p className="whitespace-pre-line">{r.mechanism}</p></div>}
                    {(r.causes || []).length > 0 && (
                      <div><p className="text-xs font-semibold text-slate-500 uppercase">Penyebab</p>
                        <ul className="list-disc pl-5">{r.causes.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
                    )}
                    {(r.risk_factors || []).length > 0 && (
                      <div><p className="text-xs font-semibold text-slate-500 uppercase">Faktor risiko</p>
                        <ul className="list-disc pl-5">{r.risk_factors.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
                    )}
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase">Rujukan (PubMed)</p>
                      <ul className="space-y-1">
                        {(r.references_json || []).map((ref) => (
                          <li key={ref.pmid}>
                            <a href={`https://pubmed.ncbi.nlm.nih.gov/${ref.pmid}/`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline inline-flex items-start gap-1">
                              <ExternalLink className="w-3 h-3 mt-1 shrink-0" />
                              <span>{ref.title} <span className="text-slate-500">{ref.journal}, {ref.year} (PMID {ref.pmid})</span></span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {r.status === 'reviewed' && r.reviewed_by && (
                      <p className="text-xs text-slate-500">Direview oleh {r.reviewed_by}{r.reviewed_at ? ` pada ${new Date(r.reviewed_at).toLocaleDateString('id-ID')}` : ''}</p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {r.status === 'reviewed' ? (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus(r, 'draft')}>
                          {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5 mr-1" />} Kembalikan ke draft
                        </Button>
                      ) : (
                        <Button size="sm" disabled={busy} onClick={() => setStatus(r, 'reviewed')}>
                          {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1" />} Tandai sudah direview
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => startEdit(r)}><Pencil className="w-3.5 h-3.5 mr-1" /> Edit isi</Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit: {editing?.display_name}</DialogTitle>
            <DialogDescription>Setelah disimpan, status kembali ke draft dan perlu ditandai sudah direview lagi.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><label className="text-xs font-semibold text-slate-500">Ringkasan</label>
              <Textarea rows={4} value={form.overview} onChange={(e) => setForm((f) => ({ ...f, overview: e.target.value }))} /></div>
            <div><label className="text-xs font-semibold text-slate-500">Mekanisme</label>
              <Textarea rows={4} value={form.mechanism} onChange={(e) => setForm((f) => ({ ...f, mechanism: e.target.value }))} /></div>
            <div><label className="text-xs font-semibold text-slate-500">Penyebab (satu per baris)</label>
              <Textarea rows={4} value={form.causes} onChange={(e) => setForm((f) => ({ ...f, causes: e.target.value }))} /></div>
            <div><label className="text-xs font-semibold text-slate-500">Faktor risiko (satu per baris)</label>
              <Textarea rows={4} value={form.risks} onChange={(e) => setForm((f) => ({ ...f, risks: e.target.value }))} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Batal</Button>
            <Button onClick={saveEdit} disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CaseExplanationReviewManager;
