import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ChevronRight, Clock, RefreshCcw } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';

// Ringkasan waiting list untuk dashboard admin. Daftar lengkap + aksi (kabari via WA, tandai selesai)
// ada di halaman /admin/waiting-list. Data hanya dibaca; RLS membatasi ke klinik admin.

const MAX_SHOWN = 5;
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const LABEL_TEXT = { pagi: 'Pagi', siang: 'Siang', sore: 'Sore', malam: 'Malam', bebas: 'Jam bebas' };
const GENDER_TEXT = { female: 'terapis wanita', male: 'terapis pria', any: 'terapis bebas' };

const todayWita = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });
const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const hhmm = (t) => (t ? String(t).slice(0, 5) : null);

const dateText = (iso, today) => {
  if (!iso) return 'Tanggal bebas';
  if (iso === today) return 'Hari ini';
  if (iso === addDays(today, 1)) return 'Besok';
  const d = new Date(`${iso}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
};

const timeText = (item) => {
  const from = hhmm(item.time_from);
  const to = hhmm(item.time_to);
  if (from && to) return `Jam ${from}-${to}`;
  if (from) return `Di atas jam ${from}`;
  if (to) return `Sebelum jam ${to}`;
  return LABEL_TEXT[item.time_label] || 'Jam bebas';
};

const waitingSince = (iso) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} menit`;
  if (mins < 60 * 24) return `${Math.floor(mins / 60)} jam`;
  return `${Math.floor(mins / 1440)} hari`;
};

const WaitingListWidget = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('waiting_list')
      .select('id, patient_name, phone, preferred_date, time_from, time_to, time_label, therapist_gender, notes, created_at')
      .eq('status', 'waiting')
      .order('created_at', { ascending: true })
      .limit(100);
    if (err) setError('Waiting list belum bisa dimuat.');
    else setItems(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const today = todayWita();

  // Yang masih berlaku (tanggal bebas / belum lewat) lebih dulu: paling dekat tanggalnya, lalu paling lama menunggu.
  const sorted = useMemo(() => {
    const expired = (i) => !!i.preferred_date && i.preferred_date < today;
    return [...items].sort((a, b) => {
      if (expired(a) !== expired(b)) return expired(a) ? 1 : -1;
      const da = a.preferred_date || '9999-12-31';
      const db = b.preferred_date || '9999-12-31';
      if (da !== db) return da < db ? -1 : 1;
      return new Date(a.created_at) - new Date(b.created_at);
    });
  }, [items, today]);

  const shown = sorted.slice(0, MAX_SHOWN);
  const more = Math.max(0, sorted.length - shown.length);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-slate-800 tracking-tight flex items-center gap-2">
          Waiting List
          {!loading && !error && (
            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">{items.length} menunggu</Badge>
          )}
        </h3>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Muat ulang waiting list"
            className="text-slate-500 hover:text-slate-700 disabled:opacity-50"
          >
            <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Link to="/admin/waiting-list" className="text-sm text-blue-600 hover:underline flex items-center">
            Lihat semua <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <Card className="shadow-sm border-slate-200">
        <CardContent className="p-0">
          {error ? (
            <div className="p-4 text-sm text-red-700 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={load} className="underline">Coba lagi</button>
            </div>
          ) : loading && items.length === 0 ? (
            <div className="p-4 space-y-3">
              {[0, 1, 2].map((n) => <div key={n} className="h-10 bg-slate-100 animate-pulse rounded" />)}
            </div>
          ) : shown.length === 0 ? (
            <div className="p-5 text-sm text-slate-500 flex items-center gap-2">
              <Clock className="h-4 w-4" /> Tidak ada pasien yang sedang menunggu slot.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {shown.map((i) => {
                const expired = !!i.preferred_date && i.preferred_date < today;
                return (
                  <li key={i.id} className={`p-4 space-y-1 ${expired ? 'opacity-60' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 break-words">{i.patient_name}</span>
                        <span className="text-sm text-slate-500"> · {i.phone}</span>
                      </div>
                      <span className="text-xs text-slate-500 shrink-0">menunggu {waitingSince(i.created_at)}</span>
                    </div>
                    <div className="text-sm text-slate-700">
                      {dateText(i.preferred_date, today)} · {timeText(i)} · {GENDER_TEXT[i.therapist_gender] || GENDER_TEXT.any}
                      {expired && <Badge variant="outline" className="ml-2 text-xs">Tanggal lewat</Badge>}
                    </div>
                    {i.notes && <div className="text-xs text-slate-500 break-words">{String(i.notes).slice(0, 140)}</div>}
                  </li>
                );
              })}
            </ul>
          )}
          {more > 0 && (
            <Link
              to="/admin/waiting-list"
              className="block border-t border-slate-100 px-4 py-2.5 text-sm text-blue-600 hover:bg-slate-50"
            >
              +{more} pasien lainnya
            </Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default WaitingListWidget;
