import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Users, HeartPulse, CalendarCheck, Wallet, Home } from 'lucide-react';
import {
  Avatar, Card, CardTitle, CountUp, STATUS, StatusPill, agoLabel, monthLabel, num, rupiah,
} from './familyUi';

const Kpi = ({ icon: Icon, label, value, format, sub, delay }) => (
  <Card delay={delay} className="relative overflow-hidden p-3.5 sm:p-4">
    <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-app-soft" />
    <div className="relative flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center sm:h-10 sm:w-10 justify-center rounded-2xl bg-app-accent text-white shadow-md shadow-app-accent/25">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 max-w-full">
        <div className="break-words text-lg font-extrabold leading-tight sm:text-2xl tracking-tight text-app-ink"><CountUp value={value} format={format} /></div>
        <div className="text-xs font-medium text-app-muted">{label}</div>
      </div>
    </div>
    {sub && <div className="relative mt-3 text-[11px] text-app-muted">{sub}</div>}
  </Card>
);

const Bars = ({ rows, max }) => (
  <div className="space-y-2.5">
    {rows.map((r, i) => (
      <div key={r.label} className="flex items-center gap-3 text-xs">
        <span className="w-20 shrink-0 font-medium text-app-muted">{r.label}</span>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-app-soft">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-app-accent to-app-accent-bright"
            initial={{ width: 0 }}
            animate={{ width: `${max ? (r.value / max) * 100 : 0}%` }}
            transition={{ duration: 0.9, delay: 0.25 + i * 0.06, ease: [0.16, 0.84, 0.24, 1] }}
          />
        </div>
        <span className="w-8 shrink-0 text-right font-bold text-app-ink">{r.value}</span>
      </div>
    ))}
  </div>
);

