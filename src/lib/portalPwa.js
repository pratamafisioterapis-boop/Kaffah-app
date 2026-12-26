// Pemasangan portal pasien sebagai aplikasi (PWA). Manifest dibuat per tautan oleh /api/portal-manifest supaya
// aplikasi terpasang selalu dibuka di /p/<token>; link /p/... yang diketuk di Android dibuka di aplikasi.

import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';
import { APP_DOMAIN, isOnPublicDomain } from '@/lib/domainRouting';

// Data merek portal tidak memuat id klinik; id ada di alamat logonya.
export const klinikKaffah = (b) => (b?.logo_url || '').includes(KAFFAH_CLINIC_ID) || /^kaffah physiotherapy$/i.test((b?.clinic_name || '').trim());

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

// kaffahphysio.id hanya untuk pasien Kaffah. Tautan klinik lain yang dibuka di sana dipindahkan ke clinara.id.
// Aplikasi yang sudah terpasang dibiarkan: pindah domain akan membukanya sebagai halaman peramban.
export const alamatKlinikLain = (branding) => {
  if (!branding?.clinic_name || klinikKaffah(branding) || !isOnPublicDomain() || isStandalone()) return null;
  const { pathname, search, hash } = window.location;
  return `https://${APP_DOMAIN}${pathname}${search}${hash}`;
};

// Ikon aplikasi terpasang: logo lengkap Kaffah, logo klinik yang dijadikan persegi, atau Clinara bila klinik belum punya logo.
// Aturannya sama dengan api/portal-manifest.js.
export const IKON_CADANGAN = '/clinara-icon-app.png';
export const ikonPortal = (token, branding, ukuran = 192) => {
  const logo = branding?.logo_url || '';
  if (klinikKaffah(branding)) return `/kaffah-app-${ukuran}.png`;
  return logo ? `/api/portal-icon?t=${token}&s=${ukuran}&v=${encodeURIComponent(logo.split('/').pop().slice(-40))}` : IKON_CADANGAN;
};

// Arahkan <link rel="manifest"> ke manifest tautan ini (kode serah-terima ikut bila ada).
export const setPortalManifest = ({ token, name, color, handoff, ikon }) => {
  const q = new URLSearchParams({ t: token });
  if (name) q.set('n', name);
  if (/^#[0-9a-fA-F]{6}$/.test(color || '')) q.set('c', color);
  if (handoff) q.set('h', handoff);
  let link = document.querySelector('link[rel="manifest"]');
  if (!link) { link = document.createElement('link'); link.rel = 'manifest'; document.head.appendChild(link); }
  link.href = `/api/portal-manifest?${q.toString()}`;
  // iPhone memakai apple-touch-icon, bukan ikon di manifest
  const sentuh = document.querySelector('link[rel="apple-touch-icon"]');
  if (sentuh && ikon) sentuh.href = ikon;
  const title = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (title && name) title.content = name.slice(0, 20);
};

// Minta penyimpanan tidak dihapus peramban saat ruang menipis (sesi pasien tersimpan di sana).
export const requestPersistentStorage = () => {
  try { window.navigator.storage?.persist?.(); } catch { /* abaikan */ }
};
