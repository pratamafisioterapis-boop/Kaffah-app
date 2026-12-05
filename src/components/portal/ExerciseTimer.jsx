import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Play, Pause, SkipForward, SkipBack, Minus, Plus, Check, Volume2, VolumeX } from 'lucide-react';
import { parseDose, buildSteps, totalSeconds, fmtClock } from '@/lib/exerciseTimer';

const FIELDS = [
  ['prepare', 'Bersiap', 's', 0, 60, 5],
  ['work', 'Kerja', 's', 1, 600, 5],
  ['rest', 'Istirahat', 's', 0, 300, 5],
  ['cycles', 'Siklus', 'x', 1, 99, 1],
  ['sets', 'Set', 'x', 1, 20, 1],
  ['setRest', 'Istirahat antar set', 's', 0, 300, 5],
  ['cooldown', 'Pendinginan', 's', 0, 300, 5],
];
const COLORS = { prepare: '#F2B544', work: '#1C7550', rest: '#24719F', setrest: '#24719F', cooldown: '#6B7C8A' };

// Timer latihan bergaya Tabata, terisi otomatis dari dosis yang diberikan terapis.
const ExerciseTimer = ({ title, dose, done, onClose, onDone }) => {
  const [cfg, setCfg] = useState(() => parseDose(dose));
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(0);
  const [sound, setSound] = useState(true);
  const [finished, setFinished] = useState(false);
  const steps = useMemo(() => buildSteps(cfg), [cfg]);
  const endAt = useRef(0);
  const audio = useRef(null);
  const lock = useRef(null);
  const lastBeep = useRef(-1);

  const beep = useCallback((freq = 880, ms = 140) => {
    if (!sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio.current = audio.current || new Ctx();
      const ctx = audio.current;
      if (ctx.state === 'suspended') ctx.resume();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq; g.gain.value = 0.2;
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + ms / 1000);
    } catch { /* tanpa suara */ }
  }, [sound]);
  const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* abaikan */ } };

  const goto = useCallback((i, autoStart = true) => {
    if (i >= steps.length) {
      setRunning(false); setFinished(true); beep(660, 500); buzz([200, 100, 200, 100, 300]);
      return;
    }
    const j = Math.max(0, i);
    setIdx(j); setLeft(steps[j].secs); lastBeep.current = -1;
    endAt.current = Date.now() + steps[j].secs * 1000;
    if (autoStart) { beep(steps[j].kind === 'work' ? 1040 : 700, 220); buzz(steps[j].kind === 'work' ? 250 : 120); }
  }, [steps, beep]);

  const start = () => { setStarted(true); setFinished(false); setRunning(true); goto(0); };

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      const rem = (endAt.current - Date.now()) / 1000;
      if (rem <= 0) { goto(idx + 1); return; }
      setLeft(rem);
      const c = Math.ceil(rem);
      if (c <= 3 && c !== lastBeep.current) { lastBeep.current = c; beep(760, 90); }
    }, 200);
    return () => clearInterval(id);
  }, [running, idx, goto, beep]);

  // Layar tetap menyala selama timer berjalan (bila perangkat mendukung).
  useEffect(() => {
    if (!running || !navigator.wakeLock) return undefined;
    let dead = false;
    navigator.wakeLock.request('screen').then((l) => { if (dead) l.release(); else lock.current = l; }).catch(() => {});
    return () => { dead = true; lock.current?.release?.().catch(() => {}); lock.current = null; };
  }, [running]);
  useEffect(() => () => { try { audio.current?.close(); } catch { /* abaikan */ } }, []);

  const togglePause = () => {
    if (running) { setLeft((endAt.current - Date.now()) / 1000); setRunning(false); }
    else { endAt.current = Date.now() + left * 1000; setRunning(true); }
  };
  const step = (d) => { goto(idx + d); if (!running) setRunning(true); };
  const patch = (k, v, lo, hi) => setCfg((c) => ({ ...c, [k]: Math.min(hi, Math.max(lo, v)), ...(k === 'work' ? { reps: 0 } : {}) }));

  const cur = steps[idx];
  const color = COLORS[cur?.kind] || '#24719F';
  const total = totalSeconds(cfg);

  return (
    <div className="tm" role="dialog" aria-modal="true" aria-label={`Timer ${title}`}
      style={started && !finished ? { background: color } : undefined}>
      <div className="tm-top">
        <button className="tm-ic" onClick={onClose} aria-label="Tutup timer"><X size={24} /></button>
        <div className="tm-title"><b>{title}</b><span>{dose || 'Atur sendiri'}</span></div>
        <button className="tm-ic" onClick={() => setSound((v) => !v)} aria-label={sound ? 'Matikan suara' : 'Nyalakan suara'}>
          {sound ? <Volume2 size={22} /> : <VolumeX size={22} />}
        </button>
      </div>

      {!started && (
        <div className="tm-setup">
          <div className="tm-note">Diatur otomatis dari dosis terapis. Ubah bila perlu. Total {fmtClock(total)}.</div>
          {FIELDS.map(([k, label, unit, lo, hi, inc]) => (
            <div className="tm-row" key={k}>
              <span>{label}</span>
              <div className="tm-step">
                <button aria-label={`Kurangi ${label}`} onClick={() => patch(k, cfg[k] - inc, lo, hi)}><Minus size={18} /></button>
                <b className="num">{unit === 's' ? fmtClock(cfg[k]) : cfg[k]}</b>
                <button aria-label={`Tambah ${label}`} onClick={() => patch(k, cfg[k] + inc, lo, hi)}><Plus size={18} /></button>
              </div>
            </div>
          ))}
          {cfg.reps > 0 && <div className="tm-note">Dosis {cfg.reps} repetisi: waktu kerja dihitung ±{cfg.work / cfg.reps} detik per repetisi.</div>}
          <button className="tm-go" onClick={start}>MULAI</button>
        </div>
      )}

      {started && !finished && cur && (
        <div className="tm-run">
          <div className="tm-kind">{cur.label}</div>
          <div className="tm-clock num">{fmtClock(left)}</div>
          <div className="tm-prog">
            {cur.set != null && <span>Set {cur.set}/{cfg.sets}</span>}
            {cur.cycle != null && <span>Siklus {cur.cycle}/{cfg.cycles}</span>}
          </div>
          <div className="tm-ctl">
            <button onClick={() => step(-1)} aria-label="Tahap sebelumnya"><SkipBack size={26} /></button>
            <button className="big" onClick={togglePause} aria-label={running ? 'Jeda' : 'Lanjut'}>{running ? <Pause size={34} /> : <Play size={34} />}</button>
            <button onClick={() => step(1)} aria-label="Tahap berikutnya"><SkipForward size={26} /></button>
          </div>
        </div>
      )}

      {finished && (
        <div className="tm-run">
          <div className="tm-kind">Selesai</div>
          <div className="tm-clock"><Check size={84} strokeWidth={3} /></div>
          <p className="tm-note">Kerja bagus. Bila tidak ada nyeri berlebih, tandai latihan ini selesai.</p>
          {onDone && !done && <button className="tm-go" onClick={async () => { await onDone(); onClose(); }}>Tandai selesai</button>}
          <button className="tm-alt" onClick={() => { setStarted(false); setFinished(false); }}>Ulangi / ubah pengaturan</button>
          <button className="tm-alt" onClick={onClose}>Tutup</button>
        </div>
      )}
    </div>
  );
};

export default ExerciseTimer;
