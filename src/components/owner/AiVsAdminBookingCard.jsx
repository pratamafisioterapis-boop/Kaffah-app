import React, { useEffect, useState } from 'react';
import { Bot, UserCog } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/lib/customSupabaseClient';
import { getCachedClinicId } from '@/lib/api';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

const emptyBucket = () => ({ total: 0, murni: 0, campuran: 0, batal: 0 });
const emptySegment = () => ({ total: 0, ai: emptyBucket(), admin: emptyBucket() });

// Dari baris RPC ai_vs_admin_breakdown ({ segment, source, kind, n, batal }) ke statistik per segmen.
const buildStats = (rows) => {
  const out = { lama: emptySegment(), baru: emptySegment() };
  for (const r of rows || []) {
    const seg = out[r.segment];
    if (!seg) continue;
    const bucket = r.source === 'ai_whatsapp' ? seg.ai : seg.admin;
    bucket.total += r.n;
    bucket[r.kind] += r.n;
    bucket.batal += r.batal;
    seg.total += r.n;
  }
  return out;
};

const pct = (n, of) => (of > 0 ? Math.round((n / of) * 100) : 0);

const Closer = ({ icon: Icon, label, bucket, segTotal, color, mixedLabel }) => (
  <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
    <div className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
      <Icon className={`w-4 h-4 ${color}`} /> {label}
    </div>
    <div className="flex items-baseline gap-1.5">
      <span className="text-2xl font-bold text-slate-900">{bucket.total}</span>
      <span className="text-sm text-slate-600">({pct(bucket.total, segTotal)}%)</span>
    </div>
    <p className="text-xs text-slate-600">
      Murni <b>{bucket.murni}</b> · {mixedLabel} <b>{bucket.campuran}</b>
    </p>
    <p className="text-xs text-slate-500">Batal/no-show {bucket.batal}</p>
  </div>
);

const Stack = ({ seg }) => {
  const parts = [
    { n: seg.ai.murni, cls: 'bg-emerald-500', title: 'Closing AI, murni' },
    { n: seg.ai.campuran, cls: 'bg-emerald-200', title: 'Closing AI, admin balas dulu' },
    { n: seg.admin.campuran, cls: 'bg-slate-300', title: 'Closing admin, AI balas dulu' },
    { n: seg.admin.murni, cls: 'bg-slate-500', title: 'Closing admin, murni' },
  ];
  return (
    <div className="h-3 w-full flex rounded-full overflow-hidden bg-slate-100">
      {parts.map((p) => p.n > 0 && (
        <div key={p.title} title={`${p.title}: ${p.n}`} className={p.cls} style={{ width: `${pct(p.n, seg.total)}%` }} />
      ))}
    </div>
  );
};

const Segment = ({ title, desc, seg }) => (
  <div className="space-y-3">
    <div className="flex items-end justify-between gap-2">
      <div>
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="text-xs text-slate-500">{desc}</p>
      </div>
      <p className="text-sm text-slate-600 whitespace-nowrap">
        <span className="text-xl font-bold text-slate-900">{seg.total}</span> jadwal
      </p>
    </div>
    {seg.total === 0 ? (
      <p className="text-sm text-slate-500">Belum ada jadwal.</p>
    ) : (
      <>
        <Stack seg={seg} />
        <div className="grid grid-cols-2 gap-3">
          <Closer
            icon={Bot}
            label="Closing AI"
            bucket={seg.ai}
            segTotal={seg.total}
            color="text-emerald-600"
            mixedLabel="admin balas dulu"
          />
          <Closer
            icon={UserCog}
            label="Closing Admin"
            bucket={seg.admin}
            segTotal={seg.total}
            color="text-slate-600"
            mixedLabel="AI balas dulu"
          />
        </div>
      </>
    )}
  </div>
);

const Legend = () => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
    <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Closing AI, murni</span>
    <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-emerald-200" /> Closing AI, admin balas dulu</span>
    <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-slate-300" /> Closing admin, AI balas dulu</span>
    <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-slate-500" /> Closing admin, murni</span>
  </div>
);

// Perbandingan jadwal yang dibuat admin vs AI WhatsApp, dihitung sejak booking AI pertama.
// Dipisah per segmen pasien (lama / baru), lalu per pihak yang closing: murni atau campuran.
const AiVsAdminBookingCard = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  // Klinik tanpa AI agent (tidak ada booking AI & AI tidak aktif) -> kartu disembunyikan.
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: rpc, error } = await supabase.rpc('ai_vs_admin_breakdown');
        if (error) throw error;
        const since = rpc?.since || null;
        if (!since) {
          let aiOn = false;
          try {
            const { data: sess } = await supabase.auth.getSession();
            const cid = await getCachedClinicId(sess?.session?.user?.id);
            if (cid) {
              const { data: st } = await supabase
                .from('wa_ai_settings')
                .select('enabled, ai_watzap_enabled, ai_bablast_enabled')
                .eq('clinic_id', cid)
                .maybeSingle();
              aiOn = !!(st?.enabled && (st.ai_watzap_enabled || st.ai_bablast_enabled));
            }
          } catch (e) { /* anggap AI tidak aktif */ }
          if (!cancelled) {
            setHidden(!aiOn);
            setData({ since: null });
          }
          return;
        }
        if (!cancelled) setData({ since, stats: buildStats(rpc.rows) });
      } catch (e) {
        console.error('AiVsAdminBookingCard', e);
        if (!cancelled) setData({ since: null, error: true });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (hidden || loading) return null;

  const stats = data?.stats;
  const aiTotal = stats ? stats.lama.ai.total + stats.baru.ai.total : 0;
  const adminTotal = stats ? stats.lama.admin.total + stats.baru.admin.total : 0;

  return (
    <Card className="shadow-sm border-slate-200">
      <CardHeader>
        <CardTitle>Jadwal: Admin vs AI</CardTitle>
        {data?.since && (
          <p className="text-xs text-slate-500">
            Sejak AI aktif ({format(new Date(data.since), 'd MMM yyyy', { locale: idLocale })}) · {aiTotal + adminTotal} jadwal: AI {aiTotal} · Admin {adminTotal}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="h-24 bg-slate-100 animate-pulse rounded" />
        ) : !data?.since ? (
          <p className="text-sm text-slate-500">{data?.error ? 'Gagal memuat data.' : 'Belum ada jadwal yang dibuat AI.'}</p>
        ) : (
          <>
            <Segment
              title="Pasien lama"
              desc="Sudah pernah terapi selesai sebelum jadwal ini"
              seg={stats.lama}
            />
            <div className="border-t border-slate-100" />
            <Segment
              title="Pasien baru"
              desc="Belum pernah terapi selesai"
              seg={stats.baru}
            />
            <div className="space-y-2 pt-1">
              <Legend />
              <p className="text-[11px] leading-relaxed text-slate-500">
                Murni: hanya satu pihak yang membalas chat sebelum jadwal dibuat. Campuran: pihak lain sudah membalas
                lebih dulu (dalam 14 hari sebelum jadwal).
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default AiVsAdminBookingCard;
