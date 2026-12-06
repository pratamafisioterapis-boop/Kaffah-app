import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { todayWita } from '@/lib/soapFirst';
import { dayLabel, diagnosisLabelText, collectDiagnosisIds, safeSearch, addDaysIso } from '@/lib/simpleMode';
import { loadDiagnosisLabels } from '@/lib/simpleDiagnosis';
import { cleanProcedureName } from '@/lib/postop';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Search, FileText } from 'lucide-react';

const LATERALITY_ID = { left: 'kiri', right: 'kanan', bilateral: 'kedua sisi' };

// Daily Recaps versi sederhana: hanya daftar pasien per hari dan diagnosanya.
const SimpleRecaps = () => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const clinicId = userDetails?.clinic_id;
  const today = todayWita();
  const [from, setFrom] = useState(addDaysIso(today, -30));
  const [to, setTo] = useState(today);
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [patientsById, setPatientsById] = useState({});
  const [loading, setLoading] = useState(true);
  const [labelById, setLabelById] = useState({});
  const [caseByPatient, setCaseByPatient] = useState({}); // klinik sport medicine: nama kasus aktif sebagai diagnosa

  const load = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    const { data, error } = await supabase.from('daily_recaps')
      .select('id, recap_date, patient_id, diagnosis')
      .eq('clinic_id', clinicId).gte('recap_date', from).lte('recap_date', to)
      .order('recap_date', { ascending: false }).limit(1000);
    if (error) { toast({ variant: 'destructive', title: 'Gagal memuat', description: error.message }); setLoading(false); return; }
    setRows(data || []);
    loadDiagnosisLabels(collectDiagnosisIds(data)).then(setLabelById);
    const ids = [...new Set((data || []).map((r) => r.patient_id).filter(Boolean))];
    if (ids.length) {
      const { data: ps } = await supabase.from('patients').select('id, full_name').in('id', ids);
      setPatientsById(Object.fromEntries((ps || []).map((p) => [p.id, p])));
      // Terapis sport medicine tidak memakai SOAP, jadi diagnosanya adalah nama kasus pemulihan yang aktif.
      const { data: eps } = await supabase.from('postop_episodes')
        .select('patient_id, procedure_name, laterality, surgery_date')
        .eq('clinic_id', clinicId).eq('status', 'active').in('patient_id', ids).order('surgery_date', { ascending: false });
      const map = {};
      (eps || []).forEach((e) => {
        const side = LATERALITY_ID[e.laterality];
        const label = `${cleanProcedureName(e.procedure_name)}${side ? ` (${side})` : ''}`;
        if (!map[e.patient_id]) map[e.patient_id] = [];
        if (label && !map[e.patient_id].includes(label)) map[e.patient_id].push(label);
      });
      setCaseByPatient(map);
    } else {
      setPatientsById({});
      setCaseByPatient({});
    }
    setLoading(false);
  }, [clinicId, from, to, toast]);

  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const q = safeSearch(search).toLowerCase();
    const map = new Map();
    rows.forEach((r) => {
      const name = patientsById[r.patient_id]?.full_name || 'Pasien';
      const dx = diagnosisLabelText(r.diagnosis, labelById) || (caseByPatient[r.patient_id] || []).join(', ');
      if (q && !`${name} ${dx}`.toLowerCase().includes(q)) return;
      if (!map.has(r.recap_date)) map.set(r.recap_date, []);
      map.get(r.recap_date).push({ ...r, name, dx });
    });
    return [...map.entries()];
  }, [rows, patientsById, search, labelById, caseByPatient]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
          <FileText className="h-5 w-5 text-app-accent" /> Daily Recaps
        </h1>
        <p className="text-sm text-slate-500">Daftar pasien dan diagnosa per hari. Diagnosa dari SOAP, atau nama kasus pemulihan yang aktif.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" className="w-40" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <span className="text-slate-400">s/d</span>
        <Input type="date" className="w-40" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-8 w-56" placeholder="Cari pasien / diagnosa" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>
      ) : groups.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">Tidak ada kunjungan pada rentang ini.</Card>
      ) : (
        groups.map(([d, list]) => (
          <Card key={d}>
            <div className="border-b px-4 py-2 text-sm font-semibold text-slate-700">
              {dayLabel(d)} <span className="font-normal text-slate-400">· {list.length} pasien</span>
            </div>
            <ul className="divide-y">
              {list.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <span className="font-medium text-slate-800">{r.name}</span>
                    <span className="text-slate-500"> · {r.dx || <span className="text-slate-400">belum ada diagnosa</span>}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}

    </div>
  );
};

export default SimpleRecaps;
