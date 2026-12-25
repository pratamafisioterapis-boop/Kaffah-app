// Uji aturan alamat Cloudflare tanpa jaringan: node scripts/test-cloudflare.mjs (setelah npm run build:cloudflare).
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ load: (u, c, n) => (u.endsWith('.json') ? n(u, { ...c, importAttributes: { type: 'json' } }) : n(u, c)) });
const { default: worker } = await import('../cloudflare/worker.js');

const dist = new URL('../dist', import.meta.url).pathname;
const env = { ASSETS: { fetch: async (r) => { const f = dist + new URL(r.url).pathname; return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { ETag: '"x"', 'content-type': 'text/html; charset=utf-8' } }) : new Response('', { status: 404 }); } } };
const TOKEN = 'a'.repeat(24), ID = '11111111-2222-3333-4444-555555555555', SB = 'https://dqkejdamagvlhqvxaqej.supabase.co';
const LOGO = `${SB}/storage/v1/object/public/logo/uji.png`;
const panggilan = [];
let merek = { clinic_name: 'Klinik Uji', brand_color: '#112233', logo_url: LOGO }, ikonOk = true;
globalThis.fetch = async (u, o = {}) => {
  const a = String(u); panggilan.push(a);
  if (a.includes('portal_get_branding')) return Response.json(merek);
  if (a.includes('resolve_wa_short_link')) return Response.json(JSON.parse(o.body).p_code === 'abc123' ? 'https://wa.me/628?text=halo' : null);
  if (a.includes('get_public_invoice_url')) return Response.json({ clinic_name: 'Klinik "Uji"', invoice_url: `${SB}/x/kw.pdf` });
  if (a.endsWith('/kw.jpg')) return new Response('');
  if (a.includes('/resume-medis/')) return new Response('PDF', { headers: { 'content-type': 'application/pdf' } });
  if (a.includes('/functions/v1/portal-icon')) return ikonOk ? new Response('PNG', { headers: { 'content-type': 'image/png' } }) : new Response('', { status: 404 });
  throw new Error(`panggilan tak terduga: ${a}`);
};
const buka = (alamat, ua = 'Mozilla/5.0', opsi = {}) => worker.fetch(new Request(`https://${alamat}`, { headers: { 'user-agent': ua, ...opsi.headers }, method: opsi.method }), env);
const judul = async (r) => (await r.text());
const isi = (f) => fs.readFileSync(`${dist}/${f}`, 'utf8');
let n = 0; const uji = async (nama, fn) => { await fn(); n += 1; console.log('ok', nama); };

for (const [alamat, file] of [
  ['www.kaffahphysio.id/', 'index-kaffah.html'], ['kaffahphysio.id/owner/finance?x=1', 'index-kaffah.html'],
  ['www.clinara.id/', 'index-clinara.html'], ['www.clinara.id/login', 'index-clinara.html'], ['www.clinara.id/kebijakan-privasi', 'index-clinara.html'],
  ['praxis-physiotherapy.clinara.id/', 'index-kaffah.html'], ['inbox.clinara.id/admin', 'index-kaffah.html'],
  ['www.kaffahphysio.id/kebijakan-privasi', 'kebijakan-privasi.html'], ['www.kaffahphysio.id/demo/soap', 'demo/soap/index.html'],
  [`www.kaffahphysio.id/p/${TOKEN}`, 'index-portal.html'], [`praxis-physiotherapy.clinara.id/p/${TOKEN}`, 'index-portal-clinara.html'], [`www.clinara.id/p/${TOKEN}`, 'index-portal-clinara.html'],
  [`www.kaffahphysio.id/i/${ID}`, 'index-kaffah.html'],
]) await uji(`${alamat} -> ${file}`, async () => {
  const r = await buka(alamat);
  assert.equal(r.status, 200); assert.equal(await r.text(), isi(file));
  assert.match(r.headers.get('cache-control'), /no-store/); assert.equal(r.headers.get('x-frame-options'), 'DENY'); assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/); assert.equal(r.headers.get('etag'), null);
});
await uji('clinara.id dialihkan ke www', async () => { const r = await buka('clinara.id/login?a=1'); assert.equal(r.status, 308); assert.equal(r.headers.get('location'), 'https://www.clinara.id/login?a=1'); });
await uji('assets hilang: 404 tanpa disimpan', async () => { const r = await buka('www.kaffahphysio.id/assets/x-lama.js'); assert.equal(r.status, 404); assert.match(r.headers.get('cache-control'), /no-store/); });
await uji('kwitansi untuk WhatsApp', async () => { const t = await judul(await buka(`www.kaffahphysio.id/i/${ID}`, 'WhatsApp/2.23')); assert.match(t, /<title>Kwitansi Terapi - Klinik &quot;Uji&quot;<\/title>/); assert.match(t, /og:image" content="[^"]*kw\.jpg"/); });
await uji('x-forwarded-host palsu diabaikan', async () => { const t = await judul(await buka(`www.kaffahphysio.id/i/${ID}`, 'WhatsApp/2', { headers: { 'x-forwarded-host': 'jahat.com' } })); assert.ok(!t.includes('jahat.com')); assert.match(t, /https:\/\/www\.kaffahphysio\.id\/i\//); });
await uji('link WA pendek', async () => { const r = await buka('www.kaffahphysio.id/wa/abc123'); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'https://wa.me/628?text=halo'); assert.equal(r.headers.get('referrer-policy'), 'no-referrer'); assert.equal((await buka('www.kaffahphysio.id/wa/zzz999')).status, 404); });
await uji('resume medis', async () => { const r = await buka('www.kaffahphysio.id/r/abcdef12'); assert.equal(r.headers.get('content-type'), 'application/pdf'); assert.ok(panggilan.at(-1).endsWith('/invoices/resume-medis/abcdef12.pdf')); });
await uji('manifest portal', async () => { const r = await buka(`praxis-physiotherapy.clinara.id/api/portal-manifest?t=${TOKEN}`); const m = await r.json(); assert.equal(m.name, 'Klinik Uji'); assert.equal(m.theme_color, '#112233'); assert.match(m.icons[0].src, /^\/api\/portal-icon\?/); assert.match(r.headers.get('content-type'), /manifest\+json/); });
await uji('ikon portal dan cadangannya', async () => { const a = `x.clinara.id/api/portal-icon?t=${TOKEN}&s=512&m=1`; const r = await buka(a); assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /max-age=86400/); assert.match(panggilan.at(-1), /s=512&m=1$/); ikonOk = false; const c = await buka(a); assert.equal(c.status, 302); assert.equal(c.headers.get('location'), '/clinara-icon-app.png'); });
await uji('POST ditolak', async () => assert.equal((await buka('www.kaffahphysio.id/', 'x', { method: 'POST' })).status, 405));
await uji('batas _headers', async () => { const h = isi('_headers'); assert.ok(h.split('\n').every((b) => b.length <= 2000)); assert.match(h, /\/assets\/\*\n {2}! Cache-Control\n {2}Cache-Control: public, max-age=31536000/); });
console.log(`${n} uji lolos`);
