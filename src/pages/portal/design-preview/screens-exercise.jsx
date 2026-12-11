import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Ban, Check, ChevronLeft, ChevronRight, Dumbbell, Flame, Image as ImageIcon, Minus, Pause, Play, Plus, RefreshCw, SkipBack, SkipForward, Snowflake, Timer as TimerIcon, Video, BookOpen, Filter } from 'lucide-react';
import { Btn, Card, CardHead, Dropdown, Empty, Note, Pill, Progress, Ring, Segmented, Sheet, Skeleton, Source } from './kit';
import { SOURCES, cap, fmtDate, shortName, toSteps } from './data';
import { ErrorBlock } from './screens-main';
import { buildSteps, fmtClock, isHoldExercise, parseDose, sanitizeTimerCfg, totalSeconds } from '@/lib/exerciseTimer';

const PAIN_WORDS = ['Tidak nyeri', 'Sangat ringan', 'Ringan', 'Ringan', 'Sedang', 'Sedang', 'Cukup berat', 'Berat', 'Berat', 'Sangat berat', 'Tak tertahankan'];
export const painTone = (v) => (v <= 3 ? 'lo' : v <= 6 ? 'md' : 'hi');

export const PainScale = ({ value, onChange, label = 'Skala nyeri 0 sampai 10' }) => (
  <div>
    <div className="kx-nrs" role="group" aria-label={label}>
      {Array.from({ length: 11 }, (_, n) => (
        <button key={n} type="button" className={painTone(n)} aria-pressed={value === n} aria-label={`${n}, ${PAIN_WORDS[n]}`} onClick={() => onChange(value === n ? null : n)}>{n}</button>
      ))}
    </div>
    <div className="row t-xs t-2" style={{ justifyContent: 'space-between', marginTop: 6 }}><span>Tidak nyeri</span><span>Nyeri hebat</span></div>
  </div>
);

// ---------------------------------------------------------------- Media
const Thumb = ({ e, media }) => {
  const poster = media.posters[e.exercise_id]; const img = media.images[e.exercise_id]?.[0]?.url;
  return (
    <span className="kx-thumb" aria-hidden="true">
      {e.has_video && poster && <img src={poster} alt="" loading="lazy" decoding="async" />}
      {!e.has_video && img && <img src={img} alt="" loading="lazy" decoding="async" />}
      {e.has_video && !poster && media.urls[e.exercise_id] && <video src={`${media.urls[e.exercise_id]}#t=0.5`} muted playsInline preload="metadata" tabIndex={-1} />}
      {!poster && !img && <Dumbbell size={24} strokeWidth={1.6} />}
      {e.has_video && <span className="pl"><Play size={11} fill="currentColor" /></span>}
    </span>
  );
};

export const ExerciseMedia = ({ e, media, tall, autoPlay }) => {
  const url = media.urls[e.exercise_id]; const imgs = media.images[e.exercise_id];
  const [i, setI] = useState(0);
  const loading = media.state === 'loading' || media.state === 'idle';
  if (e.has_video) {
    return (
      <div className={`kx-media${tall ? ' tall' : ''}`}>
        {url ? <video key={url} src={url} poster={media.posters[e.exercise_id] || undefined} controls playsInline preload="metadata" autoPlay={autoPlay} />
          : url === null ? <span className="t-sm" style={{ padding: 24, textAlign: 'center' }}>Video belum bisa diputar. Ikuti langkah di bawah ini.</span>
            : <span className="t-sm">{loading ? 'Memuat video…' : 'Video belum tersedia'}</span>}
      </div>
    );
  }
  if (e.has_illustration) {
    if (!imgs) return <div className="kx-media"><span className="t-sm">Memuat ilustrasi…</span></div>;
    if (!imgs.length) return <div className="kx-media"><span className="t-sm" style={{ padding: 24, textAlign: 'center' }}>Ilustrasi belum bisa dimuat. Ikuti instruksi di bawah.</span></div>;
    const cur = imgs[Math.min(i, imgs.length - 1)];
    return (
      <div className="stack-s">
        <div className={`kx-media${tall ? ' tall' : ''}`}><img key={cur.url} src={cur.url} alt={`${e.title}, tahap ${cur.step_number}`} decoding="async" /></div>
        {imgs.length > 1 && <div className="row"><Btn variant="line" size="sm" icon={ChevronLeft} disabled={i === 0} onClick={() => setI(i - 1)} aria-label="Gambar sebelumnya" /><span className="sp t-sm num" style={{ textAlign: 'center' }}>{i + 1} / {imgs.length}</span><Btn variant="line" size="sm" icon={ChevronRight} disabled={i === imgs.length - 1} onClick={() => setI(i + 1)} aria-label="Gambar berikutnya" /></div>}
      </div>
    );
  }
  return <div className="kx-media"><span className="row t-sm" style={{ gap: 8 }}><ImageIcon size={18} />Terapis belum menambahkan video atau ilustrasi untuk latihan ini.</span></div>;
};

