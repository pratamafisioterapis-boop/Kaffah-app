import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { todayWita } from '@/lib/soapFirst';
import {
  REGIONS, proceduresFor, episodeWords, isConservative, LATERALITY_OPTIONS, EPISODE_STATUS_LABELS,
  formatPostopAge, isStale, exerciseLapse, cleanProcedureName,
  procedureCodesWithExercises, availableProcedures, availableRegions } from '@/lib/postop';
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
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Plus, Search, AlertTriangle } from 'lucide-react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { usePostopOverview } from '@/hooks/usePostopOverview';
import PostopAttentionBoard from '@/components/therapist/PostopAttentionBoard';
import PostopEpisodeDetail from '@/components/therapist/PostopEpisodeDetail';
import PatientPicker from '@/components/simple/PatientPicker';
import { Avatar } from '@/components/simple/SimpleHome';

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

  // Diagnosa (prosedur) hanya dari yang punya template latihan; tidak ada isian bebas.
  const [codes, setCodes] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    supabase.from('postop_protocol_templates')
      .select('procedure_code, phases, is_active, clinic_id')
      .eq('is_active', true)
      .or(`clinic_id.is.null,clinic_id.eq.${therapist.clinic_id}`)
      .then(({ data }) => { if (alive) setCodes(procedureCodesWithExercises(data)); });
    return () => { alive = false; };
  }, [open, therapist.clinic_id]);

  const words = episodeWords(form);
  const emptySet = useMemo(() => new Set(), []);
  const avail = codes || emptySet;
  const regions = availableRegions(form.episode_type, avail);
  const procedures = availableProcedures(form.episode_type, form.region, avail);
  const typeEnabled = (t) => availableRegions(t, avail).length > 0;

  // Jaga agar pilihan selalu valid begitu daftar template termuat atau jenis kasus berganti.
  useEffect(() => {
    if (!codes) return;
    const regionOk = regions.some((r) => r.key === form.region);
    const region = regionOk ? form.region : regions[0]?.key;
    if (!region) return;
    const procs = availableProcedures(form.episode_type, region, codes);
    const procOk = regionOk && procs.some((p) => p.code === form.procedure_code);
    if (regionOk && procOk) return;
    const first = procs[0];
    setForm((f) => ({
      ...f, region,
      procedure_code: first ? first.code : '',
      procedure_name: first ? first.name : '',
      laterality: region === 'spine' ? 'midline' : (f.laterality === 'midline' ? 'right' : f.laterality),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codes, form.episode_type, form.region, form.procedure_code]);

  const setType = (type) => setForm((f) => ({ ...f, episode_type: type }));

  const setRegion = (region) => {
    const first = availableProcedures(form.episode_type, region, avail)[0];
    setForm((f) => ({
      ...f,
      region,
      procedure_code: first ? first.code : '',
      procedure_name: first ? first.name : '',
      laterality: region === 'spine' ? 'midline' : (f.laterality === 'midline' ? 'right' : f.laterality),
    }));
  };

  const setProcedure = (code) => {
    const p = procedures.find((x) => x.code === code);
    setForm((f) => ({ ...f, procedure_code: code, procedure_name: p?.name || '' }));
  };

  const save = async () => {
    if (!form.surgery_date) { toast({ variant: 'destructive', title: `${words.date} wajib diisi` }); return; }
    if (!form.procedure_code || !form.procedure_name.trim()) { toast({ variant: 'destructive', title: 'Pilih diagnosa dulu' }); return; }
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
      <DialogContent className="dlg-sport rounded-[28px] sm:rounded-[28px] max-h-[92vh] overflow-y-auto max-w-xl">
        <DialogHeader>
          <DialogTitle>Kasus pemulihan baru</DialogTitle>
          <DialogDescription>Pilih pasien, jenis kasus, lalu isi datanya.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[['postop', 'Pasca operasi'], ['conservative', 'Cedera non-operasi']].map(([k, l]) => (
              <Button key={k} type="button" variant={form.episode_type === k ? 'default' : 'outline'} disabled={codes !== null && !typeEnabled(k)} onClick={() => setType(k)}>{l}</Button>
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
                  {regions.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Diagnosa / prosedur</Label>
              {codes === null ? (
                <div className="flex items-center gap-2 pt-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat...</div>
              ) : procedures.length > 0 ? (
                <Select value={form.procedure_code} onValueChange={setProcedure}>
                  <SelectTrigger><SelectValue placeholder="Pilih diagnosa" /></SelectTrigger>
                  <SelectContent>
                    {procedures.map((p) => <SelectItem key={p.code} value={p.code}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <div className="pt-2 text-xs text-slate-500">Belum ada diagnosa dengan template latihan.</div>
              )}
            </div>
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

        <DialogFooter className="dlg-foot">
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={save} disabled={saving || !form.procedure_code}>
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
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState(() => searchParams.get('episode'));
  // Dibuka dari tautan (kartu pasien, beranda): Kembali harus ke halaman asal, bukan ke daftar pemantauan.
  const [fromLink, setFromLink] = useState(() => !!searchParams.get('episode'));

  useEffect(() => {
    if (loadError) toast({ variant: 'destructive', title: 'Gagal memuat data', description: loadError.message });
  }, [loadError, toast]);

  // Buka episode dari tautan (mis. dashboard beranda): ?episode=<id>
  useEffect(() => {
    if (searchParams.get('episode')) {
      setSelectedId(searchParams.get('episode'));
      setFromLink(true);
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
        onBack={() => {
          if (fromLink) { navigate(window.history.length > 1 ? -1 : '/therapist/patients'); return; }
          setSelectedId(null); load();
        }}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-6">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <p className="text-sm font-semibold text-app-muted">
            {stats.active} aktif{stats.stale > 0 ? ` · ${stats.stale} belum diukur >3 minggu` : ''}
            {stats.lapsed > 0 ? ` · ${stats.lapsed} tidak latihan >3 hari` : ''}
          </p>
          <h1 className="text-[28px] font-extrabold leading-tight text-app-ink">Pemantauan Pemulihan</h1>
        </div>
        <Button className="h-12 shrink-0 rounded-2xl px-5 font-extrabold" onClick={() => setShowNew(true)}><Plus className="mr-1.5 h-5 w-5" />Kasus baru</Button>
      </div>

      <PostopAttentionBoard
        data={{ episodes, lastMeasured, activity, nextVisit, loading }}
        today={today}
        onOpen={setSelectedId}
      />

      <div className="flex flex-wrap gap-2">
        <div className="relative w-full sm:w-auto">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="h-11 w-full rounded-2xl bg-white pl-8 sm:w-64" placeholder="Cari pasien atau prosedur" value={search}
            onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-11 w-44 rounded-2xl bg-white"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Aktif</SelectItem>
            <SelectItem value="discharged">Selesai</SelectItem>
            <SelectItem value="lost_to_followup">Tidak kontrol</SelectItem>
            <SelectItem value="all">Semua</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>
      ) : visible.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-app-border bg-white/60 p-10 text-center text-sm text-app-muted">
          {episodes.length === 0 ? 'Belum ada kasus pemulihan. Klik "Kasus baru".' : 'Tidak ada yang cocok.'}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
          {visible.map((e) => {
            const last = lastMeasured[e.id];
            const stale = e.status === 'active' && isStale(last, e.surgery_date, today);
            const lap = e.status === 'active' ? lapseOf(e) : null;
            return (
              <li key={e.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedId(e.id)}
                  className="flex w-full items-start gap-3 rounded-[22px] border border-app-border bg-white p-3.5 text-left shadow-sm transition-transform active:scale-[0.99]"
                >
                  <Avatar name={e.patients?.full_name} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-bold text-app-ink">{e.patients?.full_name || '-'}</span>
                        <span className="block truncate text-xs text-app-muted">{cleanProcedureName(e.procedure_name)} · {regionLabel(e.region)}, {sideLabel(e.laterality)}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-app-soft px-2.5 py-1 text-[11px] font-extrabold text-app-accent">{formatPostopAge(e.surgery_date, today)}</span>
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-app-muted">Diukur: {last || 'Belum'}</span>
                      {stale && (
                        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-700"><AlertTriangle className="mr-1 h-3 w-3" />Lama</Badge>
                      )}
                      {e.status === 'active' && (!lap ? (
                        <span className="text-slate-400">· Latihan belum diberi</span>
                      ) : lap.lapsed ? (
                        <Badge variant="outline" className="border-red-300 bg-red-50 text-red-700"><AlertTriangle className="mr-1 h-3 w-3" />{lap.days} hari tidak latihan</Badge>
                      ) : (
                        <span className="text-app-muted">· Latihan {lap.days === 0 ? 'hari ini' : `${lap.days} hari lalu`}</span>
                      ))}
                      {e.status !== 'active' && <span className="font-semibold text-app-muted">· {EPISODE_STATUS_LABELS[e.status] || e.status}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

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
