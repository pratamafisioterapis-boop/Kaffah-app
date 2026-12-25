import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { InfoTip } from '@/components/ui/info-tip';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { cn } from '@/lib/utils';
import { ambilPersetujuan, simpanPersetujuan, tarikPersetujuan } from '@/lib/saranSesiApi';
import { teksPerhatian } from '@/lib/saranSesi';

const FASE = ['Fase 1, nyeri 7-10', 'Fase 2, nyeri 4-6', 'Fase 3, nyeri 0-3'];
/** Isi yang diperiksa: yang sudah disetujui, atau daftar bawaan. */
const isiAwal = (d) => Object.fromEntries(d.baris.map((b) => [b.kunci, d.izin?.rencana?.[b.kunci] || b.asli]));

const Kartu = ({ d, lib, sibuk, onSetuju, onTarik }) => {
  const [buka, setBuka] = useState(false);
  const [isi, setIsi] = useState(() => isiAwal(d));
  const [kunci, setKunci] = useState(d.baris[0]?.kunci);
  const baris = d.baris.find((b) => b.kunci === kunci);
  const kini = isi[kunci];
  const berubah = JSON.stringify(isi) !== JSON.stringify(isiAwal(d));
  const adaKosong = Object.values(isi).some((r) => r.f.some((f) => !f.length));
  const ubah = (i, id) => setIsi((p) => ({ ...p, [kunci]: { ...p[kunci], f: baris.asli.f.map((asli, j) => (j !== i ? p[kunci].f[j]
    : [...new Set([...asli, ...p[kunci].f[j]])].filter((x) => (x === id ? !p[kunci].f[j].includes(id) : p[kunci].f[j].includes(x))))) } }));
  return (
    <section className="rounded-app-lg border border-slate-100 bg-white shadow-sm">
      <button type="button" aria-expanded={buka} onClick={() => setBuka((v) => !v)} className="flex min-h-[56px] w-full items-center gap-3 p-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="block break-words font-semibold text-slate-900">{d.label}</span>
          <span className="block text-xs text-slate-600">{d.usage} kunjungan{d.izin && ` · ${d.izin.approved_by_name || 'Pemilik'}, ${format(new Date(d.izin.approved_at), 'd MMM yyyy', { locale: localeId })}`}</span>
        </span>
        <Badge variant="outline" className={cn('shrink-0', d.izin ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800')}>{d.izin ? 'Disetujui' : 'Menunggu'}</Badge>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-500 transition-transform', buka && 'rotate-180')} aria-hidden="true" />
      </button>
      {buka && kini && (
        <div className="space-y-4 border-t border-slate-100 p-4">
          {d.baris.length > 1 && (
            <label className="block text-sm font-medium text-slate-700">Bagian tubuh
              <select value={kunci} onChange={(e) => setKunci(e.target.value)} className="mt-1 block h-11 w-full rounded-app border border-app-border bg-white px-3 text-sm text-slate-900 sm:max-w-xs">
                {d.baris.map((b) => <option key={b.kunci} value={b.kunci}>{b.nama.charAt(0).toUpperCase() + b.nama.slice(1)}</option>)}
              </select>
            </label>
          )}
          <div className="grid gap-4 md:grid-cols-3">
            {FASE.map((judul, i) => (
              <div key={judul} role="group" aria-label={judul}>
                <p className="mb-1 text-sm font-semibold text-slate-900">{judul}</p>
                <ul>{[...new Set([...baris.asli.f[i], ...kini.f[i]])].filter((id) => lib[id]).map((id) => {
                  const on = kini.f[i].includes(id);
                  return (
                    <li key={id}><button type="button" aria-pressed={on} onClick={() => ubah(i, id)} className="flex min-h-[44px] w-full items-start gap-2.5 py-2 text-left">
                      <span aria-hidden="true" className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2', on ? 'border-app-accent bg-app-accent text-white' : 'border-slate-400 bg-white')}>{on && <Check className="h-3.5 w-3.5" />}</span>
                      <span className="min-w-0 text-sm"><span className={cn('block break-words font-medium', on ? 'text-slate-900' : 'text-slate-500 line-through')}>{lib[id].n}</span><span className="block break-words text-slate-600">{lib[id].d}</span></span>
                    </button></li>
                  );
                })}</ul>
                {!kini.f[i].length && <p className="text-sm font-medium text-rose-700">Pilih minimal satu latihan.</p>}
              </div>
            ))}
          </div>
          {kini.c && <p className="break-words rounded-app border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{teksPerhatian(kini.c, lib)}</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            {d.izin && <Button variant="outline" disabled={sibuk} onClick={() => onTarik(d)} className="min-h-[44px]">Tarik persetujuan</Button>}
            {(!d.izin || berubah) && <Button disabled={sibuk || adaKosong} onClick={() => onSetuju(d, isi)} className="min-h-[44px]">{sibuk ? 'Menyimpan…' : d.izin ? 'Simpan perubahan' : 'Setujui saran'}</Button>}
          </div>
        </div>
      )}
    </section>
  );
};

/** Pengaturan > Saran Latihan: pemilik memeriksa isi saran per diagnosa sebelum terapis melihatnya. */
const SaranLatihanManager = () => {
  const { toast } = useToast();
  const { userDetails, user } = useAuth();
  const clinicId = userDetails?.clinic_id;
  const [data, setData] = useState(null);
  const [gagal, setGagal] = useState(false);
  const [sibuk, setSibuk] = useState('');
  const muat = () => {
    setGagal(false); setData(null);
    ambilPersetujuan(clinicId).then(setData).catch((e) => { console.error('Saran latihan', e); setGagal(true); });
  };
  useEffect(() => { if (clinicId) muat(); }, [clinicId]); // eslint-disable-line react-hooks/exhaustive-deps
  const ganti = (kunci, izin) => setData((p) => ({ ...p, daftar: p.daftar.map((d) => (d.kunci === kunci ? { ...d, izin } : d)) }));

  const setuju = async (d, rencana) => {
    setSibuk(d.kunci);
    const { data: baris, error } = await simpanPersetujuan({ clinicId, kunci: d.kunci, rencana, nama: userDetails?.full_name || userDetails?.name || user?.email || 'Pemilik' });
    setSibuk('');
    if (error) { toast({ variant: 'destructive', title: `Persetujuan ${d.label} gagal disimpan` }); return; }
    ganti(d.kunci, baris);
    toast({ title: `Saran ${d.label} tampil ke terapis` });
  };
  const tarik = async (d) => {
    setSibuk(d.kunci);
    const { error } = await tarikPersetujuan(clinicId, d.kunci);
    setSibuk('');
    if (error) { toast({ variant: 'destructive', title: `Persetujuan ${d.label} gagal ditarik` }); return; }
    ganti(d.kunci, null);
    toast({ title: `Saran ${d.label} disembunyikan dari terapis` });
  };

  const jumlah = data?.daftar.filter((d) => d.izin).length || 0;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-600">{data ? `${jumlah} dari ${data.daftar.length} disetujui` : 'Persetujuan pemilik'}</span>
        <InfoTip>Terapis hanya melihat saran untuk diagnosa yang disetujui. Pasca operasi mengikuti protokolnya sendiri.</InfoTip>
      </div>
      {gagal ? (
        <div className="space-y-3 py-10 text-center text-sm text-slate-600"><p>Saran latihan gagal dimuat.</p><Button variant="outline" onClick={muat}>Coba lagi</Button></div>
      ) : !data ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Memuat</div>
      ) : data.daftar.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-600">Belum ada diagnosa yang punya daftar latihan.</p>
      ) : (
        <div className="space-y-3">{data.daftar.map((d) => <Kartu key={`${d.kunci}:${d.izin?.approved_at || ''}`} d={d} lib={data.lib} sibuk={sibuk === d.kunci} onSetuju={setuju} onTarik={tarik} />)}</div>
      )}
    </div>
  );
};

export default SaranLatihanManager;
