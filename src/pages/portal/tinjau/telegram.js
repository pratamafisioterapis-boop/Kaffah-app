// Jembatan ke aplikasi Telegram, tanpa skrip dari telegram.org (CSP situs hanya mengizinkan skrip sendiri).
// Telegram menaruh tanda masuk pengguna di hash alamat saat halaman dibuka dari bot.
export const bacaTelegram = (alamat = window.location) => {
  const hash = new URLSearchParams(alamat.hash.replace(/^#/, '')), q = new URLSearchParams(alamat.search);
  const init = hash.get('tgWebAppData') || '';
  const mulai = q.get('k') || new URLSearchParams(init).get('start_param') || q.get('tgWebAppStartParam') || '';
  const m = mulai.match(/^([pd])_([\w-]{16,40})$/);
  return { init, buka: m?.[1] === 'd' ? 'pdf' : 'portal', kode: m?.[2] || '' };
};
/** Tanda masuk tidak dibiarkan di alamat, supaya alamat yang disalin tidak membawa apa-apa. */
export const bersihkanAlamat = (kode, buka) => window.history.replaceState(window.history.state, '', `/tinjau?k=${buka === 'pdf' ? 'd' : 'p'}_${kode}`);

export const kirimTelegram = (jenis, data = {}) => {
  try {
    if (window.TelegramWebviewProxy) window.TelegramWebviewProxy.postEvent(jenis, JSON.stringify(data));
    else if (window.external && 'notify' in window.external) window.external.notify(JSON.stringify({ eventType: jenis, eventData: data }));
  } catch { /* di luar Telegram */ }
};
