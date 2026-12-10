import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { safeSearch, shortDate } from '@/lib/simpleMode';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, UserPlus } from 'lucide-react';
import SimplePatientFormDialog from '@/components/simple/SimplePatientFormDialog';

// Cari pasien klinik, atau tambah pasien baru (3 kolom). value = objek pasien terpilih.
const PatientPicker = ({ clinicId, value, onChange }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    if (value || !clinicId) return undefined;
    let alive = true;
    const t = setTimeout(async () => {
      setLoading(true);
      let q = supabase.from('patients').select('id, full_name, birth_date, phone, medical_record_number, gender, nickname, height_cm, weight_kg')
        .eq('clinic_id', clinicId).eq('status', 'aktif').order('full_name').limit(15);
      const s = safeSearch(query);
      if (s) q = q.or(`full_name.ilike.%${s}%,medical_record_number.ilike.%${s}%`);
      const { data } = await q;
      if (alive) { setResults(data || []); setLoading(false); }
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [query, clinicId, value]);

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-app-sm border border-slate-200 px-3 py-2 text-sm">
        <span><b>{value.full_name}</b>{value.birth_date ? ` · ${shortDate(value.birth_date)}` : ''}</span>
        <button type="button" className="text-xs text-app-accent underline" onClick={() => onChange(null)}>Ganti</button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-8" placeholder="Cari nama pasien" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Button type="button" variant="outline" onClick={() => setShowNew(true)}>
          <UserPlus className="mr-2 h-4 w-4" />Baru
        </Button>
      </div>
      <div className="max-h-44 overflow-y-auto rounded-app-sm border border-slate-200 divide-y">
        {loading && <div className="p-2 text-sm text-slate-500">Mencari…</div>}
        {!loading && results.length === 0 && <div className="p-2 text-sm text-slate-500">Tidak ada pasien. Klik "Baru" untuk menambah.</div>}
        {results.map((p) => (
          <button key={p.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-app-soft" onClick={() => onChange(p)}>
            {p.full_name}{p.birth_date ? <span className="text-slate-400"> · {shortDate(p.birth_date)}</span> : null}
          </button>
        ))}
      </div>
      <SimplePatientFormDialog
        open={showNew}
        onClose={() => setShowNew(false)}
        clinicId={clinicId}
        onSaved={(p) => { setShowNew(false); onChange(p); }}
      />
    </div>
  );
};

export default PatientPicker;
