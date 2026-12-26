import { useCallback, useEffect } from 'react';
import { portalApi } from '@/lib/patientPortal';
import { detectPlatform, isStandalone } from '@/lib/portalPwa';

// Mencatat portal dibuka, aplikasi dipasang, dan latihan dimulai untuk laporan owner Kaffah (docs/LAPORAN_PORTAL.md).
// Dikirim di belakang layar: gagal atau lambat tidak pernah terasa oleh pasien.
const KEMBALI = 30 * 60000; // dibuka lagi setelah selama ini dihitung satu kunjungan baru
const kunciPasang = (token) => `clinara-portal-pasang:${token}`;
const baca = (k) => { try { return window.localStorage.getItem(k); } catch { return null; } };
// Perangkat yang sedang masuk sebagai staf klinik bukan pasien.
const staf = () => !!baca('kaffah-auth-token');
const perangkat = () => { const p = detectPlatform(); return p.ios ? 'ios' : p.android ? 'android' : 'komputer'; };

export const useCatatAktivitas = ({ aktif, token, session }) => {
  const catat = useCallback((jenis, lain = {}) => {
    if (!aktif || !session || staf()) return Promise.resolve(false);
    return portalApi.catat(session, jenis, { perangkat: perangkat(), ...lain }).then(() => true, () => false);
  }, [aktif, session]);
  useEffect(() => {
    if (!aktif || !session) return undefined;
    let terakhir = 0;
    const buka = () => { terakhir = Date.now(); catat('buka', { cara: isStandalone() ? 'aplikasi' : 'browser' }); };
    const pasang = (cara) => catat('pasang', { cara }).then((ok) => { if (ok) try { window.localStorage.setItem(kunciPasang(token), String(Date.now())); } catch { /* mode privat */ } });
    const dipasang = () => pasang('acara'), tampil = () => { if (!document.hidden && Date.now() - terakhir > KEMBALI) buka(); };
    buka();
    // iPhone tidak mengabari pemasangan, jadi yang terbaca adalah pertama kali dibuka dari ikonnya.
    if (isStandalone() && !baca(kunciPasang(token))) pasang('ikon');
    window.addEventListener('appinstalled', dipasang); document.addEventListener('visibilitychange', tampil);
    return () => { window.removeEventListener('appinstalled', dipasang); document.removeEventListener('visibilitychange', tampil); };
  }, [aktif, token, session, catat]);
  return catat;
};
