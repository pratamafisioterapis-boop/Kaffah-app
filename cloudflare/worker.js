// Pengganti rewrite dan header vercel.json di Cloudflare. File statis di dist dilayani Cloudflare lebih dulu
// (header dari dist/_headers); worker hanya menerima alamat yang tidak punya file, sama seperti urutan di Vercel.
// Aturan alamat berubah di vercel.json? Ubah juga di sini, lalu jalankan scripts/test-cloudflare.mjs.
import vercel from '../vercel.json';
import invoiceOg from '../api/invoice-og.js';
import waLink from '../api/wa-link.js';
import portalManifest from '../api/portal-manifest.js';
import assetMissing from '../api/asset-missing.js';

const SUPABASE_URL = 'https://dqkejdamagvlhqvxaqej.supabase.co';
const CRAWLER = /WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|Slackbot|LinkedInBot|Discordbot|Applebot|Googlebot/i;
const KEAMANAN = vercel.headers.find((h) => h.source === '/(.*)').headers;
const TANPA_SIMPAN = 'no-store, no-cache, must-revalidate';

const denganHeader = (res, cache) => {
  const out = new Response(res.body, res);
  for (const { key, value } of KEAMANAN) if (!out.headers.has(key)) out.headers.set(key, value);
  if (cache) { out.headers.set('Cache-Control', cache); out.headers.delete('ETag'); }
  return out;
};

const berkas = (env, url, path) => env.ASSETS.fetch(new Request(new URL(path, url.origin)));

// Menjalankan fungsi api/*.js bergaya Node (req, res) tanpa mengubahnya.
const jalankan = async (handler, request, env, url, query) => {
  const headers = new Headers();
  let status = 200, isi = null;
  const res = {
    get statusCode() { return status; },
    set statusCode(v) { status = v; },
    setHeader: (k, v) => headers.set(k, v),
    status(v) { status = v; return res; },
    send(v) { isi = v; },
    end(v) { if (v !== undefined) isi = v; },
  };
  const req = {
    method: request.method,
    // Host selalu dari alamat sebenarnya; x-forwarded-host kiriman pengunjung diabaikan.
    headers: { ...Object.fromEntries(request.headers), host: url.host, 'x-forwarded-host': url.host },
    query,
    // Worker tidak bisa memanggil alamatnya sendiri lewat internet, jadi halaman dasar diambil langsung.
    ambilHalaman: (path) => berkas(env, url, path),
  };
  await handler(req, res);
  return denganHeader(new Response(isi, { status, headers }));
};

// Ikon portal dibuat di Supabase (portal-icon) karena sharp tidak jalan di Workers; hasilnya disimpan seminggu.
const ikonPortal = async (env, url) => {
  const tujuan = new URL(`${SUPABASE_URL}/functions/v1/portal-icon`);
  for (const k of ['t', 's', 'm', 'v']) if (url.searchParams.has(k)) tujuan.searchParams.set(k, url.searchParams.get(k));
  try {
    const r = await fetch(tujuan, {
      signal: AbortSignal.timeout(12000),
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 604800, '300-599': 0 } },
    });
    if (r.ok && r.headers.get('content-type') === 'image/png') {
      return denganHeader(new Response(r.body, { headers: { 'Content-Type': 'image/png' } }), 'public, max-age=86400, s-maxage=604800');
    }
    if (r.status === 400) return denganHeader(new Response('Bad request', { status: 400 }), 'no-store');
  } catch { /* pakai ikon cadangan */ }
  const Location = ['180', '512'].includes(url.searchParams.get('s')) ? '/clinara-icon-app.png' : '/clinara-icon.png';
  return denganHeader(new Response(null, { status: 302, headers: { Location } }), 'no-store');
};

const halamanUntuk = (host, path) => {
  if (path === '/demo/soap' || path === '/demo/laporan') return `${path}/index.html`;
  if (/^\/p\/[^/]+$/.test(path)) return /^(www\.)?kaffahphysio\.id$/.test(host) ? '/index-portal.html' : '/index-portal-clinara.html';
  if (host === 'www.clinara.id') return '/index-clinara.html';
  if (path === '/kebijakan-privasi') return '/kebijakan-privasi.html';
  return '/index-kaffah.html';
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url), host = url.hostname.toLowerCase();
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') || '/' : url.pathname;
    const query = Object.fromEntries(url.searchParams);

    if (path.startsWith('/assets/')) return jalankan(assetMissing, request, env, url, {});
    // Vercel mengalihkan clinara.id ke www (308) di pengaturan domain; di sini worker yang melakukannya.
    if (host === 'clinara.id') return denganHeader(new Response(null, { status: 308, headers: { Location: `https://www.clinara.id${url.pathname}${url.search}` } }));

    if (path === '/api/portal-manifest') return jalankan(portalManifest, request, env, url, query);
    if (path === '/api/portal-icon') return ikonPortal(env, url);
    if (path === '/api/wa-link') return jalankan(waLink, request, env, url, query);
    if (path === '/api/invoice-og') return jalankan(invoiceOg, request, env, url, query);

    let m = path.match(/^\/i\/([^/]+)$/);
    if (m && CRAWLER.test(request.headers.get('user-agent') || '')) return jalankan(invoiceOg, request, env, url, { ...query, id: m[1] });
    m = path.match(/^\/r\/([a-z0-9]{6,16})$/i);
    if (m) return denganHeader(await fetch(`${SUPABASE_URL}/storage/v1/object/public/invoices/resume-medis/${m[1]}.pdf`), TANPA_SIMPAN);
    m = path.match(/^\/wa\/([A-Za-z0-9]{6,16})$/);
    if (m) return jalankan(waLink, request, env, url, { ...query, code: m[1] });

    if (request.method !== 'GET' && request.method !== 'HEAD') return denganHeader(new Response('Method not allowed', { status: 405 }), 'no-store');
    return denganHeader(await berkas(env, url, halamanUntuk(host, path)), TANPA_SIMPAN);
  },
};
