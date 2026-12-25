/* global process */
// Link WA pendek dari balasan DM Instagram: /wa/<kode> (rewrite di vercel.json) -> wa.me klinik
// dengan pesan pembuka lengkap. Teksnya disimpan di tabel wa_short_links, bukan di URL, dan
// hanya bisa ditukar lewat RPC resolve_wa_short_link (anon, satu kode per panggilan).

export const config = { maxDuration: 10 };

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://dqkejdamagvlhqvxaqej.supabase.co';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
  || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRxa2VqZGFtYWd2bGhxdnhhcWVqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3MjU1NjYsImV4cCI6MjA4MTMwMTU2Nn0.Fcp8V1AKY9ugjChUZC_b1zPpVw4BJTlMYCD3N16sXH8';

const CODE_RE = /^[A-Za-z0-9]{6,16}$/;

const notFound = (res) => {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end('<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link tidak ditemukan</title></head>'
    + '<body style="font-family:system-ui,sans-serif;padding:2rem;text-align:center"><p>Link WhatsApp ini sudah tidak berlaku.</p>'
    + '<p>Silakan balas lagi DM Instagram kami, nanti kami kirim link yang baru.</p></body></html>');
};

export default async function handler(req, res) {
  const code = String(req.query?.code || '').trim();
  if (!CODE_RE.test(code)) return notFound(res);
  let url = null;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/resolve_wa_short_link`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_code: code }),
    });
    if (r.ok) url = await r.json();
  } catch { /* dianggap tidak ditemukan */ }
  if (typeof url !== 'string' || !url.startsWith('https://wa.me/')) return notFound(res);
  res.statusCode = 302;
  res.setHeader('Location', url);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.end();
}
