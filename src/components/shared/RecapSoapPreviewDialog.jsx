import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import HasilSetelah from '@/components/therapist/HasilSetelah';
import HasilLab, { adaLab } from '@/components/therapist/HasilLab';

const SECTIONS = [
  { key: 'subjective', label: 'S - Subjective' },
  { key: 'objective', label: 'O - Objective' },
  { key: 'assessment', label: 'A - Assessment' },
  { key: 'plan', label: 'P - Plan' },
];

// Pratinjau SOAP (baca saja) untuk satu recap, ditampilkan sebagai pop up.
const RecapSoapPreviewDialog = ({ open, onOpenChange, recapId, patientName }) => {
  const [loading, setLoading] = useState(false);
  const [record, setRecord] = useState(null);

  useEffect(() => {
    if (!open || !recapId) return undefined;
    let cancelled = false;
    setLoading(true);
    setRecord(null);
    supabase
      .from('medical_records')
      .select('subjective, objective, assessment, plan, id, created_at, lab_radiology_data, setelah:soap_setelah_terapi(nyeri, utama, sistolik, diastolik, temuan)')
      .eq('daily_recap_id', recapId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setRecord(data || null);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [open, recapId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>SOAP{patientName ? ` - ${patientName}` : ''}</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="py-8 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
        ) : !record ? (
          <p className="py-6 text-center text-sm text-slate-500">SOAP belum diisi oleh terapis.</p>
        ) : (
          <div className="space-y-4">
            {SECTIONS.map(({ key, label }) => (
              <div key={key}>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">{label}</div>
                <div className="text-sm text-slate-800 whitespace-pre-wrap break-words rounded-app-sm border border-slate-200 bg-slate-50 p-3">
                  {(record[key] || '').trim() || <span className="text-slate-400 italic">-</span>}
                </div>
              </div>
            ))}
            {[record.setelah].flat()[0] && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Setelah terapi</div>
                <HasilSetelah record={record} className="rounded-app-sm border border-slate-200 bg-slate-50 p-3" />
              </div>
            )}
            {adaLab(record.lab_radiology_data) && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Lab dan rontgen</div>
                <HasilLab catatan={[record]} tanggal={false} className="rounded-app-sm border border-slate-200 bg-slate-50 p-3" />
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RecapSoapPreviewDialog;
