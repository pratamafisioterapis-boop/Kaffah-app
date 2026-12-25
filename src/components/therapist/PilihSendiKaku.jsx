import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SENDI, SISI } from '@/lib/sendiKaku';

const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Sendi dan sisi untuk diagnosa "Joint stiffness". value: [{ sendi, sisi }]. */
const PilihSendiKaku = ({ value, onChange, disabled = false, beda = [], className = '' }) => {
  const toggle = (id) => onChange(value.some((x) => x.sendi === id)
    ? value.filter((x) => x.sendi !== id)
    : SENDI.filter((s) => s.id === id || value.some((x) => x.sendi === s.id)).map((s) => value.find((x) => x.sendi === s.id) || { sendi: s.id, sisi: null }));
  const setSisi = (id, sisi) => onChange(value.map((x) => (x.sendi === id ? { ...x, sisi } : x)));
  const berSisi = value.map((x) => ({ ...x, info: SENDI.find((s) => s.id === x.sendi) })).filter((x) => !x.info.tengah);

  return (
    <div id="soap-sendi-kaku" className={cn('scroll-mt-16 border-b bg-white', className)}>
      <div id="label-sendi-kaku" className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
        Sendi yang kaku <span className="text-red-500">*</span>
      </div>
      <div role="group" aria-labelledby="label-sendi-kaku" className="flex flex-wrap gap-2">
        {SENDI.map((s) => {
          const on = value.some((x) => x.sendi === s.id);
          return (
            <button
              key={s.id}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              onClick={() => toggle(s.id)}
              className={cn('min-h-[40px] rounded-full border px-4 text-sm font-semibold disabled:opacity-60', on ? 'border-app-accent bg-app-soft text-app-accent' : 'border-[#D5E1E2] bg-white text-slate-700')}
            >
              {besar(s.nama)}
            </button>
          );
        })}
      </div>
      {berSisi.length > 0 && (
        <div className="mt-4 space-y-2">
          {berSisi.map((x) => (
            <div key={x.sendi} className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="w-full text-sm font-semibold text-slate-700 sm:w-40">Sisi {x.info.nama}</span>
              <div role="group" aria-label={`Sisi ${x.info.nama}`} className="flex w-full max-w-sm overflow-hidden rounded-[10px] border border-[#D5E1E2] sm:w-auto sm:flex-1">
                {SISI.map(([key, label], i) => (
                  <button
                    key={key}
                    type="button"
                    disabled={disabled}
                    aria-pressed={x.sisi === key}
                    onClick={() => setSisi(x.sendi, key)}
                    className={cn('min-h-[40px] flex-1 px-2 text-sm font-semibold disabled:opacity-60', i > 0 && 'border-l border-[#D5E1E2]', x.sisi === key ? 'bg-app-accent text-white' : 'bg-white text-slate-700')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {beda.length > 0 && (
        <p role="status" className="mt-4 flex gap-2 rounded-app bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>SOAP masih menyebut sendi {beda.join(', ')}. Sesuaikan teksnya.</span>
        </p>
      )}
    </div>
  );
};

export default PilihSendiKaku;
