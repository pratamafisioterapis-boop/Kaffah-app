import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { AppointmentStateProvider } from '@/contexts/AppointmentStateContext';
import { isStaleChunkError, reloadForStaleChunk } from '@/lib/staleChunk';
import { installGlobalErrorReporting } from '@/lib/errorReporter';

// Jaring pengaman terakhir untuk chunk usang pasca-deploy (lihat lib/staleChunk.js):
// Vite memicu 'vite:preloadError' saat preload chunk gagal; error import dinamis
// yang lolos dari React muncul sebagai unhandled rejection.
window.addEventListener('vite:preloadError', (event) => {
  // JANGAN event.preventDefault(): helper preload Vite lalu menelan error asli dan
  // mengembalikan undefined, sehingga React.lazy hanya melihat "reading 'default'"
  // dan file mana yang gagal dimuat tidak pernah terlihat. Tanpa preventDefault,
  // error asli (nama file / pesan) dilempar ke lazyRetry dan tampil di layar error.
  try { console.error('vite:preloadError', event.payload); } catch { /* ignore */ }
  reloadForStaleChunk('vite-preload-error');
});
window.addEventListener('unhandledrejection', (event) => {
  if (isStaleChunkError(event.reason)) reloadForStaleChunk('stale-chunk-rejection');
});
installGlobalErrorReporting();
// Global Error Handler for non-React errors (e.g., syntax errors, script failures)
window.onerror = function(message, source, lineno, colno, error) {
  console.error("GLOBAL ERROR CAUGHT:", message, source, lineno, colno, error);
  // Optional: You could update the DOM here to show a fatal error if React fails completely
  return false;
};

// Global Promise Rejection Handler
window.onunhandledrejection = function(event) {
  console.error("UNHANDLED PROMISE REJECTION:", event.reason);
};

console.log("System initializing... React version:", React.version);

// Ask the browser not to evict our storage (it holds the login session), so the
// installed PWA stays signed in after being closed or under memory pressure.
try { navigator.storage?.persist?.(); } catch { /* ignore */ }

try {
  const rootElement = document.getElementById('root');
  
  if (!rootElement) {
    throw new Error("FATAL: Root element 'root' not found in document.");
  }

  ReactDOM.createRoot(rootElement).render(
    <>
      <AppointmentStateProvider>
        <App />
      </AppointmentStateProvider>
    </>
  );
  
  console.log("React render call completed successfully.");
} catch (err) {
  console.error("FATAL RENDERING ERROR:", err);
  document.body.innerHTML = `<div style="padding: 20px; color: red; font-family: monospace;">
    <h1>Critical Initialization Error</h1>
    <p>${err.toString()}</p>
  </div>`;
}
// Register Service Worker (FCM push saja; tanpa caching, satu file supaya tidak rebutan scope '/')
if ('serviceWorker' in navigator) {
  // TIDAK ada auto-reload di 'controllerchange'. SW app ini tidak punya fetch
  // handler/caching sama sekali (lihat firebase-messaging-sw.js), jadi SW baru
  // yang mengambil alih kontrol tidak mengubah aset apa pun yang disajikan —
  // reload paksa tidak ada manfaatnya. Sebaliknya reload itu terbukti bisa
  // terpicu tepat saat user kembali dari native file/camera picker (upload
  // dokumen Drive therapist) dan menghapus file yang baru dipilih tanpa pesan
  // error. Kode baru tetap terpakai di navigasi/buka-app berikutnya karena
  // index.html selalu no-cache (vercel.json).
  window.addEventListener('load', () => {
    // Bersihkan registrasi /sw.js lama yang masih tersisa di device user
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => {
        if (reg.active && reg.active.scriptURL.endsWith('/sw.js')) {
          reg.unregister();
        }
      });
    });

    navigator.serviceWorker.register('/firebase-messaging-sw.js')
      .then((registration) => {
        console.log('SW registered:', registration.scope);

        // Sengaja TIDAK cek update di 'visibilitychange': tab kembali visible juga terjadi
        // saat user baru kembali dari native file/camera picker (mis. upload dokumen Drive),
        // dan reload otomatis di titik itu akan menghapus file yang baru saja dipilih.
        // Cek update berkala tiap 60 detik selama tab terbuka sudah cukup.
        setInterval(() => {
          registration.update();
        }, 60 * 1000);
      })
      .catch((error) => {
        console.log('SW registration failed:', error);
      });
  });
}