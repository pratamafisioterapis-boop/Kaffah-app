import React, { useState } from 'react';
import { useWidth } from './kit';
import { fmtDate } from './data';

// Grafik SVG ringan: skala waktu sebenarnya, tooltip sentuh/hover, tanpa pustaka. Semua titik berasal dari data pasien.
// series: [{ name, color, points: [{ t: ms, v: number, note? }] }]
export const PainChart = ({ series, height = 260 }) => {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState(null);
  const all = series.flatMap((s) => s.points);
  const H = height, padL = 32, padR = 14, padT = 14, padB = 30;
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  const span = t1 - t0 || 1;
  const X = (t) => (t1 === t0 ? padL + (w - padL - padR) / 2 : padL + ((t - t0) / span) * (w - padL - padR));
  const Y = (v) => padT + ((10 - v) / 10) * (H - padT - padB);
  const flat = series.flatMap((s) => s.points.map((p) => ({ ...p, color: s.color, name: s.name })));
  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left;
    let best = null, d = 1e9;
    flat.forEach((p) => { const dx = Math.abs(X(p.t) - x); if (dx < d) { d = dx; best = p; } });
    setHover(d < 40 ? best : null);
  };
  // Label tanggal: jarang saja agar tidak bertumpuk.
  const ticks = w < 480 ? 3 : 5;
  const tickTs = Array.from({ length: ticks }, (_, i) => t0 + (span * i) / (ticks - 1));
  return (
    <div className="kx-chart" ref={ref}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label={`Grafik nyeri, ${all.length} titik`} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          <rect x={padL} y={Y(10)} width={w - padL - padR} height={Y(7) - Y(10)} fill="#FCEBEC" opacity=".45" rx="4" />
          <rect x={padL} y={Y(3)} width={w - padL - padR} height={Y(0) - Y(3)} fill="#E4F5EE" opacity=".55" rx="4" />
          {[0, 5, 10].map((n) => (
            <g key={n}><line x1={padL} x2={w - padR} y1={Y(n)} y2={Y(n)} stroke="#E5EDF5" strokeDasharray={n === 5 ? '4 4' : undefined} /><text x={padL - 8} y={Y(n) + 4} textAnchor="end">{n}</text></g>
          ))}
          {t1 !== t0 && tickTs.map((t, i) => <text key={i} x={X(t)} y={H - 8} textAnchor={i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle'}>{fmtDate(t, { day: 'numeric', month: 'short' })}</text>)}
          {t1 === t0 && <text x={X(t0)} y={H - 8} textAnchor="middle">{fmtDate(t0, { day: 'numeric', month: 'short' })}</text>}
          {series.map((s) => (
            <g key={s.name}>
              {s.points.length > 1 && <path pathLength={s.dashed ? undefined : 1} className={s.dashed ? undefined : 'kx-draw'} d={s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.t)} ${Y(p.v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 5' : undefined} />}
              {s.points.map((p, i) => <circle key={i} cx={X(p.t)} cy={Y(p.v)} r={hover === undefined ? 4 : 4} fill="#fff" stroke={s.color} strokeWidth="2.5" />)}
            </g>
          ))}
          {hover && <g><line x1={X(hover.t)} x2={X(hover.t)} y1={padT} y2={H - padB} stroke={hover.color} strokeOpacity=".3" /><circle cx={X(hover.t)} cy={Y(hover.v)} r="7" fill={hover.color} /></g>}
        </svg>
      )}
      {hover && (
        <div className="tip" style={{ left: Math.max(70, Math.min(w - 70, X(hover.t))), top: Y(hover.v) - 12 }}>
          <b>{hover.v}/10</b> · {hover.name}<br />{fmtDate(hover.t, { day: 'numeric', month: 'long', year: 'numeric' })}
        </div>
      )}
    </div>
  );
};

export const Spark = ({ values, color = '#2586B8', width = 120, height = 36 }) => {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const xy = values.map((v, i) => [4 + (i * (width - 8)) / (values.length - 1), height - 6 - ((v - min) * (height - 12)) / span]);
  const last = xy[xy.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ flex: 'none' }}>
      <path d={xy.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill={color} />
    </svg>
  );
};

// Grafik garis kecil pengukuran (ROM/kekuatan): sisi terapi + sisi sehat bila ada.
export const MeasureChart = ({ points, unit, height = 180 }) => {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState(null);
  const op = points.filter((p) => p.op != null).map((p) => ({ t: new Date(p.d).getTime(), v: Number(p.op) }));
  const co = points.filter((p) => p.contra != null).map((p) => ({ t: new Date(p.d).getTime(), v: Number(p.contra) }));
  const all = [...op, ...co];
  if (!all.length) return null;
  const padL = 36, padR = 12, padT = 12, padB = 26, H = height;
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t)), span = t1 - t0 || 1;
  const vMin = Math.min(...all.map((p) => p.v)), vMax = Math.max(...all.map((p) => p.v));
  const lo = Math.min(0, vMin);
  const rough = (vMax - lo) / 2 || 1; const mag = 10 ** Math.floor(Math.log10(rough));
  const stepV = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= rough) || mag * 10;
  const hi = Math.ceil((vMax * 1.02) / stepV) * stepV || 1;
  const X = (t) => (t1 === t0 ? padL + (w - padL - padR) / 2 : padL + ((t - t0) / span) * (w - padL - padR));
  const Y = (v) => padT + ((hi - v) / (hi - lo || 1)) * (H - padT - padB);
  const line = (arr, color, dashed) => arr.length > 0 && (
    <g>
      {arr.length > 1 && <path pathLength={dashed ? undefined : 1} className={dashed ? undefined : 'kx-draw'} d={arr.map((p, i) => `${i ? 'L' : 'M'}${X(p.t)} ${Y(p.v)}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? '5 5' : undefined} />}
      {arr.map((p, i) => <circle key={i} cx={X(p.t)} cy={Y(p.v)} r="4" fill="#fff" stroke={color} strokeWidth="2.5" onPointerEnter={() => setHover({ ...p, color })} />)}
    </g>
  );
  return (
    <div className="kx-chart" ref={ref} onPointerLeave={() => setHover(null)}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label="Grafik pengukuran">
          {[lo, lo + (hi - lo) / 2, hi].map((v, i) => <g key={i}><line x1={padL} x2={w - padR} y1={Y(v)} y2={Y(v)} stroke="#E5EDF5" /><text x={padL - 6} y={Y(v) + 4} textAnchor="end">{Math.round(v)}</text></g>)}
          <text x={padL} y={H - 6}>{fmtDate(t0, { day: 'numeric', month: 'short' })}</text>
          {t1 !== t0 && <text x={w - padR} y={H - 6} textAnchor="end">{fmtDate(t1, { day: 'numeric', month: 'short' })}</text>}
          {line(co, '#69C7B5', true)}
          {line(op, '#2586B8')}
        </svg>
      )}
      {hover && <div className="tip" style={{ left: Math.max(60, Math.min(w - 60, X(hover.t))), top: Y(hover.v) - 10 }}><b>{Number(hover.v.toFixed(1))}{unit ? ` ${unit}` : ''}</b><br />{fmtDate(hover.t, { day: 'numeric', month: 'long', year: 'numeric' })}</div>}
    </div>
  );
};
