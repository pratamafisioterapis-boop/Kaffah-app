import React, { useId } from 'react';

const CircularScore = ({ value, active, size = 112 }) => {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(value, 100) / 100) * circumference;
  const gradientId = `circularScoreGradient-${useId()}`;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={radius} fill="none" className="stroke-slate-200" strokeWidth="8" />
        <circle
          cx="50" cy="50" r={radius} fill="none"
          stroke={active ? `url(#${gradientId})` : '#f59a00'}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#a5b4fc" />
            <stop offset="100%" stopColor="#0a84ff" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tabular-nums text-slate-900">{value}%</span>
        <span className="text-xs text-slate-500 uppercase tracking-wider">Skor</span>
      </div>
    </div>
  );
};

export default CircularScore;
