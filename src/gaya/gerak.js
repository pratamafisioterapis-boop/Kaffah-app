// Gerak tambahan. Hanya translate/scale/opacity (dikerjakan compositor) dan tidak pernah menahan klik.
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const on = () => root.dataset.kaca === 'on' && !calm.matches && !('hemat' in root.dataset);
const EASE = 'cubic-bezier(.22,1,.36,1)';
const CARD = '[class*="rounded"][class*="border"], [class*="rounded-app"][class*="shadow"]';

// 1. Muncul lembut saat digulir. Isi tidak pernah disembunyikan lebih dulu, jadi tetap terbaca bila animasi tidak jalan.
// Layar sentuh: kartu tidak beranimasi saat digulir, supaya gulir tetap mulus.
const sentuh = matchMedia('(hover: none), (pointer: coarse)');
const seen = new WeakSet(), moved = new WeakSet(); let wave = 0, waveT = 0;
const io = new IntersectionObserver((es) => {
  const t = performance.now(); if (t - waveT > 120) wave = 0; waveT = t;
  for (const e of es) {
    if (!e.isIntersecting) continue; io.unobserve(e.target);
    if (sentuh.matches || !on() || e.boundingClientRect.top < innerHeight * 0.55 || !scrolled) continue;
    const h = e.boundingClientRect.height; if (h < 56 || h > innerHeight * 1.2) continue;
    const up = e.target.parentElement?.closest(CARD); if (up && moved.has(up)) { moved.add(e.target); continue; } moved.add(e.target);
    e.target.animate([{ opacity: 0, translate: '0 26px', scale: 0.975 }, { opacity: 1, offset: 0.55 }, { opacity: 1, translate: '0 0', scale: 1 }], { duration: 300, delay: Math.min(wave++, 6) * 50, easing: EASE, fill: 'backwards' });
  }
}, { rootMargin: '0px 0px 40px 0px' });
let scrolled = false;
export const watch = () => {
  const m = document.querySelector('main'); if (!m) return;
  // panel yang berisi kartu lain diberi warna dasar kebiruan supaya kartunya menonjol
  for (const c of m.querySelectorAll('.bg-white[class*="rounded"] .bg-white[class*="rounded"][class*="border"]:not(button, input, select, textarea, [role=combobox])')) { const up = c.parentElement.closest('.bg-white[class*="rounded"]:not(button)'); if (up && !('kpanel' in up.dataset)) up.dataset.kpanel = ''; }
  // daftar per kategori (baris abu-abu sangat muda di dalam kartu putih): barisnya jadi kartu putih tegas, panelnya diberi warna
  for (const c of m.querySelectorAll('.bg-white[class*="rounded"] :is([class~="bg-slate-50"], [class*="bg-slate-50/"], [class*="bg-[#F5F9FC]"])[class*="rounded"]:not(input, select, textarea, button, span, [data-krow], [role=tablist], [data-kseg], table *)')) {
    if (c.offsetHeight < 40 || c.offsetWidth < 90) continue; const sib = [...c.parentElement.children].filter((x) => x.className === c.className); if (sib.length < 2 || sib[1].offsetTop <= sib[0].offsetTop) continue;
    const up = c.parentElement.closest('.bg-white[class*="rounded"]:not(button)'); if (!up) continue; sib.forEach((x) => { x.dataset.krow = ''; }); up.dataset.kpanel = '';
  }
  let n = 0;
  for (const el of m.querySelectorAll(CARD)) {
    if (seen.has(el)) continue; seen.add(el);
    if (n > 400) break;
    if (/^(BUTTON|INPUT|SELECT|TEXTAREA|SPAN|A|LABEL)$/.test(el.tagName) || el.closest('.fixed, [data-kbar], [role=tablist]')) continue;
    // kartu di dalam kartu yang sama-sama kecil cukup ikut induknya
    if (el.closest('table')) continue;
    n++; io.observe(el);
  }
};

