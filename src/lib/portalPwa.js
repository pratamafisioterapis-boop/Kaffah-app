// Pemasangan portal pasien sebagai aplikasi (PWA). Manifest dibuat per tautan oleh /api/portal-manifest supaya
// aplikasi terpasang selalu dibuka di /p/<token>; link /p/... yang diketuk di Android dibuka di aplikasi.

export const isStandalone = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch { return false; }
};

export const detectPlatform = () => {
  const ua = window.navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  // Peramban di dalam aplikasi lain (WhatsApp, Instagram, Facebook) tidak bisa memasang aplikasi.
  const inApp = /FBAN|FBAV|Instagram|Line\/|WhatsApp|MicroMessenger|; wv\)/i.test(ua);
  const iosSafari = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) && !inApp;
  return { ios, iosSafari, inApp, android: /Android/i.test(ua) };
};

// Arahkan <link rel="manifest"> ke manifest tautan ini (kode serah-terima ikut bila ada).
export const setPortalManifest = ({ token, name, color, handoff }) => {
  const q = new URLSearchParams({ t: token });
  if (name) q.set('n', name);
  if (/^#[0-9a-fA-F]{6}$/.test(color || '')) q.set('c', color);
  if (handoff) q.set('h', handoff);
  let link = document.querySelector('link[rel="manifest"]');
  if (!link) { link = document.createElement('link'); link.rel = 'manifest'; document.head.appendChild(link); }
  link.href = `/api/portal-manifest?${q.toString()}`;
  const title = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (title && name) title.content = name.slice(0, 20);
};

// Minta penyimpanan tidak dihapus peramban saat ruang menipis (sesi pasien tersimpan di sana).
export const requestPersistentStorage = () => {
  try { window.navigator.storage?.persist?.(); } catch { /* abaikan */ }
};
