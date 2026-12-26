// Uji: node scripts/test-gerak-angka.mjs
// Angka yang menghitung naik harus berakhir di nilai aslinya, walau elemen baru muncul atau nilainya berganti di tengah gerak.
import assert from 'node:assert/strict';

// Layar tiruan dengan jam yang dijalankan sendiri.
let jam = 0, rafs = [], timers = [], pengamat = [], el = [];
class Teks { nodeType = 3; isConnected = true; #v; constructor(v) { this.#v = v; } get nodeValue() { return this.#v; } set nodeValue(v) { this.#v = v; for (const p of pengamat) if (p.simpul.has(this)) p.antre.push({ target: this }); } }
const elemen = (teks) => { const x = new Teks(teks); return { x, childNodes: [x], get textContent() { return x.nodeValue; }, parentElement: { textContent: `Pasca operasi ${teks}` }, closest: () => null, getBoundingClientRect: () => ({ top: 10, bottom: 40 }) }; };
Object.assign(globalThis, {
  document: { documentElement: { dataset: { kaca: 'on' } }, querySelector: () => ({ querySelectorAll: () => el }) },
  matchMedia: () => ({ matches: false }), innerHeight: 800, IntersectionObserver: class { observe() {} },
  MutationObserver: class { constructor(f) { this.f = f; this.simpul = new Set(); this.antre = []; pengamat.push(this); } observe(x) { this.simpul.add(x); } takeRecords() { return this.antre.splice(0); } disconnect() { this.simpul.clear(); this.antre = []; } },
  requestAnimationFrame: (f) => rafs.push(f), setTimeout: (f, n) => timers.push([jam + n, f]),
});
Object.defineProperty(globalThis, 'performance', { value: { now: () => jam } });
const { count } = await import('../src/gaya/gerak.js');

const kabarkan = () => { for (const p of pengamat) { const r = p.takeRecords(); if (r.length) p.f(r); } };
const maju = (sampai) => { while (jam < sampai) { jam += 10; for (const f of rafs.splice(0)) f(jam); timers = timers.filter(([t, f]) => (t <= jam ? (f(), false) : true)); kabarkan(); } };
const mulai = (teks) => { jam = 0; rafs = []; timers = []; pengamat = []; const e = elemen(teks); el = [e]; count(); return e.x; };

let n = 0; const uji = (nama, f) => { f(); n++; console.log('ok', nama); };
uji('tanpa gangguan', () => { const x = mulai('5 hari'); assert.notEqual(x.nodeValue, '5 hari'); maju(1000); assert.equal(x.nodeValue, '5 hari'); });
uji('elemen baru di tengah gerak, pada setiap saat', () => {
  for (const s of ['5 hari', '9 hari', 'Rp12.500.000', '7,5']) for (let t = 10; t <= 600; t += 10) { const x = mulai(s); maju(t); count(); maju(2000); assert.equal(x.nodeValue, s, `${s} pada ${t} ms`); }
});
uji('elemen baru terus berdatangan', () => { const x = mulai('5 hari'); for (let t = 10; t <= 450; t += 10) { maju(t); count(); } maju(2000); assert.equal(x.nodeValue, '5 hari'); });
uji('nilai diganti di tengah gerak', () => {
  for (const baru of ['12 hari', '4 hari', '2 hari']) for (let t = 10; t <= 600; t += 10) { const x = mulai('5 hari'); maju(t); x.nodeValue = baru; kabarkan(); count(); maju(3000); assert.equal(x.nodeValue, baru, `${baru} pada ${t} ms`); }
});
console.log(`${n} uji lolos`);
