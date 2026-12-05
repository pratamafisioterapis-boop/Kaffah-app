import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { todayWita } from '@/lib/soapFirst';
import { ageFromIso, shortDate, safeSearch } from '@/lib/simpleMode';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table, TableHeader, TableRow, TableHead, TableBody, TableCell,
} from '@/components/ui/table';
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
      .select('id, full_name, birth_date, phone, medical_record_number')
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
            <Users className="h-5 w-5 text-app-accent" /> Pasien
          </h1>
          <p className="text-sm text-slate-500">{patients.length} pasien</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate('/therapist/pasca-operasi')}>Pemantauan pemulihan</Button>
          <Button onClick={() => { setEditing(null); setShowForm(true); }}><Plus className="mr-2 h-4 w-4" />Pasien baru</Button>
        </div>
      </div>

      <div className="relative w-full max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
        <Input className="pl-8" placeholder="Cari nama atau no. HP" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card className="overflow-x-auto">
        {loading ? (
          <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">{patients.length === 0 ? 'Belum ada pasien.' : 'Tidak ada yang cocok.'}</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>Nama</TableHead><TableHead>Tanggal lahir</TableHead><TableHead>No. HP</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((p) => {
                const age = ageFromIso(p.birth_date, today);
                return (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => navigate(`/therapist/patients/${p.id}`)}>
                    <TableCell className="font-medium">{p.full_name}</TableCell>
                    <TableCell>{p.birth_date ? `${shortDate(p.birth_date)}${age != null ? ` (${age} th)` : ''}` : <span className="text-slate-400">-</span>}</TableCell>
                    <TableCell>{p.phone || <span className="text-slate-400">-</span>}</TableCell>
                    <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      {portalEnabled && (
                        <Button variant="ghost" size="icon" aria-label="Kirim link Clinara" title="Kirim link Clinara" onClick={() => setClinaraPatient(p)}><Send className="h-4 w-4 text-green-600" /></Button>
                      )}
                      <Button variant="ghost" size="icon" aria-label="Ubah" onClick={() => { setEditing(p); setShowForm(true); }}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" aria-label="Hapus" onClick={() => remove(p)}><Trash2 className="h-4 w-4 text-slate-400" /></Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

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
