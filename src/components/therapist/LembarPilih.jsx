import React from 'react';
import { X } from 'lucide-react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';

// Di HP, pemilih dibuka sebagai lembar penuh dari bawah: kolom cari langsung terlihat,
// daftar bisa di-scroll satu lapis, dan tombol "Selesai" selalu terjangkau jempol.
// ket: keterangan di bawah judul. kaki: isi bawah lembar, pengganti tombol "Selesai".
const LembarPilih = ({ open, onClose, title, count = 0, ket, kaki, children }) => (
  <DialogPrimitive.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="fixed inset-x-0 bottom-0 z-[81] flex h-[92dvh] flex-col rounded-t-3xl bg-white shadow-2xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 pl-4 pr-2">
          <div className="min-w-0">
            <DialogPrimitive.Title className="text-base font-extrabold text-slate-900">{title}</DialogPrimitive.Title>
            <p className="text-xs text-slate-500">{ket || (count > 0 ? `${count} dipilih` : 'Ketuk untuk menambahkan')}</p>
          </div>
          <DialogPrimitive.Close aria-label="Tutup" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 active:bg-slate-100">
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        </div>
        <div className="soap-daftar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">{children}</div>
        <div className="border-t border-slate-100 bg-white px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3">
          {kaki || (
            <Button type="button" className="h-12 w-full rounded-[16px] text-[15px] font-extrabold" onClick={onClose}>
              Selesai{count > 0 ? ` · ${count} dipilih` : ''}
            </Button>
          )}
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
);

export default LembarPilih;
