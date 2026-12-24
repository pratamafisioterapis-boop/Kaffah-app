// Manifest PWA per tautan portal pasien. Aplikasi terpasang harus selalu dibuka di /p/<token> (bukan /login),
// dan hanya link /p/... yang boleh ditangkap aplikasi (scope /p/).
// Nama, warna, dan ikon dibaca dari kliniknya (n dan c hanya cadangan bila server tidak menjawab). Parameter:
//   t = token tautan (wajib), n = nama klinik, c = warna tema (#rrggbb), h = kode serah-terima sesi (sekali pakai).
import { TOKEN, klinikKaffah, logoTepercaya, merekKlinik } from './_lib/portalKlinik.js';

const HEX = /^#[0-9a-fA-F]{6}$/;

const clean = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);

const ikon = (src, s, purpose = 'any') => ({ src, sizes: `${s}x${s}`, type: 'image/png', purpose });

export default async function handler(req, res) {
  const q = req.query || {};
  const t = String(q.t || '');
  const h = String(q.h || '');
  if (!TOKEN.test(t)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Bad request');
    return;
  }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  const merek = await merekKlinik(t);
  const kaffah = merek ? klinikKaffah(merek) : host === 'kaffahphysio.id' || host === 'www.kaffahphysio.id';
  const name = clean(merek?.clinic_name, 45) || clean(q.n, 45) || (kaffah ? 'Kaffah Physiotherapy' : 'Clinara');
  const theme = [merek?.brand_color, q.c].map((v) => String(v || '')).find((v) => HEX.test(v)) || '#24719F';
  // Klinik tanpa logo memakai ikon Clinara. v berubah saat logo diganti, supaya aplikasi terpasang ikut memperbarui ikonnya.
  const logo = !kaffah && logoTepercaya(merek?.logo_url) ? encodeURIComponent(merek.logo_url.split('/').pop().slice(-40)) : '';
  const icons = kaffah
    ? [192, 512].flatMap((s) => [ikon(`/kaffah-app-${s}.png`, s), ikon(`/kaffah-app-${s}-m.png`, s, 'maskable')])
    : logo ? [192, 512].flatMap((s) => [ikon(`/api/portal-icon?t=${t}&s=${s}&v=${logo}`, s), ikon(`/api/portal-icon?t=${t}&s=${s}&m=1&v=${logo}`, s, 'maskable')])
    : [{ src: '/clinara-icon.png', sizes: '192x192', type: 'image/png' }, { src: '/clinara-icon-app.png', sizes: '512x512', type: 'image/png' }];
  const manifest = {
    id: `/p/${t}`,
    name,
    short_name: name.length > 12 ? name.slice(0, 12).trim() : name,
    lang: 'id',
    start_url: `/p/${t}?src=pwa${TOKEN.test(h) ? `&h=${h}` : ''}`,
    scope: '/p/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#E6F3FA',
    theme_color: theme,
    icons,
    launch_handler: { client_mode: ['navigate-existing', 'auto'] },
  };
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(manifest));
}
