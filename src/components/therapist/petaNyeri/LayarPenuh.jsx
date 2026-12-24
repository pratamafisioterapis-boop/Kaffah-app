import React, { Suspense } from 'react';
import * as Lapis from '@radix-ui/react-dialog';
import { Loader2 } from 'lucide-react';

/** Dialog selayar penuh untuk gambar tubuh; isinya dimuat saat dibuka. */
const LayarPenuh = ({ buka, setBuka, judul, children }) => (
  <Lapis.Root open={buka} onOpenChange={setBuka}>
    <Lapis.Portal>
      <Lapis.Content aria-describedby={undefined} className="fixed inset-0 z-[70] h-[100dvh] bg-white pb-[env(safe-area-inset-bottom,0px)] pt-[env(safe-area-inset-top,0px)]" onEscapeKeyDown={(e) => e.preventDefault()}>
        <Lapis.Title className="sr-only">{judul}</Lapis.Title>
        <Suspense fallback={<div className="grid h-full place-items-center"><Loader2 className="h-6 w-6 animate-spin text-app-accent" aria-label="Memuat" /></div>}>{children}</Suspense>
      </Lapis.Content>
    </Lapis.Portal>
  </Lapis.Root>
);

export default LayarPenuh;
