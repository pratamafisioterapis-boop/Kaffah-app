import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { rupiah } from '@/utils/jasaFisio/hitung';

const format = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('id-ID'));

// Isian rupiah: titik ribuan muncul saat diketik. Kosong = null, bukan 0.
export const InputRp = ({ value, onChange, placeholder = '0', minus = false, className, ...props }) => {
  const [teks, setTeks] = useState(format(value));
  useEffect(() => { setTeks((t) => (t === '-' ? t : format(value))); }, [value]);
  const ubah = (e) => {
    const negatif = minus && e.target.value.trim().startsWith('-');
    const angka = e.target.value.replace(/\D/g, '');
    if (!angka) { setTeks(negatif ? '-' : ''); onChange(null); return; }
    const v = Number(angka) * (negatif ? -1 : 1);
    setTeks(format(v));
    onChange(v);
  };
  return (
    <input
      type="text"
      inputMode={minus ? 'text' : 'numeric'}
      autoComplete="off"
      value={teks}
      onChange={ubah}
      onBlur={() => setTeks(format(value))}
      placeholder={placeholder}
      className={cn(
        'h-9 w-full min-w-[128px] rounded-app-sm border border-app-border bg-white px-2.5 text-right text-sm tabular-nums text-app-ink',
        'placeholder:text-slate-400 focus:outline-none focus:border-app-accent focus:ring-2 focus:ring-app-accent/25',
        className
      )}
      {...props}
    />
  );
};

// Isian yang bisa terisi sendiri dari PDF. Yang diketik mengalahkan PDF, dan
// angka PDF tetap terlihat supaya bisa dikembalikan.
export const IsianPdf = ({ kunci, isi, pdf, kira = {}, onChange, label }) => {
  const perkiraan = (pdf[kunci] ?? null) === null;
  const dariPdf = pdf[kunci] ?? kira[kunci] ?? null;
  const ketik = isi[kunci] ?? null;
  const beda = ketik !== null && dariPdf !== null && Math.abs(ketik - dariPdf) > 2;
  return (
    <div>
      <InputRp aria-label={label} value={ketik ?? (dariPdf === null ? null : Math.round(dariPdf))} onChange={(v) => onChange(kunci, v)} />
      {dariPdf !== null && (
        <p className="mt-1 text-right text-[11px] leading-tight text-app-muted">
          {beda ? (
            <>
              {perkiraan ? 'Perkiraan' : 'PDF'} {rupiah(dariPdf)}{' '}
              <button type="button" onClick={() => onChange(kunci, null)} className="font-semibold text-app-accent underline-offset-2 hover:underline">pakai</button>
            </>
          ) : perkiraan ? <span className="font-medium text-amber-700">perkiraan</span> : 'dari PDF'}
        </p>
      )}
    </div>
  );
};

export const Tabel = ({ kolom, children, className }) => (
  <div className={cn('-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0', className)}>
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-app-border">
          {kolom.map((k, i) => (
            <th key={k} scope="col" className={cn('px-2 py-2 text-xs font-semibold text-app-muted first:pl-0 last:pr-0', i === 0 ? 'text-left' : 'text-right')}>{k}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  </div>
);

export const Sel = ({ kiri, tebal, className, children }) => (
  <td className={cn('px-2 py-2 align-top first:pl-0 last:pr-0', kiri ? 'min-w-[132px] text-left text-app-ink' : 'whitespace-nowrap text-right tabular-nums text-slate-600', tebal && 'font-semibold text-app-ink', className)}>
    {children}
  </td>
);

export const BarisTotal = ({ children }) => <tr className="border-t border-app-border bg-app-soft/50 [&>td:first-child]:pl-2 [&>td:last-child]:pr-2">{children}</tr>;
