import { useEffect, useState } from 'react';

const RETRY_MS = 5000;

/**
 * Jaga layar tetap menyala selama `active`. Sistem bisa melepas penahan kapan saja (pindah
 * aplikasi, baterai lemah), jadi penahan dipasang lagi saat halaman terlihat dan dicoba berkala.
 * @returns {boolean|null} true = terjaga, false = browser atau sistem menolak, null = belum diketahui
 */
export const useWakeLock = (active) => {
  const [awake, setAwake] = useState(null);

  useEffect(() => {
    if (!active) return undefined;
    let done = false;
    let busy = false;
    let lock = null;

    const acquire = async () => {
      if (done || busy || (lock && !lock.released) || document.visibilityState !== 'visible') return;
      if (!navigator.wakeLock) { setAwake(false); return; }
      busy = true;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (done) { next.release().catch(() => {}); return; }
        lock = next;
        setAwake(true);
        next.addEventListener('release', () => { if (lock === next) { lock = null; acquire(); } });
      } catch {
        if (!done) setAwake(false);
      } finally {
        busy = false;
      }
    };

    acquire();
    const retry = setInterval(acquire, RETRY_MS);
    document.addEventListener('visibilitychange', acquire);
    return () => {
      done = true;
      clearInterval(retry);
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
      setAwake(null);
    };
  }, [active]);

  return awake;
};
