import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/customSupabaseClient';
import { latestPair, suggestPhaseKey, formatPhaseWeeks } from '@/lib/postop';
import { AlertTriangle, Check, ExternalLink, ChevronDown, ChevronRight, Dumbbell, Video } from 'lucide-react';

const criterionValue = (c, defByCode, seriesByCode, episode) => {
  if (!c.m || !defByCode[c.m] || !seriesByCode[c.m]) return null;
  const def = defByCode[c.m];
  const pair = latestPair(seriesByCode[c.m], def);
  if (!pair) return null;
  const parts = [];
  if (pair.operated) parts.push(`${episode?.episode_type === 'conservative' ? 'cedera' : 'operasi'} ${Number(pair.operated.value.toFixed(2))}`);
  if (pair.contra) parts.push(`sehat ${Number(pair.contra.value.toFixed(2))}`);
  if (pair.single) parts.push(`${Number(pair.single.value.toFixed(2))}`);
  if (pair.lsi != null) parts.push(`LSI ${Math.round(pair.lsi)}%`);
  return `${def.name}: ${parts.join(', ')} ${def.unit || ''}`.trim();
};

const PostopPhasePanel = ({ template, episode, week, defByCode, seriesByCode, onSetPhase, onEditPhases, saving }) => {
  const phases = Array.isArray(template?.phases) ? template.phases : [];
  const suggested = suggestPhaseKey(phases, week);
  const activeKey = episode.phase_key || null;
  const [open, setOpen] = useState(activeKey || suggested || phases[0]?.key || null);

  useEffect(() => {
    setOpen(activeKey || suggested || phases[0]?.key || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template?.id]);

  const [exInfo, setExInfo] = useState({});
  const exIds = [...new Set(phases.flatMap((p) => (p.exercises || []).map((e) => e.id)))].sort().join(',');
  useEffect(() => {
    if (!exIds) { setExInfo({}); return undefined; }
    let alive = true;
    const ids = exIds.split(',');
    Promise.all([
      supabase.from('plan_exercises').select('id, name').in('id', ids),
      supabase.from('exercise_video_assets').select('exercise_id').in('exercise_id', ids),
    ]).then(([a, b]) => {
      if (!alive) return;
      const withVideo = new Set((b.data || []).map((x) => x.exercise_id));
      setExInfo(Object.fromEntries((a.data || []).map((x) => [x.id, { name: x.name, video: withVideo.has(x.id) }])));
    });
    return () => { alive = false; };
  }, [exIds]);

  if (!template) {
    return (
      <Card className="rounded-[24px] p-4 text-sm text-slate-500">
        Belum ada template fase untuk kasus ini. Pemantauan tetap bisa dipakai tanpa template.
        {onEditPhases && <div className="mt-2"><Button size="sm" variant="outline" onClick={onEditPhases}>Atur fase &amp; tonggak</Button></div>}
      </Card>
    );
  }

  return (
    <Card className="rounded-[24px] border-app-border bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-medium text-slate-800">Fase rehabilitasi: {template.name}</div>
          {template.note && <p className="mt-1 text-xs text-slate-500">{template.note}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
        {onEditPhases && <Button size="sm" variant="outline" onClick={onEditPhases}>Atur fase &amp; tonggak</Button>}
        {template.review_status !== 'reviewed' && (
          <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-700 shrink-0">
            <AlertTriangle className="mr-1 h-3 w-3" />Draft, belum ditinjau klinisi
          </Badge>
        )}
        </div>
      </div>

      {episode.surgeon_restrictions && (
        <div className="rounded-app-sm border border-rose-200 bg-rose-50 p-2 text-sm text-rose-800">
          <b>Restriksi operator (mengalahkan template):</b> {episode.surgeon_restrictions}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Jadwal minggu hanya perkiraan. Fase aktual ditetapkan oleh Anda berdasarkan kriteria, bukan waktu.
      </p>

      <div className="space-y-2">
        {phases.map((p) => {
          const isActive = activeKey === p.key;
          const isSuggested = suggested === p.key;
          const isOpen = open === p.key;
          return (
            <div key={p.key} className={`rounded-app-sm border ${isActive ? 'border-app-accent bg-app-soft' : 'border-slate-200'}`}>
              <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left"
                onClick={() => setOpen(isOpen ? null : p.key)}>
                {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                <span className="font-medium text-sm text-slate-800">{p.label}</span>
                <span className="text-xs text-slate-500">{formatPhaseWeeks(p.weeks)}</span>
                <span className="ml-auto flex gap-1">
                  {isSuggested && <Badge variant="outline" className="text-xs">Menurut jadwal</Badge>}
                  {isActive && <Badge className="text-xs">Fase aktual</Badge>}
                </span>
              </button>
              {isOpen && (
                <div className="space-y-3 border-t border-slate-200 px-3 py-3 text-sm">
                  {p.goals?.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold uppercase text-slate-400">Tujuan</div>
                      <ul className="list-disc pl-5 text-slate-700">{p.goals.map((g, i) => <li key={i}>{g}</li>)}</ul>
                    </div>
                  )}
                  {p.restrictions?.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold uppercase text-slate-400">Pembatasan / catatan</div>
                      <ul className="list-disc pl-5 text-slate-700">{p.restrictions.map((r, i) => <li key={i}>{r}</li>)}</ul>
                    </div>
                  )}
                  {p.criteria?.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold uppercase text-slate-400">Kriteria sebelum naik fase</div>
                      <ul className="space-y-1">
                        {p.criteria.map((c, i) => {
                          const v = criterionValue(c, defByCode, seriesByCode, episode);
                          return (
                            <li key={i} className="text-slate-700">
                              • {c.t}{c.ref ? ' (referensi, belum divalidasi)' : ''}
                              {v && <div className="ml-3 text-xs text-teal-700">Terakhir: {v}</div>}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  {p.exercises?.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1 text-xs font-semibold uppercase text-slate-400"><Dumbbell className="h-3 w-3" />Latihan fase ini</div>
                      <ul className="space-y-0.5">
                        {p.exercises.map((e) => (
                          <li key={e.id} className="flex items-center gap-2 text-slate-700">
                            <span>• {exInfo[e.id]?.name || e.id}</span>
                            {e.dose && <span className="text-xs text-slate-500">{e.dose}</span>}
                            {exInfo[e.id]?.video && <Video className="h-3 w-3 text-app-accent" aria-label="Ada video" />}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="flex justify-end">
                    <Button size="sm" variant={isActive ? 'outline' : 'default'} disabled={saving || isActive}
                      onClick={() => onSetPhase(p.key)}>
                      <Check className="mr-2 h-4 w-4" />{isActive ? 'Fase aktual' : 'Tetapkan sebagai fase aktual'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {Array.isArray(template.source_refs) && template.source_refs.length > 0 && (
        <div className="text-xs text-slate-500">
          <div className="font-semibold">Sumber</div>
          <ul className="space-y-0.5">
            {template.source_refs.map((s, i) => (
              <li key={i}>
                <a href={s.u} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-app-accent underline">
                  {s.t}<ExternalLink className="h-3 w-3" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
};

export default PostopPhasePanel;
