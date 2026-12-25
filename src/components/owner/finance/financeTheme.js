// Warna & format angka bersama untuk dashboard finance (layout bento).
// Class Tailwind ditulis literal supaya ikut ter-generate oleh JIT.
export const TONES = {
  pos: { hex: '#1a8443', icon: 'bg-emerald-50 text-emerald-600', tint: 'bg-gradient-to-b from-emerald-50 to-white', soft: 'bg-emerald-50', text: 'text-emerald-600' },
  neg: { hex: '#d92d27', icon: 'bg-rose-50 text-rose-600', tint: 'bg-gradient-to-b from-rose-50 to-white', soft: 'bg-rose-50', text: 'text-rose-600' },
  warn: { hex: '#b96400', icon: 'bg-amber-50 text-amber-600', tint: 'bg-gradient-to-b from-amber-50 to-white', soft: 'bg-amber-50', text: 'text-amber-600' },
  acc: { hex: '#0071e3', icon: 'bg-teal-50 text-teal-600', tint: 'bg-gradient-to-b from-teal-50 to-white', soft: 'bg-teal-50', text: 'text-teal-600' },
  vio: { hex: '#7540dc', icon: 'bg-violet-50 text-violet-600', tint: 'bg-gradient-to-b from-violet-50 to-white', soft: 'bg-violet-50', text: 'text-violet-600' },
  ind: { hex: '#0071e3', icon: 'bg-indigo-50 text-indigo-600', tint: 'bg-gradient-to-b from-indigo-50 to-white', soft: 'bg-indigo-50', text: 'text-indigo-600' },
  sky: { hex: '#0071e3', icon: 'bg-blue-50 text-blue-600', tint: 'bg-gradient-to-b from-blue-50 to-white', soft: 'bg-blue-50', text: 'text-blue-600' },
  net: { hex: '#64748b', icon: 'bg-slate-100 text-slate-600', tint: 'bg-gradient-to-b from-slate-50 to-white', soft: 'bg-slate-50', text: 'text-slate-600' },
};

export const CHART_COLORS = ['#0071e3', '#5eb5ff', '#0b3d75', '#94a3b8', '#2f8ff0', '#475569', '#cbd5e1', '#b5d7ff'];

const dec = (n) => n.toFixed(1).replace('.', ',').replace(/,0$/, '');

// 84600000 -> "84,6 jt"
export const fmtShort = (value) => {
  const num = Number(value) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${dec(abs / 1_000_000_000)} M`;
  if (abs >= 1_000_000) return `${sign}${dec(abs / 1_000_000)} jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)} rb`;
  return `${sign}${Math.round(abs)}`;
};

export const fmtRp = (value) => `Rp ${Math.round(Number(value) || 0).toLocaleString('id-ID')}`;
export const fmtPct = (value) => `${dec(Number(value) || 0)}%`;

// Warna stabil per teks (mis. nama kategori) supaya kategori yang sama selalu sama warnanya.
const CATEGORY_TONES = ['acc', 'net'];
export const toneFor = (text = '') => {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) % 997;
  return CATEGORY_TONES[h % CATEGORY_TONES.length];
};
