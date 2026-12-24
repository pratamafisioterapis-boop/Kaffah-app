import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { addDaysIso } from '@/lib/simpleMode';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Loader2 } from 'lucide-react';

const DAYS = 14;
const dmy = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${y.slice(2)}`; };

const exercisesOf = (pd) => {
  const ex = pd?.exercises;
  if (!ex || typeof ex !== 'object') return [];
  return Object.keys(ex).filter((id) => ex[id]).map((id) => ({ id, dose: pd.exDose?.[id] || '' }));
};

// Tab Latihan di detail episode: program yang sedang berjalan, kepatuhan pasien 14 hari terakhir
// (centang di Clinara), dan riwayat latihan per kunjungan sejak operasi.
const PostopExerciseTab = ({ episode, today }) => {
  const [records, setRecords] = useState([]);
  const [names, setNames] = useState({});
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const since = addDaysIso(today, -(DAYS - 1));

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      const [rRes, lRes] = await Promise.all([
        supabase.from('medical_records').select('id, created_at, assessment, plan_data')
          .eq('patient_id', episode.patient_id).gte('created_at', `${episode.surgery_date}T00:00:00`)
          .order('created_at', { ascending: false }).limit(60),
        supabase.from('patient_exercise_logs').select('exercise_id, done_on, is_done, duration_seconds, pain_nrs, pain_note, sets_done, sets_target')
          .eq('patient_id', episode.patient_id).gte('done_on', since).eq('is_done', true),
      ]);
      const recs = (rRes.data || []).filter((r) => exercisesOf(r.plan_data).length > 0);
      const ids = [...new Set(recs.flatMap((r) => exercisesOf(r.plan_data).map((e) => e.id)))];
      let nameMap = {};
      if (ids.length) {
        const { data: ex } = await supabase.from('plan_exercises').select('id, name').in('id', ids);
        nameMap = Object.fromEntries((ex || []).map((e) => [e.id, e.name]));
      }
      if (!alive) return;
      setRecords(recs);
      setLogs(lRes.data || []);
      setNames(nameMap);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [episode.patient_id, episode.surgery_date, since]);

  const current = records[0] || null;
  const program = useMemo(() => exercisesOf(current?.plan_data), [current]);
  const programStart = current ? current.created_at.slice(0, 10) : null;

  // Kepatuhan dihitung terhadap program sekarang, dan hanya untuk hari sejak program itu dibuat.
  const adherence = useMemo(() => {
    if (!program.length || !programStart) return null;
    const ids = new Set(program.map((e) => e.id));
    const byDay = {};
    logs.forEach((l) => { if (ids.has(l.exercise_id)) (byDay[l.done_on] = byDay[l.done_on] || new Set()).add(l.exercise_id); });
    // Hari ada sesi latihan di klinik = semua latihan program dianggap dikerjakan.
    const sessionDays = new Set(records.map((r) => r.created_at.slice(0, 10)));
    sessionDays.forEach((d) => { byDay[d] = new Set(ids); });
    const days = Array.from({ length: DAYS }, (_, i) => addDaysIso(since, i)).map((d) => ({
      date: d, counted: d >= programStart, done: byDay[d]?.size || 0,
    }));
    const counted = days.filter((d) => d.counted);
    const total = counted.length * program.length;
    const done = counted.reduce((a, d) => a + d.done, 0);
    const perEx = program.map((e) => ({
      ...e, days: counted.filter((d) => sessionDays.has(d.date) || logs.some((l) => l.exercise_id === e.id && l.done_on === d.date)).length,
    }));
    const durOf = (id) => {
      const d = logs.filter((l) => l.exercise_id === id && l.duration_seconds > 0).map((l) => l.duration_seconds);
      return d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : null;
    };
    // Set yang benar-benar dikerjakan pada hari latihan terakhir (mode hitung set di portal).
    const setOf = (id) => {
      const l = logs.filter((x) => x.exercise_id === id && x.sets_done != null).sort((a, b) => (a.done_on < b.done_on ? 1 : -1))[0];
      return l ? `${l.sets_done}${l.sets_target ? ` dari ${l.sets_target}` : ''} set terakhir · ` : '';
    };
    perEx.forEach((e) => { e.avgSec = durOf(e.id); e.set = setOf(e.id); });
    const lastDone = logs.filter((l) => ids.has(l.exercise_id)).map((l) => l.done_on).sort().pop() || null;
    return { days, countedDays: counted.length, pct: total ? Math.round((done / total) * 100) : null, perEx, lastDone };
  }, [program, programStart, logs, since, records]);

  const painLogs = logs.filter((l) => l.pain_nrs != null || l.pain_note).sort((a, b) => (a.done_on < b.done_on ? 1 : -1)).slice(0, 20);

  if (loading) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>;

  if (records.length === 0) {
    return (
      <Card className="p-6 text-center text-sm text-slate-500">
        Belum ada latihan yang diberikan sejak operasi. Beri latihan lewat <b>Mulai sesi hari ini</b>.
      </Card>
    );
  }

  const tone = (d) => {
    if (!d.counted) return 'bg-slate-50 text-slate-300';
    const r = d.done / program.length;
    if (r === 0) return 'bg-red-50 text-red-400';
    if (r < 1) return 'bg-amber-100 text-amber-700';
    return 'bg-emerald-500 text-white';
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-[24px] border-app-border bg-white space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-medium text-slate-800">Program sekarang <span className="font-normal text-slate-500">· diberikan {dmy(current.created_at)}</span></div>
          {adherence?.pct != null && (
            <Badge variant="outline" className={adherence.pct >= 70 ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : adherence.pct >= 30 ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-red-300 bg-red-50 text-red-700'}>
              Kepatuhan {adherence.pct}%
            </Badge>
          )}
        </div>
        <ul className="divide-y rounded-app border text-sm">
          {adherence.perEx.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0"><span className="font-medium">{names[e.id] || e.id}</span>{e.dose && <span className="text-slate-500"> · {e.dose}</span>}</span>
              <span className="shrink-0 text-xs text-slate-500">{e.set}{e.avgSec ? `rata-rata ${Math.floor(e.avgSec / 60)}:${String(e.avgSec % 60).padStart(2, '0')} · ` : ''}{e.days}/{adherence.countedDays} hari</span>
            </li>
          ))}
        </ul>
        <div>
          <div className="mb-1 text-xs text-slate-500">{DAYS} hari terakhir (hijau = selesai semua)</div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${DAYS}, minmax(0, 1fr))` }}>
            {adherence.days.map((d) => (
              <div key={d.date} title={`${dmy(d.date)}: ${d.counted ? `${d.done}/${program.length}` : 'sebelum program'}`}
                className={`rounded-app-sm py-1.5 text-center text-[10px] ${tone(d)}`}>
                {d.date.slice(8)}
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-500">
          {adherence.lastDone ? `Terakhir dicentang pasien ${dmy(adherence.lastDone)}.` : 'Pasien belum pernah mencentang latihan.'}
        </p>
      </Card>

      {painLogs.length > 0 && (
        <Card className="rounded-[24px] border-app-border bg-white p-4">
          <div className="mb-2 font-medium text-slate-800">Keluhan nyeri dari pasien <span className="font-normal text-slate-500">· saat menandai latihan selesai</span></div>
          <ul className="divide-y rounded-app border text-sm">
            {painLogs.map((l) => (
              <li key={`${l.exercise_id}-${l.done_on}`} className="flex items-start justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  <span className="font-medium">{names[l.exercise_id] || l.exercise_id}</span>
                  <span className="text-slate-500"> · {dmy(l.done_on)}</span>
                  {l.pain_note && <span className="block text-slate-600">“{l.pain_note}”</span>}
                </span>
                {l.pain_nrs != null && (
                  <Badge variant="outline" className={l.pain_nrs >= 5 ? 'border-red-300 bg-red-50 text-red-700' : l.pain_nrs >= 3 ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}>
                    NRS {l.pain_nrs}/10
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="rounded-[24px] border-app-border bg-white p-4">
        <div className="mb-2 font-medium text-slate-800">Riwayat per kunjungan</div>
        <ul className="space-y-3">
          {records.map((r) => (
            <li key={r.id} className="rounded-app border p-3 text-sm">
              <div className="mb-1 text-xs font-semibold text-slate-500">{dmy(r.created_at)}</div>
              <div className="flex flex-wrap gap-1.5">
                {exercisesOf(r.plan_data).map((e) => (
                  <span key={e.id} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">
                    {names[e.id] || e.id}{e.dose ? ` · ${e.dose}` : ''}
                  </span>
                ))}
              </div>
              {r.assessment && <p className="mt-2 text-slate-600">{r.assessment}</p>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
};

export default PostopExerciseTab;
