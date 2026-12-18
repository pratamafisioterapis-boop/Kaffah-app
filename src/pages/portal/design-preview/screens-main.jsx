import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Bone, CalendarCheck, CalendarPlus, Check, ChevronRight, ClipboardList, Dumbbell, Flame, Gauge, Layers, Ruler, StickyNote, Target, TrendingUp, WifiOff, BookOpen, Stethoscope } from 'lucide-react';
import { Btn, Card, CardHead, Empty, Note, Pill, Progress, Ring, Skeleton, Sheet, Source, Tabs } from './kit';
import { MeasureChart, PainChart } from './charts';
import { PHASES, SOURCES, cap, classifyMeasure, daysUntil, fmtDate, fmtTime, fmtVal, greeting, initials, journeyOf, shortName } from './data';

export const ErrorBlock = ({ c, keys, title = 'Data belum bisa dimuat' }) => (
  <Empty icon={WifiOff} title={title} text="Periksa koneksi lalu coba lagi. Data Anda tetap aman tersimpan." action={<Btn variant="soft" onClick={() => c.reload(keys)}>Coba lagi</Btn>} />
);

export const PhaseSteps = ({ goals }) => {
  const j = journeyOf(goals);
  if (!j) return <Empty icon={Target} title="Fase pemulihan belum tersedia" text="Fase dihitung dari progres target terapi. Terapis belum mencatat target." source={SOURCES.goals.fn} />;
  return (
    <div className="stack">
      <div className="kx-steps">
        {PHASES.map(([name], i) => {
          const st = j.done || i < j.idx ? 'done' : i === j.idx ? 'now' : '';
          return <div key={name} className={`st ${st}`}><span className="d">{st === 'done' ? <Check size={13} strokeWidth={3} /> : st === 'now' ? <i /> : null}</span>{name}</div>;
        })}
      </div>
      <div className="row t-sm"><span className="sp t-2">{j.done ? 'Semua target tercapai' : PHASES[j.idx][1]}</span>{!j.done && <b className="num">Fase ini {j.pct}%</b>}</div>
    </div>
  );
};

const HomeSkeleton = () => (
  <>
    <Skeleton h={32} w="60%" /><div className="kx-grid g21"><Skeleton h={180} r={18} /><Skeleton h={180} r={18} /></div>
    <div className="kx-grid stats">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={92} r={18} />)}</div>
  </>
);

const WEEK_LBL = ['M', 'S', 'S', 'R', 'K', 'J', 'S'];

