import React, { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';

// Ringkasan SEO kaffahphysio.id untuk owner: Search Console (klik, tayang, posisi, kata kunci) dan GA4 (sesi).
// Data ditulis harian oleh fungsi seo-analytics-sync. Baca lewat RLS: hanya owner/super_admin.
const WINDOW_DAYS = 28;

const fmt = (n) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString('id-ID') : '-');
const pct = (n) => (Number.isFinite(Number(n)) ? `${(Number(n) * 100).toFixed(1)}%` : '-');

const SeoAnalyticsCard = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [daily, setDaily] = useState([]);
  const [queries, setQueries] = useState([]);
  const [snapshotDate, setSnapshotDate] = useState(null);

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    const since = new Date(Date.now() - WINDOW_DAYS * 86400e3).toISOString().slice(0, 10);
    const [d, s] = await Promise.all([
      supabase.from('seo_daily_metrics').select('*').gte('metric_date', since).order('metric_date', { ascending: true }),
      supabase.from('seo_query_snapshots').select('*').order('snapshot_date', { ascending: false }).limit(200),
    ]);
    if (d.error || s.error) {
      setError('Data SEO belum bisa dibaca. Pastikan sinkron harian sudah berjalan.');
    } else {
      setError('');
      setDaily(d.data || []);
      const latest = s.data?.[0]?.snapshot_date || null;
      setSnapshotDate(latest);
      setQueries((s.data || []).filter((r) => r.snapshot_date === latest).sort((a, b) => b.clicks - a.clicks).slice(0, 15));
    }
    setLoading(false);
  };

  const sum = (key) => daily.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
  const clicks = sum('gsc_clicks');
  const impressions = sum('gsc_impressions');
  const withPos = daily.filter((r) => Number(r.gsc_position) > 0 && Number(r.gsc_impressions) > 0);
  const avgPos = withPos.length
    ? withPos.reduce((acc, r) => acc + Number(r.gsc_position) * Number(r.gsc_impressions), 0) / withPos.reduce((acc, r) => acc + Number(r.gsc_impressions), 0)
    : null;
  const sessions = sum('ga_sessions');
  const users = sum('ga_active_users');

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500 p-4">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat data SEO...
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <header className="flex items-center gap-2">
        <Search className="h-5 w-5 text-slate-600" />
        <div>
          <h3 className="font-semibold text-slate-900">SEO kaffahphysio.id</h3>
          <p className="text-xs text-slate-500">
            {WINDOW_DAYS} hari terakhir. Data Search Console terlambat sekitar 3 hari.
          </p>
        </div>
      </header>

      {error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : !daily.length ? (
        <p className="text-sm text-slate-500">Belum ada data. Sinkron harian akan mengisinya.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Kpi label="Klik (Google)" value={fmt(clicks)} />
            <Kpi label="Tayang (Google)" value={fmt(impressions)} />
            <Kpi label="CTR" value={impressions ? pct(clicks / impressions) : '-'} />
            <Kpi label="Posisi rata-rata" value={avgPos == null ? '-' : avgPos.toFixed(1)} />
            <Kpi label="Sesi (GA4)" value={fmt(sessions)} />
            <Kpi label="Pengguna aktif (GA4)" value={fmt(users)} />
          </dl>

          <div>
            <h4 className="text-sm font-medium text-slate-800 mb-2">
              Kata kunci teratas {snapshotDate ? `(sinkron ${snapshotDate})` : ''}
            </h4>
            {queries.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-slate-500 border-b">
                      <th className="py-2 pr-4 font-medium">Kata kunci</th>
                      <th className="py-2 pr-4 font-medium text-right">Klik</th>
                      <th className="py-2 pr-4 font-medium text-right">Tayang</th>
                      <th className="py-2 font-medium text-right">Posisi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queries.map((q) => (
                      <tr key={q.query} className="border-b last:border-0">
                        <td className="py-2 pr-4 text-slate-800">{q.query}</td>
                        <td className="py-2 pr-4 text-right">{fmt(q.clicks)}</td>
                        <td className="py-2 pr-4 text-right">{fmt(q.impressions)}</td>
                        <td className="py-2 text-right">{Number(q.position).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Belum ada kata kunci tercatat.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
};

const Kpi = ({ label, value }) => (
  <div className="rounded-lg bg-slate-50 p-3">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="text-lg font-semibold text-slate-900">{value}</dd>
  </div>
);

export default SeoAnalyticsCard;
