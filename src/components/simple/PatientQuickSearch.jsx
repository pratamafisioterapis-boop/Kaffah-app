import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import { safeSearch } from '@/lib/simpleMode';
import { searchPatientsWith } from '@/lib/patientSearch';
import { Input } from '@/components/ui/input';
import { Search, Loader2 } from 'lucide-react';

// Pencarian cepat pasien di Beranda: ketik nama / no. RM / no. HP, ketuk hasil untuk membuka profil.
const PatientQuickSearch = ({ clinicId }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const term = safeSearch(query);

  useEffect(() => {
    if (!clinicId || term.length < 2) { setResults([]); return undefined; }
    let alive = true;
    setLoading(true);
    const t = setTimeout(async () => {
      const { data } = await searchPatientsWith(term, (orFilter) => supabase.from('patients')
        .select('id, full_name, medical_record_number, phone')
        .eq('clinic_id', clinicId)
        .or(orFilter)
        .order('full_name').limit(8));
      if (alive) { setResults(data || []); setLoading(false); }
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [term, clinicId]);

  return (
    <div className="relative">
      <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
      <Input className="h-11 pl-9 text-base" placeholder="Cari pasien (nama, no. RM, no. HP)" value={query}
        onChange={(e) => setQuery(e.target.value)} aria-label="Cari pasien" />
      {term.length >= 2 && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-app border bg-white shadow-lg">
          {loading ? (
            <div className="flex justify-center p-3"><Loader2 className="h-4 w-4 animate-spin text-app-accent" /></div>
          ) : results.length === 0 ? (
            <div className="p-3 text-sm text-slate-500">Tidak ada yang cocok.</div>
          ) : results.map((p) => (
            <button key={p.id} type="button" className="flex w-full items-center justify-between px-3 py-3 text-left text-sm hover:bg-slate-50"
              onClick={() => navigate(`/therapist/patients/${p.id}`)}>
              <span className="font-medium text-slate-800">{p.full_name}</span>
              <span className="text-xs text-slate-500">{p.medical_record_number || p.phone || ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default PatientQuickSearch;
