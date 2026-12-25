import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { keBidang, kotakBidang, LETAK } from './Tubuh';

// Kamera dan gerak jari di atas gambar tubuh: ketuk, geser, cubit, roda tetikus.
// Dipakai PetaNyeri (lokasi nyeri) dan PetaDermatom.

const LEBAR = 640; // panggung selebar ini memuat semua tampak
const jepit = (v, a, b) => Math.min(b, Math.max(a, v));
const tenang = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** fokus: { kunci, pandang, x, y, lebar } = titik yang didekati (lebar: cm yang terlihat), atau null untuk melihat seluruh tubuh. */
const usePanggung = ({ pandang, fokus }) => {
  const [uk, setUk] = useState(null);
  const [kam, setKam] = useState(null);
  const panggung = useRef(null), svg = useRef(null), kamRef = useRef(null), raf = useRef(0), jari = useRef(new Map()), gerak = useRef(null), tampil = useRef(pandang);
  const semua = !!uk && uk.w >= LEBAR; // layar lebar: semua tampak terlihat sekaligus

  const terbang = useCallback((ke, langsung) => {
    cancelAnimationFrame(raf.current);
    const dari = kamRef.current, mulai = performance.now(), pasang = (k) => { kamRef.current = k; setKam(k); };
    if (!dari || langsung || tenang()) { pasang(ke); return; }
    const langkah = (now) => {
      const k = jepit((now - mulai) / 380, 0, 1), e = 1 - (1 - k) ** 3;
      const s = dari.s * (ke.s / dari.s) ** e;
      pasang({ x: dari.x + (ke.x - dari.x) * e, y: dari.y + (ke.y - dari.y) * e, s });
      if (k < 1) raf.current = requestAnimationFrame(langkah);
    };
    raf.current = requestAnimationFrame(langkah);
  }, []);
  const utuh = useCallback(({ w, h }, v) => {
    const k = (w >= LEBAR ? Object.keys(LETAK) : [v]).map(kotakBidang), x0 = Math.min(...k.map((q) => q.x)), x1 = Math.max(...k.map((q) => q.x + q.w)), y0 = Math.min(...k.map((q) => q.y)), y1 = Math.max(...k.map((q) => q.y + q.h));
    const atas = v === 'telapak' && w < LEBAR ? 14 : 0; // ruang untuk tulisan Kanan / Kiri di atas jari kaki
    return { x: (x0 + x1) / 2, y: (y0 - atas + y1) / 2, s: Math.min(w / (x1 - x0 + 4), h / (y1 - y0 + atas + 4)) };
  }, []);

  // jaga gambar tetap mengisi layar: tepi layar tidak melewati tepi tubuh
  const batasi = (k) => {
    const u = utuh(uk, pandang), s = jepit(k.s, u.s, u.s * 6), b = semua ? { x: -36, y: -174, w: 212, h: 176 } : kotakBidang(pandang);
    const sumbu = (v, a, p, layar) => { const r = layar / s / 2 - 2; return p <= 2 * r ? a + p / 2 : jepit(v, a + r, a + p - r); };
    return { s, x: sumbu(k.x, b.x, b.w, uk.w), y: sumbu(k.y, b.y, b.h, uk.h) };
  };

  useLayoutEffect(() => {
    const el = panggung.current, ukur = () => el.clientWidth && el.clientHeight && setUk({ w: el.clientWidth, h: el.clientHeight });
    ukur(); const ro = new ResizeObserver(ukur); ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(raf.current); };
  }, []);

  // kamera mengikuti keadaan: mendekat ke titik yang sedang diisi, mundur untuk memilih tempat baru
  useEffect(() => {
    if (!uk) return;
    const u = utuh(uk, pandang), ganti = !semua && tampil.current !== pandang; tampil.current = pandang; // ganti tampak: langsung, tanpa terbang
    if (fokus) { const [x, y] = keBidang(fokus.pandang, fokus.x, fokus.y); terbang(batasi({ x, y, s: jepit(Math.min(uk.w, uk.h) / fokus.lebar, u.s, u.s * 4) }), ganti); } else terbang(u, ganti);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uk, pandang, fokus?.kunci, terbang, utuh]);

  const zum = (f, px = uk.w / 2, py = uk.h / 2, langsung) => {
    const k = kamRef.current, s = batasi({ ...k, s: k.s * f }).s, X = k.x + (px - uk.w / 2) / k.s, Y = k.y + (py - uk.h / 2) / k.s;
    const u = utuh(uk, pandang); terbang(s <= u.s * 1.001 ? u : batasi({ s, x: X - (px - uk.w / 2) / s, y: Y - (py - uk.h / 2) / s }), langsung);
  };
  useEffect(() => { // roda tetikus; didaftarkan sendiri agar preventDefault berlaku
    const el = svg.current; if (!el) return undefined;
    const roda = (e) => { e.preventDefault(); const r = el.getBoundingClientRect(); zum(Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top, true); };
    el.addEventListener('wheel', roda, { passive: false }); return () => el.removeEventListener('wheel', roda);
  });

  /** Jarak ketukan ke sebuah titik tubuh, dalam piksel. */
  const jarakLayar = (q, px, py) => { const k = kamRef.current, [x, y] = keBidang(q.pandang, q.x, q.y); return Math.hypot((x - k.x) * k.s + uk.w / 2 - px, (y - k.y) * k.s + uk.h / 2 - py); };
  /** Ketukan di layar -> tampak yang diketuk dan letaknya di bidang (cm). */
  const diBidang = (px, py) => {
    const k = kamRef.current, X = k.x + (px - uk.w / 2) / k.s, Y = k.y + (py - uk.h / 2) / k.s, j = (n) => { const q = kotakBidang(n); return Math.abs(X - q.x - q.w / 2) / q.w; };
    return { v: semua ? Object.keys(LETAK).sort((a, b) => j(a) - j(b))[0] : pandang, X, Y, s: k.s };
  };

  const letak = (e) => { const r = svg.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  /** ketuk(px, py); pegang(px, py) = jari mulai di atas tanda yang bisa digeser; seret(px, py) = tanda itu dipindah. */
  const jariDi = ({ ketuk, pegang = () => false, seret }) => {
    const lepas = (e) => {
      const g = gerak.current, ada = jari.current.delete(e.pointerId); if (!ada || !g) return;
      if (jari.current.size === 0) { gerak.current = null; if (!g.geser && e.type === 'pointerup') ketuk(...letak(e)); }
    };
    return {
      onPointerDown: (e) => {
        if (e.button > 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId); const p = letak(e); jari.current.set(e.pointerId, p);
        gerak.current = jari.current.size > 1 ? { cubit: true, geser: true } : { awal: p, akhir: p, pegang: pegang(...p), geser: false };
      },
      onPointerMove: (e) => {
        if (!jari.current.has(e.pointerId) || !gerak.current) return;
        const lama = [...jari.current.values()], p = letak(e); jari.current.set(e.pointerId, p); const g = gerak.current;
        if (g.cubit) {
          const baru = [...jari.current.values()]; if (baru.length < 2) return;
          const j = (q) => Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); zum(j(baru) / Math.max(1, j(lama)), (baru[0][0] + baru[1][0]) / 2, (baru[0][1] + baru[1][1]) / 2, true); return;
        }
        if (!g.geser && Math.hypot(p[0] - g.awal[0], p[1] - g.awal[1]) < 9) return;
        g.geser = true;
        if (g.pegang) seret(...p);
        else { const k = kamRef.current; if (k.s > utuh(uk, pandang).s * 1.01) terbang(batasi({ s: k.s, x: k.x - (p[0] - g.akhir[0]) / k.s, y: k.y - (p[1] - g.akhir[1]) / k.s }), true); }
        g.akhir = p;
      },
      onPointerUp: lepas,
      onPointerCancel: lepas,
    };
  };

  return { panggung, svg, uk, kam, semua, zum, dekat: !!(kam && uk && kam.s > utuh(uk, pandang).s * 1.02), jarakLayar, diBidang, jariDi };
};

export default usePanggung;
