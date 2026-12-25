import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InfoTip } from '@/components/ui/info-tip';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/customSupabaseClient';
import { getCachedClinicId } from '@/lib/api';
import { clinicWallToDate, clinicYmdOffset } from '@/lib/clinicTime';
import { ringkasLama, teksLama } from '@/lib/analisaLamaSoap';

const RENTANG = [7, 30, 90];
const HALAMAN = 1000;

const ambil = async (hari) => {
  const { data: sesi } = await supabase.auth.getSession();
  const clinicId = await getCachedClinicId(sesi?.session?.user?.id);
  const sejak = clinicWallToDate(clinicYmdOffset(1 - hari)).toISOString();
  const rows = [];
  for (let awal = 0; ; awal += HALAMAN) {
    const { data, error } = await supabase.from('soap_fill_times')
      .select('medical_record_id, visit_kind, active_seconds, saved_at, medical_records(daily_recaps!medical_records_daily_recap_fkey(therapist_id, physiotherapists!daily_recaps_therapist_id_fkey(name)))')
      .eq('clinic_id', clinicId).gte('saved_at', sejak)
      .order('saved_at', { ascending: false }).order('medical_record_id').range(awal, awal + HALAMAN - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < HALAMAN) break;
  }
  return rows.map((r) => {
    const recap = r.medical_records?.daily_recaps;
    return { jenis: r.visit_kind, detik: r.active_seconds, disimpan: r.saved_at, terapisId: recap?.therapist_id || null, terapis: recap?.physiotherapists?.name || '' };
  });
};

const Kartu = ({ judul, children }) => (
  <section aria-label={judul} className="rounded-app-lg border border-slate-200 bg-white p-4 shadow-sm">
    <h2 className="mb-3 text-base font-semibold text-slate-900">{judul}</h2>
    {children}
  </section>
);

const Baris = ({ daftar }) => {
  const maks = Math.max(...daftar.map((d) => d.tengah), 1);
  return (
    <ul className="space-y-3">
      {daftar.map((d) => (
        <li key={d.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words text-slate-800">{d.label}</span>
            <span className="shrink-0 tabular-nums"><strong className="font-semibold text-slate-900">{teksLama(d.tengah)}</strong> <span className="text-xs text-slate-500">· {d.jumlah} SOAP</span></span>
          </div>
          <div className="mt-1 h-2" aria-hidden="true"><div className="h-full min-w-[2px] rounded-r bg-app-accent" style={{ width: `${(d.tengah / maks) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
};

const Pilihan = ({ label, daftar, nilai, onPilih }) => (
  <div data-kchips="" role="group" aria-label={label} className="flex flex-wrap gap-2">
    {daftar.map((o) => (
      <button key={o.key} type="button" aria-pressed={nilai === o.key} onClick={() => onPilih(o.key)}
        className={cn('min-h-[40px] rounded-full border px-4 text-sm font-medium', nilai === o.key ? 'border-app-accent bg-app-accent text-white' : 'border-slate-200 bg-white text-slate-700')}>{o.label}</button>
    ))}
  </div>
);

/** Lama terapis mengisi SOAP: per jenis kunjungan, per minggu, dan per terapis. Hanya owner. berjudul: halaman sendiri, bukan tab. */
const LamaPengisianSoap = ({ berjudul = false }) => {
  const [hari, setHari] = useState(30);
  const [jenis, setJenis] = useState('');
  const [rows, setRows] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [ulang, setUlang] = useState(0);
  const cobaLagi = useCallback(() => setUlang((n) => n + 1), []);

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    setGagal(false);
    ambil(hari)
      .then((d) => { if (!batal) { setRows(d); setJenis((j) => (d.some((r) => r.jenis === j) ? j : '')); } })
      .catch(() => { if (!batal) setGagal(true); })
      .finally(() => { if (!batal) setMemuat(false); });
    return () => { batal = true; };
  }, [hari, ulang]);

  const r = useMemo(() => ringkasLama(rows || [], jenis), [rows, jenis]);

  return (
    <div className="space-y-4">
      {berjudul && <h1 className="text-xl font-bold text-slate-900">Lama Pengisian SOAP</h1>}
      <Pilihan label="Rentang waktu" daftar={RENTANG.map((h) => ({ key: h, label: `${h} hari` }))} nilai={hari} onPilih={setHari} />
      {memuat ? (
        <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>
      ) : gagal ? (
        <div className="space-y-3 py-8 text-center text-sm text-slate-600"><p>Lama pengisian gagal dimuat.</p><Button variant="outline" className="h-10" onClick={cobaLagi}>Coba lagi</Button></div>
      ) : !rows?.length ? (
        <div className="py-10 text-center text-sm text-slate-500"><Clock className="mx-auto mb-3 h-12 w-12 text-slate-300" aria-hidden="true" /><p>Belum ada SOAP yang tercatat lamanya di rentang ini.</p></div>
      ) : (
        <>
          <Kartu judul="Per jenis kunjungan"><Baris daftar={r.perJenis} /></Kartu>
          {r.perJenis.length > 1 && <Pilihan label="Jenis kunjungan" daftar={[{ key: '', label: 'Semua kunjungan' }, ...r.perJenis]} nilai={jenis} onPilih={setJenis} />}
          <section aria-label="Nilai tengah" className="rounded-app-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-sm text-slate-600">Nilai tengah
              <InfoTip label="Cara menghitung">Separuh SOAP lebih cepat dari angka ini, separuh lebih lama. Hanya dihitung saat form dipakai; jeda lebih dari 1 menit tidak ikut.</InfoTip>
            </div>
            <div className="mt-1 text-3xl font-bold text-slate-900">{teksLama(r.tengah)}</div>
            <div className="mt-1 text-sm text-slate-500">{r.jumlah} SOAP</div>
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <Kartu judul="Per minggu"><Baris daftar={r.perMinggu} /></Kartu>
            {r.perTerapis.length > 0 && <Kartu judul="Per terapis"><Baris daftar={r.perTerapis} /></Kartu>}
          </div>
        </>
      )}
    </div>
  );
};

export default LamaPengisianSoap;
