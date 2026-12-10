import { LM, mid, dist } from './geometry';

// Pemeriksaan posisi kamera dan badan saat live. Tiap pemeriksaan: {key, ok, label, fix}.
const inFrame = (p, w, h) => p.x > w * 0.02 && p.x < w * 0.98 && p.y > h * 0.02 && p.y < h * 0.98;

export const liveChecks = (lm, w, h, view, tilt) => {
  const out = [];
  if (tilt && Number.isFinite(tilt.beta)) {
    const off = Math.max(Math.abs(tilt.beta - 90), Math.abs(tilt.gamma || 0));
    out.push({ key: 'phone', ok: off <= 6, label: 'HP tegak lurus', fix: 'Tegakkan HP (tidak mendongak atau menunduk, tidak miring).' });
  }
  if (!lm) {
    out.push({ key: 'body', ok: false, label: 'Badan terdeteksi', fix: 'Berdiri di depan kamera sampai rangka muncul.' });
    return out;
  }
  const need = [LM.nose, LM.shL, LM.shR, LM.hipL, LM.hipR, LM.knL, LM.knR, LM.anL, LM.anR];
  const seen = need.every((i) => lm[i].v >= 0.5 && inFrame(lm[i], w, h));
  const feet = [LM.heL, LM.heR, LM.toL, LM.toR].every((i) => inFrame(lm[i], w, h));
  out.push({ key: 'body', ok: seen && feet, label: 'Seluruh badan terlihat', fix: 'Mundurkan kamera sampai kepala sampai tapak kaki masuk layar.' });

  const ankle = mid(lm[LM.anL], lm[LM.anR]);
  const bodyH = (ankle.y - lm[LM.nose].y) / h;
  out.push({ key: 'dist', ok: bodyH >= 0.55 && bodyH <= 0.85, label: 'Jarak pas', fix: bodyH < 0.55 ? 'Dekatkan kamera (badan terlalu kecil).' : 'Jauhkan kamera (badan terlalu besar).' });

  const hip = mid(lm[LM.hipL], lm[LM.hipR]);
  const hy = hip.y / h;
  out.push({ key: 'height', ok: hy >= 0.38 && hy <= 0.62, label: 'Kamera setinggi pinggul', fix: hy < 0.38 ? 'Turunkan HP sedikit (kamera terlalu tinggi).' : 'Naikkan HP sedikit (kamera terlalu rendah).' });
  out.push({ key: 'center', ok: hip.x >= w * 0.3 && hip.x <= w * 0.7, label: 'Badan di tengah layar', fix: 'Geser HP agar badan di tengah layar.' });

  const torso = dist(mid(lm[LM.shL], lm[LM.shR]), hip) || 1;
  const sep = Math.abs(lm[LM.shL].x - lm[LM.shR].x) / torso;
  if (view === 'side') out.push({ key: 'angle', ok: sep <= 0.4, label: 'Tepat dari samping', fix: 'Putar HP atau badan sampai benar-benar dari samping (bahu saling menutupi).' });
  else out.push({ key: 'angle', ok: sep >= 0.55, label: view === 'back' ? 'Tepat dari belakang' : 'Tepat dari depan', fix: 'Hadapkan badan lurus ke kamera (bahu sejajar layar).' });
  return out;
};
