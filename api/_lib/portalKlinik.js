/* global process */
// Merek klinik untuk aplikasi portal pasien yang terpasang (manifest dan ikon). Hanya nama, logo, dan warna: data yang
// memang sudah tampil sebelum pasien memasukkan tanggal lahir (portal_get_branding).
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://dqkejdamagvlhqvxaqej.supabase.co';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
  || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRxa2VqZGFtYWd2bGhxdnhhcWVqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3MjU1NjYsImV4cCI6MjA4MTMwMTU2Nn0.Fcp8V1AKY9ugjChUZC_b1zPpVw4BJTlMYCD3N16sXH8';
const KAFFAH_CLINIC_ID = 'bfdc3fd8-a052-4753-a5b7-229930b3237a';

export const TOKEN = /^[A-Za-z0-9_-]{8,128}$/;

// null = tidak bisa dibaca (tautan salah atau server tidak menjawab)
export const merekKlinik = async (token) => {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/portal_get_branding`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
      signal: AbortSignal.timeout(3000),
    });
    const b = res.ok ? await res.json() : null;
    return b?.clinic_name ? b : null;
  } catch { return null; }
};

// Logo hanya diambil dari Storage aplikasi ini, bukan alamat sembarang.
export const logoTepercaya = (url) => typeof url === 'string' && url.startsWith(`${SUPABASE_URL}/storage/v1/object/public/`);
export const klinikKaffah = (merek) => String(merek?.logo_url || '').includes(KAFFAH_CLINIC_ID) || /^kaffah physiotherapy$/i.test(String(merek?.clinic_name || '').trim());