const FamilyDashboard = ({ families, monthly, onOpenFamily }) => {
  const fams = useMemo(() => families.filter((f) => f.kind === 'keluarga'), [families]);
  const members = useMemo(() => {
    const seen = new Map();
    for (const f of fams) for (const m of f.members) if (!seen.has(m.patientId)) seen.set(m.patientId, m);
    return [...seen.values()];
  }, [fams]);

  const totals = useMemo(() => ({
    families: fams.length,
    members: members.length,
    activeFamilies: fams.filter((f) => f.active > 0).length,
    activeMembers: members.filter((m) => m.status === 'aktif').length,
    visits: members.reduce((n, m) => n + m.visits, 0),
    spend: members.reduce((n, m) => n + m.spend, 0),
  }), [fams, members]);

  const statusData = ['aktif', 'jeda', 'lama'].map((k) => ({
    key: k, name: STATUS[k].label, value: members.filter((m) => m.status === k).length, color: STATUS[k].hex,
  }));

  const chart = (monthly || []).map((r) => ({ m: monthLabel(r.month), sesi: r.visits, pasien: r.patients }));

  const top = useMemo(() => [...fams].sort((a, b) => b.visits - a.visits).slice(0, 10), [fams]);

  const sizes = useMemo(() => {
    const b = { '2 orang': 0, '3 orang': 0, '4 orang': 0, '5+ orang': 0 };
    for (const f of fams) {
      if (f.size <= 2) b['2 orang'] += 1;
      else if (f.size === 3) b['3 orang'] += 1;
      else if (f.size === 4) b['4 orang'] += 1;
      else b['5+ orang'] += 1;
    }
    return Object.entries(b).map(([label, value]) => ({ label, value }));
  }, [fams]);

  const ages = useMemo(() => {
    const b = { 'Anak <13': 0, '13-25': 0, '26-45': 0, '46-60': 0, '>60': 0 };
    for (const m of members) {
      if (m.age === null) continue;
      if (m.age < 13) b['Anak <13'] += 1;
      else if (m.age <= 25) b['13-25'] += 1;
      else if (m.age <= 45) b['26-45'] += 1;
      else if (m.age <= 60) b['46-60'] += 1;
      else b['>60'] += 1;
    }
    return Object.entries(b).map(([label, value]) => ({ label, value }));
  }, [members]);

  // Keluarga yang masih ada anggotanya terapi, tapi anggota lain sudah lama tidak datang.
  const comeBack = useMemo(() => fams
    .filter((f) => f.active > 0 && f.members.some((m) => m.status === 'lama' && m.visits > 0))
    .map((f) => ({ fam: f, away: f.members.filter((m) => m.status === 'lama' && m.visits > 0) }))
    .sort((a, b) => b.away.length - a.away.length)
    .slice(0, 8), [fams]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Home} label="Keluarga tercatat" value={totals.families} sub={`${num(totals.members)} anggota`} delay={0} />
        <Kpi icon={HeartPulse} label="Keluarga masih terapi" value={totals.activeFamilies} sub={`${num(totals.activeMembers)} orang aktif`} delay={0.05} />
        <Kpi icon={CalendarCheck} label="Total sesi anggota" value={totals.visits} delay={0.1} sub="Hari kunjungan dari rekap harian" />
        <Kpi icon={Wallet} label="Total pembayaran" value={totals.spend} format={rupiah} delay={0.15} sub="Termasuk pembelian paket" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <Card className="lg:col-span-2" delay={0.15}>
          <CardTitle hint="12 bulan terakhir, satu sesi = satu anggota datang di satu hari">Sesi anggota keluarga per bulan</CardTitle>
          <div className="h-56 sm:h-64">
            {chart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart} margin={{ left: -18, right: 8, top: 8 }}>
                  <defs>
                    <linearGradient id="famArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgb(var(--app-accent-rgb))" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="rgb(var(--app-accent-rgb))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="rgb(var(--app-border-rgb))" />
                  <XAxis dataKey="m" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'rgb(var(--app-muted-rgb))' }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'rgb(var(--app-muted-rgb))' }} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid rgb(var(--app-border-rgb))', fontSize: 12 }}
                    formatter={(v, k) => [num(v), k === 'sesi' ? 'Sesi' : 'Pasien']}
                  />
                  <Area type="monotone" dataKey="sesi" stroke="rgb(var(--app-accent-rgb))" strokeWidth={2.5} fill="url(#famArea)" animationDuration={1400} />
                  <Area type="monotone" dataKey="pasien" stroke="rgb(var(--app-accent-bright-rgb))" strokeWidth={1.5} strokeDasharray="4 4" fill="none" animationDuration={1600} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-app-muted">Grafik muncul setelah perubahan database dijalankan.</div>
            )}
          </div>
        </Card>

        <Card delay={0.2}>
          <CardTitle hint="Semua anggota grup keluarga">Status anggota</CardTitle>
          <div className="relative mx-auto h-44 w-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusData} dataKey="value" innerRadius={56} outerRadius={80} paddingAngle={2} stroke="none" animationDuration={1200}>
                  {statusData.map((d) => <Cell key={d.key} fill={d.color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-extrabold text-app-ink"><CountUp value={totals.members} /></span>
              <span className="text-[11px] text-app-muted">anggota</span>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {statusData.map((d) => (
              <div key={d.key} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-app-muted"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />{d.name}</span>
                <span className="font-bold text-app-ink">{d.value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <Card className="lg:col-span-2" delay={0.25}>
          <CardTitle hint="Diurutkan dari jumlah sesi semua anggota">10 keluarga paling setia</CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-app-border text-left text-[11px] uppercase tracking-wide text-app-muted">
                  <th className="py-2 pr-2 font-semibold">#</th>
                  <th className="py-2 pr-2 font-semibold">Keluarga</th>
                  <th className="py-2 pr-2 font-semibold">Anggota</th>
                  <th className="py-2 pr-2 text-right font-semibold">Sesi</th>
                  <th className="py-2 pr-2 text-right font-semibold">Pembayaran</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {top.map((f, i) => (
                  <motion.tr
                    key={f.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3 + i * 0.04 }}
                    className="cursor-pointer border-b border-app-border/60 last:border-0 hover:bg-app-soft/60"
                    onClick={() => onOpenFamily?.(f.id)}
                  >
                    <td className="py-2.5 pr-2 font-bold text-app-accent">{i + 1}</td>
                    <td className="py-2.5 pr-2 font-semibold text-app-ink">{f.name}</td>
                    <td className="py-2.5 pr-2">
                      <div className="flex -space-x-2">
                        {f.members.slice(0, 4).map((m) => <Avatar key={m.memberId} member={m} size={26} />)}
                        {f.size > 4 && <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-app-soft text-[10px] font-bold text-app-accent ring-2 ring-white">+{f.size - 4}</span>}
                      </div>
                    </td>
                    <td className="py-2.5 pr-2 text-right font-bold text-app-ink">{num(f.visits)}</td>
                    <td className="py-2.5 pr-2 text-right text-app-muted">{rupiah(f.spend)}</td>
                    <td className="py-2.5"><StatusPill status={f.status} /></td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-5">
          <Card delay={0.3}>
            <CardTitle>Besar keluarga</CardTitle>
            <Bars rows={sizes} max={Math.max(...sizes.map((s) => s.value), 1)} />
          </Card>
          <Card delay={0.35}>
            <CardTitle hint="Dari tanggal lahir yang tercatat">Usia anggota</CardTitle>
            <Bars rows={ages} max={Math.max(...ages.map((s) => s.value), 1)} />
          </Card>
        </div>
      </div>

      <Card delay={0.4}>
        <CardTitle hint="Ada anggota yang masih terapi, tapi anggota lain sudah lebih dari 4 bulan tidak datang">Bisa diajak kembali</CardTitle>
        {comeBack.length === 0 ? (
          <p className="text-sm text-app-muted">Belum ada.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
            {comeBack.map(({ fam, away }, i) => (
              <motion.button
                type="button"
                key={fam.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45 + i * 0.05 }}
                whileHover={{ y: -3 }}
                onClick={() => onOpenFamily?.(fam.id)}
                className="rounded-2xl border border-app-border bg-gradient-to-br from-white to-app-soft/70 p-4 text-left"
              >
                <div className="mb-2 flex items-center gap-2 text-sm font-bold text-app-ink"><Users className="h-4 w-4 text-app-accent" />{fam.name}</div>
                {away.slice(0, 3).map((m) => (
                  <div key={m.memberId} className="flex items-center justify-between gap-2 py-0.5 text-xs">
                    <span className="truncate text-app-ink">{m.short}</span>
                    <span className="shrink-0 text-app-muted">{agoLabel(m.days)}</span>
                  </div>
                ))}
                {away.length > 3 && <div className="mt-1 text-[11px] text-app-muted">dan {away.length - 3} lainnya</div>}
              </motion.button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default FamilyDashboard;
