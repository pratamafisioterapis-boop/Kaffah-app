import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Play, Pause, SkipForward, SkipBack, Minus, Plus, Check, Volume2, VolumeX, Vibrate } from 'lucide-react';
import { parseDose, buildSteps, totalSeconds, fmtClock, sanitizeTimerCfg } from '@/lib/exerciseTimer';
import { geser, useTahanUlang } from '@/hooks/useTahanUlang';
import './exerciseTimer.css';

// Angka terakhir = langkah saat tombol ditahan lama; sekali ketuk selalu 1.
const FIELDS = [
  ['prepare', 'Prepare', 's', 0, 60, 5, '#F4B63F'],
  ['work', 'Work', 's', 1, 600, 5, '#34D399'],
  ['rest', 'Rest', 's', 0, 300, 5, '#5BB4E5'],
  ['cycles', 'Cycles', 'x', 1, 99, 1, '#8ACFF0'],
  ['sets', 'Sets', 'x', 1, 20, 1, '#8ACFF0'],
  ['setRest', 'Rest between sets', 's', 0, 300, 5, '#9B8CFF'],
  ['cooldown', 'Cool down', 's', 0, 300, 5, '#9DB8C9'],
];
const kindInk = { prepare: '#7A4B05', work: '#9E1C13', rest: '#0B4A99', setrest: '#3F2A9E', cooldown: '#37474F' };
const PHASE = { prepare: '#F4B63F', work: '#FF6B5E', rest: '#5BB4E5', setrest: '#9B8CFF', cooldown: '#9DB8C9' };
const QUICK = [
  ['3×30 dtk', { work: 30, rest: 15, cycles: 3, sets: 1, setRest: 30, reps: 0 }],
  ['10×tahan 5 dtk', { work: 5, rest: 3, cycles: 10, sets: 1, setRest: 30, reps: 0 }],
  ['3×10', { work: 30, rest: 0, cycles: 1, sets: 3, setRest: 45, reps: 10 }],
  ['10 mnt', { work: 600, rest: 0, cycles: 1, sets: 1, setRest: 0, reps: 0 }],
];
const RING = 678.58;
const PREFS_KEY = 'clinara-portal:timer-prefs';
const loadPrefs = () => {
  try { return { sound: true, vibrate: true, ...JSON.parse(window.localStorage.getItem(PREFS_KEY) || '{}') }; } catch { return { sound: true, vibrate: true }; }
};
const savePrefs = (p) => { try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* abaikan */ } };

