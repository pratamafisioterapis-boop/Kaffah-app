// Manifest PWA per tautan portal pasien. Aplikasi terpasang harus selalu dibuka di /p/<token> (bukan /login),
// dan hanya link /p/... yang boleh ditangkap aplikasi (scope /p/). Parameter:
//   t = token tautan (wajib), n = nama klinik, c = warna tema (#rrggbb), h = kode serah-terima sesi (sekali pakai).
const TOKEN = /^[A-Za-z0-9_-]{8,128}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

const clean = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);

export default function handler(req, res) {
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
  const kaffah = host === 'kaffahphysio.id' || host === 'www.kaffahphysio.id';
  const name = clean(q.n, 45) || (kaffah ? 'Kaffah Physiotherapy' : 'Clinara');
  const theme = HEX.test(String(q.c || '')) ? String(q.c) : '#24719F';
  const icons = kaffah
    ? [{ src: '/logo192.png', sizes: '192x192', type: 'image/png' }, { src: '/logo512.png', sizes: '512x512', type: 'image/png' }]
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
