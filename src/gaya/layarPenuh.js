import { useEffect, useSyncExternalStore } from 'react';

// Layar penuh akun terapis di HP Android: baris jam disembunyikan supaya pulau sesi menempati lubang kamera depan.
// Di luar layar penuh, browser tidak mengizinkan halaman menggambar di baris itu. iPhone tidak menyediakan caranya.
const KUNCI = 'kaffah_layar_penuh';
const root = document.documentElement;
const baca = () => { try { return localStorage.getItem(KUNCI); } catch { return null; } };
const tulis = (v) => { try { localStorage.setItem(KUNCI, v); } catch { /* tanpa penyimpanan */ } };

// kamera: layar penuh aktif dan HP melaporkan lubang kamera di tepi atas.
let keadaan = { nyala: baca() !== 'mati', kamera: false };
const pendengar = new Set();
const atur = (x) => {
  const baru = { ...keadaan, ...x };
  if (baru.nyala === keadaan.nyala && baru.kamera === keadaan.kamera) return;
  keadaan = baru; root.toggleAttribute('data-kamera', baru.kamera); pendengar.forEach((f) => f());
};
const langganan = (f) => { pendengar.add(f); return () => pendengar.delete(f); };

export const layarPenuhBisa = () => /Android/i.test(navigator.userAgent) && !!document.fullscreenEnabled && window.matchMedia('(pointer: coarse) and (max-width: 1023px)').matches;

const tinggiLubang = () => {
  const e = document.createElement('div'); e.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px)';
  document.body.append(e); const t = parseFloat(getComputedStyle(e).paddingTop) || 0; e.remove(); return t;
};

const masuk = () => { if (!document.fullscreenElement) root.requestFullscreen({ navigationUI: 'hide' }).catch(() => { /* dicoba lagi di sentuhan berikutnya */ }); };
const keluar = () => { if (document.fullscreenElement === root) document.exitFullscreen().catch(() => { /* sudah keluar */ }); };

export const setLayarPenuh = (nyala) => { tulis(nyala ? 'nyala' : 'mati'); atur({ nyala }); if (nyala) masuk(); else keluar(); };

// Masuk layar penuh memakai habis "izin sentuhan" browser. Tombol yang membuka berkas, kamera, WhatsApp, atau PDF
// membutuhkannya, jadi sentuhan pada tombol isi halaman (selain beranda) dan isian tidak dipakai.
const bolehDipakai = (t) => {
  if (!(t instanceof Element) || t.closest('input, textarea, select, label, [contenteditable=true], [role=dialog], [role=alertdialog], [role=combobox], a[target], a[download], a[href^="http"], a[href^="tel:"], a[href^="mailto:"]')) return false;
  if (document.activeElement?.matches('input, textarea, select, [contenteditable=true]')) return false;
  return /^\/therapist\/?$/.test(window.location.pathname) || !t.closest('main button:not(.pl button), main [role=button]');
};

/** Dipasang di kerangka akun terapis. */
export const useLayarPenuh = (aktif) => {
  useEffect(() => {
    if (!aktif || !layarPenuhBisa()) return undefined;
    let t = 0; let pernah = false;
    // Angka tepi aman baru benar beberapa saat setelah layar berubah ukuran.
    const ukur = (sisa = 8) => {
      clearTimeout(t);
      if (document.fullscreenElement !== root) { atur({ kamera: false }); return; }
      if (tinggiLubang() > 0) { pernah = true; atur({ kamera: true }); if (sisa > 0) t = setTimeout(() => ukur(0), 600); return; }
      if (sisa > 0) { t = setTimeout(() => ukur(sisa - 1), 200); return; }
      atur({ kamera: false });
      // Tanpa lubang kamera, menyembunyikan jam tidak ada gunanya, kecuali memang dinyalakan sendiri dari menu.
      // Layar yang direbahkan tidak dihitung: lubangnya pindah ke samping.
      if (!pernah && baca() !== 'nyala' && window.innerHeight > window.innerWidth) { tulis('mati'); atur({ nyala: false }); keluar(); }
    };
    const berubah = () => ukur();
    const sentuh = (e) => { if (keadaan.nyala && !document.fullscreenElement && bolehDipakai(e.target)) masuk(); };
    // Papan ketik bisa menutupi isian saat layar penuh: geser isian ke tengah bagian yang terlihat.
    const isi = (e) => {
      if (document.fullscreenElement !== root || !e.target.matches?.('input, textarea, [contenteditable=true]')) return;
      setTimeout(() => {
        const v = window.visualViewport; if (!v || document.activeElement !== e.target) return;
        if (e.target.getBoundingClientRect().top > v.offsetTop + v.height - 60) e.target.scrollIntoView({ block: 'center' });
      }, 450);
    };
    ukur();
    document.addEventListener('fullscreenchange', berubah); window.addEventListener('resize', berubah);
    document.addEventListener('click', sentuh, true); document.addEventListener('focusin', isi);
    return () => {
      clearTimeout(t);
      document.removeEventListener('fullscreenchange', berubah); window.removeEventListener('resize', berubah);
      document.removeEventListener('click', sentuh, true); document.removeEventListener('focusin', isi);
      keluar(); atur({ kamera: false });
    };
  }, [aktif]);
};

export const useKeadaanLayar = () => useSyncExternalStore(langganan, () => keadaan);
