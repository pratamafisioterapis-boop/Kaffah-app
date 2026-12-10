import { LM, angleAt } from './geometry';

const BONES = [
  [LM.shL, LM.shR], [LM.hipL, LM.hipR], [LM.shL, LM.hipL], [LM.shR, LM.hipR],
  [LM.shL, LM.elL], [LM.elL, LM.wrL], [LM.shR, LM.elR], [LM.elR, LM.wrR],
  [LM.hipL, LM.knL], [LM.knL, LM.anL], [LM.hipR, LM.knR], [LM.knR, LM.anR],
  [LM.anL, LM.heL], [LM.heL, LM.toL], [LM.anL, LM.toL], [LM.anR, LM.heR], [LM.heR, LM.toR], [LM.anR, LM.toR],
];

/** Gambar rangka di atas kanvas. Koordinat titik dalam piksel video; kanvas berukuran sama dengan video. */
export const drawSkeleton = (ctx, lm, { angles = true, guides = [], w, h, clear = true } = {}) => {
  if (clear) ctx.clearRect(0, 0, w, h);
  if (!lm) return;
  const u = Math.max(w, h) / 720; // skala garis mengikuti resolusi
  ctx.lineCap = 'round';
  guides.forEach((g) => {
    if (g.type === 'plumb') {
      ctx.setLineDash([10 * u, 8 * u]); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(g.x, 0); ctx.lineTo(g.x, h); ctx.stroke(); ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = g.color; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.moveTo(g.a.x, g.a.y); ctx.lineTo(g.b.x, g.b.y); ctx.stroke();
    }
  });
  if (!guides.length) {
    ctx.strokeStyle = '#C8F169'; ctx.lineWidth = 4 * u;
    BONES.forEach(([a, b]) => {
      if (lm[a].v < 0.3 || lm[b].v < 0.3) return;
      ctx.beginPath(); ctx.moveTo(lm[a].x, lm[a].y); ctx.lineTo(lm[b].x, lm[b].y); ctx.stroke();
    });
  }
  ctx.fillStyle = '#fff';
  [LM.nose, LM.shL, LM.shR, LM.hipL, LM.hipR, LM.knL, LM.knR, LM.anL, LM.anR, LM.earL, LM.earR].forEach((i) => {
    if (lm[i].v < 0.3) return;
    ctx.beginPath(); ctx.arc(lm[i].x, lm[i].y, 5 * u, 0, Math.PI * 2); ctx.fill();
  });
  if (angles && !guides.length) {
    ctx.font = `700 ${18 * u}px system-ui, sans-serif`; ctx.textBaseline = 'middle';
    [[LM.hipL, LM.knL, LM.anL], [LM.hipR, LM.knR, LM.anR]].forEach(([a, b, c]) => {
      if (lm[a].v < 0.4 || lm[b].v < 0.4 || lm[c].v < 0.4) return;
      const text = `${Math.round(angleAt(lm[a], lm[b], lm[c]))}°`;
      const x = lm[b].x + 12 * u, y = lm[b].y;
      const wTxt = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(11,36,51,.78)'; ctx.fillRect(x - 4 * u, y - 13 * u, wTxt + 8 * u, 26 * u);
      ctx.fillStyle = '#9FD3EA'; ctx.fillText(text, x, y);
    });
  }
};
