// Mengirim error browser ke tabel app_error_logs (lihat halaman Super Admin → Error Sistem).
// Sengaja tidak pernah melempar error sendiri dan tidak memblokir aplikasi.
import { isStaleChunkError } from '@/lib/staleChunk';

const MAX_PER_SESSION = 15;
const sent = new Set();

// Bukan bug aplikasi: koneksi pengguna, ekstensi browser, atau noise bawaan browser.
const IGNORE_RE = new RegExp(
  [
    'resizeobserver loop',
    '^script error\\.?$',
    'failed to fetch',
    'load failed',
    'networkerror',
    'network request failed',
    'the operation was aborted',
    'abort(error)?',
    'chrome-extension://',
    'moz-extension://',
    'non-error promise rejection',
  ].join('|'),
  'i'
);

const hash = (str) => {
  let h = 5381;
  for (let i = 0; i < str.length; i += 1) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

// Buang angka/hash/id yang berubah-ubah agar error yang sama jatuh ke satu kelompok.
const normalize = (s) =>
  String(s || '')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
    .replace(/\d+/g, '#')
    .slice(0, 300);

export const reportError = async (error, source = 'js', extra = '') => {
  try {
    const message = (error?.message || (typeof error === 'string' ? error : '') || String(error || '')).trim();
    if (!message || IGNORE_RE.test(message) || isStaleChunkError(message)) return;

    const stack = [error?.stack || '', extra].filter(Boolean).join('\n');
    const firstFrame = (error?.stack || '').split('\n').slice(1, 2).join('');
    const fingerprint = hash(`${source}|${normalize(message)}|${normalize(firstFrame)}`);
    if (sent.has(fingerprint) || sent.size >= MAX_PER_SESSION) return;
    sent.add(fingerprint);

    const { supabase } = await import('@/lib/customSupabaseClient');
    await supabase.rpc('log_app_error', {
      p_fingerprint: fingerprint,
      p_source: source,
      p_message: message,
      p_stack: stack || null,
      p_path: window.location.pathname + window.location.search.replace(/token=[^&]*/gi, 'token=…'),
      p_user_agent: navigator.userAgent,
      p_app_version: import.meta.env.VITE_APP_VERSION || null,
    });
  } catch {
    // pelaporan tidak boleh menimbulkan error baru
  }
};

export const installGlobalErrorReporting = () => {
  window.addEventListener('error', (e) => {
    // error pemuatan resource (img/script) tidak punya e.error; abaikan
    if (e.error || e.message) reportError(e.error || e.message, 'js', e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : '');
  });
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'promise'));
};
