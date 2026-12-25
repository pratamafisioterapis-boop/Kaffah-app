import { diStaf } from './staf';
import { watch, count, startGerak, fresh, asal } from './gerak';
const root = document.documentElement;
const CHROME = !!window.chrome && CSS.supports('backdrop-filter', 'url(#a)');
// Peta pembiasan tepi: piksel di pinggir kaca digeser ke arah luar, bagian tengah tetap jernih.
const lens = (el, r = 32, edge = 15, k = 30) => {
  const w = el.offsetWidth, h = el.offsetHeight; if (!CHROME || !w || el._k === w + 'x' + h) return; el._k = w + 'x' + h;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), m = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x - w / 2, py = y - h / 2, qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
    const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; const t = Math.max(0, 1 + d / edge) ** 2 * (d < 0 ? 1 : 0);
    let nx = qx > 0 ? qx * Math.sign(px) : 0, ny = qy > 0 ? qy * Math.sign(py) : 0; if (qx <= 0 && qy <= 0) { if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py); } const n = Math.hypot(nx, ny) || 1;
    const i = (y * w + x) * 4; m.data[i] = 128 - (nx / n) * t * 127; m.data[i + 1] = 128 - (ny / n) * t * 127; m.data[i + 2] = 128; m.data[i + 3] = 255;
  }
  g.putImageData(m, 0, 0);
  let s = document.getElementById('k-lens'); if (!s) { s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.id = 'k-lens'; s.setAttribute('style', 'position:absolute;width:0;height:0'); document.body.append(s); }
  s.innerHTML = `<filter id="kl" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage href="${c.toDataURL()}" width="${w}" height="${h}" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="${k}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  el.style.setProperty('--kl', 'url(#kl)');
};
// Ukur ulang penanda bila tombol atau baki berubah ukuran (font baru termuat, layar diputar, baris bertambah).
const ro = new ResizeObserver(() => soon());
const put = (box, a) => {
  if (!box._ro) { box._ro = 1; ro.observe(box); } if (a && box._ra !== a) { box._ra = a; ro.observe(a); }
  if (!a) { box.style.setProperty('--ko', 0); return; }
  let x = 0, y = 0, e = a; while (e && e !== box) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; if (e && !box.contains(e)) break; }
  const v = [x, y, a.offsetWidth, a.offsetHeight].join(); if (box._kv === v) return; const first = !box._kv; box._kv = v;
  if (first) { box.style.setProperty('--kx', x + 'px'); }
  box.style.setProperty('--kx', x + 'px'); box.style.setProperty('--ky', y + 'px'); box.style.setProperty('--kw', a.offsetWidth + 'px'); box.style.setProperty('--kh', a.offsetHeight + 'px'); box.style.setProperty('--ko', 1);
};
let buka = false;
const scan = () => {
  if (root.dataset.kaca !== 'on') return;
  const kd = !!document.querySelector("[role=dialog][data-state=open]:not([data-radix-popper-content-wrapper] *), [role=alertdialog], [role=dialog].rounded-t-3xl, main .fixed.inset-0:has(button)");
  document.querySelectorAll("[data-kfab=''], nav[data-kdock], #root nav.fixed, nav[aria-label='Menu utama'], .mk-dock").forEach((n) => n.toggleAttribute('data-kd', kd)); buka = kd;
  { const v = !!document.querySelector('aside.w-\\[280px\\], aside.w-\\[260px\\]'); if (v !== ('kaside' in root.dataset)) root.toggleAttribute('data-kaside', v); }
  // Semua tab memakai satu bentuk. Radix: penanda dari data-state; buatan tangan: data-kseg + aria.
  document.querySelectorAll('[role=tablist]:not([data-kseg], .nav, .h3d-seg)').forEach((t) => { const a = t.querySelector(':scope > [role=tab][data-state=active]'); if (!a || t.getAttribute('aria-orientation') === 'vertical') { delete t.dataset.kt; return; } t.dataset.kt = ''; put(t, a); });
  // Tab buatan tangan yang belum bertanda (umumnya di dalam dialog): baki abu dengan tepat satu tombol putih.
  document.querySelectorAll('.bg-slate-100:not([data-kchips])').forEach((t) => {
    const k = [...t.children]; if (k.length < 2 || k.length > 6 || !/(^| )p-(0\.5|1|1\.5)( |$)/.test(t.className) || !k.every((x) => x.tagName === 'BUTTON' && (x.innerText || '').trim())) return;
    const on = k.filter((x) => /(^| )bg-white( |$)/.test(x.className)); if (on.length !== 1) return;
    t.dataset.kseg = 'full'; k.forEach((x) => { const v = String(x === on[0]); if (x.getAttribute('aria-pressed') !== v) x.setAttribute('aria-pressed', v); });
  });
  document.querySelectorAll('[data-kseg]').forEach((t) => { const a = t.querySelector(':scope > :is([aria-pressed=true], [aria-selected=true])'); t.dataset.kt = ''; put(t, a); });
  document.querySelectorAll('aside.w-\\[280px\\] nav, aside.group.fixed nav').forEach((n) => { n.dataset.kn = ''; put(n, n.querySelector('a[aria-current=page]')); });
  document.querySelectorAll('nav.fixed.rounded-t-3xl').forEach((n) => { n.dataset.kdock = ''; if (root.dataset.kaca === 'on') lens(n); });
  document.querySelectorAll('[role=dialog].rounded-t-3xl').forEach((n) => { n.dataset.ksheet = ''; });
  const s = document.querySelector('main input[placeholder^="Cari pasien"], main input[placeholder^="Cari"]'); const b = s?.closest('.relative.flex.items-center')?.parentElement; if (b && b.parentElement?.closest('main') && !b.dataset.kbar && b.offsetHeight < 120) b.dataset.kbar = '';
};
let q = 0, w = 0; const soon = () => { if (!q) q = requestAnimationFrame(() => { q = 0; scan(); }); if (!w) w = setTimeout(() => { w = 0; if (!buka && root.dataset.kaca === 'on') watch(); }, 90); };
// Halaman baru: blok-blok teratas naik lembut berurutan, sekali saja.
const page = (langsung) => {
  let n = 0; fresh();
  // Isi halaman masih diunduh: geraknya dijalankan nanti oleh halamanMasuk.
  const go = () => { const m = document.querySelector('main'); if (!m) return n++ < 40 && setTimeout(go, 50); if (m.querySelector('[data-mrk-halaman]')) return; let b = m.firstElementChild; while (b && b.children.length === 1) b = b.firstElementChild; if (!b) return; let ks = [...b.children].filter((e) => !e.matches('[data-kbar], .sticky')); if (ks.length === 1) ks = [...ks[0].children]; if (!ks.length) return n++ < 40 && setTimeout(go, 50);
    ks.slice(0, 8).forEach((e, i) => { if (e.classList.contains('fixed')) return; e.style.setProperty('--i', i); e.classList.remove('kx-in'); void e.offsetWidth; e.classList.add('kx-in'); e.addEventListener('animationend', (v) => v.target === e && e.classList.remove('kx-in')); }); };
  if (langsung) go(); else setTimeout(go, 30);
};
/** Isi halaman baru saja menggantikan layar memuat: masuk lembut sejak gambar pertamanya. */
export const halamanMasuk = () => queueMicrotask(() => { if (root.dataset.kaca === 'on') page(true); });

// Gaya kaca hanya untuk halaman staf. Landing, booking pasien, login, dan portal pasien tetap seperti semula.
let mulai = false;
const nyalakan = () => {
  if (mulai) return; mulai = true;
  new MutationObserver(soon).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state', 'aria-current', 'aria-pressed', 'aria-selected', 'class'] });
  // Dipanggil sebelum layar digambar, jadi angka langsung mulai dari kecil.
  new MutationObserver((ms) => { if (ms.some((m) => m.addedNodes.length)) count(); }).observe(document.getElementById('root'), { subtree: true, childList: true });
  startGerak(); asal();
  addEventListener('resize', soon);
  let py = 0; document.addEventListener('scroll', (e) => { const t = e.target === document ? document.scrollingElement : e.target; if (t.clientWidth < innerWidth * .5) return; const y = t.scrollTop; if (Math.abs(y - py) < 12) return; root.toggleAttribute('data-kturun', y > py && y > 40); py = y; }, { capture: true, passive: true });
};
/** Dipanggil tiap alamat berubah (lihat Gaya.jsx). */
export const aturGaya = (alamat) => {
  const staf = diStaf(alamat);
  if (!staf) { for (const k of ['kaca', 'ktg', 'kperan', 'khal', 'kturun', 'kaside']) delete root.dataset[k]; return; }
  root.dataset.kaca = 'on'; root.dataset.ktg = 'pulau';
  root.dataset.kperan = /^\/(therapist|admin\/as-therapist)(\/|$)/.test(alamat) ? 'terapis' : alamat.split('/')[1];
  root.dataset.khal = alamat.replace(/^\/|\/$/g, '');
  nyalakan(); soon(); page();
};
