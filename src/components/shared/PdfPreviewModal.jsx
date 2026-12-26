import React, { useEffect } from 'react';
import PdfHalaman from '@/components/shared/PdfHalaman';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const PdfPreviewModal = ({ open, onClose, url, title = 'Preview Dokumen', footer = null }) => {
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl w-[95vw] h-[85vh] p-0 flex flex-col gap-0 overflow-hidden">
        <DialogHeader className="p-4 pb-3 border-b border-slate-200 shrink-0">
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 min-h-0 overflow-y-auto bg-slate-100 p-4">
          <PdfHalaman url={url} />
        </div>
        {footer && <div className="shrink-0 border-t border-slate-200 bg-white p-3">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
};

export default PdfPreviewModal;