// Timer latihan bergaya Tabata. Pengaturan terisi dari dosis terapis; video contoh gerakan tampil di atas.
const ExerciseTimer = ({ title, dose, timerCfg, hasVideo, videoUrl, poster, images, done, onClose, onDone, onVideoError, clinicMode, feedbackOnly }) => {
  const initial = useMemo(() => sanitizeTimerCfg(timerCfg) || parseDose(dose), [dose, timerCfg]);
  const [cfg, setCfg] = useState(initial);
  const [running, setRunning] = useState(false);
  const [screen, setScreen] = useState(feedbackOnly ? 'done' : 'setup');
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(0);
  const [prefs, setPrefs] = useState(loadPrefs);
  const sound = prefs.sound;
  const vibrateOn = prefs.vibrate;
  const setPref = (k) => setPrefs((p) => { const n = { ...p, [k]: !p[k] }; savePrefs(n); return n; });
  const activeMs = useRef(0);
  const lastTs = useRef(0);
  const [marked, setMarked] = useState(!!done);
  const [pain, setPain] = useState(null);
  const [note, setNote] = useState('');
  const [quality, setQuality] = useState(null);
  const steps = useMemo(() => buildSteps(cfg), [cfg]);
  const endAt = useRef(0);
  const pausedMs = useRef(0);
  const audio = useRef(null);
  const lock = useRef(null);
  const lastBeep = useRef(-1);
  const vid = useRef(null);

  // Bunyi: tok lembut di 3 detik terakhir; Work = tiga nada naik yang cerah; Rest = tiga nada turun yang
  // tenang; selesai = arpeggio naik. Nada berlapis harmonik (seperti lonceng kecil) lewat filter lembut.
  const beep = useCallback((cue, n) => {
    if (!sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio.current = audio.current || new Ctx();
      const ctx = audio.current;
      if (ctx.state === 'suspended') ctx.resume();
      const out = ctx.createGain();
      out.gain.value = 0.9;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 4200;
      const comp = ctx.createDynamicsCompressor();
      out.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
      const note = (f, dur, gain, at = 0, attack = 0.012, parts = [[1, 1], [2, 0.28], [3, 0.1]]) => {
        const t = ctx.currentTime + at;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        g.connect(out);
        parts.forEach(([m, a]) => {
          const o = ctx.createOscillator();
          const pg = ctx.createGain();
          o.type = 'sine'; o.frequency.value = f * m; pg.gain.value = a;
          o.connect(pg); pg.connect(g);
          o.start(t); o.stop(t + dur + 0.03);
        });
      };
      if (cue === 'tick') note(n === 1 ? 1175 : 880, 0.09, 0.22, 0, 0.004, [[1, 1], [2, 0.2]]);
      else if (cue === 'work') [[659, 0], [880, 0.11], [1319, 0.22]].forEach(([f, at]) => note(f, 0.55, 0.34, at));
      else if (cue === 'rest') [[784, 0], [587, 0.17], [440, 0.34]].forEach(([f, at]) => note(f, 0.9, 0.3, at, 0.03, [[1, 1], [2, 0.12]]));
      else if (cue === 'done') [[523, 0], [659, 0.14], [784, 0.28], [1047, 0.42]].forEach(([f, at], i) => note(f, i === 3 ? 1.2 : 0.5, 0.3, at));
    } catch { /* tanpa suara */ }
  }, [sound]);
  const buzz = useCallback((p) => { if (!vibrateOn) return; try { navigator.vibrate?.(p); } catch { /* abaikan */ } }, [vibrateOn]);

  const goto = useCallback((i) => {
    if (i >= steps.length) {
      setRunning(false); setScreen('done'); beep('done'); buzz([200, 100, 200, 100, 300]);
      return;
    }
    const j = Math.max(0, i);
    setIdx(j); setLeft(steps[j].secs); lastBeep.current = -1;
    endAt.current = Date.now() + steps[j].secs * 1000;
    beep(steps[j].kind === 'work' ? 'work' : 'rest'); buzz(steps[j].kind === 'work' ? 250 : 120);
  }, [steps, beep, buzz]);

  const start = () => { activeMs.current = 0; lastTs.current = Date.now(); setScreen('run'); setRunning(true); goto(0); };

  useEffect(() => {
    if (!running) return undefined;
    lastTs.current = Date.now();
    const id = setInterval(() => {
      const nowTs = Date.now();
      activeMs.current += Math.min(1000, nowTs - lastTs.current);
      lastTs.current = nowTs;
      const rem = (endAt.current - Date.now()) / 1000;
      if (rem <= 0) { goto(idx + 1); return; }
      setLeft(rem);
      const c = Math.ceil(rem);
      // Tik hanya di 3 detik terakhir dan tidak di detik pertama tahap (agar tidak menabrak bunyi pergantian).
      if (c <= 3 && c < steps[idx].secs && c !== lastBeep.current) { lastBeep.current = c; beep('tick', c); }
    }, 200);
    return () => clearInterval(id);
  }, [running, idx, goto, beep, steps]);

  // Layar HP tetap menyala selama timer dibuka (atur / berjalan / dijeda); boleh mati lagi setelah
  // latihan selesai atau timer ditutup. Browser melepas kunci layar otomatis saat aplikasi ke latar
  // belakang, jadi kunci diminta lagi begitu halaman terlihat kembali. Perangkat tanpa Wake Lock: diam saja.
  const keepAwake = screen !== 'done';
  useEffect(() => {
    if (!keepAwake || typeof navigator === 'undefined' || !navigator.wakeLock) return undefined;
    let dead = false;
    let pending = false;
    const acquire = async () => {
      if (dead || pending || document.visibilityState !== 'visible' || (lock.current && !lock.current.released)) return;
      pending = true;
      try {
        const l = await navigator.wakeLock.request('screen');
        if (dead) { l.release().catch(() => {}); return; }
        lock.current = l;
      } catch { /* tidak didukung / ditolak: abaikan */ } finally { pending = false; }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') acquire(); };
    acquire();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      lock.current?.release?.().catch(() => {});
      lock.current = null;
    };
  }, [keepAwake]);
  useEffect(() => () => { try { audio.current?.close(); } catch { /* abaikan */ } }, []);
  // Video contoh ikut berhenti saat timer dijeda.
  useEffect(() => {
    const v = vid.current;
    if (!v || screen !== 'run') return;
    if (running) v.play?.().catch(() => {}); else v.pause?.();
  }, [running, screen, videoUrl]);

  const togglePause = () => {
    if (running) { pausedMs.current = endAt.current - Date.now(); setLeft(pausedMs.current / 1000); setRunning(false); }
    else { endAt.current = Date.now() + pausedMs.current; setRunning(true); }
  };
  const step = (d) => { pausedMs.current = 0; setRunning(true); goto(idx + d); };
  const tombol = useTahanUlang((d, k, lo, hi) => setCfg((c) => ({ ...c, [k]: geser(c[k], d, lo, hi), ...(k === 'work' ? { reps: 0 } : {}) })));
  const fmtVal = (k, unit) => (unit === 's' ? fmtClock(cfg[k]) : cfg[k]);

  const cur = steps[idx] || steps[0];
  const total = totalSeconds(cfg);
  const elapsed = steps.slice(0, idx).reduce((a, s) => a + s.secs, 0) + (cur ? cur.secs - left : 0);
  const remTotal = Math.max(0, total - elapsed);
  const color = PHASE[cur?.kind] || PHASE.work;
  const nx = steps[idx + 1];
  const ringOff = RING * (1 - Math.max(0, Math.min(1, cur ? left / cur.secs : 0)));
  const pct = total ? Math.round((elapsed / total) * 100) : 0;
  const dots = Array.from({ length: Math.min(cfg.cycles, 12) }, (_, i) => (
    cur?.cycle == null ? 'idle' : i < cur.cycle - 1 ? 'done' : i === cur.cycle - 1 ? 'now' : 'idle'));

  // Latihan tanpa video: gambar langkah bergantian otomatis (selama timer berjalan).
  const stepImgs = (images || []).filter((x) => x?.url);
  const [stepIdx, setStepIdx] = useState(0);
  useEffect(() => {
    if (stepImgs.length < 2 || hasVideo || !running) return undefined;
    const t = setInterval(() => setStepIdx((i) => (i + 1) % stepImgs.length), 2200);
    return () => clearInterval(t);
  }, [stepImgs.length, hasVideo, running]);
  const image = stepImgs.length ? stepImgs[stepIdx % stepImgs.length].url : null;

  const renderMedia = (small) => (
    <div className={`tmc-media${small ? ' sm' : ''}`}>
      {hasVideo && videoUrl ? (
        <video ref={vid} key={videoUrl} src={videoUrl} poster={poster || undefined} muted loop playsInline
          autoPlay={screen !== 'run'} preload="metadata" onError={onVideoError} />
      ) : image ? <img src={image} alt="" /> : (
        <div className="tmc-nomedia"><Play size={26} /><span>{hasVideo ? 'Memuat video contoh…' : 'Belum ada video untuk latihan ini'}</span></div>
      )}
      {screen === 'run' && cur && (
        <>
          <span className="tmc-chip" style={{ background: '#fff', color: kindInk[cur.kind] || '#06202F' }}>{cur.label}</span>
          {cur.set != null && <span className="tmc-sc num">Set {cur.set}/{cfg.sets}{cur.cycle != null && <> <i>Cycle {cur.cycle}/{cfg.cycles}</i></>}</span>}
          <span className="tmc-bar"><b style={{ width: `${Math.round((1 - left / cur.secs) * 100)}%`, background: '#fff' }} /></span>
        </>
      )}
    </div>
  );

  return (
    <div className={`tmc${screen === 'run' && cur ? ` k-${cur.kind}` : ''}`} role="dialog" aria-modal="true" aria-label={`Timer ${title}`}>
      {screen === 'setup' && (
        <div className="tmc-setup">
          <div className="tmc-top">
            <button className="tmc-ic" onClick={onClose} aria-label="Tutup timer"><X size={22} /></button>
            <span className="tmc-kicker">TIMER LATIHAN</span>
            <span className="tmc-prefs">
              <button className="tmc-ic" onClick={() => setPref('vibrate')} aria-label={vibrateOn ? 'Matikan getar' : 'Nyalakan getar'} aria-pressed={vibrateOn} style={vibrateOn ? undefined : { opacity: 0.45 }}><Vibrate size={20} /></button>
              <button className="tmc-ic" onClick={() => setPref('sound')} aria-label={sound ? 'Matikan suara' : 'Nyalakan suara'}>{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
            </span>
          </div>
          <h2 className="tmc-h">{title}</h2>
          <div className="tmc-dose">{dose ? `Dosis terapis ${dose}` : timerCfg ? 'Pengaturan dari terapis' : 'Atur sendiri'}</div>
          {renderMedia(true)}
          <div className="tmc-chips">
            {(dose || timerCfg) && <button className="tmc-pill" onClick={() => setCfg(initial)}>Sesuai terapis</button>}
            {QUICK.map(([l, c]) => <button key={l} className="tmc-pill" onClick={() => setCfg((x) => ({ ...x, ...c }))}>{l}</button>)}
          </div>
          <div className="tmc-rows">
            {FIELDS.map(([k, label, unit, lo, hi, inc, dot]) => (
              <div className="tmc-row" key={k}>
                <i style={{ background: dot }} />
                <span>{label}</span>
                <button aria-label={`Kurangi ${label}`} {...tombol(-1, inc, k, lo, hi)}><Minus size={18} /></button>
                <b className="num">{fmtVal(k, unit)}</b>
                <button aria-label={`Tambah ${label}`} {...tombol(1, inc, k, lo, hi)}><Plus size={18} /></button>
              </div>
            ))}
          </div>
          {cfg.reps > 0 && <p className="tmc-hint">Dosis {cfg.reps} repetisi: waktu kerja dihitung ±{Math.round(cfg.work / cfg.reps)} detik per repetisi.</p>}
          <div className="tmc-total"><span>Total waktu latihan</span><b className="num">{fmtClock(total)}</b></div>
          <button className="tmc-go" onClick={start}>MULAI LATIHAN</button>
        </div>
      )}

      {screen === 'run' && cur && (
        <div className="tmc-run">
          <div className="tmc-top">
            <button className="tmc-ic" onClick={onClose} aria-label="Tutup timer"><X size={22} /></button>
            <div className="tmc-ttl"><b>{title}</b><span>{dose}</span></div>
            <button className="tmc-ic" onClick={() => setPref('sound')} aria-label={sound ? 'Matikan suara' : 'Nyalakan suara'}>{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
            <span className="tmc-pct num">{pct}%</span>
          </div>
          <div className="tmc-segs" aria-hidden="true">
            {steps.map((s, i) => (
              <i key={i} style={{ flexGrow: s.secs, background: i < idx ? 'rgba(255,255,255,.6)' : i === idx ? '#fff' : 'rgba(255,255,255,.22)' }} />
            ))}
          </div>
          {renderMedia(false)}
          <div className="tmc-ring">
            <svg viewBox="0 0 240 240" aria-hidden="true">
              <circle cx="120" cy="120" r="108" className="bg" />
              <circle cx="120" cy="120" r="108" className="fg" style={{ stroke: '#fff', strokeDasharray: RING, strokeDashoffset: ringOff }} />
            </svg>
            <div className="tmc-clock"><b className="num" aria-live="off">{fmtClock(left)}</b><span>SISA TAHAP</span></div>
          </div>
          <div className="tmc-dots" aria-hidden="true">{dots.map((d, i) => <i key={i} className={d} style={d === 'now' ? { background: '#fff', boxShadow: '0 0 0 4px rgba(255,255,255,.3)' } : undefined} />)}</div>
          <div className="tmc-next">
            <div><span>Berikutnya</span><b>{nx ? `${nx.label} · ${fmtClock(nx.secs)}` : 'Selesai'}</b></div>
            <div><span>Sisa total</span><span><b className="num big">{fmtClock(remTotal)}</b><em className="num"> / {fmtClock(total)}</em></span></div>
          </div>
          <div className="tmc-ctl">
            <button onClick={() => step(-1)} aria-label="Tahap sebelumnya"><SkipBack size={24} /></button>
            <button className="main" onClick={togglePause} aria-label={running ? 'Jeda' : 'Lanjut'}>{running ? <Pause size={34} /> : <Play size={34} />}</button>
            <button onClick={() => step(1)} aria-label="Tahap berikutnya"><SkipForward size={24} /></button>
          </div>
        </div>
      )}

      {screen === 'done' && (
        <div className="tmc-done">
          <div className="tmc-check"><Check size={78} strokeWidth={3} /></div>
          <h2>{feedbackOnly ? title : 'Latihan selesai'}</h2>
          <p>{feedbackOnly ? 'Catat hasil latihan di sesi ini.' : clinicMode ? 'Catat hasil latihan di sesi ini.' : 'Kerja bagus. Bila tidak ada nyeri berlebih, tandai latihan ini selesai.'}</p>
          {!feedbackOnly && <div className="tmc-sum">
            <div><b className="num">{fmtClock(total)}</b><span>Total waktu</span></div>
            <div><b className="num">{cfg.sets}</b><span>Sets</span></div>
            <div><b className="num">{cfg.cycles}</b><span>Cycles</span></div>
          </div>}
          {onDone && !marked && (
            <div className="tmc-fb">
              <div className="tmc-fb-h">Bagaimana rasa nyerinya? <em>(opsional)</em></div>
              <div className="tmc-nrs" role="group" aria-label="Skala nyeri 0 sampai 10">
                {Array.from({ length: 11 }, (_, n) => (
                  <button key={n} type="button" className={pain === n ? 'on' : ''} aria-pressed={pain === n}
                    onClick={() => setPain(pain === n ? null : n)}>{n}</button>
                ))}
              </div>
              <div className="tmc-nrs-l"><span>Tidak nyeri</span><span>Nyeri hebat</span></div>
              {clinicMode && (
                <>
                  <div className="tmc-fb-h" style={{ marginTop: 10 }}>Kualitas gerakan <em>(opsional)</em></div>
                  <div className="tmc-nrs" style={{ gridTemplateColumns: '1fr 1fr' }} role="group" aria-label="Kualitas gerakan">
                    {[['good', 'Baik'], ['needs_correction', 'Perlu koreksi']].map(([k, l]) => (
                      <button key={k} type="button" className={quality === k ? 'on' : ''} aria-pressed={quality === k}
                        onClick={() => setQuality(quality === k ? null : k)}>{l}</button>
                    ))}
                  </div>
                </>
              )}
              <textarea aria-label="Catatan sesi" value={note} maxLength={500} rows={2} placeholder={clinicMode ? 'Catatan sesi (opsional), misal: kompensasi pinggul' : 'Catatan untuk terapis (opsional), misal: lutut terasa tarikan'}
                onChange={(e) => setNote(e.target.value)} />
            </div>
          )}
          {onDone && !marked && <button className="tmc-go" onClick={async () => { await onDone(Math.round(activeMs.current / 1000), { pain, note: note.trim(), quality }); setMarked(true); onClose(); }}>{clinicMode ? 'Simpan hasil' : 'Tandai selesai'}</button>}
          {!feedbackOnly && <button className="tmc-alt" onClick={() => { setScreen('setup'); setRunning(false); }}>Ulangi / ubah pengaturan</button>}
          <button className="tmc-alt" onClick={onClose}>Tutup</button>
        </div>
      )}
    </div>
  );
};

export default ExerciseTimer;