// 2. Angka utama menghitung naik. Nilai antara tidak boleh tertinggal di layar: count() dipanggil tiap ada elemen baru,
// jadi angka yang sedang bergerak dilewati, bukan dibaca sebagai nilai baru. Uji: node scripts/test-gerak-angka.mjs
const NUM = /^(\D{0,5}?)(\d[\d.]*)(,\d+)?(\D{0,8})$/; const counted = new WeakMap(), aktif = new WeakMap();
export const count = () => {
  if (!on()) return; const m = document.querySelector('main'); if (!m) return; const jobs = [];
  for (const el of m.querySelectorAll('.text-xl, .text-2xl, .text-3xl, .text-4xl, .tabular-nums, [class*="text-[2"], [class*="text-[3"]')) {
    if (jobs.length > 24) break; if (el.closest('.tv2-display.hidden')) continue; if (el.childNodes.length > 3 || el.textContent.includes(':') || el.parentElement.textContent.trim().length < 9 && /\d\s*:\s*\d/.test(el.parentElement.textContent) || el.closest('table, button, input, .fixed, [role=dialog]')) continue;
    for (const x of el.childNodes) {
      if (x.nodeType !== 3) continue; const a = aktif.get(x); if (a && !a.gone && x.nodeValue === a.last) continue; const s = x.nodeValue, k = NUM.exec(s.trim()); if (!k || counted.get(x) === s) continue; counted.set(x, s);
      const whole = +k[2].replace(/\./g, ''); if (whole < 2 || (/^0\d/.test(k[2])) || (/\.\d{1,2}$/.test(k[2]))) continue;
      const r = el.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) continue;
      jobs.push({ x, s, k, whole, dec: k[3]?.length - 1 || 0, dot: k[2].includes('.'), last: s });
    }
  }
  if (!jobs.length) return; const t0 = performance.now(), D = 500;
  // Layar menulis nilai baru di tengah gerak: nilai itu yang dipakai, walau kebetulan sama dengan angka yang sedang tampil.
  const ubah = new MutationObserver((ms) => ms.forEach((m) => { const j = jobs.find((v) => v.x === m.target); if (j) j.gone = 1; }));
  jobs.forEach((j) => { aktif.set(j.x, j); ubah.observe(j.x, { characterData: true }); });
  const tick = (t) => {
    const p = Math.max(0, Math.min(1, (t - t0) / D)), q = 1 - (1 - p) ** 4; let live = 0;
    for (const j of jobs) {
      if (j.gone || j.x.nodeValue !== j.last) { j.gone = 1; continue; }
      if (p === 1) j.last = j.s;
      else { const v = (j.whole + (j.dec ? +('0.' + j.k[3].slice(1)) : 0)) * q; j.last = j.s.replace(j.k[2] + (j.k[3] || ''), v.toLocaleString('id-ID', { minimumFractionDigits: j.dec, maximumFractionDigits: j.dec, useGrouping: j.dot })); live++; }
      j.x.nodeValue = j.last;
    }
    ubah.takeRecords(); // tulisan sendiri tidak dihitung
    if (live) requestAnimationFrame(tick);
  };
  // langsung ditulis di frame yang sama supaya angka akhir tidak sempat berkedip
  tick(t0);
  setTimeout(() => { ubah.disconnect(); jobs.forEach((j) => { if (!j.gone && j.x.nodeValue === j.last) { j.x.nodeValue = j.s; j.last = j.s; } j.gone = 1; }); }, D + 400);
};

// 3. Kilau halus mengikuti kursor di atas kartu (satu elemen saja, digeser dengan transform).
const glow = () => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  // Lapisan tetap di atas halaman: susunan di dalam kartu tidak ikut berubah, jadi browser tidak menghitung ulang tata letak.
  const el = document.createElement('i'); el.className = 'k-glow'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<b></b>'; document.body.append(el);
  let card = null, r = null, q = 0, ev = null;
  const hide = () => { if (card) { card = null; el.style.opacity = 0; } };
  const run = () => {
    q = 0; if (!on()) return hide(); const c = ev.target.closest?.('main [class*="rounded"][class*="border"]:not(button, input, textarea, [role=combobox], tr *)');
    if (!c) return hide();
    if (c !== card) { r = c.getBoundingClientRect(); if (r.height > 420 || r.width > 760 || r.height < 56) return hide(); card = c; el.style.cssText = `opacity:1;width:${r.width}px;height:${r.height}px;transform:translate3d(${r.left}px,${r.top}px,0);border-radius:${getComputedStyle(c).borderRadius}`; }
    el.firstChild.style.transform = `translate3d(${ev.clientX - r.left - 160}px, ${ev.clientY - r.top - 160}px, 0)`;
  };
  addEventListener('scroll', hide, { passive: true, capture: true }); document.addEventListener('pointerdown', hide, true);
  document.addEventListener('pointermove', (e) => { ev = e; if (!q) q = requestAnimationFrame(run); }, { passive: true });
};

// 4. Pengaman: bila saat menggulir layar tersendat, matikan efek berat untuk sesi ini.
const guard = () => {
  let a = [], last = 0, live = false, end = 0;
  const f = (t) => { if (last) a.push(t - last); last = t; if (performance.now() < end) requestAnimationFrame(f); else { live = false; last = 0; if (a.length > 45) { a.sort((x, y) => x - y); if (a[a.length >> 1] > 25) root.dataset.hemat = ''; a = []; } } };
  addEventListener('scroll', () => { scrolled = true; end = performance.now() + 160; if (!live) { live = true; last = 0; requestAnimationFrame(f); } }, { passive: true, capture: true });
};
export const startGerak = () => { glow(); guard(); };
export const fresh = () => { scrolled = false; };

// 5. Dialog tumbuh dari tombol yang baru ditekan (dan kembali ke sana saat ditutup).
export const asal = () => {
  let x = 0, y = 0, t = 0;
  document.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; t = performance.now(); }, { capture: true, passive: true });
  new MutationObserver((ms) => {
    const menu = !!document.querySelector('body > [data-radix-popper-content-wrapper] :is([role=menu][data-state], [role=listbox])'); if (menu !== ('kmenu' in document.body.dataset)) document.body.toggleAttribute('data-kmenu', menu);
    for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1 || !n.matches('[role=dialog], [role=alertdialog]') || n.closest('[data-radix-popper-content-wrapper]')) continue;
      if (performance.now() - t > 1200) continue; // dibuka otomatis: biarkan dari tengah
      const s = getComputedStyle(n); if (s.position !== 'fixed') continue;
      n.style.transformOrigin = `${x - n.offsetLeft}px ${y - n.offsetTop}px`;
    }
  }).observe(document.body, { childList: true });
};
