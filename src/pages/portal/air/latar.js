import { useEffect, useState } from 'react';

// Warna latar video/gambar latihan, dibaca dari tepinya. Latar terang dan rata = halaman memakai warna yang sama
// sehingga video menyatu; latar lain (mis. foto ruangan) = tampil sebagai kartu. Belum terbaca = dianggap putih.
const simpan = new Map();
const baca = (url) => new Promise((ok) => {
  const g = new Image(); g.crossOrigin = 'anonymous'; g.onerror = () => ok(null);
  g.onload = () => {
    try {
      const W = 48, H = 30, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(g, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H).data, t = []; for (let j = 1; j < H - 1; j += 1) for (let i = 1; i < W - 1; i += 1) if (j === 1 || j === H - 2 || i === 1 || i === W - 2) { const k = (j * W + i) * 4; t.push([d[k], d[k + 1], d[k + 2]]); }
      const terang = t.filter((p) => Math.min(...p) >= 228 && Math.max(...p) - Math.min(...p) < 14); if (terang.length < t.length * 0.55) { ok('kartu'); return; }
      const m = [0, 1, 2].map((q) => terang.map((p) => p[q]).sort((a, b) => a - b)[terang.length >> 1]); ok(`rgb(${m.map((v) => (v >= 250 ? 255 : v)).join(',')})`);
    } catch { ok(null); }
  };
  g.src = url;
});
export const useLatar = (latihan, media) => {
  const id = latihan.exercise_id, url = media.posters[id] || media.images[id]?.[0]?.url || null, [w, setW] = useState(simpan.get(url) ?? null);
  useEffect(() => { if (!url) return undefined; if (simpan.has(url)) { setW(simpan.get(url)); return undefined; } let hidup = true; baca(url).then((r) => { simpan.set(url, r); if (hidup) setW(r); }); return () => { hidup = false; }; }, [url]);
  return { kartu: w === 'kartu', warna: w && w !== 'kartu' ? w : '#fff' };
};
// Ukuran bingkai = ukuran gambar sebenarnya, supaya tepi yang dipudarkan (air.css) tepat di pinggir video.
export const ukur = (ev) => { const e = ev.currentTarget, a = (e.videoWidth || e.naturalWidth) / (e.videoHeight || e.naturalHeight); if (a > 0) e.style.setProperty('--ar', a); };
