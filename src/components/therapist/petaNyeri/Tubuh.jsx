import React, { forwardRef, useId } from 'react';
import { BADAN, LUAS } from '@/lib/petaTubuh/titik';

// Gambar tubuh depan, belakang, dan telapak kaki dalam satu bidang (cm), beserta tanda nyerinya.
// Dipakai layar penandaan (PetaNyeri) dan gambar kecil di SOAP (KartuLokasiNyeri).

// ox, oy: letak tiap tampak di bidang; k: perbesaran (telapak kaki kecil bila mengikuti ukuran asli)
export const LETAK = {
  depan: { ox: 0, oy: 0, k: 1, gambar: [-36, 174, 72, 176], teks: ['Kanan', 'Kiri'], label: [24, 150] },
  belakang: { ox: 76, oy: 0, k: 1, gambar: [-36, 174, 72, 176], teks: ['Kiri', 'Kanan'], label: [24, 150] },
  telapak: { ox: 145, oy: 78, k: 1.7, gambar: [-18, 23, 36, 32], teks: ['Kanan', 'Kiri'], label: [8.4, 24] },
};
export const keBidang = (v, x, y) => { const l = LETAK[v]; return [l.ox + x * l.k, -(l.oy + y * l.k)]; };
export const dariBidang = (v, X, Y) => { const l = LETAK[v]; return [(X - l.ox) / l.k, (-Y - l.oy) / l.k]; };
export const kotakBidang = (v) => { const l = LETAK[v], [x, y, w, h] = l.gambar, [a, b] = keBidang(v, x, y); return { x: a, y: b, w: w * l.k, h: h * l.k }; };

export const warnaNyeri = (n) => (n == null || n > 6 ? '#e0201a' : n > 3 ? '#f06a1e' : '#f5a030');

// garis lengkung lewat semua titik (Catmull-Rom)
export const lengkung = (P) => P.slice(1).reduce((d, p, i) => {
  const a = P[i - 1] || P[i], b = P[i], e = P[i + 2] || p, c = (v) => v.toFixed(2);
  return `${d}C${c(b[0] + (p[0] - a[0]) / 6)} ${c(b[1] + (p[1] - a[1]) / 6)} ${c(p[0] - (e[0] - b[0]) / 6)} ${c(p[1] - (e[1] - b[1]) / 6)} ${c(p[0])} ${c(p[1])}`;
}, `M${P[0].map((v) => v.toFixed(2)).join(' ')}`);
// jalur menjalar dipotong per tampak: dari depan ke belakang tidak ditarik garis melintasi ruang kosong
export const ruasJalur = (t) => [t, ...(t.jalur || [])].reduce((r, p) => { const k = r[r.length - 1]; if (k && k.v === p.pandang) k.p.push(p); else r.push({ v: p.pandang, p: [p] }); return r; }, []);

// Warna nyeri tidak boleh pindah ke anggota tubuh lain: kaki kanan ke kaki kiri, atau tangan ke paha.
const batasWarna = (t, badan) => {
  const s = t.x < 0 ? -1 : 1, P = [], { celah, selangkangan } = BADAN[badan], atas = celah[0][0], luar = celah[celah.length - 1][1];
  if (t.pandang === 'telapak') P.push([0, 30], [s * 20, 30], [s * 20, -12], [0, -12]);
  else if (/^(bahu|belikat|pundak)/.test(t.nama)) P.push([-40, 176], [40, 176], [40, -4], [-40, -4]);
  else if (/lengan|siku|tangan/.test(t.nama)) P.push([0, 176], [s * 40, 176], [s * 40, -4], ...[...celah].reverse().map(([y, x]) => [s * x, y]), [0, atas]);
  else if (t.y > selangkangan) P.push([-40, 176], [40, 176], [40, atas], ...celah.map(([y, x]) => [x, y]), ...[...celah].reverse().map(([y, x]) => [-x, y]), [-40, atas]);
  else P.push([0, 90], [s * luar, 90], [s * luar, -4], [0, -4]);
  return P.map(([x, y]) => keBidang(t.pandang, x, y).join()).join(' ');
};

/** lapisan(tampak): gambar tambahan yang dipotong mengikuti tubuh. atas(tampak): gambar di atas segalanya (label).
 *  hanya: satu tampak saja yang digambar (layar sempit). kam: { x, y, s } = titik tengah layar pada bidang dan piksel per cm. */
