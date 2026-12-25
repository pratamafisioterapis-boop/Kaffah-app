import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, History, Loader2, Repeat2 } from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/customSupabaseClient';
import { keadaanLalu, masihBermasalah, ringkasTemuan } from '@/lib/temuanSoap';
import { previousVas } from '@/components/therapist/ObjectiveProgressUpdate';
import { nrsFromSubjective } from '@/lib/soapDictation';

const hari = (v) => { try { return format(new Date(v), 'd MMM yyyy', { locale: localeId }); } catch { return ''; } };

export const JENIS = {
  lanjutan: { judul: 'Lanjutan', ket: 'Diagnosa sama', terpilih: 'Lanjutan, diagnosa sama' },
  tambah: { judul: 'Sama + keluhan baru', ket: 'Tambah satu diagnosa', terpilih: 'Diagnosa sama, ditambah keluhan baru' },
  kambuh: { judul: 'Keluhan lama kambuh', ket: 'Pernah ditangani', terpilih: 'Keluhan lama kambuh' },
  baru: { judul: 'Keluhan baru', ket: 'Diisi dari awal', terpilih: 'Keluhan baru, diisi dari awal' },
};

/** Empat pilihan di awal SOAP pasien yang sudah pernah diterapi (Kaffah). kambuh: [{ diagnosa, label, tanggal, recordId }]. */
export const JenisKunjungan = ({ tanggal, diagnosisLabels, jenis, kambuh = [], tambahMati = '', onPilih, onReset, onOpenHistory }) => {
  const [daftar, setDaftar] = useState(false);
  if (jenis) {
    return (
      <div className="flex items-center gap-2 border-b border-slate-100 bg-app-soft/40 px-4 py-1.5 text-sm text-slate-700">
        <Repeat2 className="h-4 w-4 shrink-0 text-app-accent" aria-hidden="true" />
        <p className="min-w-0 flex-1 leading-snug">{JENIS[jenis].terpilih}</p>
        <button type="button" onClick={() => { setDaftar(false); onReset(); }} className="min-h-[44px] shrink-0 rounded-full px-3 text-sm font-semibold text-app-accent-hover hover:bg-white">Ubah</button>
      </div>
    );
  }
  const pilihan = [
    ['lanjutan'],
    ['tambah', tambahMati],
    ...(kambuh.length ? [['kambuh']] : []),
    ['baru'],
  ];
  return (
    <section aria-label="Jenis kunjungan" className="border-b border-slate-100 bg-white px-4 py-4 sm:px-6">
      <h3 className="text-base font-bold leading-snug text-slate-900">Jenis kunjungan</h3>
      <p className="mt-0.5 text-sm text-slate-500">Terakhir {hari(tanggal)}: {diagnosisLabels.join(', ')}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {pilihan.map(([key, mati]) => (
          <button
            key={key}
            type="button"
            disabled={!!mati}
            aria-expanded={key === 'kambuh' ? daftar : undefined}
            onClick={() => (key === 'kambuh' ? setDaftar((v) => !v) : onPilih(key))}
            className={cn(
              'min-h-[60px] rounded-app border px-3 py-2 text-left transition-colors active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60',
              key === 'lanjutan' || (key === 'kambuh' && daftar) ? 'border-app-accent bg-app-soft' : 'border-slate-300 bg-white hover:bg-slate-50',
            )}
          >
            <span className="block text-[15px] font-semibold leading-tight text-slate-900">{JENIS[key].judul}</span>
            <span className="mt-0.5 block text-xs text-slate-500">{mati || JENIS[key].ket}</span>
          </button>
        ))}
      </div>
      {daftar && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-app border border-slate-200" aria-label="Keluhan yang pernah ditangani">
          {kambuh.map((k) => (
            <li key={k.diagnosa}>
              <button type="button" onClick={() => onPilih('kambuh', k)} className="flex min-h-[48px] w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50">
                <span className="min-w-0 flex-1 text-[15px] font-medium text-slate-900">{k.label}</span>
                <span className="shrink-0 text-xs text-slate-500">{hari(k.tanggal)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onOpenHistory} className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-app-accent-hover">
        <History className="h-4 w-4" aria-hidden="true" /> Riwayat SOAP
      </button>
    </section>
  );
};

/** Data episode terakhir untuk diagnosa yang pernah ditangani. Hanya pembanding: tidak ada yang tersalin kecuali Plan bila ditekan. */
export const AcuanLama = ({ label, recordId, tanggal, sesi, onRecord, onPakaiPlan, planDipakai, disabled }) => {
  const [rec, setRec] = useState(null);
  const [buka, setBuka] = useState(false);
  useEffect(() => {
    let alive = true;
    setRec(null);
    supabase.from('medical_records').select('id, subjective, objective, plan, plan_data, diagnosis_region, created_at').eq('id', recordId).maybeSingle()
      .then(({ data }) => { if (alive && data) { setRec(data); onRecord?.(data); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId]);
  const nyeri = rec ? (previousVas(rec.objective) ?? nrsFromSubjective(rec.subjective)) : null;
  const temuan = rec ? keadaanLalu([rec]).temuan.filter(masihBermasalah) : [];
  const adaPlan = !!(rec?.plan_data || String(rec?.plan || '').trim());
  return (
    <section aria-label={`Data lama ${label}`} className="border-b border-slate-100 bg-white px-4 py-3 sm:px-6">
      <button type="button" aria-expanded={buka} onClick={() => setBuka((v) => !v)} className="flex min-h-[44px] w-full items-center gap-2 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900">{label} pernah ditangani</span>
          <span className="block text-xs text-slate-500">Terakhir {hari(tanggal)}, {sesi} sesi{nyeri !== null ? `, nyeri ${nyeri}/10` : ''}</span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-500 transition-transform', buka && 'rotate-180')} aria-hidden="true" />
      </button>
      {buka && !rec && <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-label="Memuat" />}
      {buka && rec && (
        <div className="mt-1 space-y-2 text-sm leading-snug text-slate-700">
          {temuan.length > 0
            ? <ul className="space-y-1">{temuan.slice(0, 8).map((t) => <li key={t.key} className="flex justify-between gap-3"><span className="min-w-0">{t.label}</span><strong className="shrink-0 font-semibold">{ringkasTemuan(t)}</strong></li>)}</ul>
            : <p className="text-slate-500">Tidak ada temuan yang masih bermasalah.</p>}
          {String(rec.plan || '').trim() && <p className="whitespace-pre-line rounded-app bg-slate-50 px-3 py-2">{rec.plan.trim()}</p>}
        </div>
      )}
      {adaPlan && (
        <button type="button" disabled={disabled || planDipakai} onClick={() => onPakaiPlan(rec)} className="mt-1 min-h-[44px] w-full rounded-app border border-app-accent bg-white px-4 text-sm font-semibold text-app-accent-hover hover:bg-app-soft disabled:border-slate-200 disabled:text-slate-500">
          {planDipakai ? 'Plan lama sudah masuk, sesuaikan di Plan' : 'Pakai Plan ini'}
        </button>
      )}
    </section>
  );
};
