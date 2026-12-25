import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Check, X, ChevronDown, ChevronUp, Flag } from 'lucide-react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import LamaPengisianSoap from '@/components/owner/LamaPengisianSoap';
import UnpaidSessionsCard from '@/components/shared/UnpaidSessionsCard';
import { supabase } from '@/lib/customSupabaseClient';
import { formatCurrency } from '@/lib/utils';
import { formatVitalsLine } from '@/lib/recapVitals';
import {
  OVERRIDE_KIND_LABELS,
  OVERRIDE_STATUS_LABELS,
  INCENTIVE_REASON_LABELS,
  decideOverride,
  flagRecapIncentive,
  markIncentiveFlags,
} from '@/lib/soapFirst';
import { clinicShifted } from '@/lib/clinicTime';
import { MULAI_SETELAH } from '@/lib/setelahTerapi';
import HasilSetelah from '@/components/therapist/HasilSetelah';

const fmtDateTime = (v) => {
  try { return format(new Date(v), 'dd MMM yyyy HH:mm', { locale: idLocale }); } catch { return v || '-'; }
};
const fmtDate = (v) => {
  try { return format(new Date(`${String(v).slice(0, 10)}T00:00:00`), 'dd MMM yyyy', { locale: idLocale }); } catch { return v || '-'; }
};
const recapName = (r) => r?.full_name || r?.guest_name || 'Pasien';

const StatusPill = ({ status }) => {
  const cls = status === 'approved' ? 'bg-emerald-100 text-emerald-700' : status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700';
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{OVERRIDE_STATUS_LABELS[status] || status}</span>;
};

// Nominal akhir setelah diskon (rumus sama dengan trigger apply_discount_to_amount di server).
const discountedAmount = (base, type, value) => {
  const v = Number(value || 0);
  if (type === 'percentage') return Math.max(Math.round(base - base * Math.min(v, 100) / 100), 0);
  return Math.max(Math.round(base - Math.min(v, base)), 0);
};

const describePayload = (o) => {
  if (o.kind === 'package_extend') return `Berakhir baru: ${o.payload?.new_end_date || '-'}`;
  if (o.kind === 'amount_adjust') return `Nominal baru: ${formatCurrency(o.payload?.amount || 0)}`;
  if (o.kind === 'manual_discount') {
    const v = Number(o.payload?.discount_value || 0);
    return `Diskon ${o.payload?.discount_label || 'manual'}: ${o.payload?.discount_type === 'percentage' ? `${v}%` : formatCurrency(v)}`;
  }
  if (o.kind === 'discount_adjust') {
    const fmt = (t, v) => (t === 'percentage' ? `${Number(v || 0)}%` : formatCurrency(Number(v || 0)));
    const oldLine = o.payload?.old_discount_label ? `${o.payload.old_discount_label} ${fmt(o.payload.old_discount_type, o.payload.old_discount_value)}` : 'tanpa diskon';
    return `Diskon ${o.payload?.discount_label || '-'}: ${fmt(o.payload?.discount_type, o.payload?.discount_value)} (sebelumnya ${oldLine}; nominal saat ini ${formatCurrency(o.payload?.old_amount || 0)})`;
  }
  if (o.kind === 'vitals_edit') {
    const oldLine = formatVitalsLine(o.payload?.old) || '-';
    const newLine = formatVitalsLine(o.payload?.vitals) || '-';
    return `TTV lama: ${oldLine} → TTV baru: ${newLine}`;
  }
  if (o.kind === 'package_change') {
    const oldDisc = o.payload?.old_discount_label ? `, diskon ${o.payload.old_discount_label} dilepas` : '';
    return `${o.payload?.old_package || '-'} → ${o.payload?.package_label || '-'}: nominal ${formatCurrency(o.payload?.old_amount || 0)} → ${formatCurrency(o.payload?.new_amount || 0)}${oldDisc}. Invoice perlu diterbitkan ulang.`;
  }
  if (o.kind === 'package_release') {
    const owner = o.payload?.package_owner ? ` milik ${o.payload.package_owner}` : '';
    return `Lepas dari ${o.payload?.package_name || 'paket'}${owner} (terpakai ${o.payload?.sessions_used ?? '-'}/${o.payload?.total_sessions ?? '-'}). Kuota paket kembali 1 sesi, sesi menjadi reguler dan nominal/metode pembayaran diisi admin.${o.payload?.invoice_issued ? ' Invoice Rp 0 yang sudah terbit dibatalkan dan perlu diterbitkan ulang.' : ''}`;
  }
  if (o.kind === 'recovery_outside_package') {
    return o.payload?.outside === false ? 'Kembalikan sesi ke kuota paket' : 'Ambil sebagai Recovery di luar paket (tidak memotong kuota)';
  }
  return null;
};

