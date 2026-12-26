import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { useToast } from '@/components/ui/use-toast';
import { tulisAngka } from '@/lib/temuanSoap';

const baca = (s) => { const t = String(s).trim().replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
/** Isian angka desimal (koma atau titik) dengan batas; di luar batas tidak tersimpan. */
const IsianAngka = ({ nilai, onUbah, className, min = 0, maks = 250, ...props }) => {
  const { toast } = useToast();
  const luar = (n) => n !== null && (n < min || n > maks);
  const [teks, setTeks] = useState(nilai == null ? '' : tulisAngka(nilai));
  useEffect(() => { setTeks((t) => (baca(t) === (nilai ?? null) ? t : nilai == null ? '' : tulisAngka(nilai))); }, [nilai]);
  return (
    <input type="text" inputMode="decimal" value={teks} {...props}
      onChange={(e) => { const v = e.target.value; setTeks(v); if (!v.trim() || luar(baca(v))) onUbah(null); else if (baca(v) !== null) onUbah(baca(v)); }}
      onBlur={() => {
        if (luar(baca(teks))) toast({ variant: 'destructive', title: `Angka ${teks} di luar batas`, description: `Isi antara ${tulisAngka(min)} dan ${tulisAngka(maks)}.` });
        setTeks(nilai == null ? '' : tulisAngka(nilai));
      }}
      className={cn('h-11 w-full min-w-0 border-0 bg-white text-center text-base font-bold tabular-nums text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 focus:bg-app-soft/50', className)} />
  );
};

export default IsianAngka;
