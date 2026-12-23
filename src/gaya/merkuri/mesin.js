// Menempelkan gambar Merkuri ke halaman. Digambar di pekerja supaya tetap mulus saat halaman sibuk memuat;
// bila browser belum bisa, digambar di halaman; bila tanpa WebGL, gambar diam /merkuri.webp yang bernapas.
import { buatPanggung } from './panggung';

const titik = new Map();
let nomor = 0, siap = null, mati = false;

const tampil = (id) => { const x = titik.get(id); if (x) x.wadah.dataset.hidup = ''; };
const matikan = () => {
  mati = true; siap = Promise.resolve(null);
  titik.forEach((x) => { x.kanvas?.remove(); delete x.wadah.dataset.hidup; x.wadah.dataset.diam = ''; });
};

const diHalaman = () => {
  const p = buatPanggung(document.createElement('canvas'), { tampil, gagal: matikan });
  return p && { tambah: (id, k) => p.tambah(id, k), hapus: (id) => p.hapus(id) };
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
        tambah: (id, k) => { const o = k.transferControlToOffscreen(); w.postMessage({ tambah: id, kanvas: o }, [o]); },
        hapus: (id) => w.postMessage({ hapus: id }),
      });
    }
    if (data.tampil) tampil(data.tampil);
    if (data.gagal) { w.terminate(); matikan(); }
  };
});

/** Pasang di dalam `wadah`; mengembalikan fungsi untuk melepasnya. */
export const pasangMerkuri = (wadah, px) => {
  const id = ++nomor; const x = { wadah }; titik.set(id, x);
  const tenang = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (mati || tenang) { wadah.dataset.diam = ''; return () => titik.delete(id); }
  siap ||= diPekerja().then((m) => m || diHalaman());
  let mesin = null;
  siap.then((m) => {
    if (!titik.has(id)) return;
    if (!m) { wadah.dataset.diam = ''; return; }
    const k = document.createElement('canvas');
    k.width = k.height = Math.round(px * Math.min(window.devicePixelRatio || 1, px > 160 ? 1.75 : 2));
    wadah.append(k); x.kanvas = k; mesin = m; m.tambah(id, k);
  });
  return () => { titik.delete(id); mesin?.hapus(id); x.kanvas?.remove(); delete wadah.dataset.hidup; };
};
