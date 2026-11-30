import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, CheckCircle2, Trash2, Copy } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { PageHead, Panel, Pill, Spinner, EmptyState, SHEET_DIALOG } from '@/components/superadmin/ui';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';

const SOURCE_LABEL = { render: 'Tampilan', js: 'Skrip', promise: 'Proses latar' };
const fmt = (iso) =>
  new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Error yang terjadi di browser pengguna (semua klinik), dikelompokkan per jenis error.
const SuperAdminErrors = () => {
  const [rows, setRows] = useState(null);
  const [clinics, setClinics] = useState({});
  const [filter, setFilter] = useState('baru');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    const [{ data, error }, { data: c }] = await Promise.all([
      supabase.from('app_error_logs').select('*').order('last_seen_at', { ascending: false }).limit(300),
      supabase.from('clinics').select('id, name'),
    ]);
    if (error) toast({ variant: 'destructive', title: 'Gagal memuat error', description: error.message });
    setRows(data || []);
    setClinics(Object.fromEntries((c || []).map((x) => [x.id, x.name])));
  }, []);
  useEffect(() => { load(); }, [load]);

  const setResolved = async (row, resolved) => {
    const { error } = await supabase
      .from('app_error_logs')
      .update({ resolved, resolved_at: resolved ? new Date().toISOString() : null })
      .eq('id', row.id);
    if (error) return toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message });
    setOpenId(null);
    load();
  };
  const remove = async (row) => {
    const { error } = await supabase.from('app_error_logs').delete().eq('id', row.id);
    if (error) return toast({ variant: 'destructive', title: 'Gagal menghapus', description: error.message });
    setOpenId(null);
    load();
  };

  const shown = (rows || []).filter((r) => (filter === 'semua' ? true : filter === 'selesai' ? r.resolved : !r.resolved));
  const open = rows?.find((r) => r.id === openId);
  const baru = (rows || []).filter((r) => !r.resolved).length;

  return (
    <div className="space-y-4">
      <PageHead
        title="Error Sistem"
        description="Error yang dialami pengguna di semua klinik. Error yang sama digabung dan dihitung berapa kali muncul."
        actions={<Button variant="outline" onClick={load}><RefreshCw className="mr-2 h-4 w-4" />Muat ulang</Button>}
      />
      <div className="flex gap-2">
        {[['baru', `Belum selesai${rows ? ` (${baru})` : ''}`], ['selesai', 'Selesai'], ['semua', 'Semua']].map(([f, label]) => (
          <button key={f} type="button" onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1 text-sm ${filter === f ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-600'}`}>
            {label}
          </button>
        ))}
      </div>
      {rows === null ? <Spinner /> : (
        <Panel>
          {shown.length === 0 ? (
            <EmptyState title="Tidak ada error" icon={CheckCircle2}>Belum ada error yang tercatat di daftar ini.</EmptyState>
          ) : (
            <ul className="divide-y divide-gray-100">
              {shown.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setOpenId(r.id)} className="flex w-full items-center justify-between gap-3 p-4 text-left active:bg-gray-50">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.message}</span>
                      <span className="block truncate text-xs text-gray-500">
                        {r.path || '-'} · {r.last_clinic_id ? clinics[r.last_clinic_id] || 'Klinik' : 'Tanpa login'} · terakhir {fmt(r.last_seen_at)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Pill tone={r.resolved ? 'ok' : 'bad'}>{r.occurrences}× {SOURCE_LABEL[r.source] || r.source}</Pill>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <DialogContent className={SHEET_DIALOG}>
          {open && (
            <>
              <DialogHeader><DialogTitle className="break-words pr-6 text-base">{open.message}</DialogTitle></DialogHeader>
              <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-gray-500">Muncul</dt><dd>{open.occurrences}× (pertama {fmt(open.first_seen_at)}, terakhir {fmt(open.last_seen_at)})</dd>
                <dt className="text-gray-500">Halaman</dt><dd className="break-all">{open.path || '-'}</dd>
                <dt className="text-gray-500">Klinik</dt><dd>{open.last_clinic_id ? clinics[open.last_clinic_id] || open.last_clinic_id : '-'}</dd>
                <dt className="text-gray-500">Peran</dt><dd>{open.last_role || 'Belum login'}</dd>
                <dt className="text-gray-500">Perangkat</dt><dd className="break-words text-xs">{open.user_agent || '-'}</dd>
              </dl>
              {open.stack && (
                <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-200 whitespace-pre-wrap">{open.stack}</pre>
              )}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setResolved(open, !open.resolved)}>
                  <CheckCircle2 className="mr-2 h-4 w-4" />{open.resolved ? 'Buka lagi' : 'Tandai selesai'}
                </Button>
                <Button variant="outline" onClick={() => {
                  navigator.clipboard?.writeText(`${open.message}\n${open.path || ''}\n${open.stack || ''}`);
                  toast({ title: 'Disalin' });
                }}><Copy className="mr-2 h-4 w-4" />Salin detail</Button>
                <Button variant="outline" onClick={() => remove(open)}><Trash2 className="mr-2 h-4 w-4" />Hapus</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminErrors;
