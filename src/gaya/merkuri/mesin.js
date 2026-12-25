// Menempelkan gambar Merkuri ke halaman. Digambar di pekerja supaya tetap mulus saat halaman sibuk memuat;
// bila browser belum bisa, digambar di halaman; bila tanpa WebGL, gambar diam /merkuri.webp yang bernapas.
import { buatPanggung } from './panggung';

const titik = new Map();
let nomor = 0, siap = null, mati = false;

const tampil = (id) => { const x = titik.get(id); if (x) { x.wadah.dataset.hidup = ''; x.siap?.(); } };
const diam = (x) => { x.wadah.dataset.diam = ''; x.siap?.(); };
const matikan = () => {
  mati = true; siap = Promise.resolve(null);
  titik.forEach((x) => { x.kanvas?.remove(); delete x.wadah.dataset.hidup; diam(x); });
};

const diHalaman = () => {
  const p = buatPanggung(document.createElement('canvas'), { tampil, gagal: matikan });
  return p && { tambah: (id, k, c) => p.tambah(id, k, c), buka: (id) => p.buka(id), hapus: (id) => p.hapus(id) };
};
const diPekerja = () => new Promise((beres) => {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || !HTMLCanvasElement.prototype.transferControlToOffscreen) { beres(null); return; }
  let w;
  try { w = new Worker(new URL('./pekerja.js', import.meta.url), { type: 'module' }); } catch { beres(null); return; }
  const batas = setTimeout(() => { w.terminate(); beres(null); }, 5000);
  w.onerror = () => { clearTimeout(batas); w.terminate(); beres(null); };
  w.onmessage = ({ data }) => {
    if ('siap' in data) {
      clearTimeout(batas);
      if (!data.siap) { w.terminate(); beres(null); return; }
      beres({
        tambah: (id, k, c) => { const o = k.transferControlToOffscreen(); w.postMessage({ tambah: id, kanvas: o, cincin: c }, [o]); },
        buka: (id) => w.postMessage({ buka: id }),
        hapus: (id) => w.postMessage({ hapus: id }),
      });
    }
    if (data.tampil) tampil(data.tampil);
    if (data.gagal) { w.terminate(); matikan(); }
  };
});

/**
 * Pasang di dalam `wadah`; mengembalikan fungsi untuk melepasnya.
 * `cincin` ('biru' | 'platinum' | 'titanium'): bisa dibuka menjadi cincin lewat bukaCincin; `siap` dipanggil saat gambar pertama tampil.
 */
export const pasangMerkuri = (wadah, px, { cincin, siap: kabari } = {}) => {
  const id = ++nomor; const x = { wadah, siap: kabari }; titik.set(id, x);
  const tenang = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (mati || tenang) { diam(x); return () => titik.delete(id); }
  siap ||= diPekerja().then((m) => m || diHalaman());
  let mesin = null;
  siap.then((m) => {
    if (!titik.has(id)) return;
    if (!m) { diam(x); return; }
    const k = document.createElement('canvas');
    k.width = k.height = Math.round(px * Math.min(window.devicePixelRatio || 1, px > 160 ? 1.75 : 2));
    wadah.append(k); x.kanvas = k; mesin = m; m.tambah(id, k, cincin);
    x.buka = () => m.buka(id); if (x.dibuka) x.buka();
  });
  return () => { titik.delete(id); mesin?.hapus(id); x.kanvas?.remove(); delete wadah.dataset.hidup; };
};

export const bukaCincin = (wadah) => titik.forEach((x) => { if (x.wadah === wadah) { x.dibuka = true; x.buka?.(); } });