export const HomeScreen = ({ c }) => {
  const { data, status, nav } = c;
  const h = data.home; const goals = data.goals || [];
  if (status.home === 'error') return <ErrorBlock c={c} keys="home" />;
  if (!h) return <HomeSkeleton />;
  const na = h.next_appointment; const j = journeyOf(goals);
  const items = data.program || [];
  const total = items.length || h.program_total || 0;
  const done = items.length ? c.doneCount : h.program_done_today || 0;
  const left = total - done;
  const achieved = goals.filter((g) => g.progress >= 100).length;
  return (
    <>
      <div className="kx-hello">
        <p className="t-sm t-2">{fmtDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <h1>{greeting()}, {h.first_name}</h1>
        <div className="meta">
          {h.complaint && <Pill icon={Stethoscope}>{h.complaint}</Pill>}
          {h.therapist && <Pill tone="mute">bersama {shortName(h.therapist)}</Pill>}
          {h.sessions_done > 0 && <Pill tone="warm">Sesi ke-{h.sessions_done}</Pill>}
        </div>
      </div>

      <div className="kx-grid g21">
        <Card>
          <CardHead icon={Layers} title="Peta pemulihan" sub={j ? `Fase ${j.idx + 1} dari 4` : undefined} action={<Btn variant="ghost" size="sm" onClick={() => nav('progress')}>Detail<ChevronRight size={16} /></Btn>} />
          <PhaseSteps goals={goals} />
        </Card>
        {na ? (
          <Card>
            <CardHead icon={CalendarCheck} title="Sesi berikutnya" />
            <div className="row" style={{ gap: 16 }}>
              <div className="kx-date"><small>{fmtDate(na.appointment_date, { month: 'short' }).toUpperCase()}</small><b className="num">{new Date(na.appointment_date).getDate()}</b></div>
              <div className="sp"><h3>{fmtDate(na.appointment_date, { weekday: 'long' })}, {fmtTime(na.appointment_date)}</h3>
                <p className="t-sm t-2">{[na.therapist && shortName(na.therapist), daysUntil(na.appointment_date)].filter(Boolean).join(' · ')}</p></div>
            </div>
            {c.canBook && <Btn variant="line" block icon={CalendarPlus} style={{ marginTop: 16 }} onClick={() => nav('booking')}>Atur jadwal lain</Btn>}
          </Card>
        ) : (
          <Card>
            <CardHead icon={CalendarPlus} title="Sesi berikutnya" />
            <p className="t-body t-2">Belum ada jadwal sesi yang tercatat.</p>
            {c.canBook ? <Btn block style={{ marginTop: 16 }} icon={CalendarPlus} onClick={() => nav('booking')}>Booking jadwal</Btn>
              : <p className="t-xs t-2" style={{ marginTop: 12 }}>Booking mandiri belum diaktifkan klinik ({SOURCES.features.fn}).</p>}
          </Card>
        )}
      </div>

      <div className="kx-grid stats">
        <Card className="tight kx-stat"><small>Nyeri terakhir</small><b>{h.vas_latest != null ? <>{h.vas_latest}<sub>/10</sub></> : '–'}</b>
          <small>{h.vas_latest != null ? (h.vas_first != null && h.vas_first !== h.vas_latest ? `Awal ${h.vas_first}/10` : 'Dicatat terapis') : 'Belum tercatat'}</small></Card>
        <Card className="tight kx-stat"><small>Latihan beruntun</small><b>{h.streak_days}<sub>hari</sub></b><small>Berturut-turut</small></Card>
        <Card className="tight kx-stat"><small>Sesi selesai</small><b>{h.sessions_done}</b><small>Total sesi terapi</small></Card>
        <Card className="tight kx-stat"><small>Target tercapai</small><b>{goals.length ? <>{achieved}<sub>/{goals.length}</sub></> : '–'}</b><small>{goals.length ? `Rata-rata ${j?.avg ?? 0}%` : 'Belum ada target'}</small></Card>
      </div>

      <div className="kx-grid g2">
        <Card>
          <CardHead icon={Dumbbell} title="Latihan hari ini" sub={total ? (left === 0 ? 'Semua selesai hari ini. Kerja bagus.' : `Sisa ${left} latihan`) : undefined} action={total > 0 && <Ring value={done} total={total} size={56} stroke={6} />} />
          {total === 0 ? <Empty icon={Dumbbell} title="Belum ada program latihan" text="Latihan akan tampil setelah terapis memberikannya." source={SOURCES.program.fn} /> : (
            <>
              <div className="kx-list">{items.slice(0, 3).map((e) => (
                <button key={e.exercise_id} className="row" style={{ width: '100%', padding: '10px 0', textAlign: 'left' }} onClick={() => nav('exercise', { ex: e.exercise_id })}>
                  <span className="kx-ck" style={{ width: 28, height: 28, borderWidth: 2 }} aria-hidden="true" data-on={c.isDone(e)} {...(c.isDone(e) ? { 'aria-pressed': true } : {})}><Check size={14} strokeWidth={3} /></span>
                  <span className="sp"><b className="t-body trunc" style={{ display: 'block' }}>{e.title}</b><span className="t-sm t-2">{e.dose}</span></span><ChevronRight size={16} className="t-2" />
                </button>))}</div>
              <Btn block style={{ marginTop: 12 }} onClick={() => nav('program')}>{left === 0 ? 'Lihat latihan' : 'Lanjut latihan'}</Btn>
            </>
          )}
        </Card>
        <Card>
          <CardHead icon={Activity} title="Aktivitas minggu ini" sub="Hari dengan latihan tercatat" />
          {(h.week || []).length ? (
            <div className="kx-week">{h.week.map((d) => (
              <div key={d.date} className={`${d.done ? 'done' : ''} ${d.today ? 'today' : ''}`}><span>{WEEK_LBL[new Date(`${d.date}T00:00:00`).getDay()]}</span><i><Check size={15} strokeWidth={3} /></i></div>))}</div>
          ) : <Empty title="Belum ada aktivitas" source={SOURCES.home.fn} />}
        </Card>
      </div>

      <div className="kx-grid g2">
        <Card className="warm">
          <CardHead icon={StickyNote} title="Catatan dari terapis" />
          {h.latest_note ? (
            <><p className="kx-quote">“{h.latest_note}”</p>
              {h.therapist && <div className="row" style={{ marginTop: 14 }}><span className="kx-avatar sm">{initials(shortName(h.therapist))}</span><span className="t-sm">{shortName(h.therapist)}</span></div>}</>
          ) : <p className="t-body t-2">Belum ada catatan dari terapis.</p>}
        </Card>
        <Card>
          <CardHead icon={BookOpen} title="Panduan di rumah" />
          {h.latest_education ? (
            <><p className="t-body t-2" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'pre-line' }}>{h.latest_education}</p>
              <Btn variant="soft" block style={{ marginTop: 14 }} onClick={() => nav('education')}>Baca panduan</Btn></>
          ) : <p className="t-body t-2">Belum ada panduan dari SOAP terbaru.</p>}
        </Card>
      </div>
    </>
  );
};

