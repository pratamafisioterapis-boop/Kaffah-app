import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';
import { confirmAction } from '@/lib/confirmAction';
import { Trash2 } from 'lucide-react';

// Balasan admin yang dipelajari AI (adaptive knowledge). Dicatat otomatis dari balasan yang dikirim admin
// lewat inbox. Klinik bisa menonaktifkan atau menghapus contoh yang tidak sesuai.
const LIMIT = 60;

export default function AiLearnedReplies({ clinicId, canEdit }) {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('wa_ai_learned_replies')
      .select('id, patient_message, admin_reply, channel, active, created_at')
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .limit(LIMIT);
    setLoading(false);
    if (error) return toast({ variant: 'destructive', title: 'Gagal memuat balasan belajar', description: error.message });
    setRows(data || []);
  }, [clinicId, toast]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (row) => {
    const { error } = await supabase.from('wa_ai_learned_replies').update({ active: !row.active }).eq('id', row.id);
    if (error) return toast({ variant: 'destructive', title: 'Gagal mengubah', description: error.message });
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, active: !row.active } : r)));
  };

  const remove = async (row) => {
    const ok = await confirmAction('Hapus balasan ini dari pelajaran AI? AI tidak lagi memakainya.');
    if (!ok) return;
    const { error } = await supabase.from('wa_ai_learned_replies').delete().eq('id', row.id);
    if (error) return toast({ variant: 'destructive', title: 'Gagal menghapus', description: error.message });
    setRows((rs) => rs.filter((r) => r.id !== row.id));
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-semibold text-slate-800">Balasan admin yang dipelajari AI</h4>
            <p className="text-xs text-slate-500">Dicatat dari balasan admin, baik dari inbox maupun dari HP admin. Menampilkan {LIMIT} terbaru.</p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>Muat ulang</Button>
        </div>
        {rows.length === 0 && !loading && (
          <p className="text-sm text-slate-500">Belum ada balasan yang dipelajari. Aktifkan "Belajar dari balasan admin" di atas. Balasan admin yang dikirim setelah itu akan tercatat di sini.</p>
        )}
        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {rows.map((r) => (
            <div key={r.id} className={`rounded-md border p-3 text-sm ${r.active ? 'bg-white' : 'bg-slate-50 opacity-60'}`}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs text-slate-500">
                  {new Date(r.created_at).toLocaleString('id-ID')}{r.channel ? ` · ${r.channel === 'waba' ? 'Watzap' : r.channel === 'bablast' ? 'Bablast' : r.channel}` : ''}
                </span>
                {!r.active && <Badge variant="outline">Nonaktif</Badge>}
              </div>
              <div className="text-slate-600"><span className="font-medium">Pasien:</span> {r.patient_message}</div>
              <div className="text-slate-800"><span className="font-medium">Admin:</span> {r.admin_reply}</div>
              {canEdit && (
                <div className="flex gap-2 mt-2">
                  <Button variant="ghost" size="sm" onClick={() => toggle(r)}>{r.active ? 'Nonaktifkan' : 'Aktifkan'}</Button>
                  <Button variant="ghost" size="sm" className="text-red-600" onClick={() => remove(r)}>
                    <Trash2 className="w-3.5 h-3.5 mr-1" />Hapus
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
