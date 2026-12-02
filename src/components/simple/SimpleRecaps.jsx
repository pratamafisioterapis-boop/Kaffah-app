import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { todayWita } from '@/lib/soapFirst';
import { dayLabel, diagnosisText, safeSearch, addDaysIso } from '@/lib/simpleMode';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Search, FileText, Pencil } from 'lucide-react';
import { EditDiagnosisDialog } from '@/components/simple/SimpleSchedule';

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
  const [editRow, setEditRow] = useState(null);

  const load = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    const { data, error } = await supabase.from('daily_recaps')
      .select('id, recap_date, patient_id, diagnosis')
      .eq('clinic_id', clinicId).gte('recap_date', from).lte('recap_date', to)
      .order('recap_date', { ascending: false }).limit(1000);
    if (error) { toast({ variant: 'destructive', title: 'Gagal memuat', description: error.message }); setLoading(false); return; }
    setRows(data || []);
    const ids = [...new Set((data || []).map((r) => r.patient_id).filter(Boolean))];
    if (ids.length) {
      const { data: ps } = await supabase.from('patients').select('id, full_name').in('id', ids);
      setPatientsById(Object.fromEntries((ps || []).map((p) => [p.id, p])));
    } else {
      setPatientsById({});
    }
    setLoading(false);
  }, [clinicId, from, to, toast]);

  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const q = safeSearch(search).toLowerCase();
    const map = new Map();
    rows.forEach((r) => {
      const name = patientsById[r.patient_id]?.full_name || 'Pasien';
      if (q && !`${name} ${diagnosisText(r.diagnosis)}`.toLowerCase().includes(q)) return;
      if (!map.has(r.recap_date)) map.set(r.recap_date, []);
      map.get(r.recap_date).push({ ...r, name });
    });
    return [...map.entries()];
  }, [rows, patientsById, search]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
          <FileText className="h-5 w-5 text-app-accent" /> Daily Recaps
        </h1>
        <p className="text-sm text-slate-500">Daftar pasien dan diagnosa per hari.</p>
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
                    <span className="text-slate-500"> · {diagnosisText(r.diagnosis) || <span className="text-slate-400">diagnosa belum diisi</span>}</span>
                  </div>
                  <Button variant="ghost" size="icon" aria-label="Ubah diagnosa" onClick={() => setEditRow(r)}><Pencil className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}

      <EditDiagnosisDialog
        row={editRow}
        patientName={editRow?.name}
        onClose={() => setEditRow(null)}
        onSaved={() => { setEditRow(null); load(); }}
      />
    </div>
  );
};

export default SimpleRecaps;
