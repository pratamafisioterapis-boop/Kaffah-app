import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Dumbbell, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import BilahHalaman from '@/components/shared/BilahHalaman';
import { shortDate } from '@/lib/simpleMode';
import { listHomeProgramPatients } from '@/lib/homeProgram';

const SARING = [{ nilai: 'all', label: 'Semua' }, { nilai: 'aktif', label: 'Ada program' }, { nilai: 'tanpa', label: 'Belum ada program' }];
const punyaProgram = (p) => p.exercise_count > 0 && !p.expired;

const statusOf = (p) => {
  if (punyaProgram(p)) return { variant: 'success', text: `${p.exercise_count} latihan` };
  if (p.expired) return { variant: 'warning', text: 'Program berakhir' };
  return { variant: 'secondary', text: 'Belum ada program' };
};

// Daftar pasien yang pernah ditangani terapis; diketuk untuk mengatur home program tanpa perlu ada sesi.
const HomeProgramPage = ({ therapist }) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [cari, setCari] = useState('');
  const [saring, setSaring] = useState('all');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [ulang, setUlang] = useState(0);
  const pertama = useRef(true);

  useEffect(() => {
    if (!therapist?.id) return undefined;
    let alive = true;
    setLoading(true);
    const t = setTimeout(async () => {
      const { data, error } = await listHomeProgramPatients(therapist.id, cari.trim());
      if (!alive) return;
      setLoading(false);
      setFailed(!!error);
      if (error) { toast({ variant: 'destructive', title: 'Daftar pasien gagal dimuat', description: error.message }); return; }
      setRows(data);
    }, pertama.current ? 0 : 300);
    pertama.current = false;
    return () => { alive = false; clearTimeout(t); };
  }, [therapist?.id, cari, ulang, toast]);

  const shown = rows.filter((p) => saring === 'all' || punyaProgram(p) === (saring === 'aktif'));

  return (
    <div className="space-y-4">
      <BilahHalaman
        cari={{ label: 'Cari nama atau No. RM', nilai: cari, onUbah: setCari }}
        saring={[{ label: 'Program', nilai: saring, awal: 'all', onUbah: setSaring, pilihan: SARING }]}
      />
      {loading && rows.length === 0 ? (
        <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-app-accent" /></div>
      ) : failed && rows.length === 0 ? (
        <div className="rounded-app-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          <p>Daftar pasien gagal dimuat.</p>
          <Button variant="outline" className="mt-4 h-10" onClick={() => setUlang((n) => n + 1)}>Coba lagi</Button>
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-app-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          <Dumbbell className="mx-auto mb-2 h-12 w-12 text-slate-300" aria-hidden="true" />
          {cari.trim() || saring !== 'all' ? 'Tidak ada pasien yang cocok' : 'Belum ada pasien yang Anda tangani'}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-4 xl:grid-cols-3" aria-busy={loading}>
          {shown.map((p) => {
            const s = statusOf(p);
            return (
              <li key={p.id} className="min-w-0">
                <button type="button" onClick={() => navigate(`/therapist/home-program/${p.id}`)}
                  className="flex h-full w-full items-center gap-2 rounded-app-lg border border-slate-200 bg-white p-4 text-left shadow-sm">
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block break-words text-sm font-semibold text-slate-900">{p.full_name}</span>
                    <span className="block text-xs text-slate-500">{[p.medical_record_number, `Terapi terakhir ${shortDate(p.last_visit)}`].filter(Boolean).join(' · ')}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
                      <Badge variant={s.variant}>{s.text}</Badge>
                      {punyaProgram(p) && (
                        <span className="text-xs text-slate-500">
                          {[p.end_date && `sampai ${shortDate(p.end_date)}`, p.last_done ? `dikerjakan ${shortDate(p.last_done)}` : 'belum dikerjakan'].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default HomeProgramPage;