const Tubuh = forwardRef(({ w, h, kam, titik, aktif = null, badan = 'pria', aset = '/peta-tubuh', ringkas = false, hanya = null, lapisan = null, atas = null, ...p }, ref) => {
  const id = useId().replace(/:/g, ''), px = 1 / kam.s;
  return (
    <svg ref={ref} width={w} height={h} {...p}>
      <defs>
        {Object.keys(LETAK).map((v) => { const k = kotakBidang(v); return <mask key={v} id={`${id}${v}`} style={{ maskType: 'alpha' }} maskUnits="userSpaceOnUse" x={k.x} y={k.y} width={k.w} height={k.h}><image href={`${aset}/${badan}/${v}.webp`} x={k.x} y={k.y} width={k.w} height={k.h} /></mask>; })}
        {['#e0201a', '#f06a1e', '#f5a030'].map((c) => <radialGradient key={c} id={`${id}${c.slice(1)}`}><stop offset="0" stopColor={c} stopOpacity=".95" /><stop offset=".45" stopColor={c} stopOpacity=".7" /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>)}
      </defs>
      <g transform={`translate(${(w / 2 - kam.x * kam.s).toFixed(2)} ${(h / 2 - kam.y * kam.s).toFixed(2)}) scale(${kam.s.toFixed(4)})`}>
        {Object.entries(LETAK).filter(([v]) => !hanya || v === hanya).map(([v, l]) => {
          const k = kotakBidang(v);
          return (
            <g key={v}>
              <image href={`${aset}/${badan}/${v}.webp`} x={k.x} y={k.y} width={k.w} height={k.h} />
              {!ringkas && l.teks.map((t, i) => { const [x, y] = keBidang(v, (i ? 1 : -1) * (v === 'telapak' && badan === 'wanita' ? 13.5 : l.label[0]), l.label[1]); return <text key={i} x={x} y={y} textAnchor="middle" fontSize={14 * px} className="fill-slate-500 font-semibold">{t}</text>; })}
              {lapisan && <g mask={`url(#${id}${v})`}>{lapisan(v)}</g>}
              <g mask={`url(#${id}${v})`}>
                {titik.filter((t) => t.pandang === v).map((t) => { const [x, y] = keBidang(v, t.x, t.y); return <g key={t.id}><clipPath id={`${id}b${t.id}`}><polygon points={batasWarna(t, badan)} /></clipPath><circle clipPath={`url(#${id}b${t.id})`} cx={x} cy={y} r={LUAS[t.luas ?? 0].cm * (v === 'telapak' ? 1 : 1.35)} fill={`url(#${id}${warnaNyeri(t.nyeri).slice(1)})`} /></g>; })}
              </g>
            </g>
          );
        })}
        {titik.map((t) => ruasJalur(t).map((r, i) => {
          if (hanya && r.v !== hanya) return null;
          const P = r.p.map((q) => keBidang(r.v, q.x, q.y)), c = warnaNyeri(t.nyeri), [ax, ay] = P[P.length - 1];
          if (P.length < 2) return i > 0 && <circle key={`${t.id}${i}`} cx={ax} cy={ay} r={6 * px} fill={c} stroke="#fff" strokeWidth={2 * px} />;
          const [bx, by] = P[P.length - 2], sudut = (Math.atan2(ay - by, ax - bx) * 180) / Math.PI, d = lengkung(P);
          return (
            <g key={`${t.id}${i}`} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={d} stroke="#fff" strokeWidth={(ringkas ? 3.5 : 7) * px} />
              <path d={d} stroke={c} strokeWidth={(ringkas ? 2 : 3.5) * px} strokeDasharray={ringkas ? undefined : `${9 * px} ${7 * px}`} className={ringkas ? undefined : 'peta-alir'} style={{ '--alir': `${-16 * px}px` }} />
              <path d="M-9-7 3 0-9 7Z" transform={`translate(${ax} ${ay}) rotate(${sudut.toFixed(1)}) scale(${(ringkas ? 0.6 : 1.1) * px})`} fill={c} stroke="#fff" strokeWidth="2" />
            </g>
          );
        }))}
        {atas && Object.keys(LETAK).filter((v) => !hanya || v === hanya).map((v) => <g key={v}>{atas(v)}</g>)}
        {titik.map((t, i) => {
          if (hanya && t.pandang !== hanya) return null;
          const [x, y] = keBidang(t.pandang, t.x, t.y), r = ringkas ? 7 : t.id === aktif ? 13 : 12;
          return (
            <g key={t.id} transform={`translate(${x} ${y}) scale(${px})`}>
              {t.id === aktif && <circle r="15" fill="none" stroke={warnaNyeri(t.nyeri)} strokeWidth="2.5" className="peta-denyut" />}
              <circle r={r} fill={warnaNyeri(t.nyeri)} stroke="#fff" strokeWidth={ringkas ? 1.5 : 2.5} />
              <text textAnchor="middle" dy=".36em" fontSize={ringkas ? 9 : 14} fontWeight="700" fill="#fff">{i + 1}</text>
            </g>
          );
        })}
      </g>
    </svg>
  );
});
Tubuh.displayName = 'Tubuh';

export default Tubuh;
