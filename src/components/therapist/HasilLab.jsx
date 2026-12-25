import React from 'react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BAGIAN_LAB, bukaBerkasLab } from '@/components/therapist/LabRadiologyUpload';

export const adaLab = (lab) => BAGIAN_LAB.some((s) => lab?.[s.key]?.files?.length || String(lab?.[s.key]?.note || '').trim());

/** Lab dan rontgen, baca saja. catatan: [{ id, created_at, lab_radiology_data }] */
const HasilLab = ({ catatan, tanggal = true, className }) => {
  const isi = (catatan || []).filter((r) => adaLab(r?.lab_radiology_data));
  if (!isi.length) return null;
  return (
    <ul className={cn('space-y-3 text-sm text-slate-800', className)}>
      {isi.map((r) => (
        <li key={r.id} className="space-y-1.5">
          {tanggal && <p className="font-semibold text-slate-900">{format(new Date(r.created_at), 'd MMM yyyy', { locale: localeId })}</p>}
          {BAGIAN_LAB.map((s) => {
            const x = r.lab_radiology_data?.[s.key], ket = String(x?.note || '').trim();
            if (!ket && !x?.files?.length) return null;
            return (
              <div key={s.key} className="space-y-1">
                {ket && <p className="whitespace-pre-wrap break-words">{s.label}: {ket}</p>}
                {(x.files || []).map((f) => (
                  <button key={f.path} type="button" onClick={(e) => { e.stopPropagation(); bukaBerkasLab(f.path); }} className="flex min-h-[40px] max-w-full items-center gap-2 text-left text-app-accent-hover underline">
                    <FileText className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0 break-all">{ket ? f.name : `${s.label}: ${f.name}`}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </li>
      ))}
    </ul>
  );
};

export default HasilLab;
