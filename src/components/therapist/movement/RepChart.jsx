import React from 'react';

// Grafik sinyal gerakan (sudut atau tinggi) dengan penanda nomor di titik terdalam tiap repetisi.
const W = 320, H = 130, PAD = 8;

const RepChart = ({ series }) => {
  if (!series?.t?.length || !series.signal) return null;
  const { t, signal, bottoms = [], label = '', unit = '' } = series;
  const lo = Math.min(...signal), hi = Math.max(...signal);
  const t1 = t[t.length - 1] || 1;
  const x = (v) => PAD + (v / t1) * (W - PAD * 2);
  const y = (v) => H - PAD - 8 - ((v - lo) / (hi - lo || 1)) * (H - PAD * 2 - 8);
  const d = signal.map((v, i) => `${i ? 'L' : 'M'}${x(t[i]).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const nearest = (bt) => { let bi = 0; t.forEach((tt, i) => { if (Math.abs(tt - bt) < Math.abs(t[bi] - bt)) bi = i; }); return bi; };
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${label} sepanjang rekaman`}>
        <line x1={PAD} x2={W - PAD} y1={y(lo)} y2={y(lo)} stroke="#DCE7EE" />
        <text x={W - PAD} y={y(hi) - 3} textAnchor="end" fontSize="8" fill="#53697A">{Math.round(hi)}{unit === '°' ? '°' : ''}</text>
        <path d={d} fill="none" stroke="#0B6FA4" strokeWidth="1.8" strokeLinejoin="round" />
        {bottoms.map((bt, i) => {
          const bi = nearest(bt);
          return (
            <g key={bt}>
              <circle cx={x(t[bi])} cy={y(signal[bi])} r="7" fill="#fff" stroke="#0B6FA4" strokeWidth="1.2" />
              <text x={x(t[bi])} y={y(signal[bi]) + 3} textAnchor="middle" fontSize="8" fontWeight="700" fill="#0B6FA4">{i + 1}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-xs text-app-muted">{label}{unit && unit !== '°' ? ` (${unit})` : ''}. Angka = titik terdalam tiap repetisi.</figcaption>
    </figure>
  );
};

export default RepChart;
