import React from 'react';

// Grafik garis kecil untuk sudut lutut kiri/kanan dengan penanda langkah. SVG murni, tanpa pustaka.
const W = 320, H = 120, PAD = 6;

const MiniChart = ({ series }) => {
  if (!series?.t?.length) return null;
  const { t, kneeL, kneeR, strikesL = [], strikesR = [] } = series;
  const all = [...kneeL, ...kneeR].filter((v) => v != null);
  if (!all.length) return null;
  const lo = Math.floor(Math.min(...all) / 10) * 10, hi = Math.ceil(Math.max(...all) / 10) * 10;
  const t1 = t[t.length - 1] || 1;
  const x = (v) => PAD + (v / t1) * (W - PAD * 2);
  const y = (v) => H - PAD - ((v - lo) / (hi - lo || 1)) * (H - PAD * 2);
  const path = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(t[i]).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Sudut lutut kiri dan kanan terhadap waktu">
        {[lo, (lo + hi) / 2, hi].map((g) => (
          <g key={g}>
            <line x1={PAD} x2={W - PAD} y1={y(g)} y2={y(g)} stroke="#DCE7EE" strokeWidth="1" />
            <text x={W - PAD} y={y(g) - 2} textAnchor="end" fontSize="8" fill="#53697A">{Math.round(g)}°</text>
          </g>
        ))}
        {strikesL.map((s) => <line key={`l${s}`} x1={x(s)} x2={x(s)} y1={PAD} y2={H - PAD} stroke="#0B6FA4" strokeWidth="0.8" strokeDasharray="2 2" opacity=".55" />)}
        {strikesR.map((s) => <line key={`r${s}`} x1={x(s)} x2={x(s)} y1={PAD} y2={H - PAD} stroke="#E0813B" strokeWidth="0.8" strokeDasharray="2 2" opacity=".55" />)}
        <path d={path(kneeL)} fill="none" stroke="#0B6FA4" strokeWidth="1.8" strokeLinejoin="round" />
        <path d={path(kneeR)} fill="none" stroke="#E0813B" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-app-muted">
        <span><i className="mr-1 inline-block h-2 w-3 rounded-sm bg-[#0B6FA4]" />Lutut kiri</span>
        <span><i className="mr-1 inline-block h-2 w-3 rounded-sm bg-[#E0813B]" />Lutut kanan</span>
        <span>Garis putus-putus = kaki menapak</span>
      </figcaption>
    </figure>
  );
};

export default MiniChart;
