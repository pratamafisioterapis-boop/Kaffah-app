import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { todayWita } from '@/lib/soapFirst';
import { ageFromIso, shortDate, safeSearch } from '@/lib/simpleMode';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar } from '@/components/simple/SimpleHome';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Plus, Search, Pencil, Trash2, Users, Send } from 'lucide-react';
import { usePortalEnabled } from '@/hooks/usePortalEnabled';
import SendClinaraDialog from '@/components/admin/patients/SendClinaraDialog';
import SimplePatientFormDialog from '@/components/simple/SimplePatientFormDialog';

// Database pasien versi sederhana: nama, tanggal lahir, nomor HP.
const SimplePatients = () => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const clinicId = userDetails?.clinic_id;
  const today = todayWita();
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const portalEnabled = usePortalEnabled();
  const [clinaraPatient, setClinaraPatient] = useState(null);

  const load = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    const { data, error } = await supabase.from('patients')
      .select('id, full_name, birth_date, phone, medical_record_number, gender, nickname, height_cm, weight_kg')
      .eq('clinic_id', clinicId).order('full_name').limit(1000);
    if (error) toast({ variant: 'destructive', title: 'Gagal memuat pasien', description: error.message });
    setPatients(data || []);
    setLoading(false);
  }, [clinicId, toast]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const q = safeSearch(search).toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => `${p.full_name} ${p.phone || ''} ${p.medical_record_number || ''}`.toLowerCase().includes(q));
  }, [patients, search]);

  const remove = async (p) => {
    if (!window.confirm(`Hapus pasien ${p.full_name}?`)) return;
    const { error } = await supabase.from('patients').delete().eq('id', p.id);
    if (error) {
      toast({ variant: 'destructive', title: 'Tidak bisa dihapus', description: 'Pasien ini sudah punya kunjungan atau catatan. ' + error.message });
      return;
    }
    setPatients((list) => list.filter((x) => x.id !== p.id));
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
            <Users className="h-5 w-5 text-app-accent" /> Pasien
          </h1>
          <p className="text-sm text-slate-500">{patients.length} pasien</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Button variant="outline" className="h-11 whitespace-nowrap rounded-2xl font-bold" onClick={() => navigate('/therapist/pasca-operasi')}>Pemantauan<span className="hidden sm:inline">&nbsp;pemulihan</span></Button>
          <Button className="h-11 whitespace-nowrap rounded-2xl font-bold" onClick={() => { setEditing(null); setShowForm(true); }}><Plus className="mr-1.5 h-4 w-4" />Pasien baru</Button>
        </div>
      </div>

      <div className="relative w-full sm:max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
        <Input className="h-12 rounded-2xl bg-white pl-8" placeholder="Cari nama atau no. HP" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>
      ) : visible.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-app-border bg-white/60 p-10 text-center text-sm text-app-muted">{patients.length === 0 ? 'Belum ada pasien.' : 'Tidak ada yang cocok.'}</div>
      ) : (
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
          {visible.map((p) => {
            const age = ageFromIso(p.birth_date, today);
            return (
              <li key={p.id} className="flex min-w-0 items-center rounded-[22px] border border-app-border bg-white pr-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => navigate(`/therapist/patients/${p.id}`)}
                  className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 p-3 text-left active:opacity-80"
                >
                  <Avatar name={p.full_name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold text-app-ink">{p.full_name}</span>
                    <span className="block truncate text-xs text-app-muted">
                      {[p.birth_date ? `${shortDate(p.birth_date)}${age != null ? ` (${age} th)` : ''}` : null, p.phone].filter(Boolean).join(' · ') || '-'}
                    </span>
                  </span>
                </button>
                <span className="flex shrink-0 items-center [&_button]:h-9 [&_button]:w-9 sm:[&_button]:h-10 sm:[&_button]:w-10">
                  {portalEnabled && (
                    <Button variant="ghost" size="icon" aria-label="Kirim link Clinara" title="Kirim link Clinara" onClick={() => setClinaraPatient(p)}><Send className="h-4 w-4 text-app-accent" /></Button>
                  )}
                  <Button variant="ghost" size="icon" aria-label="Ubah" onClick={() => { setEditing(p); setShowForm(true); }}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label="Hapus" onClick={() => remove(p)}><Trash2 className="h-4 w-4 text-slate-400" /></Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <SendClinaraDialog patient={clinaraPatient} onClose={() => setClinaraPatient(null)} />
      <SimplePatientFormDialog
        open={showForm}
        onClose={() => setShowForm(false)}
        patient={editing}
        clinicId={clinicId}
        onSaved={() => { setShowForm(false); load(); }}
      />
    </div>
  );
};

export default SimplePatients;
