import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { todayWita } from '@/lib/soapFirst';
import {
  REGIONS, proceduresFor, episodeWords, isConservative, LATERALITY_OPTIONS, EPISODE_STATUS_LABELS,
  formatPostopAge, isStale, exerciseLapse,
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
import { useSearchParams } from 'react-router-dom';
import { usePostopOverview } from '@/hooks/usePostopOverview';
import PostopAttentionBoard from '@/components/therapist/PostopAttentionBoard';
import PostopEpisodeDetail from '@/components/therapist/PostopEpisodeDetail';
import PatientPicker from '@/components/simple/PatientPicker';

const regionLabel = (key) => REGIONS.find((r) => r.key === key)?.label || key;
const sideLabel = (v) => LATERALITY_OPTIONS.find((o) => o.value === v)?.label || '-';

const EMPTY_FORM = {
  episode_type: 'postop',
  patient: null,
  region: 'knee',
  procedure_code: 'acl_recon',
  procedure_name: 'Rekonstruksi ACL',
  laterality: 'right',
  surgery_date: '',
  surgeon: '',
  surgeon_restrictions: '',
};

// `patient` (opsional): pasien terpilih sejak awal, mis. saat dibuka dari profil pasien.
export const NewEpisodeDialog = ({ open, onClose, therapist, onCreated, patient = null }) => {
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ ...EMPTY_FORM, surgery_date: '', patient });
    }
  }, [open, patient]);

  const words = episodeWords(form);
  const procedures = proceduresFor(form.episode_type, form.region);
  const isOtherProc = form.procedure_code === 'other' || procedures.length === 0;

  const setType = (type) => {
    const first = proceduresFor(type, form.region)[0];
    setForm((f) => ({
      ...f, episode_type: type,
      procedure_code: first ? first.code : 'other',
      procedure_name: first ? first.name : '',
    }));
  };

  const setRegion = (region) => {
    const first = proceduresFor(form.episode_type, region)[0];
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
    if (!form.surgery_date) { toast({ variant: 'destructive', title: `${words.date} wajib diisi` }); return; }
    if (!form.procedure_name.trim()) { toast({ variant: 'destructive', title: 'Nama prosedur wajib diisi' }); return; }
    if (!form.patient) { toast({ variant: 'destructive', title: 'Pilih pasien dulu' }); return; }
    setSaving(true);
    try {
      const patientId = form.patient.id;
      const { data: tpl } = await supabase.from('postop_protocol_templates')
        .select('id, clinic_id').eq('procedure_code', form.procedure_code).eq('is_active', true);
      const templateId = (tpl || []).find((t) => t.clinic_id === therapist.clinic_id)?.id
        || (tpl || []).find((t) => t.clinic_id == null)?.id || null;
      const { data, error } = await supabase.from('postop_episodes').insert({
        episode_type: form.episode_type,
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
      toast({ title: 'Kasus pemulihan dibuat' });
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
          <DialogTitle>Kasus pemulihan baru</DialogTitle>
          <DialogDescription>Pilih pasien, jenis kasus, lalu isi datanya.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[['postop', 'Pasca operasi'], ['conservative', 'Cedera non-operasi']].map(([k, l]) => (
              <Button key={k} type="button" variant={form.episode_type === k ? 'default' : 'outline'} onClick={() => setType(k)}>{l}</Button>
            ))}
          </div>

          <div className="space-y-2">
            <Label>Pasien</Label>
            <PatientPicker
              clinicId={therapist.clinic_id}
              value={form.patient}
              onChange={(p) => setForm((f) => ({ ...f, patient: p }))}
            />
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
              <Label>{words.date}</Label>
              <Input type="date" value={form.surgery_date} max={todayWita()}
                onChange={(e) => setForm({ ...form, surgery_date: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label>{form.episode_type === 'postop' ? 'Operator' : 'Dokter/perujuk (opsional)'}</Label>
              <Input value={form.surgeon} onChange={(e) => setForm({ ...form, surgeon: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label>{form.episode_type === 'postop' ? 'Restriksi dari operator (weight bearing, batas ROM, brace, dll)' : 'Batasan aktivitas (opsional)'}</Label>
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
  const { episodes, lastMeasured, activity, nextVisit, loading, error: loadError, reload: load } = usePostopOverview(therapist?.clinic_id, today);
  const [statusFilter, setStatusFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(() => searchParams.get('episode'));

  useEffect(() => {
    if (loadError) toast({ variant: 'destructive', title: 'Gagal memuat data', description: loadError.message });
  }, [loadError, toast]);

  // Buka episode dari tautan (mis. dashboard beranda): ?episode=<id>
  useEffect(() => {
    if (searchParams.get('episode')) {
      setSelectedId(searchParams.get('episode'));
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return episodes.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (!q) return true;
      return `${e.patients?.full_name || ''} ${e.patients?.medical_record_number || ''} ${e.procedure_name}`
        .toLowerCase().includes(q);
    });
  }, [episodes, statusFilter, search]);

  const lapseOf = useCallback((e) => {
    const a = activity[e.patient_id];
    return a ? exerciseLapse(a.program, a.clinic, a.portal, today) : null;
  }, [activity, today]);

  const stats = useMemo(() => {
    const active = episodes.filter((e) => e.status === 'active');
    const stale = active.filter((e) => isStale(lastMeasured[e.id], e.surgery_date, today));
    const lapsed = active.filter((e) => lapseOf(e)?.lapsed);
    return { active: active.length, stale: stale.length, lapsed: lapsed.length };
  }, [episodes, lastMeasured, today, lapseOf]);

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
            <Activity className="h-5 w-5 text-app-accent" /> Pemantauan Pemulihan
          </h1>
          <p className="text-sm text-slate-500">
            {stats.active} aktif{stats.stale > 0 ? ` · ${stats.stale} belum diukur lebih dari 3 minggu` : ''}
            {stats.lapsed > 0 ? ` · ${stats.lapsed} tidak latihan lebih dari 3 hari` : ''}
          </p>
        </div>
        <Button onClick={() => setShowNew(true)}><Plus className="mr-2 h-4 w-4" />Pasien baru</Button>
      </div>

      <PostopAttentionBoard
        data={{ episodes, lastMeasured, activity, nextVisit, loading }}
        today={today}
        onOpen={setSelectedId}
      />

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
            {episodes.length === 0 ? 'Belum ada kasus pemulihan. Klik "Pasien baru".' : 'Tidak ada yang cocok.'}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pasien</TableHead>
                <TableHead>Prosedur</TableHead>
                <TableHead>Sejak operasi/cedera</TableHead>
                <TableHead>Terakhir diukur</TableHead>
                <TableHead>Latihan</TableHead>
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
                    <TableCell>
                      {(() => {
                        const lap = e.status === 'active' ? lapseOf(e) : null;
                        if (!lap) return <span className="text-slate-400">{e.status === 'active' ? 'Belum diberi' : '-'}</span>;
                        return lap.lapsed ? (
                          <Badge variant="outline" className="border-red-300 bg-red-50 text-red-700">
                            <AlertTriangle className="mr-1 h-3 w-3" />{lap.days} hari tidak latihan
                          </Badge>
                        ) : (
                          <span className="text-slate-600">{lap.days === 0 ? 'Hari ini' : `${lap.days} hari lalu`}</span>
                        );
                      })()}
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
