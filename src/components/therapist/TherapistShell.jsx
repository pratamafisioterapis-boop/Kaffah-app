import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, Menu, X, MoreHorizontal } from 'lucide-react';
import { JudulPulau } from '@/gaya/Pulau';
import { BarisHp } from '@/gaya/BarisHp';
import { Dock, MenuBar, warna } from '@/gaya/Dock';
import DashboardTopbar from '@/components/DashboardTopbar';
import { layarPenuhBisa, setLayarPenuh, useKeadaanLayar, useLayarPenuh } from '@/gaya/layarPenuh';
import { Switch } from '@/components/ui/switch';
import { InfoTip } from '@/components/ui/info-tip';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { cn } from '@/lib/utils';
import { loadFontStylesheet } from '@/lib/loadFont';
import './therapistTheme.css';

const SPORT_FONT = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';
const THERAPIST_FONTS = 'https://fonts.googleapis.com/css2?family=Manrope:wght@600;700;800&family=Albert+Sans:wght@400;500;600;700&display=swap';

// Kerangka halaman akun terapis: rail ikon di desktop (melebar saat disorot), tab bar bawah
// dengan tombol Menu di tengah di HP. Daftar menu, filter fitur klinik, dan aksinya tetap
// dihitung oleh DashboardLayout; komponen ini hanya mengatur tampilan.

const PRIMARY_TABS = ['/therapist', '/therapist/booking', '/therapist/appointments', '/therapist/records'];
const SHORT_LABEL = { Dashboard: 'Beranda', 'Booking Calendar': 'Kalender', 'Riwayat Pasien': 'Riwayat', 'Evaluasi Pasien': 'Evaluasi', 'Chat Pasien': 'Pesan' };

const groupOf = (item) => {
  if (['/therapist/clinara-pasien', '/therapist/decrees'].includes(item.path)) return 'Komunikasi';
  if (['/therapist/leave', '/therapist/remuneration', '/therapist/drive-upload'].includes(item.path)) return 'Administrasi';
  if (item.path === '#settings') return 'Akun';
  return 'Praktik';
};
const GROUP_ORDER = ['Praktik', 'Komunikasi', 'Administrasi', 'Akun'];

const initialsOf = (name) => String(name || 'T').split(',')[0].trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

