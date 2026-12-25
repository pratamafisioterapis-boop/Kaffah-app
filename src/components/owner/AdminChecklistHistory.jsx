import React, { useState, useEffect, useCallback } from 'react';
import AvatarOrang from '@/components/shared/AvatarOrang';
import { getAdminChecklistHistory, getAdmins } from '@/lib/api';
import { Loader2, CheckCircle2, Circle, StickyNote, ListChecks } from 'lucide-react';
import { format, subDays } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import DateRangePicker from '@/components/ui/date-range-picker';

const formatDateLabel = (dateStr) => {
  try {
    return format(new Date(dateStr + 'T00:00:00'), "EEEE, d MMMM yyyy", { locale: idLocale });
  } catch {
    return dateStr;
  }
};

const formatTime = (isoStr) => {
  if (!isoStr) return '-';
  try {
    return format(new Date(isoStr), 'HH:mm');
  } catch {
    return '-';
  }
};

const AdminChecklistHistory = () => {
  const [startDate, setStartDate] = useState(format(subDays(new Date(), 6), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [admins, setAdmins] = useState([]);
  const [scope, setScope] = useState(null); // null = semua admin
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAdmins().then(({ data }) => setAdmins(data || []));
  }, []);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    const { data, error } = await getAdminChecklistHistory(startDate, endDate, scope);
    if (!error) setHistory(data || []);
    setLoading(false);
  }, [startDate, endDate, scope]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const allEntries = history.flatMap(h => h.entries);
  const totalDone = allEntries.filter(e => e.is_done).length;
  const totalTasks = allEntries.length;
  const overallPercent = totalTasks > 0 ? Math.round((totalDone / totalTasks) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="rounded-app-lg border border-slate-200 bg-white p-4 shadow-sm space-y-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900 sm:text-lg">Riwayat & Catatan Checklist Admin</h3>
          {totalTasks > 0 && (
            <div className="shrink-0 text-right">
              <p className="text-2xl font-bold leading-none tabular-nums text-app-accent">{overallPercent}%</p>
              <p className="mt-1 text-xs text-slate-500">{totalDone}/{totalTasks} selesai</p>
            </div>
          )}
        </div>

        <DateRangePicker
          align="start"
          maxDate={format(new Date(), 'yyyy-MM-dd')}
          className="w-full sm:w-auto"
          value={{ startDate, endDate }}
          onChange={(r) => { setStartDate(r.startDate); setEndDate(r.endDate); }}
        />

        <div data-kchips="" className="flex flex-wrap gap-2">
          {[{ id: null, full_name: 'Semua Admin' }, ...admins].map((admin) => (
            <button
              key={admin.id ?? 'semua'}
              type="button"
              onClick={() => setScope(admin.id)}
              aria-pressed={scope === admin.id}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                scope === admin.id ? 'border-app-accent bg-app-accent text-white' : 'border-slate-200 bg-white text-slate-600'
              )}
            >
              {admin.full_name}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-7 h-7 animate-spin text-slate-300" />
        </div>
      ) : history.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-app-lg border border-slate-200 text-center">
          <ListChecks className="w-10 h-10 text-slate-300 mb-3" />
          <p className="text-slate-500 font-medium">Belum ada riwayat pada rentang tanggal ini</p>
        </div>
      ) : (
        <div className="space-y-5">
          {history.map(({ date, entries }) => {
            const doneCount = entries.filter(e => e.is_done).length;
            const datePercent = entries.length > 0 ? Math.round((doneCount / entries.length) * 100) : 0;
            return (
              <div key={date} className="bg-white rounded-app-lg border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <p className="font-semibold text-slate-900 text-sm capitalize">{formatDateLabel(date)}</p>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-16 bg-slate-200 rounded-full overflow-hidden hidden sm:block">
                      <div
                        className={cn("h-full rounded-full", datePercent === 100 ? "bg-emerald-500" : "bg-app-accent")}
                        style={{ width: `${datePercent}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-slate-600">{doneCount}/{entries.length}</span>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {entries.map((entry) => (
                    <div key={entry.id} className="p-4 flex flex-col gap-2">
                      <div className="flex items-start gap-3">
                        {entry.is_done ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                            <p className={`font-medium text-sm ${entry.is_done ? 'text-slate-800' : 'text-slate-500'}`}>
                              {entry.item_title}
                            </p>
                            {scope === null && !(entry.is_done && entry.assigned_admin_id === entry.completed_by) && (
                              <span className="inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                {entry.assigned_admin_name ? `Tugas ${entry.assigned_admin_name}` : 'Umum'}
                              </span>
                            )}
                          </div>
                          {entry.item_description && (
                            <p className="text-xs text-slate-500 mt-0.5">{entry.item_description}</p>
                          )}
                          {entry.is_done && (
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                              <AvatarOrang nama={entry.completed_by_name || 'Admin'} foto={admins.find((a) => a.id === entry.completed_by)?.avatar_url} className="h-6 w-6" fallbackClassName="text-[10px]" />
                              <span>{entry.completed_by_name || 'Admin'}</span>
                              <span>·</span>
                              <span>{formatTime(entry.completed_at)}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      {entry.note && (
                        <div className="ml-8 flex items-start gap-2 bg-amber-50 border border-amber-100 rounded-app-sm px-3 py-2">
                          <StickyNote className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <p className="text-sm text-amber-800 whitespace-pre-wrap">{entry.note}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminChecklistHistory;
