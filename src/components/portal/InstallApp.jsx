import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { isStandalone, detectPlatform } from '@/lib/portalPwa';

const DISMISS_KEY = 'clinara-portal:install-dismissed';
const DISMISS_DAYS = 14;

const dismissedRecently = () => {
  try {
    const t = Number(window.localStorage.getItem(DISMISS_KEY) || 0);
    return t && Date.now() - t < DISMISS_DAYS * 86400000;
  } catch { return false; }
};

// Ajakan memasang portal sebagai aplikasi. Android/desktop Chrome: tombol langsung. iPhone: petunjuk Bagikan.
const InstallApp = ({ clinicName }) => {
  const [event, setEvent] = useState(() => window.__clinaraBip || null);
  const [hidden, setHidden] = useState(() => isStandalone() || dismissedRecently());
  const [help, setHelp] = useState(false);
  const plat = detectPlatform();

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); window.__clinaraBip = e; setEvent(e); };
    const onInstalled = () => { window.__clinaraBip = null; setEvent(null); setHidden(true); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  const dismiss = () => {
    try { window.localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* abaikan */ }
    setHidden(true);
  };
  const install = async () => {
    if (!event) return;
    event.prompt();
    try { await event.userChoice; } catch { /* abaikan */ }
    window.__clinaraBip = null; setEvent(null);
  };

  if (hidden) return null;
  const canGuideIos = plat.iosSafari;
  const canGuideAndroid = plat.android && !plat.inApp;
  if (!event && !canGuideIos && !canGuideAndroid && !plat.inApp) return null;

  return (
    <section className="card install" aria-label="Pasang aplikasi">
      <button className="install-x" onClick={dismiss} aria-label="Tutup ajakan"><X size={18} /></button>
      <div className="install-t"><Download size={20} aria-hidden="true" /><b>Pasang aplikasi {clinicName || 'Clinara'}</b></div>
      <p className="muted small">Buka portal dari ikon di layar utama, tanpa mengisi tanggal lahir lagi, dan latihan lebih mudah dicari.</p>
      {event && <button className="btn" onClick={install}>Pasang aplikasi</button>}
      {!event && canGuideAndroid && (
        <>
          <button className="btn" onClick={() => setHelp((v) => !v)} aria-expanded={help}>Cara memasang di Android</button>
          {help && (
            <ol className="steps install-steps">
              <li>Ketuk menu titik tiga di pojok kanan atas Chrome.</li>
              <li>Pilih <b>Pasang aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</li>
              <li>Ketuk <b>Pasang</b>, lalu buka aplikasi dari ikon di layar utama.</li>
            </ol>
          )}
        </>
      )}
      {!event && canGuideIos && (
        <>
          <button className="btn" onClick={() => setHelp((v) => !v)} aria-expanded={help}>Cara memasang di iPhone</button>
          {help && (
            <ol className="steps install-steps">
              <li>Ketuk tombol <b>Bagikan</b> <Share size={15} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> di bawah layar Safari.</li>
              <li>Pilih <b>Tambah ke Layar Utama</b>.</li>
              <li>Ketuk <b>Tambah</b>, lalu buka aplikasi dari ikon di layar utama.</li>
            </ol>
          )}
        </>
      )}
      {!event && !canGuideIos && plat.inApp && (
        <p className="small">Buka link ini di <b>{plat.ios ? 'Safari' : 'Chrome'}</b> dulu (menu titik tiga atau ikon kompas), lalu pasang aplikasinya dari sana.</p>
      )}
    </section>
  );
};

export default InstallApp;
