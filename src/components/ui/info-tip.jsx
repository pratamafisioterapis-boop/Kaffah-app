import React from 'react';
import { Info } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

// Penjelasan yang jarang dibutuhkan: ikon "i" kecil, ketuk (HP) atau klik untuk membaca.
export const InfoTip = ({ children, label = 'Info', className }) => (
  <Popover>
    <PopoverTrigger
      type="button"
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      className={cn('relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full align-middle text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring before:absolute before:-inset-2.5', className)}
    >
      <Info className="h-4 w-4" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverContent className="w-auto max-w-[260px] px-3 py-2 text-left text-xs font-normal leading-relaxed text-slate-600">{children}</PopoverContent>
  </Popover>
);

export default InfoTip;
