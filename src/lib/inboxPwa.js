// Saat halaman Inbox WhatsApp terbuka, tampilkan identitas aplikasi "Inbox Kaffah" (manifest, ikon,
// nama) supaya pemasangan ke layar utama menghasilkan aplikasi terpisah dari aplikasi Kaffah.
// Dipanggil dari useEffect; mengembalikan fungsi untuk memulihkan identitas semula.
const SPEC = [
  ['link[rel="manifest"]', 'href', '/manifest-inbox.json'],
  ['link[rel="apple-touch-icon"]', 'href', '/inbox-apple-touch-180.png'],
  ['meta[name="apple-mobile-web-app-title"]', 'content', 'Inbox Kaffah'],
  ['meta[name="theme-color"]', 'content', '#0b63e5'],
];

export function applyInboxPwaIdentity() {
  // Di inbox.clinara.id identitas inbox berlaku untuk semua halaman (diatur index.html); jangan dipulihkan.
  if (window.location.hostname === 'inbox.clinara.id') return () => {};
  const saved = [];
  SPEC.forEach(([selector, prop, value]) => {
    const el = document.querySelector(selector);
    if (!el) return;
    saved.push([el, prop, el[prop]]);
    el[prop] = value;
  });
  return () => saved.forEach(([el, prop, value]) => { el[prop] = value; });
}