const TherapistShell = ({ navItems, iconMap, userName, clinicInfo, clinicId, onLogout, topSlot, children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  // Hanya akun terapis (termasuk yang dibuka owner); mode admin dan Super Admin tidak ikut.
  const { impersonationOrigin } = useAuth();
  const akunTerapis = location.pathname.startsWith('/therapist') && (!impersonationOrigin || impersonationOrigin.origin_role === 'owner');
  useLayarPenuh(akunTerapis);
  const { nyala: layarPenuh } = useKeadaanLayar();
  const iconFor = (item) => iconMap[item.icon] || iconMap.Home;

  useEffect(() => { loadFontStylesheet('therapist-fonts', THERAPIST_FONTS); }, []);
  useEffect(() => { if (clinicInfo?.postop_enabled === true) loadFontStylesheet('sport-font', SPORT_FONT); }, [clinicInfo?.postop_enabled]);

  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  // Layar isian sesi: menu bawah diganti bar Simpan/Batal milik halaman itu.
  const hideTabs = location.pathname.startsWith('/therapist/sesi/');

  const isActive = (item) => (item.path === '/therapist'
    ? location.pathname === '/therapist' || location.pathname === '/therapist/'
    // Pemantauan pemulihan menyatu dengan menu Pasien di mode sport medicine.
    : item.path === '/therapist/patients' && location.pathname.startsWith('/therapist/pasca-operasi') ? true
    : location.pathname.startsWith(item.path));

  const go = (item) => {
    setMenuOpen(false);
    if (item.onClick) item.onClick(); else navigate(item.path);
  };

  // Mode sport medicine ("Satu Tangan"): menu ringkas, bilah bawah melayang, warna Biru Laut.
  const sport = clinicInfo?.postop_enabled === true;

  const tabs = useMemo(() => {
    if (sport) return navItems.filter((i) => !i.onClick).slice(0, 4);
    const picked = PRIMARY_TABS.map((p) => navItems.find((i) => i.path === p)).filter(Boolean);
    return picked.length >= 4 ? picked : [...picked, ...navItems.filter((i) => !picked.includes(i) && !i.onClick)].slice(0, 4);
  }, [navItems, sport]);

  const groups = GROUP_ORDER
    .map((g) => ({ name: g, items: navItems.filter((i) => groupOf(i) === g) }))
    .filter((g) => g.items.length > 0);

  const renderTab = (item) => {
    const Icon = iconFor(item);
    const active = isActive(item);
    return (
      <button
        key={item.path}
        type="button"
        onClick={() => go(item)}
        aria-current={active ? 'page' : undefined}
        className={cn('relative flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11.5px] font-semibold', active ? 'text-app-accent' : 'text-app-muted')}
      >
        {active && <motion.span layoutId="tab-ind" className="absolute -top-1.5 h-1 w-6 rounded-b bg-app-accent" />}
        <Icon className="h-[22px] w-[22px]" />
        {SHORT_LABEL[item.label] || item.label}
      </button>
    );
  };

  return (
    <div className={cn('tv2 min-h-screen w-full overflow-x-hidden', sport ? 'tv2-sport bg-[#EDF3F7]' : 'bg-[#EDF3F7]')}>
      <MenuBar clinic={clinicInfo?.name || 'Klinik'} nama={typeof userName === 'string' ? userName.split(',')[0] : 'Terapis'} />
      <Dock items={navItems} iconFor={iconFor} isActive={isActive} go={go} onLogout={onLogout} />
      <main className="min-h-screen w-full max-w-full lg:pl-[76px]">
        <div className="mx-auto w-full max-w-[1400px] px-4 pb-32 pt-2 sm:px-8 sm:pt-4 lg:pb-10">
          <div className="sticky top-0 z-40">
            <DashboardTopbar variant="v2" minimal role="therapist" userName={userName} clinicName={clinicInfo?.name || ''} navItems={navItems} clinicId={clinicId} />
            <BarisHp />
            {topSlot}
          </div>
          <JudulPulau path={location.pathname} />
          {children}
        </div>
      </main>

      {/* Menu lengkap (HP) */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => setMenuOpen(false)} className="fixed inset-0 z-[55] bg-slate-900/45 backdrop-blur-sm lg:hidden" />
            <motion.div
              key="sheet"
              role="dialog"
              aria-label="Semua menu"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              className="fixed inset-x-0 bottom-0 z-[56] max-h-[88vh] overflow-y-auto rounded-t-3xl bg-white px-4 pb-28 pt-4 shadow-2xl lg:hidden"
            >
              {sport ? (
                <div className="mx-1 flex items-center gap-3 rounded-[22px] bg-app-soft p-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-app-accent text-sm font-extrabold text-white">{initialsOf(userName)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-extrabold text-app-ink">{typeof userName === 'string' ? userName.split(',')[0] : 'Terapis'}</span>
                    <span className="block truncate text-xs font-semibold text-app-muted">Fisioterapis · {clinicInfo?.name || 'Klinik'}</span>
                  </span>
                </div>
              ) : (
                <h2 className="mx-1 text-lg font-extrabold text-app-ink">Semua menu</h2>
              )}
              {groups.map((g) => (
                <div key={g.name}>
                  <p className="mx-1 mb-2 mt-4 text-[11.5px] font-extrabold uppercase tracking-[0.12em] text-app-muted">{g.name}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {g.items.map((item, idx) => {
                      const Icon = iconFor(item);
                      const active = isActive(item);
                      return (
                        <motion.button
                          key={item.label}
                          type="button"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.05 + idx * 0.03 }}
                          onClick={() => go(item)}
                          className={cn('flex items-center gap-2.5 rounded-app border p-2.5 text-left text-[13.5px] font-semibold leading-tight active:scale-95', active ? 'border-app-accent bg-app-soft text-app-accent' : 'border-app-border bg-[#F5F9FC] text-app-ink')}
                        >
                          <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-app-sm', active ? 'bg-app-accent text-white' : 'bg-app-soft text-app-accent')} style={warna(navItems.indexOf(item))}><Icon className="h-[19px] w-[19px]" /></span>
                          {item.label}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {akunTerapis && layarPenuhBisa() && (
                <div className="mx-1 mt-4 flex min-h-[48px] items-center gap-2 border-t border-app-border pt-3">
                  <label htmlFor="layar-penuh" className="text-sm font-semibold text-app-ink">Layar penuh</label>
                  <InfoTip label="Info layar penuh">Pulau menutupi kamera. Untuk melihat ikon notifikasi HP, geser dari tepi atas.</InfoTip>
                  <Switch id="layar-penuh" className="ml-auto" checked={layarPenuh} onCheckedChange={setLayarPenuh} />
                </div>
              )}
              <button type="button" onClick={() => { setMenuOpen(false); onLogout(); }} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-app bg-red-50 text-sm font-bold text-red-600">
                <LogOut className="h-[18px] w-[18px]" /> Keluar Aplikasi
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Tab bar bawah (HP) */}
      {hideTabs ? null : sport ? (
        <nav className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom,0px))] z-[60] mx-auto flex max-w-md items-center justify-around gap-1 rounded-[28px] border border-app-border bg-white p-2 shadow-[0_14px_36px_-10px_rgba(21,35,28,0.35)] lg:hidden" aria-label="Menu utama">
          {[...tabs.map((item) => ({ item, key: item.path })), { item: null, key: 'more' }].map(({ item, key }) => {
            const active = item ? isActive(item) : menuOpen;
            const Icon = item ? iconFor(item) : MoreHorizontal;
            const label = item ? (SHORT_LABEL[item.label] || item.label) : 'Lainnya';
            return (
              <button
                key={key}
                type="button"
                onClick={() => (item ? go(item) : setMenuOpen((v) => !v))}
                aria-current={item && active ? 'page' : undefined}
                aria-expanded={item ? undefined : menuOpen}
                className={cn('flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11px] font-bold transition-colors active:scale-95', active ? 'bg-app-soft text-app-accent' : 'text-app-muted')}
              >
                <Icon className="h-[22px] w-[22px]" />
                <span className="max-w-full truncate px-1">{label}</span>
              </button>
            );
          })}
        </nav>
      ) : (
      <nav className="fixed inset-x-0 bottom-0 z-[60] flex items-end justify-around rounded-t-3xl border-t border-app-border bg-white px-1.5 pb-[calc(8px+env(safe-area-inset-bottom,0px))] pt-1.5 shadow-[0_-10px_30px_-20px_rgba(10,40,60,0.5)] lg:hidden" aria-label="Menu utama">
        {tabs.slice(0, 2).map(renderTab)}
        <div className="flex min-w-0 flex-1 justify-center">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Semua menu"
            aria-expanded={menuOpen}
            className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full border-[5px] border-[#EDF3F7] bg-gradient-to-br from-[#0A5A8A] to-[#14A5A4] text-white shadow-[0_12px_24px_-8px_rgba(10,90,140,.7)] transition-transform active:scale-95"
          >
            {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
        {tabs.slice(2, 4).map(renderTab)}
      </nav>
      )}
    </div>
  );
};

export default TherapistShell;
