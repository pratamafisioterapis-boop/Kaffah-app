import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { getPatients } from '@/lib/api';
import { generateMedicalRecordNumber } from '@/lib/patientFormHelpers';
import { todayWita } from '@/lib/soapFirst';
import {
  REGIONS, PROCEDURES, LATERALITY_OPTIONS, EPISODE_STATUS_LABELS,
  formatPostopAge, isStale,
} from '@/lib/postop';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  Table, TableHeader, TableRow, TableHead, TableBody, TableCell,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Plus, Search, Activity, AlertTriangle } from 'lucide-react';
import PostopEpisodeDetail from '@/components/therapist/PostopEpisodeDetail';

const regionLabel = (key) => REGIONS.find((r) => r.key === key)?.label || key;
const sideLabel = (v) => LATERALITY_OPTIONS.find((o) => o.value === v)?.label || '-';

const EMPTY_FORM = {
  patient: null,
  region: 'knee',
  procedure_code: 'acl_recon',
  procedure_name: 'Rekonstruksi ACL',
  laterality: 'right',
  surgery_date: '',
  surgeon: '',
  surgeon_restrictions: '',
};

const NewEpisodeDialog = ({ open, onClose, therapist, onCreated }) => {
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [newPatientMode, setNewPatientMode] = useState(false);
  const [np, setNp] = useState({ full_name: '', gender: '', birth_date: '', phone: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ ...EMPTY_FORM, surgery_date: '' });
      setQuery(''); setResults([]); setNewPatientMode(false);
      setNp({ full_name: '', gender: '', birth_date: '', phone: '' });
    }
  }, [open]);

  useEffect(() => {
    if (!open || newPatientMode || form.patient) return undefined;
    let alive = true;
    const t = setTimeout(async () => {
      setSearching(true);
      const res = await getPatients(query);
      if (alive) { setResults(res?.data || []); setSearching(false); }
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [query, open, newPatientMode, form.patient]);

  const procedures = PROCEDURES[form.region] || [];
  const isOtherProc = form.procedure_code === 'other' || procedures.length === 0;

  const setRegion = (region) => {
    const first = (PROCEDURES[region] || [])[0];
    setForm((f) => ({
      ...f,
      region,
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
    if (!form.surgery_date) { toast({ variant: 'destructive', title: 'Tanggal operasi wajib diisi' }); return; }
    if (!form.procedure_name.trim()) { toast({ variant: 'destructive', title: 'Nama prosedur wajib diisi' }); return; }
    if (newPatientMode && !np.full_name.trim()) { toast({ variant: 'destructive', title: 'Nama pasien wajib diisi' }); return; }
    if (!newPatientMode && !form.patient) { toast({ variant: 'destructive', title: 'Pilih pasien dulu' }); return; }
    setSaving(true);
    try {
      let patientId = form.patient?.id;
      if (newPatientMode) {
        const rm = await generateMedicalRecordNumber();
        const { data: created, error: pErr } = await supabase.from('patients').insert({
          clinic_id: therapist.clinic_id,
          medical_record_number: rm,
          full_name: np.full_name.trim(),
          gender: np.gender || null,
          birth_date: np.birth_date || null,
          phone: np.phone.trim() || null,
          status: 'aktif',
        }).select('id').single();
        if (pErr) throw pErr;
        patientId = created.id;
      }
      const { data: tpl } = await supabase.from('postop_protocol_templates')
        .select('id, clinic_id').eq('procedure_code', form.procedure_code).eq('is_active', true);
      const templateId = (tpl || []).find((t) => t.clinic_id === therapist.clinic_id)?.id
        || (tpl || []).find((t) => t.clinic_id == null)?.id || null;
      const { data, error } = await supabase.from('postop_episodes').insert({
        template_id: templateId,
        clinic_id: therapist.clinic_id,
        patient_id: patientId,
        therapist_id: therapist.id || null,
        region: form.region,
        procedure_code: form.procedure_code,
        procedure_name: form.procedure_name.trim(),
        laterality: form.laterality || null,
        surgery_date: form.surgery_date,
        surgeon: form.surgeon.trim() || null,
        surgeon_restrictions: form.surgeon_restrictions.trim() || null,
      }).select('id').single();
      if (error) throw error;
      toast({ title: 'Episode pasca operasi dibuat' });
      onCreated(data.id);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan', description: e.message || String(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pasien pasca operasi baru</DialogTitle>
          <DialogDescription>Pilih pasien, lalu isi data operasi.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Pasien</Label>
              <button
                type="button"
                className="text-xs text-app-accent underline"
                onClick={() => { setNewPatientMode((v) => !v); setForm((f) => ({ ...f, patient: null })); }}
              >
                {newPatientMode ? 'Pilih pasien yang sudah ada' : 'Pasien belum terdaftar'}
              </button>
            </div>
            {newPatientMode ? (
              <div className="grid grid-cols-2 gap-2">
                <Input className="col-span-2" placeholder="Nama lengkap" value={np.full_name}
                  onChange={(e) => setNp({ ...np, full_name: e.target.value })} />
                <Select value={np.gender} onValueChange={(v) => setNp({ ...np, gender: v })}>
                  <SelectTrigger><SelectValue placeholder="Jenis kelamin" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Laki-laki">Laki-laki</SelectItem>
                    <SelectItem value="Perempuan">Perempuan</SelectItem>
                  </SelectContent>
                </Select>
                <Input type="date" value={np.birth_date} onChange={(e) => setNp({ ...np, birth_date: e.target.value })} />
                <Input className="col-span-2" placeholder="No. HP (opsional)" value={np.phone}
                  onChange={(e) => setNp({ ...np, phone: e.target.value })} />
              </div>
            ) : form.patient ? (
              <div className="flex items-center justify-between rounded-app-sm border border-slate-200 px-3 py-2 text-sm">
                <span>{form.patient.label}</span>
                <button type="button" className="text-xs text-app-accent underline"
                  onClick={() => setForm((f) => ({ ...f, patient: null }))}>Ganti</button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <Input className="pl-8" placeholder="Cari nama atau no. RM" value={query}
                    onChange={(e) => setQuery(e.target.value)} />
                </div>
                <div className="max-h-40 overflow-y-auto rounded-app-sm border border-slate-200 divide-y">
                  {searching && <div className="p-2 text-sm text-slate-500">Mencari…</div>}
                  {!searching && results.length === 0 && <div className="p-2 text-sm text-slate-500">Tidak ada pasien.</div>}
                  {results.map((p) => (
                    <button key={p.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-app-soft"
                      onClick={() => setForm((f) => ({ ...f, patient: p }))}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Regio</Label>
              <Select value={form.region} onValueChange={setRegion}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {REGIONS.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}
                </SelectContent>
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
              ) : (
                <div className="text-xs text-slate-500 pt-2">Tulis nama prosedur di bawah.</div>
              )}
            </div>
            {isOtherProc && (
              <div className="col-span-2 space-y-1">
                <Label>Nama prosedur</Label>
                <Input value={form.procedure_name} onChange={(e) => setForm({ ...form, procedure_name: e.target.value })} />
              </div>
            )}
            <div className="space-y-1">
              <Label>Sisi</Label>
              <Select value={form.laterality} onValueChange={(v) => setForm({ ...form, laterality: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LATERALITY_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Tanggal operasi</Label>
              <Input type="date" value={form.surgery_date} max={todayWita()}
                onChange={(e) => setForm({ ...form, surgery_date: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label>Operator</Label>
              <Input value={form.surgeon} onChange={(e) => setForm({ ...form, surgeon: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label>Restriksi dari operator (weight bearing, batas ROM, brace, dll)</Label>
              <Textarea rows={3} value={form.surgeon_restrictions}
                onChange={(e) => setForm({ ...form, surgeon_restrictions: e.target.value })} />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const PostopMonitor = ({ therapist }) => {
  const { toast } = useToast();
  const { user } = useAuth();
  const today = todayWita();
  const [episodes, setEpisodes] = useState([]);
  const [lastMeasured, setLastMeasured] = useState({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async () => {
    if (!therapist?.clinic_id) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('postop_episodes')
      .select('*, patients(full_name, medical_record_number)')
      .eq('clinic_id', therapist.clinic_id)
      .order('surgery_date', { ascending: false });
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal memuat data', description: error.message });
      setLoading(false);
      return;
    }
    setEpisodes(data || []);
    const ids = (data || []).map((e) => e.id);
    if (ids.length) {
      const { data: ms } = await supabase
        .from('postop_measurements').select('episode_id, measured_at').in('episode_id', ids);
      const map = {};
      (ms || []).forEach((m) => {
        if (!map[m.episode_id] || m.measured_at > map[m.episode_id]) map[m.episode_id] = m.measured_at;
      });
      setLastMeasured(map);
    } else {
      setLastMeasured({});
    }
    setLoading(false);
  }, [therapist?.clinic_id, toast]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return episodes.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (!q) return true;
      return `${e.patients?.full_name || ''} ${e.patients?.medical_record_number || ''} ${e.procedure_name}`
        .toLowerCase().includes(q);
    });
  }, [episodes, statusFilter, search]);

  const stats = useMemo(() => {
    const active = episodes.filter((e) => e.status === 'active');
    const stale = active.filter((e) => isStale(lastMeasured[e.id], e.surgery_date, today));
    return { active: active.length, stale: stale.length };
  }, [episodes, lastMeasured, today]);

  if (selectedId) {
    return (
      <PostopEpisodeDetail
        episodeId={selectedId}
        therapist={therapist}
        userId={user?.id}
        onBack={() => { setSelectedId(null); load(); }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
            <Activity className="h-5 w-5 text-app-accent" /> Pasien Pasca Operasi
          </h1>
          <p className="text-sm text-slate-500">
            {stats.active} aktif{stats.stale > 0 ? ` · ${stats.stale} belum diukur lebih dari 3 minggu` : ''}
          </p>
        </div>
        <Button onClick={() => setShowNew(true)}><Plus className="mr-2 h-4 w-4" />Pasien baru</Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-8 w-64" placeholder="Cari pasien atau prosedur" value={search}
            onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Aktif</SelectItem>
            <SelectItem value="discharged">Selesai</SelectItem>
            <SelectItem value="lost_to_followup">Tidak kontrol</SelectItem>
            <SelectItem value="all">Semua</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="overflow-x-auto">
        {loading ? (
          <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {episodes.length === 0 ? 'Belum ada pasien pasca operasi. Klik "Pasien baru".' : 'Tidak ada yang cocok.'}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pasien</TableHead>
                <TableHead>Prosedur</TableHead>
                <TableHead>Pasca operasi</TableHead>
                <TableHead>Terakhir diukur</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((e) => {
                const last = lastMeasured[e.id];
                const stale = e.status === 'active' && isStale(last, e.surgery_date, today);
                return (
                  <TableRow key={e.id} className="cursor-pointer hover:bg-app-soft" onClick={() => setSelectedId(e.id)}>
                    <TableCell>
                      <div className="font-medium">{e.patients?.full_name || '-'}</div>
                      <div className="text-xs text-slate-500">{e.patients?.medical_record_number}</div>
                    </TableCell>
                    <TableCell>
                      <div>{e.procedure_name}</div>
                      <div className="text-xs text-slate-500">{regionLabel(e.region)} · {sideLabel(e.laterality)}</div>
                    </TableCell>
                    <TableCell>{formatPostopAge(e.surgery_date, today)}</TableCell>
                    <TableCell>
                      {last ? last : <span className="text-slate-400">Belum</span>}
                      {stale && (
                        <Badge variant="outline" className="ml-2 border-amber-300 bg-amber-50 text-amber-700">
                          <AlertTriangle className="mr-1 h-3 w-3" />Lama
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{EPISODE_STATUS_LABELS[e.status] || e.status}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <NewEpisodeDialog
        open={showNew}
        onClose={() => setShowNew(false)}
        therapist={therapist}
        onCreated={(id) => { setShowNew(false); setSelectedId(id); }}
      />
    </div>
  );
};

export default PostopMonitor;