// ---------------------------------------------------------------- Feedback setelah latihan
export const CompletionFeedback = ({ ex, busy, onSubmit, onSkip, secs }) => {
  const [pain, setPain] = useState(null); const [note, setNote] = useState('');
  return (
    <div className="stack">
      <div><h3>{ex.title}</h3><p className="t-sm t-2" style={{ marginTop: 2 }}>{secs ? `Durasi ${fmtClock(secs)} · ` : ''}Bagaimana rasa nyerinya? (opsional)</p></div>
      <PainScale value={pain} onChange={setPain} />
      {pain != null && <p className="t-sm" aria-live="polite"><b>{pain}/10</b> · {PAIN_WORDS[pain]}{pain > 5 ? '. Berhenti jika nyeri bertahan dan kabari terapis.' : ''}</p>}
      <textarea className="kx-textarea" value={note} maxLength={500} rows={2} placeholder="Catatan untuk terapis (opsional), misal: lutut terasa tarikan" onChange={(e) => setNote(e.target.value)} aria-label="Catatan untuk terapis" />
      <div className="stack-s">
        <Btn variant="blue" block size="lg" disabled={busy} icon={Check} onClick={() => onSubmit({ pain, note: note.trim() })}>{busy ? 'Menyimpan…' : 'Simpan & tandai selesai'}</Btn>
        <Btn variant="ghost" block onClick={onSkip}>Lewati</Btn>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Program
export const ProgramScreen = ({ c }) => {
  const { data, status, media, nav } = c;
  const items = data.program || [];
  const [filter, setFilter] = useState('all'); const [grp, setGrp] = useState('all');
  const [fb, setFb] = useState(null); const [busy, setBusy] = useState(false);
  if (status.program === 'error') return <ErrorBlock c={c} keys="program" />;
  if (!data.program) return <><Skeleton h={32} w="50%" /><Skeleton h={110} r={18} /><div className="kx-grid g2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={96} r={18} />)}</div></>;
  const groups = [...new Set(items.map((i) => i.group).filter(Boolean))];
  const done = items.filter((i) => c.isDone(i)).length; const left = items.length - done;
  const shown = items.filter((i) => (filter === 'all' || (filter === 'done') === c.isDone(i)) && (grp === 'all' || i.group === grp));
  const toggle = (e) => { if (c.isDone(e)) c.act.toggleExercise(e.exercise_id, false); else setFb(e); };
  const submit = async (f) => { setBusy(true); await c.act.toggleExercise(fb.exercise_id, true, null, f); setBusy(false); setFb(null); };
  const th = data.home?.therapist;
  return (
    <>
      <div className="kx-hello"><h1>Program latihan</h1><p className="t-body t-2">{th ? `Dari ${shortName(th)}. ` : ''}Berhenti jika nyeri lebih dari 5/10 dan kabari terapis.</p></div>
      {items.length === 0 ? <Empty icon={Dumbbell} title="Terapis belum memberi latihan" text="Latihan akan tampil di sini setelah sesi berikutnya." source={SOURCES.program.fn} /> : (
        <>
          <Card className="row" style={{ gap: 20 }}>
            <Ring value={done} total={items.length} size={88} stroke={9} />
            <div className="sp"><h3>{left === 0 ? 'Program hari ini tuntas' : `${left} latihan lagi`}</h3><p className="t-sm t-2" style={{ marginTop: 2 }}>Lakukan 1× sehari. Ketuk bulatan setelah selesai, ketuk latihan untuk cara melakukannya.</p></div>
          </Card>
          <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
            <Segmented value={filter} onChange={setFilter} label="Status latihan" options={[['all', `Semua (${items.length})`], ['todo', `Belum (${left})`], ['done', `Selesai (${done})`]]} />
            {groups.length > 1 && <div style={{ minWidth: 200 }}><Dropdown icon={Filter} value={grp} onChange={setGrp} label="Kelompok" options={[['all', 'Semua kelompok'], ...groups.map((g) => [g, g])]} /></div>}
          </div>
          {shown.length === 0 ? <Empty title="Tidak ada latihan pada filter ini" /> : (
            <div className="kx-grid g2">
              {shown.map((e) => (
                <div key={e.exercise_id} className={`kx-ex${c.isDone(e) ? ' done' : ''}`}>
                  <button className="open" onClick={() => nav('exercise', { ex: e.exercise_id })}>
                    <Thumb e={e} media={media} />
                    <span className="sp"><b className="t-body trunc" style={{ display: 'block' }}>{e.title}</b><span className="t-sm t-2">{e.dose}</span>
                      <span style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>{isHoldExercise(e.exercise_type, e.dose, e.timer) && <Pill tone="warm" icon={TimerIcon}>Timer</Pill>}{e.has_video && <Pill icon={Video}>Video</Pill>}</span></span>
                  </button>
                  <button className="kx-ck" aria-pressed={c.isDone(e)} aria-label={`Tandai ${e.title} selesai`} onClick={() => toggle(e)}><Check size={22} strokeWidth={3} /></button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <Sheet open={!!fb} onClose={() => setFb(null)} title="Latihan selesai">
        {fb && <CompletionFeedback ex={fb} busy={busy} onSubmit={submit} onSkip={() => submit(null)} />}
      </Sheet>
    </>
  );
};

// ---------------------------------------------------------------- Detail
const useEx = (c) => {
  const items = c.data.program || [];
  const e = items.find((i) => i.exercise_id === c.route.ex) || items[0];
  const idx = items.findIndex((i) => i.exercise_id === e?.exercise_id);
  return { items, e, idx };
};

const Guide = ({ e }) => {
  const steps = toSteps(e.how_to);
  return (
    <div className="stack">
      {e.how_to ? <div><h3 style={{ marginBottom: 12 }}>Cara melakukan</h3>{steps ? <ol className="kx-num-list">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol> : <p className="t-body">{e.how_to}</p>}</div> : <p className="t-body t-2">Terapis belum menulis langkah untuk latihan ini.</p>}
      {e.progression && <Note tone="ok" icon={Check}><b>Jika sudah terasa ringan</b><p style={{ marginTop: 2 }}>{e.progression}</p></Note>}
      {e.caution && <Note icon={AlertTriangle}><b>Perhatian</b><p style={{ marginTop: 2 }}>{e.caution}</p></Note>}
    </div>
  );
};

const NoProgram = ({ c }) => (c.status.program === 'error' ? <ErrorBlock c={c} keys="program" /> : !c.data.program ? <Skeleton h={320} r={18} /> : <Empty icon={Dumbbell} title="Terapis belum memberi latihan" text="Halaman ini tampil setelah ada program latihan." source={SOURCES.program.fn} />);

export const ExerciseScreen = ({ c }) => {
  const { items, e, idx } = useEx(c); const [fb, setFb] = useState(false); const [busy, setBusy] = useState(false);
  if (!e) return <NoProgram c={c} />;
  const hold = isHoldExercise(e.exercise_type, e.dose, e.timer); const done = c.isDone(e);
  const submit = async (f) => { setBusy(true); await c.act.toggleExercise(e.exercise_id, true, null, f); setBusy(false); setFb(false); };
  return (
    <>
      <p className="t-sm t-2 num" style={{ textAlign: 'right' }}>Latihan {idx + 1} dari {items.length}</p>
      <div className="kx-grid g21">
        <div className="stack">
          <ExerciseMedia e={e} media={c.media} />
          <Card><Guide e={e} /></Card>
        </div>
        <div className="stack">
          <Card>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{e.group && <Pill tone="teal">{e.group}</Pill>}{e.exercise_type && <Pill tone="mute">{e.exercise_type === 'isometric' ? 'Isometrik · tahan' : 'Isotonik · repetisi'}</Pill>}{done && <Pill tone="ok" icon={Check}>Selesai hari ini</Pill>}</div>
            <h1>{e.title}</h1>
            <div style={{ margin: '16px 0' }}><span className="t-over">Dosis dari terapis</span><p className="display" style={{ fontSize: 28, lineHeight: '34px', marginTop: 4 }}>{e.dose || '–'}</p></div>
            <div className="stack-s">
              {hold && <Btn variant="blue" block size="lg" icon={TimerIcon} onClick={() => c.nav('timer', { ex: e.exercise_id })}>Mulai timer</Btn>}
              {e.has_video && <Btn variant="line" block icon={Video} onClick={() => c.nav('video', { ex: e.exercise_id })}>Layar video</Btn>}
              <Btn variant={done ? 'soft' : 'navy'} block icon={Check} onClick={() => (done ? c.act.toggleExercise(e.exercise_id, false) : setFb(true))}>{done ? 'Batalkan tanda selesai' : 'Tandai selesai'}</Btn>
            </div>
          </Card>
          <div className="row"><Btn variant="line" block icon={ChevronLeft} disabled={idx <= 0} onClick={() => c.nav('exercise', { ex: items[idx - 1].exercise_id })}>Sebelumnya</Btn><Btn variant="line" block disabled={idx >= items.length - 1} onClick={() => c.nav('exercise', { ex: items[idx + 1].exercise_id })}>Berikutnya<ChevronRight size={18} /></Btn></div>
        </div>
      </div>
      <Sheet open={fb} onClose={() => setFb(false)} title="Latihan selesai"><CompletionFeedback ex={e} busy={busy} onSubmit={submit} onSkip={() => submit(null)} /></Sheet>
    </>
  );
};

export const VideoScreen = ({ c }) => {
  const { items, e } = useEx(c);
  if (!e) return <NoProgram c={c} />;
  const withMedia = items.filter((i) => i.has_video || i.has_illustration);
  return (
    <>
      <div className="kx-grid g21">
        <div className="stack">
          <ExerciseMedia e={e} media={c.media} tall />
          <div><h1>{e.title}</h1><p className="t-body t-2" style={{ marginTop: 4 }}>{e.dose}</p></div>
          <Card><Guide e={e} /></Card>
        </div>
        <Card>
          <CardHead icon={Video} title="Demonstrasi lainnya" sub={`${withMedia.length} latihan punya media`} />
          {withMedia.length === 0 ? <Empty icon={Video} title="Belum ada media" source={SOURCES.media.fn} /> : (
            <div className="kx-list">{withMedia.map((i) => (
              <button key={i.exercise_id} className="row" style={{ width: '100%', padding: '10px 0', textAlign: 'left' }} onClick={() => c.nav('video', { ex: i.exercise_id })}>
                <Thumb e={i} media={c.media} /><span className="sp"><b className="t-body trunc" style={{ display: 'block', color: i.exercise_id === e.exercise_id ? 'var(--blue)' : undefined }}>{i.title}</b><span className="t-sm t-2">{i.dose}</span></span></button>))}</div>
          )}
        </Card>
      </div>
    </>
  );
};

// ---------------------------------------------------------------- Timer (logika langkah memakai lib/exerciseTimer yang sama dengan produksi)
const FIELDS = [
  ['prepare', 'Persiapan', 's', 0, 60, 5], ['work', 'Kerja', 's', 1, 600, 5], ['rest', 'Istirahat', 's', 0, 300, 5],
  ['cycles', 'Siklus', '×', 1, 99, 1], ['sets', 'Set', '×', 1, 20, 1], ['setRest', 'Istirahat antar set', 's', 0, 300, 5], ['cooldown', 'Pendinginan', 's', 0, 300, 5],
];
const PHASE_COLOR = { prepare: '#E8A23B', work: '#69C7B5', rest: '#8BD5F2', setrest: '#F3E5D0', cooldown: '#B9C7D6' };
const PHASE_LABEL = { prepare: 'Bersiap', work: 'Kerja', rest: 'Istirahat', setrest: 'Istirahat set', cooldown: 'Pendinginan' };
const QUICK = [
  ['3×30 dtk', { work: 30, rest: 15, cycles: 3, sets: 1, setRest: 30, reps: 0 }],
  ['10×tahan 5 dtk', { work: 5, rest: 3, cycles: 10, sets: 1, setRest: 30, reps: 0 }],
  ['10 mnt', { work: 600, rest: 0, cycles: 1, sets: 1, setRest: 0, reps: 0 }],
];

export const TimerScreen = ({ c }) => {
  const items = c.data.program || [];
  const pick = items.find((i) => i.exercise_id === c.route.ex) || items.find((i) => isHoldExercise(i.exercise_type, i.dose, i.timer)) || items[0];
  const [exId, setExId] = useState(pick?.exercise_id);
  const e = items.find((i) => i.exercise_id === exId) || pick;
  if (!e) return <NoProgram c={c} />;
  return <TimerBody key={e.exercise_id} c={c} e={e} items={items} onPick={setExId} />;
};

const TimerBody = ({ c, e, items, onPick }) => {
  const initial = useMemo(() => sanitizeTimerCfg(e.timer) || parseDose(e.dose), [e]);
  const [cfg, setCfg] = useState(initial);
  const [screen, setScreen] = useState('setup'); // setup | run | done
  const [running, setRunning] = useState(false);
  const [idx, setIdx] = useState(0); const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const steps = useMemo(() => buildSteps(cfg), [cfg]);
  const active = useRef(0); const last = useRef(0);
  const patch = (k, v, lo, hi) => setCfg((x) => ({ ...x, [k]: Math.min(hi, Math.max(lo, v)) }));
  const start = () => { setIdx(0); setLeft(steps[0].secs * 1000); active.current = 0; last.current = performance.now(); setScreen('run'); setRunning(true); };
  useEffect(() => {
    if (screen !== 'run' || !running) return undefined;
    last.current = performance.now();
    const t = setInterval(() => {
      const now = performance.now(); const dt = now - last.current; last.current = now; active.current += dt;
      setLeft((l) => l - dt);
    }, 100);
    return () => clearInterval(t);
  }, [screen, running]);
  useEffect(() => {
    if (screen !== 'run' || left > 0) return;
    if (idx + 1 >= steps.length) { setRunning(false); setScreen('done'); return; }
    setIdx(idx + 1); setLeft(steps[idx + 1].secs * 1000);
  }, [left, screen, idx, steps]);
  const hold = items.filter((i) => isHoldExercise(i.exercise_type, i.dose, i.timer));
  const step = steps[idx]; const total = totalSeconds(cfg);
  const skip = (d) => { const n = Math.max(0, Math.min(steps.length - 1, idx + d)); setIdx(n); setLeft(steps[n].secs * 1000); };
  const submit = async (f) => { setBusy(true); await c.act.toggleExercise(e.exercise_id, true, Math.round(active.current / 1000), f); setBusy(false); c.nav('exercise', { ex: e.exercise_id }); };

  if (screen === 'setup') {
    return (
      <>
        <div className="kx-grid g2">
          <div className="stack">
            <div><h1>{e.title}</h1><p className="t-body t-2" style={{ marginTop: 4 }}>{e.dose ? `Dosis terapis ${e.dose}` : 'Atur sendiri'}</p></div>
            {hold.length > 1 && <Dropdown value={e.exercise_id} onChange={onPick} label="Pilih latihan" icon={TimerIcon} options={hold.map((i) => [i.exercise_id, i.title])} />}
            <ExerciseMedia e={e} media={c.media} />
            <Card className="row"><span className="sp t-sm t-2">Total durasi</span><b className="display num" style={{ fontSize: 32 }}>{fmtClock(total)}</b></Card>
          </div>
          <div className="stack">
            <div className="kx-chips"><button className="kx-chip" onClick={() => setCfg(initial)}>Sesuai terapis</button>{QUICK.map(([l, v]) => <button key={l} className="kx-chip" onClick={() => setCfg((x) => ({ ...x, ...v }))}>{l}</button>)}</div>
            <div className="stack-s">{FIELDS.map(([k, label, unit, lo, hi, inc]) => (
              <div className="kx-stepper" key={k}><span className="t-body" style={{ fontWeight: 600 }}>{label}</span>
                <span className="b"><button aria-label={`Kurangi ${label}`} onClick={() => patch(k, cfg[k] - inc, lo, hi)}><Minus size={16} /></button><b>{cfg[k]}{unit === 's' ? ' dtk' : '×'}</b><button aria-label={`Tambah ${label}`} onClick={() => patch(k, cfg[k] + inc, lo, hi)}><Plus size={16} /></button></span></div>))}</div>
            <Btn variant="blue" size="lg" block icon={Play} onClick={start} disabled={!steps.length}>Mulai</Btn>
          </div>
        </div>
      </>
    );
  }
  if (screen === 'done') {
    return (
      <div className="stack" style={{ maxWidth: 520, margin: '0 auto', width: '100%' }}>
        <div style={{ textAlign: 'center' }}><span className="kx-ck" style={{ background: 'var(--teal)', borderColor: 'var(--teal)', color: '#fff', width: 64, height: 64, margin: '0 auto 12px', display: 'grid' }}><Check size={32} strokeWidth={3} /></span><h1>Latihan selesai</h1><p className="t-body t-2">Kerja bagus. Bila tidak ada nyeri berlebih, tandai latihan ini selesai.</p></div>
        <Card><CompletionFeedback ex={e} busy={busy} secs={Math.round(active.current / 1000)} onSubmit={submit} onSkip={() => submit(null)} /></Card>
        <Btn variant="ghost" block onClick={() => setScreen('setup')}>Ulangi / ubah pengaturan</Btn>
      </div>
    );
  }
  const color = PHASE_COLOR[step.kind];
  return (
    <div className="stack" style={{ maxWidth: 560, margin: '0 auto', width: '100%' }}>
      <div className="kx-timer">
        <div className="row" style={{ width: '100%' }}><span className="sp t-sm" style={{ opacity: .8 }}>{e.title}</span><span className="t-sm num" style={{ opacity: .8 }}>{idx + 1}/{steps.length}</span></div>
        <span className="ph" style={{ background: color }}>{step.label && step.kind === 'work' && step.label !== 'Work' ? step.label : PHASE_LABEL[step.kind]}</span>
        <div className="clock" role="timer" aria-live="off">{fmtClock(left / 1000)}</div>
        <p className="t-sm" style={{ opacity: .75 }}>{step.set ? `Set ${step.set}/${cfg.sets}` : ''}{step.cycle ? ` · Siklus ${step.cycle}/${cfg.cycles}` : ''}</p>
        <div className="segs" aria-hidden="true">{steps.map((s, i) => <i key={i} style={{ flexGrow: s.secs }}><b style={{ width: i < idx ? '100%' : i === idx ? `${Math.max(0, Math.min(100, (1 - left / (s.secs * 1000)) * 100))}%` : 0, background: PHASE_COLOR[s.kind] }} /></i>)}</div>
        <div className="ctl">
          <button className="sm" aria-label="Tahap sebelumnya" onClick={() => skip(-1)}><SkipBack size={20} /></button>
          <button className={`play${running ? " run" : ""}`} aria-label={running ? 'Jeda' : 'Lanjutkan'} onClick={() => setRunning((r) => !r)}>{running ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}</button>
          <button className="sm" aria-label="Tahap berikutnya" onClick={() => skip(1)}><SkipForward size={20} /></button>
        </div>
      </div>
      <Btn variant="line" block onClick={() => { setRunning(false); setScreen('setup'); }}>Berhenti & ubah pengaturan</Btn>
    </div>
  );
};

// ---------------------------------------------------------------- Halaman feedback mandiri
export const FeedbackScreen = ({ c }) => {
  const items = c.data.program || [];
  const [exId, setExId] = useState(c.route.ex || items[0]?.exercise_id);
  const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  const e = items.find((i) => i.exercise_id === exId) || items[0];
  if (!e) return <NoProgram c={c} />;
  const submit = async (f) => { setBusy(true); await c.act.toggleExercise(e.exercise_id, true, null, f); setBusy(false); setSent(true); };
  return (
    <div className="stack" style={{ maxWidth: 560, margin: '0 auto', width: '100%' }}>
      {sent ? (
        <Card className="stack" style={{ textAlign: 'center', alignItems: 'center' }}>
          <span className="kx-ck" style={{ background: 'var(--teal)', borderColor: 'var(--teal)', color: '#fff', width: 64, height: 64, display: 'grid' }}><Check size={32} strokeWidth={3} /></span>
          <h2>Latihan dicatat selesai</h2><p className="t-body t-2">Terapis dapat melihat rasa nyeri dan catatan Anda sebelum sesi berikutnya.</p>
          <div className="row" style={{ width: '100%' }}><Btn variant="line" block onClick={() => setSent(false)}>Catat lagi</Btn><Btn block onClick={() => c.nav('program')}>Ke program</Btn></div>
        </Card>
      ) : (
        <>
          <div className="kx-hello"><h1>Latihan selesai</h1><p className="t-body t-2">Beri tahu terapis bagaimana rasanya.</p></div>
          {items.length > 1 && <Dropdown value={e.exercise_id} onChange={setExId} label="Pilih latihan" icon={Dumbbell} options={items.map((i) => [i.exercise_id, i.title])} />}
          <Card><CompletionFeedback ex={e} busy={busy} onSubmit={submit} onSkip={() => submit(null)} /></Card>
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- Edukasi (parser sama dengan produksi)
const BULLET = /^\s*[-•*]\s+/;
const parseEducation = (text) => {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.some((l) => BULLET.test(l))) return null;
  const g = { do: [], avoid: [], warn: [], compress: null };
  lines.forEach((raw) => {
    const l = raw.replace(BULLET, '');
    if (/^(informasikan|segera|hubungi)\b/i.test(l) || /kesemutan|kelemahan/i.test(l)) g.warn.push(l);
    else if (/^hindari\b/i.test(l)) g.avoid.push(l);
    else if (/kompres/i.test(l)) {
      const [hot, cold] = l.split(/,?\s*(?:dan\s+)?(?=kompres\s+dingin)/i);
      g.compress = cold && /hangat/i.test(hot) ? { hot: cap(hot.replace(/[,\s]+$/, '')), cold: cap(cold) } : { plain: l };
    } else g.do.push(l);
  });
  return g;
};

export const EducationScreen = ({ c }) => {
  const text = c.data.home?.latest_education; const [kind, setKind] = useState('hot');
  const g = parseEducation(text);
  if (!c.data.home) return <Skeleton h={300} r={18} />;
  if (!text) return <Empty icon={BookOpen} title="Belum ada panduan di rumah" text="Panduan tampil dari edukasi SOAP terbaru yang diisi terapis." source={SOURCES.home.fn} />;
  return (
    <>
      <div className="kx-hello"><h1>Panduan di rumah</h1><p className="t-body t-2">Dari catatan edukasi terapis pada sesi terakhir.</p></div>
      {!g ? <Card><p className="t-body" style={{ whiteSpace: 'pre-line' }}>{text}</p></Card> : (
        <div className="kx-grid g2">
          {g.do.length > 0 && <Card><CardHead icon={Check} title="Lakukan" /><div className="stack-s">{g.do.map((t, i) => <div className="row" key={i} style={{ alignItems: 'flex-start' }}><Check size={18} color="#2FA77A" style={{ marginTop: 2, flex: 'none' }} /><p className="t-body sp">{cap(t)}</p></div>)}</div></Card>}
          {g.avoid.length > 0 && <Card><CardHead icon={Ban} title="Hindari" /><div className="stack-s">{g.avoid.map((t, i) => <div className="row" key={i} style={{ alignItems: 'flex-start' }}><Ban size={18} color="#E8A23B" style={{ marginTop: 2, flex: 'none' }} /><p className="t-body sp">{cap(t)}</p></div>)}</div></Card>}
          {g.compress && (
            <Card><CardHead icon={Flame} title="Kompres" sub={g.compress.plain ? undefined : 'Sesuai kondisi'} />
              {g.compress.plain ? <p className="t-body">{cap(g.compress.plain)}</p> : (<><Segmented value={kind} onChange={setKind} label="Kondisi" options={[['hot', 'Terasa kaku'], ['cold', 'Nyeri naik']]} />
                <p className="t-body" style={{ marginTop: 14 }}>{kind === 'hot' ? g.compress.hot : g.compress.cold}</p></>)}
            </Card>)}
          {g.warn.length > 0 && <Card className="warm"><CardHead icon={AlertTriangle} title="Hubungi terapis segera" /><div className="stack-s">{g.warn.map((t, i) => <p key={i} className="t-body">{cap(t)}</p>)}</div>
            <Btn variant="line" block style={{ marginTop: 14 }} onClick={() => c.nav('chat')}>Buka chat</Btn></Card>}
        </div>
      )}
    </>
  );
};