const OverrideQueue = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [recaps, setRecaps] = useState({});
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('soap_overrides').select('*').order('requested_at', { ascending: false }).limit(300);
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal memuat', description: error.message });
      setLoading(false);
      return;
    }
    const list = data || [];
    setRows(list);
    const ids = [...new Set(list.map((o) => o.recap_id).filter(Boolean))];
    if (ids.length) {
      const { data: rec } = await supabase.from('daily_recaps').select('id, recap_date, full_name, guest_name, therapist_name, patient_type, amount, amount_original').in('id', ids);
      setRecaps(Object.fromEntries((rec || []).map((r) => [r.id, r])));
    } else {
      setRecaps({});
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const pending = useMemo(() => rows.filter((o) => o.status === 'pending'), [rows]);
  const history = useMemo(() => rows.filter((o) => o.status !== 'pending'), [rows]);

  const confirmDecision = async () => {
    if (!decision) return;
    setSaving(true);
    try {
      await decideOverride(decision.id, decision.approve, note.trim() || null);
      toast({ title: decision.approve ? 'Pengajuan disetujui' : 'Pengajuan ditolak' });
      setDecision(null);
      setNote('');
      load();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal memutuskan', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const Row = ({ o, withActions }) => {
    const r = recaps[o.recap_id];
    return (
      <div className="rounded-app border bg-white p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">{OVERRIDE_KIND_LABELS[o.kind] || o.kind}</span>
          <StatusPill status={o.status} />
          <span className="text-xs text-slate-500 ml-auto">{fmtDateTime(o.requested_at)}</span>
        </div>
        {r && (
          <div className="text-xs text-slate-600">
            {recapName(r)} · {fmtDate(r.recap_date)} · Terapis {r.therapist_name || '-'} · {r.patient_type || '-'} · {formatCurrency(r.amount || 0)}
          </div>
        )}
        {describePayload(o) && <div className="text-xs font-medium text-slate-700">{describePayload(o)}</div>}
        {o.kind === 'discount_adjust' && r?.amount_original != null && (
          <div className="text-xs font-semibold text-slate-900">
            {o.status === 'approved' ? 'Nominal akhir' : 'Nominal setelah disetujui'}: {formatCurrency(discountedAmount(Number(r.amount_original), o.payload?.discount_type, o.payload?.discount_value))}
          </div>
        )}
        <div className="text-sm text-slate-800">“{o.reason}”</div>
        <div className="text-xs text-slate-500">Diajukan oleh {o.requested_by_name || '-'}{o.decided_at ? ` · Diputuskan oleh ${o.decided_by_name || '-'} (${fmtDateTime(o.decided_at)})` : ''}{o.decision_note ? ` · Catatan: ${o.decision_note}` : ''}</div>
        {withActions && (
          <div className="flex gap-2 pt-1">
            <Button size="sm" className="h-8" onClick={() => { setNote(''); setDecision({ id: o.id, approve: true }); }}><Check className="h-4 w-4 mr-1" />Setujui</Button>
            <Button size="sm" variant="outline" className="h-8 text-red-600" onClick={() => { setNote(''); setDecision({ id: o.id, approve: false }); }}><X className="h-4 w-4 mr-1" />Tolak</Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : (
        <Tabs defaultValue="pending">
          <TabsList>
            <TabsTrigger value="pending">Menunggu ({pending.length})</TabsTrigger>
            <TabsTrigger value="history">Riwayat ({history.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="pending" className="space-y-3 mt-3">
            {pending.length === 0 && <p className="text-sm text-slate-500">Tidak ada pengajuan yang menunggu.</p>}
            {pending.map((o) => <Row key={o.id} o={o} withActions />)}
          </TabsContent>
          <TabsContent value="history" className="space-y-3 mt-3">
            {history.length === 0 && <p className="text-sm text-slate-500">Belum ada riwayat.</p>}
            {history.map((o) => <Row key={o.id} o={o} />)}
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={!!decision} onOpenChange={(v) => !saving && !v && setDecision(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{decision?.approve ? 'Setujui pengajuan' : 'Tolak pengajuan'}</DialogTitle>
            <DialogDescription>Pemohon akan diberi tahu.</DialogDescription>
          </DialogHeader>
          <Textarea aria-label="Catatan" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Catatan (opsional)" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDecision(null)} disabled={saving}>Batal</Button>
            <Button onClick={confirmDecision} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Konfirmasi</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const SoapAudit = () => {
  const { toast } = useToast();
  const today = clinicShifted().toISOString().slice(0, 10);
  const weekAgo = clinicShifted(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const [start, setStart] = useState(weekAgo);
  const [end, setEnd] = useState(today);
  const [onlyZero, setOnlyZero] = useState(false);
  const [tanpaSetelah, setTanpaSetelah] = useState(false);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(null);
  const [soap, setSoap] = useState({});
  const [flagTarget, setFlagTarget] = useState(null);
  const [flagReason, setFlagReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('daily_recaps')
        .select('id, recap_date, full_name, guest_name, therapist_name, patient_type, amount, soap_completed_at, invoice_created_at, incentive_zero_manual, incentive_zero_manual_reason, soap_first_applied, special_type, setelah:medical_records(id, setelah:soap_setelah_terapi(nyeri))')
        .gte('recap_date', start)
        .lte('recap_date', end)
        .eq('soap_first_applied', true)
        .order('recap_date', { ascending: false })
        .limit(500);
      if (error) throw error;
      const flagged = await markIncentiveFlags(data || [], { strict: false });
      // Hasil setelah terapi ditagih untuk hari yang sudah lewat: terapis masih bisa mengisi sampai 23.59.
      setRows(flagged.map((r) => ({
        ...r,
        setelahKosong: r.recap_date >= MULAI_SETELAH && r.recap_date < today && !!r.soap_completed_at && r.special_type !== 'konsultasi'
          && !(r.setelah || []).some((m) => [m.setelah].flat()[0]),
      })));
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal memuat', description: err.message });
    } finally {
      setLoading(false);
    }
  }, [start, end, today, toast]);

  useEffect(() => { load(); }, [load]);

  const toggleOpen = async (r) => {
    if (open === r.id) { setOpen(null); return; }
    setOpen(r.id);
    if (!soap[r.id]) {
      const { data } = await supabase.from('medical_records').select('id, subjective, objective, assessment, plan, created_at, setelah:soap_setelah_terapi(nyeri, utama, sistolik, diastolik, temuan)').eq('daily_recap_id', r.id).order('created_at', { ascending: true });
      setSoap((prev) => ({ ...prev, [r.id]: data || [] }));
    }
  };

  const saveFlag = async () => {
    if (!flagTarget) return;
    setSaving(true);
    try {
      await flagRecapIncentive(flagTarget.id, flagTarget.zero, flagReason.trim());
      toast({ title: flagTarget.zero ? 'Insentif sesi ini dinolkan' : 'Tanda dicabut' });
      setFlagTarget(null);
      setFlagReason('');
      load();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const shown = rows.filter((r) => (!onlyZero || r._incentiveZeroed) && (!tanpaSetelah || r.setelahKosong));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1"><Label className="text-xs">Dari</Label><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-9" /></div>
        <div className="space-y-1"><Label className="text-xs">Sampai</Label><Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="h-9" /></div>
        <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" checked={onlyZero} onChange={(e) => setOnlyZero(e.target.checked)} /> Hanya insentif nol</label>
        <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" checked={tanpaSetelah} onChange={(e) => setTanpaSetelah(e.target.checked)} /> Hanya tanpa hasil setelah terapi</label>
      </div>
      <p className="text-xs text-slate-500">Tandai bila SOAP asal-asalan; jasa sesinya jadi nol.</p>
      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : (
        <div className="space-y-2">
          {shown.length === 0 && <p className="text-sm text-slate-500">Tidak ada data pada rentang ini.</p>}
          {shown.map((r) => (
            <div key={r.id} className="rounded-app border bg-white">
              <button type="button" onClick={() => toggleOpen(r)} className="w-full flex flex-wrap items-center gap-2 p-3 text-left">
                <span className="text-sm font-semibold text-slate-900">{recapName(r)}</span>
                <span className="text-xs text-slate-500">{fmtDate(r.recap_date)} · {r.therapist_name || '-'} · {r.patient_type || '-'} · {formatCurrency(r.amount || 0)}</span>
                <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
                  {r.setelahKosong && <span className="rounded-full bg-amber-100 text-amber-700 px-2 py-0.5 text-[11px] font-medium">Setelah terapi kosong</span>}
                  {r._incentiveZeroed
                    ? <span className="rounded-full bg-red-100 text-red-700 px-2 py-0.5 text-[11px] font-medium">Insentif nol · {INCENTIVE_REASON_LABELS[r._incentiveReason] || r._incentiveReason}</span>
                    : <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[11px] font-medium">Insentif utuh</span>}
                  {open === r.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>
              {open === r.id && (
                <div className="border-t p-3 space-y-3 text-sm">
                  <div className="text-xs text-slate-500">
                    SOAP selesai: {r.soap_completed_at ? fmtDateTime(r.soap_completed_at) : 'belum'} · Invoice: {r.invoice_created_at ? fmtDateTime(r.invoice_created_at) : 'belum'}
                    {r.incentive_zero_manual_reason ? ` · Tanda owner: ${r.incentive_zero_manual_reason}` : ''}
                  </div>
                  {(soap[r.id] || []).length === 0 && <p className="text-xs text-slate-500">Belum ada SOAP.</p>}
                  {(soap[r.id] || []).map((m) => (
                    <div key={m.id} className="grid gap-2 sm:grid-cols-2 text-xs">
                      {['subjective', 'objective', 'assessment', 'plan'].map((k) => (
                        <div key={k} className="rounded-app-sm bg-slate-50 p-2">
                          <div className="font-semibold uppercase text-slate-500">{k}</div>
                          <div className="whitespace-pre-wrap text-slate-800">{m[k] || '-'}</div>
                        </div>
                      ))}
                      {[m.setelah].flat()[0] && (
                        <div className="rounded-app-sm bg-slate-50 p-2 sm:col-span-2">
                          <div className="font-semibold uppercase text-slate-500">Setelah terapi</div>
                          <HasilSetelah record={m} className="text-xs" />
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="flex gap-2">
                    {r.incentive_zero_manual ? (
                      <Button size="sm" variant="outline" className="h-8" onClick={() => { setFlagReason(''); setFlagTarget({ id: r.id, zero: false }); }}>Cabut tanda</Button>
                    ) : (
                      <Button size="sm" variant="outline" className="h-8 text-red-600" onClick={() => { setFlagReason(''); setFlagTarget({ id: r.id, zero: true }); }}><Flag className="h-4 w-4 mr-1" />Tandai asal-asalan (insentif nol)</Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!flagTarget} onOpenChange={(v) => !saving && !v && setFlagTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{flagTarget?.zero ? 'Tandai SOAP asal-asalan' : 'Cabut tanda'}</DialogTitle>
            <DialogDescription>{flagTarget?.zero ? 'Jasa sesi ini jadi nol. Terapis melihat label netral.' : 'Jasa sesi ini dihitung kembali.'}</DialogDescription>
          </DialogHeader>
          {flagTarget?.zero && <Textarea value={flagReason} onChange={(e) => setFlagReason(e.target.value)} rows={3} placeholder="Alasan penilaian (wajib)" />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFlagTarget(null)} disabled={saving}>Batal</Button>
            <Button onClick={saveFlag} disabled={saving || (flagTarget?.zero && flagReason.trim().length < 3)}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const SOAP_FIELDS = [['subjective', 'Subjective'], ['objective', 'Objective'], ['assessment', 'Assessment'], ['plan', 'Plan'], ['education', 'Edukasi'], ['diagnosis', 'Diagnosa']];
// Kolom yang tidak berupa teks: cukup disebut ikut berubah.
const KOLOM_LAIN = { plan_data: 'Tindakan, latihan, atau target', pain_map: 'Lokasi nyeri', diagnosis_region: 'Bagian tubuh', lab_radiology_data: 'Lab dan radiologi' };

// Revisi SOAP oleh terapis langsung berlaku (tanpa persetujuan); owner cukup diberi tahu
// dan bisa melihat isi sebelum/sesudah di sini. Perapian massal (revised_by kosong) punya daftar sendiri
// supaya tidak menenggelamkan revisi terapis.
const SoapRevisions = () => {
  const [rows, setRows] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState(null);
  const [otomatis, setOtomatis] = useState(false);
  const [dxLabel, setDxLabel] = useState({});
  const isiKolom = (nilai, k) => (k === 'diagnosis' ? (nilai?.diagnosis || []).map((x) => dxLabel[x] || x).join(', ') : nilai?.[k] || '');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const q = supabase.from('soap_revisions').select('*');
      const { data } = await (otomatis ? q.is('revised_by', null) : q.not('revised_by', 'is', null))
        .order('created_at', { ascending: false }).limit(otomatis ? 500 : 100);
      const list = data || [];
      const ids = [...new Set(list.map((r) => r.medical_record_id).filter(Boolean))];
      const names = {};
      if (ids.length) {
        const { data: recs } = await supabase.from('medical_records').select('id, patient_id').in('id', ids);
        const pids = [...new Set((recs || []).map((m) => m.patient_id).filter(Boolean))];
        const { data: pats } = pids.length ? await supabase.from('patients').select('id, full_name').in('id', pids) : { data: [] };
        const pmap = Object.fromEntries((pats || []).map((x) => [x.id, x.full_name]));
        (recs || []).forEach((m) => { names[m.id] = pmap[m.patient_id] || null; });
      }
      const dx = [...new Set(list.flatMap((r) => [...(r.old_values?.diagnosis || []), ...(r.new_values?.diagnosis || [])]))];
      const { data: opsi } = dx.length ? await supabase.from('operational_options').select('id, label').in('id', dx) : { data: [] };
      if (cancelled) return;
      setDxLabel(Object.fromEntries((opsi || []).map((o) => [o.id, o.label])));
      setRows(list);
      setPatients(names);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [otomatis]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {[[false, 'Oleh terapis'], [true, 'Dirapikan otomatis']].map(([nilai, label]) => (
          <Button key={label} size="sm" variant={otomatis === nilai ? 'default' : 'outline'} className="h-8" aria-pressed={otomatis === nilai} onClick={() => setOtomatis(nilai)}>{label}</Button>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        {otomatis ? `${loading ? '' : `${rows.length} SOAP. `}Salinan sesi lalu yang dibuang; isi asli ada di "Sebelum & sesudah".` : 'Revisi langsung berlaku; daftar ini untuk pantauan.'}
      </p>
      {loading && <div className="py-8 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>}
      {!loading && rows.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">Belum ada revisi SOAP.</p>}
      {!loading && rows.map((r) => {
        const open = openId === r.id;
        return (
          <div key={r.id} className="rounded-app border bg-white p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">{patients[r.medical_record_id] || 'Pasien'}</span>
              <span className="text-xs text-slate-500">oleh {r.revised_by_name || '-'}</span>
              <span className="text-xs text-slate-500 ml-auto">{fmtDateTime(r.created_at)}</span>
            </div>
            <div className="text-sm text-slate-800">“{r.reason}”</div>
            {r.billing_note && <p className="rounded-app-sm bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-900">Cek tagihan: {r.billing_note}. Invoice tidak berubah.</p>}
            <Button size="sm" variant="outline" className="h-8" onClick={() => setOpenId(open ? null : r.id)}>
              {open ? <ChevronUp className="h-4 w-4 mr-1" /> : <ChevronDown className="h-4 w-4 mr-1" />}Sebelum &amp; sesudah
            </Button>
            {open && (
              <div className="space-y-2">
                {SOAP_FIELDS.filter(([k]) => isiKolom(r.old_values, k) !== isiKolom(r.new_values, k)).map(([k, label]) => (
                  <div key={k} className="grid gap-2 sm:grid-cols-2 text-xs">
                    <div className="rounded-app-sm bg-red-50 p-2"><div className="font-semibold text-red-700 mb-1">{label} (sebelum)</div><div className="whitespace-pre-wrap text-slate-700">{isiKolom(r.old_values, k) || '-'}</div></div>
                    <div className="rounded-app-sm bg-emerald-50 p-2"><div className="font-semibold text-emerald-700 mb-1">{label} (sesudah)</div><div className="whitespace-pre-wrap text-slate-700">{isiKolom(r.new_values, k) || '-'}</div></div>
                  </div>
                ))}
                {Object.keys(KOLOM_LAIN).some((k) => k in (r.new_values || {})) && (
                  <p className="text-xs text-slate-600">Ikut berubah: {Object.keys(KOLOM_LAIN).filter((k) => k in (r.new_values || {})).map((k) => KOLOM_LAIN[k]).join(', ')}.</p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

const SoapFirstOverrides = () => (
  <div className="space-y-4">
    <div>
      <h1 className="text-xl font-bold text-slate-900">Pengajuan & Audit SOAP</h1>
    </div>
    <UnpaidSessionsCard />
    <Tabs defaultValue={['queue', 'audit', 'revisions', 'lama'].includes(new URLSearchParams(window.location.search).get('tab')) ? new URLSearchParams(window.location.search).get('tab') : 'queue'}>
      <TabsList>
        <TabsTrigger value="queue">Pengajuan</TabsTrigger>
        <TabsTrigger value="audit">Audit</TabsTrigger>
        <TabsTrigger value="revisions">Revisi</TabsTrigger>
        <TabsTrigger value="lama">Lama isi</TabsTrigger>
      </TabsList>
      <TabsContent value="queue" className="mt-4"><OverrideQueue /></TabsContent>
      <TabsContent value="audit" className="mt-4"><SoapAudit /></TabsContent>
      <TabsContent value="revisions" className="mt-4"><SoapRevisions /></TabsContent>
      <TabsContent value="lama" className="mt-4"><LamaPengisianSoap /></TabsContent>
    </Tabs>
  </div>
);

export default SoapFirstOverrides;
