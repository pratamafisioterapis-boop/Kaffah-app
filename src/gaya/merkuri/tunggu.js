// Kapan Merkuri boleh tampil. Pemuatan yang sebentar cukup berganti dengan lembut; logam cair baru
// muncul bila sudah lewat JEDA, supaya tidak ada gambar yang sempat berkedip lalu hilang.
export const JEDA = 1000;
const LAMA_TIRAI = 320;
const tenang = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Satu jam bersama: pemuatan yang berurutan (unduh aplikasi, cek login, isi halaman) dihitung satu tunggu.
// window.__muat diisi index.html saat layar pembuka dipasang, sebelum aplikasi selesai diunduh.
let mulai = window.__muat ?? -1, usai = mulai < 0 ? -1e9 : Infinity, terakhir = mulai < 0 ? null : { ukuran: 280, sejak: mulai + JEDA };
let aktif = 0, tirai = null;
// Aplikasi ternyata membuka halaman lain dulu (misalnya login): hitungan pembuka tidak berlaku lagi.
setTimeout(() => { if (usai === Infinity) usai = -1e9; }, 1500);

/** Sisa milidetik sebelum Merkuri tampil. */
export const sisaTunggu = () => {
  const kini = performance.now();
  return aktif || kini - usai < 400 ? Math.max(0, mulai + JEDA - kini) : JEDA;
};
/** Berapa lama Merkuri seukuran ini sudah tampil di layar sebelumnya, supaya geraknya dilanjutkan, bukan diulang. */
export const sudahTampak = (ukuran) => (sisaTunggu() === 0 && terakhir?.ukuran === ukuran ? performance.now() - terakhir.sejak : 0);

export const mulaiTunggu = (ukuran) => {
  const kini = performance.now();
  if (!aktif && kini - usai >= 400) { mulai = kini; terakhir = null; }
  if (usai === Infinity) usai = kini;
  aktif += 1;
  // Ukuran sama: disambung. Ukuran lain (layar penuh ke isi halaman): yang lama memudar, yang baru muncul.
  if (tirai?.ukuran === ukuran) { tirai.el.remove(); tirai = null; }
};
export const tandaiTampak = (ukuran) => { if (terakhir?.ukuran !== ukuran) terakhir = { ukuran, sejak: performance.now() }; };
export const selesaiTunggu = () => { aktif -= 1; if (!aktif) usai = performance.now(); };

/** Salinan layar memuat yang memudar di atas isi yang baru tampil. */
export const tinggalkanTirai = (el, ukuran) => {
  if (aktif || tenang() || !el) return;
  const r = el.getBoundingClientRect(); if (!r.width) return;
  const t = el.cloneNode(true), asli = el.querySelectorAll('canvas');
  t.querySelectorAll('canvas').forEach((k, i) => { try { k.getContext('2d').drawImage(asli[i], 0, 0); } catch { k.remove(); } });
  const isi = t.firstElementChild;
  if (isi) { isi.style.opacity = getComputedStyle(el.firstElementChild).opacity; isi.className = ''; }
  t.querySelectorAll('.mrk-isi').forEach((k) => { k.style.animation = 'none'; });
  t.removeAttribute('data-mrk-halaman'); t.removeAttribute('role'); t.setAttribute('aria-hidden', 'true');
  Object.assign(t.style, { position: 'fixed', inset: 'auto', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: 0, zIndex: 999999, pointerEvents: 'none' });
  document.body.append(t); const ini = { el: t, ukuran }; tirai = ini;
  t.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LAMA_TIRAI, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => { t.remove(); if (tirai === ini) tirai = null; });
};