// ---------------------------------------------------------------- Progres
const MeasureCard = ({ m }) => {
  const pts = m.points || [];
  const first = pts[0], last = pts[pts.length - 1];
  const delta = pts.length > 1 && first.op != null && last.op != null ? last.op - first.op : null;
  const good = delta == null || delta === 0 || m.higher_is_better == null ? null : (delta > 0) === m.higher_is_better;
  const unit = m.unit ? ` ${m.unit}` : '';
  const max = Number(m.scale_max) || Math.max(...pts.flatMap((p) => [p.op, p.contra]).filter((v) => v != null), 1);
  return (
    <Card>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="sp"><h3>{m.name}</h3><p className="t-sm t-2">Terakhir {fmtDate(last.d, { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
        {delta != null && delta !== 0 && <Pill tone={good === true ? 'ok' : good === false ? 'warn' : undefined}>{delta > 0 ? '+' : ''}{fmtVal(delta)}{unit}</Pill>}
      </div>
      <div style={{ margin: '12px 0 4px' }}><span className="display">{fmtVal(last.op)}</span><span className="t-body t-2">{unit}</span></div>
      {pts.length > 1 ? <MeasureChart points={pts} unit={m.unit} /> : <p className="t-sm t-2">Grafik muncul setelah dua pengukuran.</p>}
      {m.bilateral && last.contra != null && (
        <div className="kx-cmp" style={{ marginTop: 14 }}>
          <div className="r"><span>Sisi terapi</span><div className="tr"><i style={{ width: `${Math.min(100, (last.op / max) * 100)}%`, background: '#2586B8' }} /></div><b>{fmtVal(last.op)}{unit}</b></div>
          <div className="r"><span>Sisi sehat</span><div className="tr"><i style={{ width: `${Math.min(100, (last.contra / max) * 100)}%`, background: '#69C7B5' }} /></div><b>{fmtVal(last.contra)}{unit}</b></div>
        </div>
      )}
    </Card>
  );
};

const MeasureTab = ({ c, kind, icon: Icon, label }) => {
  const po = c.data.postop;
  const all = (po?.measures || []).filter((m) => (m.points || []).length > 0);
  const list = all.filter((m) => (kind === 'strength' ? ['strength', 'other'] : ['rom']).includes(classifyMeasure(m)));
  if (c.status.postop === 'error') return <ErrorBlock c={c} keys="postop" />;
  if (!list.length) {
    return <Empty icon={Icon} title={`Belum ada pengukuran ${label}`} text={po ? 'Hasil akan tampil di sini setelah terapis mencatat pengukuran.' : 'Pengukuran hanya tersedia bagi pasien dengan episode pemulihan (pasca operasi / cedera) yang dibuat terapis. Tidak ada angka perkiraan yang ditampilkan.'} source={SOURCES.postop.fn} />;
  }
  return (
    <>
      <div className="kx-grid g2">{list.map((m) => <MeasureCard key={m.code} m={m} />)}</div>
      <p className="t-xs t-2">Pengukuran dikelompokkan otomatis dari nama dan satuannya; angka berasal dari catatan terapis.</p>
    </>
  );
};

const PainTab = ({ c }) => {
  const entries = (c.data.progress?.entries || []).filter((e) => e.vas != null);
  const fb = (c.feedbackList || []).filter((f) => f.vas != null);
  if (c.status.progress === 'error') return <ErrorBlock c={c} keys="progress" />;
  if (!entries.length && !fb.length) return <Empty icon={TrendingUp} title="Nilai nyeri belum tercatat" text="Nilai nyeri tampil setelah terapis mencatatnya saat sesi, atau setelah Anda mengirim laporan keluhan." source={`${SOURCES.progress.fn} · ${SOURCES.feedback.fn}`} />;
  const series = [];
  if (entries.length) series.push({ name: 'Dicatat terapis', color: '#2586B8', points: entries.map((e) => ({ t: new Date(e.date).getTime(), v: e.vas })) });
  if (fb.length) series.push({ name: 'Dilaporkan Anda', color: '#69C7B5', dashed: true, points: [...fb].sort((a, b) => new Date(a.at) - new Date(b.at)).map((f) => ({ t: new Date(f.at).getTime(), v: f.vas })) });
  const base = entries.length ? entries : [...fb].sort((a, b) => new Date(a.at) - new Date(b.at));
  const first = base[0].vas, last = base[base.length - 1].vas, min = Math.min(...base.map((e) => e.vas));
  const d = last - first;
  return (
    <>
      <div className="kx-grid stats">
        <Card className="tight kx-stat"><small>Terakhir</small><b>{last}<sub>/10</sub></b></Card>
        <Card className="tight kx-stat"><small>Awal</small><b>{first}<sub>/10</sub></b></Card>
        <Card className="tight kx-stat"><small>Terendah</small><b>{min}<sub>/10</sub></b></Card>
        <Card className="tight kx-stat"><small>Perubahan</small><b style={{ color: d < 0 ? 'var(--ok)' : d > 0 ? '#B4444B' : undefined }}>{d > 0 ? '+' : ''}{d}</b><small>{d < 0 ? 'Membaik' : d > 0 ? 'Meningkat' : 'Tetap'}</small></Card>
      </div>
      <Card>
        <CardHead icon={TrendingUp} title="Skala nyeri 0–10" sub="Sentuh atau arahkan kursor pada titik untuk detail" />
        <PainChart series={series} />
        <div className="kx-legend" style={{ marginTop: 12 }}>{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}<span><i style={{ background: '#E4F5EE', border: '1px solid #cfe9dd' }} />Ringan (0–3)</span><span><i style={{ background: '#FCEBEC', border: '1px solid #f3cfd2' }} />Berat (7–10)</span></div>
      </Card>
      <Note tone="info" icon={AlertTriangle}>Berhenti latihan jika nyeri lebih dari 5/10 dan kabari terapis (aturan program latihan yang sama dengan aplikasi saat ini).</Note>
    </>
  );
};

const SessionsTab = ({ c }) => {
  const entries = [...(c.data.progress?.entries || [])].reverse();
  const [sel, setSel] = useState(null);
  if (c.status.progress === 'error') return <ErrorBlock c={c} keys="progress" />;
  if (!entries.length) return <Empty icon={ClipboardList} title="Belum ada sesi tercatat" source={SOURCES.progress.fn} />;
  return (
    <Card>
      <CardHead icon={ClipboardList} title="Riwayat sesi terapi" sub={`${entries.length} sesi tercatat · ketuk untuk catatan perkembangan`} />
      <ul className="kx-tl">
        {entries.map((e, i) => (
          <li key={e.no} className={`click ${i === 0 ? 'now' : 'done'}`} onClick={() => setSel(e)}>
            <div className="row"><h4 className="sp">Sesi {e.no} · {fmtDate(e.date, { day: 'numeric', month: 'long', year: 'numeric' })}</h4>{e.vas != null && <Pill tone={e.vas >= 7 ? 'err' : e.vas >= 4 ? 'warn' : 'ok'}>Nyeri {e.vas}/10</Pill>}</div>
            <p className="t-sm t-2" style={{ marginTop: 4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{e.update ? cap(e.update) : 'Tidak ada catatan perkembangan untuk sesi ini.'}</p>
          </li>
        ))}
      </ul>
      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel ? `Sesi ${sel.no}` : ''}>
        {sel && (<div className="stack"><p className="t-sm t-2">{fmtDate(sel.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          {sel.vas != null && <Pill tone="teal">Nyeri {sel.vas}/10</Pill>}
          <p className="t-body" style={{ whiteSpace: 'pre-line' }}>{sel.update ? cap(sel.update) : 'Tidak ada catatan perkembangan untuk sesi ini.'}</p></div>)}
      </Sheet>
    </Card>
  );
};

const DiagnosisTab = ({ c }) => {
  const history = c.data.progress?.history || [];
  if (c.status.progress === 'error') return <ErrorBlock c={c} keys="progress" />;
  if (!history.length) return <Empty icon={Stethoscope} title="Belum ada riwayat diagnosis" source={SOURCES.progress.fn} />;
  return (
    <Card>
      <CardHead icon={Stethoscope} title="Riwayat diagnosis" sub="Setiap diagnosis baru mencatat perkembangan dari awal." />
      <ul className="kx-tl">
        {history.map((h) => (
          <li key={h.no} className={h.is_current ? 'now' : 'done'}>
            <div className="row"><h4 className="sp">{h.label || 'Diagnosis belum dicatat'}</h4><Pill tone={h.is_current ? 'ok' : 'mute'}>{h.is_current ? 'Sedang berjalan' : 'Sebelumnya'}</Pill></div>
            <p className="t-sm t-2" style={{ marginTop: 4 }}>
              {fmtDate(h.started_on, { day: 'numeric', month: 'short', year: 'numeric' })}{h.ended_on !== h.started_on && ` – ${fmtDate(h.ended_on, { day: 'numeric', month: 'short', year: 'numeric' })}`}
              {` · ${h.sessions} sesi`}{h.vas_first != null && h.vas_last != null && ` · Nyeri ${h.vas_first}/10${h.sessions > 1 ? ` → ${h.vas_last}/10` : ''}`}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
};

const GoalsTab = ({ c }) => {
  const goals = c.data.goals || [];
  const [sel, setSel] = useState(0);
  if (!goals.length) return <Empty icon={Target} title="Belum ada target terapi" text="Terapis belum menetapkan target." source={SOURCES.goals.fn} />;
  const g = goals[Math.min(sel, goals.length - 1)];
  const hist = g.history || [];
  const prev = hist.length > 1 ? hist[hist.length - 2].progress : null;
  return (
    <div className="kx-grid g2">
      <Card>
        <CardHead icon={Target} title="Target terapi" sub="Pilih target untuk melihat kemajuan per sesi" />
        <div className="stack-s">{goals.map((x, i) => (
          <button key={x.id} className="kx-pick" aria-pressed={x.id === g.id} onClick={() => setSel(i)} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <span className="row"><b className="sp t-body">{x.text}</b>{x.progress >= 100 ? <Pill tone="ok">Tercapai</Pill> : <b className="num">{x.progress}%</b>}</span>
            <Progress value={x.progress} tone={x.progress >= 100 ? 'ok' : undefined} label={x.text} />
          </button>))}</div>
      </Card>
      <Card>
        <CardHead title={g.text} sub={hist.length ? `Awal ${hist[0].progress}%, kini ${g.progress}%` : `Kini ${g.progress}%`} />
        {hist.length ? (
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 160 }} aria-label="Riwayat target terpilih">
            {hist.slice(-8).map((h, i, arr) => (
              <div key={`${h.date}-${i}`} style={{ flex: 1, height: `${Math.max(h.progress, 6)}%`, background: i === arr.length - 1 ? '#2586B8' : '#CFE6F3', borderRadius: 8, position: 'relative' }}>
                <span className="t-xs num" style={{ position: 'absolute', top: -18, left: 0, right: 0, textAlign: 'center' }}>{h.progress}%</span>
              </div>))}
          </div>
        ) : <p className="t-sm t-2">Riwayat per sesi belum tersedia.</p>}
        {prev != null && g.progress - prev > 0 && <p className="t-sm" style={{ marginTop: 14 }}><b style={{ color: 'var(--ok)' }}>+{g.progress - prev} poin</b> sejak sesi lalu.</p>}
      </Card>
    </div>
  );
};

const SummaryTab = ({ c, go }) => {
  const goals = c.data.goals || []; const j = journeyOf(goals); const po = c.data.postop;
  const phase = po?.phase_info;
  const days = po ? Math.floor((Date.now() - new Date(`${po.surgery_date}T00:00:00`).getTime()) / 86400000) : null;
  const entries = (c.data.progress?.entries || []).filter((e) => e.vas != null);
  return (
    <>
      <div className="kx-grid g21">
        <Card>
          <CardHead icon={Gauge} title="Ringkasan pemulihan" sub="Dihitung dari rata-rata progres target terapi yang dicatat terapis" />
          {j ? (
            <div className="row" style={{ gap: 24, flexWrap: 'wrap' }}>
              <Ring value={j.avg} total={100} size={112} stroke={10} text={`${j.avg}%`} label={`Rata-rata progres target ${j.avg} persen`} />
              <div className="sp" style={{ minWidth: 200 }}><h2>Fase {j.idx + 1}: {PHASES[j.idx][0]}</h2><p className="t-body t-2" style={{ marginTop: 4 }}>{PHASES[j.idx][1]}</p>
                <p className="t-sm" style={{ marginTop: 8 }}>{achievedText(goals)}</p></div>
            </div>
          ) : <Empty icon={Target} title="Persentase pemulihan belum tersedia" text="Angka hanya ditampilkan bila terapis mengisi progres target. Tidak ada estimasi yang ditampilkan sebagai ukuran klinis." source={SOURCES.goals.fn} />}
        </Card>
        <Card>
          <CardHead icon={TrendingUp} title="Nyeri" action={<Btn variant="ghost" size="sm" onClick={() => go('nyeri')}>Grafik<ChevronRight size={16} /></Btn>} />
          {entries.length ? <><span className="display">{entries[entries.length - 1].vas}</span><span className="t-body t-2">/10 terakhir</span>
            {entries.length > 1 && <p className="t-sm" style={{ marginTop: 6 }}>Awal {entries[0].vas}/10 · {entries.length} sesi</p>}</> : <p className="t-body t-2">Belum tercatat.</p>}
        </Card>
      </div>
      <Card><CardHead icon={Layers} title="Linimasa fase pemulihan" /><PhaseSteps goals={goals} />
        <hr className="kx-divider" />
        <div className="stack-s">{PHASES.map(([n, d], i) => (<div key={n} className="row" style={{ alignItems: 'flex-start' }}>
          <Pill tone={j && (j.done || i < j.idx) ? 'ok' : j && i === j.idx ? undefined : 'mute'}>Fase {i + 1}</Pill><div className="sp"><h4>{n}</h4><p className="t-sm t-2">{d}</p></div></div>))}</div>
      </Card>
      {po && (
        <Card>
          <CardHead icon={Bone} title={po.episode_type === 'conservative' ? 'Pemulihan cedera' : 'Pemulihan pasca operasi'} sub={`${String(po.procedure_name || '').replace(/\s*\(kombinasi\)/i, '')} · ${fmtDate(po.surgery_date, { day: 'numeric', month: 'long', year: 'numeric' })}`} />
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            {days != null && days >= 0 && <Pill tone="teal">{days < 7 ? `${days} hari` : `Minggu ke-${Math.floor(days / 7)}`} sejak {po.episode_type === 'conservative' ? 'cedera' : 'operasi'}</Pill>}
            {phase?.no && <Pill>Fase {phase.no}{phase.total ? ` dari ${phase.total}` : ''}{phase.label ? ` · ${phase.label}` : ''}</Pill>}
          </div>
          {po.restrictions && <Note icon={AlertTriangle}><b>Batasan dari dokter/terapis</b><p style={{ marginTop: 4, whiteSpace: 'pre-line' }}>{po.restrictions}</p></Note>}
        </Card>
      )}
      <div className="kx-grid g3">
        {[['target', Target, 'Target terapi'], ['rom', Ruler, 'ROM'], ['kekuatan', Dumbbell, 'Kekuatan otot']].map(([k, I, l]) => (
          <button key={k} className="kx-card row" style={{ textAlign: 'left' }} onClick={() => go(k)}><I size={20} className="t-2" /><b className="sp">{l}</b><ChevronRight size={16} className="t-2" /></button>))}
      </div>
    </>
  );
};
const achievedText = (goals) => { const a = goals.filter((g) => g.progress >= 100).length; return `${a} dari ${goals.length} target tercapai`; };

export const ProgressScreen = ({ c, params }) => {
  const [tab, setTab] = useState(params?.tab || 'ringkasan');
  const loading = !c.data.progress && c.status.progress !== 'error';
  const tabs = [['ringkasan', 'Ringkasan'], ['target', 'Target'], ['nyeri', 'Nyeri'], ['rom', 'ROM'], ['kekuatan', 'Kekuatan'], ['sesi', 'Sesi'], ['diagnosis', 'Diagnosis']];
  const ep = (c.data.progress?.history || []).find((h) => h.is_current);
  return (
    <>
      <div className="kx-hello"><h1>Perjalanan pemulihan</h1>{(ep?.label || c.data.home?.complaint) && <p className="t-body t-2">{ep?.label || c.data.home?.complaint}</p>}</div>
      <Tabs value={tab} onChange={setTab} options={tabs} label="Bagian progres" />
      {loading ? <div className="stack"><Skeleton h={120} r={18} /><Skeleton h={260} r={18} /></div> : (
        <div className="stack" role="tabpanel">
          {tab === 'ringkasan' && <SummaryTab c={c} go={setTab} />}
          {tab === 'target' && <GoalsTab c={c} />}
          {tab === 'nyeri' && <PainTab c={c} />}
          {tab === 'rom' && <MeasureTab c={c} kind="rom" icon={Ruler} label="ROM" />}
          {tab === 'kekuatan' && <MeasureTab c={c} kind="strength" icon={Dumbbell} label="kekuatan otot" />}
          {tab === 'sesi' && <SessionsTab c={c} />}
          {tab === 'diagnosis' && <DiagnosisTab c={c} />}
        </div>
      )}
    </>
  );
};
