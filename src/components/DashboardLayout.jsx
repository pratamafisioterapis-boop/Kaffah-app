
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { fetchClinicRow } from '@/lib/clinicRow';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, Calendar, Users, Settings, LogOut, Activity, Briefcase,
  User, Clock, Menu, ChevronRight, Bell, Search, LayoutDashboard,
  FileText, Package, ClipboardList, Database, DollarSign, ChevronDown,
  MessageSquare, Plus, Boxes, Wallet, FileSearch, FileSpreadsheet, ShieldCheck, Award,
  UploadCloud, UserCog, MonitorPlay, ImagePlus, Dumbbell, Bone, BookOpen, Star, Crown, Eye, Smartphone, QrCode, Scale
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useDesignTheme } from '@/contexts/ThemeContext';
import { DESIGN_THEMES, DEFAULT_THEME_KEY } from '@/config/designThemes';
import { cn } from '@/lib/utils';
import { isNavItemDisabled } from '@/lib/featureCatalog';
import { POSTOP_HIDDEN_PATHS, arrangeNavItems } from '@/lib/navItems';
import { isLightLoadModeEnabled, LIGHT_LOAD_ALLOWED_PATHS } from '@/lib/lightLoadMode';
import DashboardTopbar from '@/components/DashboardTopbar';
import TherapistShell from '@/components/therapist/TherapistShell';
import { preloadHeroImages } from '@/lib/preloadHeroImages';
import { useClinicSetting } from '@/lib/clinicSettings';
import { isOnInboxDomain } from '@/lib/domainRouting';

// Icon Mapping
const iconMap = {
  Home: LayoutDashboard,
  Calendar,
  Users,
  Settings,
  BriefcaseMedical: Briefcase,
  User,
  Activity,
  FileText,
  Package,
  ClipboardList,
  Database,
  DollarSign,
  MessageSquare,
  Smartphone,
  Star,
  Boxes,
  Wallet,
  FileSearch,
  QrCode,
  Scale,
  FileSpreadsheet,
  Award,
  UploadCloud,
  UserCog,
  ShieldCheck,
  MonitorPlay,
  ImagePlus,
  Dumbbell,
  Bone,
  Clock,
  BookOpen,
  Crown,
  Eye
};

// Safe date formatter to prevent runtime crashes
const safeFormatDate = (dateString) => {
  if (!dateString) return '-';
  const d = new Date(dateString);
  return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('id-ID');
};

const safeFormatTime = (dateString) => {
  if (!dateString) return '-';
  const d = new Date(dateString);
  return isNaN(d.getTime()) ? '-' : d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
};

const CLINIC_INFO_CACHE_KEY = 'dashboard_clinic_info';

const readClinicInfoCache = () => {
  try {
    const raw = window.localStorage.getItem(CLINIC_INFO_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};

const writeClinicInfoCache = (clinicId, data) => {
  try { window.localStorage.setItem(CLINIC_INFO_CACHE_KEY, JSON.stringify({ clinicId, data })); } catch { /* mode privat: abaikan */ }
};

const ROLE_DEFAULT_NAMES = { owner: 'Owner', admin: 'Admin', therapist: 'Terapis', super_admin: 'Super Admin' };

const DashboardLayout = ({ children, navItems = [], role, userName: userNameProp, topSlot = null }) => {
  const userName = typeof userNameProp === 'string' && userNameProp ? userNameProp : (ROLE_DEFAULT_NAMES[role] || 'User');
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut, userDetails } = useAuth();
  const { themeKey } = useDesignTheme();
  const activeTheme = DESIGN_THEMES[themeKey] || DESIGN_THEMES[DEFAULT_THEME_KEY];
  const navActive = activeTheme.navActive;
  // Data klinik terakhir disimpan di perangkat agar menu langsung tampil saat
  // refresh, tanpa menunggu dua fetch berurutan (user lalu klinik).
  const hiddenMenuPaths = useClinicSetting('menu.hidden', null);
  const [cachedClinic] = useState(readClinicInfoCache);
  const [clinicInfo, setClinicInfo] = useState(cachedClinic?.data ?? null);
  // Nav items must stay hidden until we know this clinic's disabled-feature
  // list, otherwise a menu item hidden for this clinic (e.g. Presentasi
  // Direksi, Modal Awal) briefly flashes on every refresh before the async
  // fetch below resolves and filters it out. Roles without a clinic_id
  // (super_admin) never fetch, so they start "loaded".
  const [clinicFeaturesLoaded, setClinicFeaturesLoaded] = useState(role === 'super_admin' || !!cachedClinic);

  useEffect(() => {
    let active = true;
    const clinicId = userDetails?.clinic_id;
    if (!clinicId) {
      // userDetails belum siap (atau akun tanpa klinik): jangan biarkan menu
      // kosong selamanya, tampilkan setelah jeda singkat.
      const timer = setTimeout(() => { if (active) setClinicFeaturesLoaded(true); }, 4000);
      return () => { active = false; clearTimeout(timer); };
    }
    const cached = readClinicInfoCache();
    if (cached && cached.clinicId !== clinicId) {
      // Cache milik klinik lain (ganti akun di perangkat yang sama).
      setClinicInfo(null);
      setClinicFeaturesLoaded(false);
    }
    const fetchClinicInfo = async () => {
      try {
        const { data: row } = await fetchClinicRow(clinicId);
        const data = row && {
          name: row.name,
          logo_url: row.logo_url,
          disabled_features_by_role: row.disabled_features_by_role,
          patient_portal_enabled: row.patient_portal_enabled,
          postop_enabled: row.postop_enabled,
        };
        if (active && data) {
          setClinicInfo(data);
          writeClinicInfoCache(clinicId, data);
        }
      } catch (error) {
        console.warn('[DashboardLayout] Gagal memuat data klinik:', error);
      } finally {
        // Apa pun hasilnya, menu tidak boleh tertahan.
        if (active) setClinicFeaturesLoaded(true);
      }
    };
    fetchClinicInfo();
    return () => { active = false; };
  }, [userDetails?.clinic_id]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isFabOpen, setIsFabOpen] = useState(false);
  const [fabExpandedParent, setFabExpandedParent] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState({});
  const [menuSearchQuery, setMenuSearchQuery] = useState('');
const isPWA =
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    preloadHeroImages(role);
  }, [role]);

  useEffect(() => {
    setIsSidebarOpen(false);
    setIsFabOpen(false);
  }, [location.pathname]);

  const processNavItems = (items) => {
   if (!items) return [];

   // PWA: gunakan menu apa adanya
   if (isPWA) {
      return items;
   }

   let newItems = [...items];
     const isOwnerOrAdmin = ['owner', 'admin'].includes(role);
     const hasPath = (path) => newItems.some(item => item.path === path || (item.submenu || []).some(sub => sub.path === path));

     if (isOwnerOrAdmin) {
         const dbPath = role === 'owner' ? '/owner/database-patients' : '/admin/database-patients';
         if (!hasPath(dbPath)) {
             newItems.push({ label: 'Database Pasien', path: dbPath, icon: 'Database' });
         }

         const packagePath = role === 'admin'
  ? '/admin/package-recaps'
  : role === 'owner'
    ? '/owner/package-recaps'
    : null;
         if (!hasPath(packagePath)) {
             newItems.push({ label: 'Package Recaps', path: packagePath, icon: 'Package' });
         }

         const followUpPath = '/admin/follow-up-management';
         if (role === 'admin' && !hasPath(followUpPath)) {
            newItems.push({ label: 'Follow Up Management', path: followUpPath, icon: 'MessageSquare' });
         }
     }

     newItems = newItems.map(item => {
        if (item.label === 'Accounting') return { ...item, label: 'Accounting System' };
        return item;
     });

     if (role === 'admin') {
        const order = ['Dashboard', 'Clinic Management', 'Teams & Staffs', 'Accounting System', 'Setup'];
        const getOrderIndex = (label) => {
            const index = order.findIndex(o => label.toLowerCase().includes(o.toLowerCase()) || (o === 'Appointments' && label.toLowerCase().includes('calendar')) || (o === 'Database Pasien' && label.toLowerCase().includes('database')));
            return index === -1 ? 999 : index;
        };
        newItems.sort((a, b) => getOrderIndex(a.label) - getOrderIndex(b.label));
     } else if (role === 'owner') {
         const order = ['Dashboard', 'Clinic Management', 'Teams & Staffs', 'Accounting System', 'Modal Awal', 'Setup'];
         const getOrderIndex = (label) => {
            const index = order.findIndex(o => label.toLowerCase().includes(o.toLowerCase()) || (o === 'Appointments' && label.toLowerCase().includes('calendar')) || (o === 'Database Pasien' && label.toLowerCase().includes('database')));
            return index === -1 ? 999 : index;
        };
        newItems.sort((a, b) => getOrderIndex(a.label) - getOrderIndex(b.label));
     }

     if (role === 'owner') {
        newItems = newItems.map(item => item.label === 'Dashboard' ? { ...item, label: 'Overview' } : item);
     }

     return newItems;
  };
  const finalNavItems = useMemo(() => {
    // Don't show any nav items (which would include ones this clinic has
    // disabled) until we actually know its disabled-feature list.
    if (!clinicFeaturesLoaded) return [];
    // Sebelum data akun siap, pakai klinik terakhir di perangkat agar susunan menu tidak berkedip saat refresh.
    let processed = arrangeNavItems(processNavItems(navItems), role, userDetails?.clinic_id || cachedClinic?.clinicId);
    // Menu khusus satu klinik (clinicOnly = id klinik) disembunyikan di klinik lain; clinicExcept kebalikannya.
    // Menu yang butuh fitur Clinara pasien hanya tampil di klinik yang diaktifkan Super Admin.
    const hiddenPaths = Array.isArray(hiddenMenuPaths) ? hiddenMenuPaths : [];
    const clinicAllowed = (it) =>
      !(it.path && hiddenPaths.includes(it.path)) &&
      (!it.clinicOnly || it.clinicOnly === userDetails?.clinic_id) &&
      (!it.clinicExcept || (!!userDetails?.clinic_id && it.clinicExcept !== userDetails.clinic_id)) &&
      (!it.requiresPortal || clinicInfo?.patient_portal_enabled === true) &&
      (!it.requiresPostop || clinicInfo?.postop_enabled === true) &&
      !(clinicInfo?.postop_enabled === true && it.path && POSTOP_HIDDEN_PATHS.includes(it.path));
    processed = processed
      .filter(clinicAllowed)
      .map((it) => (it.submenu ? { ...it, submenu: it.submenu.filter(clinicAllowed) } : it));
    if (role === 'admin' && isLightLoadModeEnabled()) {
      processed = processed
        .map((item) => (item.submenu ? { ...item, submenu: item.submenu.filter((sub) => LIGHT_LOAD_ALLOWED_PATHS.includes(sub.path)) } : item))
        .filter((item) => (item.submenu ? item.submenu.length > 0 : LIGHT_LOAD_ALLOWED_PATHS.includes(item.path)));
    }
    const disabledFeatures = clinicInfo?.disabled_features_by_role?.[role];
    if (!disabledFeatures || disabledFeatures.length === 0) return processed;
    return processed
      .map((item) => {
        if (item.submenu) {
          const submenu = item.submenu.filter((sub) => !isNavItemDisabled(sub.label, role, disabledFeatures));
          return submenu.length > 0 ? { ...item, submenu } : null;
        }
        return isNavItemDisabled(item.label, role, disabledFeatures) ? null : item;
      })
      .filter(Boolean);
  }, [navItems, role, clinicInfo, clinicFeaturesLoaded, userDetails?.clinic_id, cachedClinic, hiddenMenuPaths]);

  const displayedNavItems = useMemo(() => {
    if (role !== 'owner' || !menuSearchQuery.trim()) return finalNavItems;
    const query = menuSearchQuery.trim().toLowerCase();
    return finalNavItems
      .map((item) => {
        if (item.submenu) {
          const filteredSubmenu = item.submenu.filter((sub) => sub.label.toLowerCase().includes(query));
          if (item.label.toLowerCase().includes(query)) return item;
          if (filteredSubmenu.length > 0) return { ...item, submenu: filteredSubmenu };
          return null;
        }
        return item.label.toLowerCase().includes(query) ? item : null;
      })
      .filter(Boolean);
  }, [finalNavItems, role, menuSearchQuery]);

  // Keep only the submenu that contains the current route expanded;
  // collapse it when navigating to a page outside any submenu (e.g. Overview).
  useEffect(() => {
    const activeIndex = displayedNavItems.findIndex(
      (item) => item.submenu && item.submenu.some((sub) => location.pathname === sub.path)
    );
    setExpandedMenus(activeIndex !== -1 ? { [activeIndex]: true } : {});
  }, [location.pathname, displayedNavItems]);

  const handleLogout = async () => {
    try {
      await signOut();
      toast({
        title: 'Anda sudah keluar.',
        className: "bg-slate-900 border-cyan-500/50 text-white"
      });
      navigate('/login');
    } catch (error) {
      console.error("Logout error:", error);
      navigate('/login');
      toast({ variant: "destructive", title: "Logout Notice", description: "Session cleared locally." });
    }
  };

  const toggleSubmenu = (index) => {
    setExpandedMenus(prev => (prev[index] ? {} : { [index]: true }));
  };

  // Converted to standard function rendering to avoid unmount/remount on parent render
  const renderSidebarContent = () => (
    <div className="flex flex-col h-full text-app-ink shadow-lg relative overflow-hidden bg-white border-r border-app-border">
      <div className="relative overflow-hidden border-b border-app-border flex-shrink-0">
        {/* Clinic photo behind only this header block, faded into white so
            the clinic logo/name stay fully legible on top of it. */}
        <div className="absolute inset-0 pointer-events-none z-0">
          <img
            src="/sidebar-header-bg.jpg"
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover" loading="lazy" decoding="async" />
          <div className="absolute inset-0 bg-white/70" />
        </div>
        <div className="relative z-10 flex items-center gap-3 px-5 py-8">
        {role === 'super_admin' ? (
          <>
            <div className="relative">
              <div className="w-16 h-16 bg-app-soft flex items-center justify-center" style={{ borderRadius: activeTheme.radius }}>
                <ShieldCheck className="w-8 h-8 text-app-accent" />
              </div>
              <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-[#3FBF80] rounded-full border-2 border-white shadow-sm"></div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-app-ink tracking-tight leading-none">Super Admin</h2>
              <p className="text-xs font-bold tracking-[0.1em] uppercase mt-1.5 text-app-accent">SYSTEM CONTROL</p>
            </div>
          </>
        ) : (
          <>
            <div className="relative">
               <div className="w-16 h-16 bg-white flex items-center justify-center overflow-hidden border border-app-border" style={{ borderRadius: activeTheme.radius }}>
                 {clinicInfo ? (
                   clinicInfo.logo_url ? (
                   <img
                     src={clinicInfo.logo_url}
                     alt={clinicInfo.name || "Clinic Logo"}
                     className="w-full h-full object-contain p-1" loading="lazy" decoding="async" />
                   ) : null
                 ) : (
                   <div className="w-full h-full animate-pulse bg-app-soft" />
                 )}
               </div>
               <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-[#3FBF80] rounded-full border-2 border-white shadow-sm"></div>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-app-ink tracking-tight leading-tight break-words">
                {clinicInfo ? clinicInfo.name : <span className="inline-block w-24 h-4 rounded animate-pulse bg-app-soft align-middle" />}
              </h2>
              <p className="text-xs font-bold tracking-[0.1em] uppercase mt-1.5 text-app-accent">CLINIC MANAGEMENT</p>
            </div>
          </>
        )}
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-6 relative z-10 min-h-0">
        {role === 'owner' && (
          <div className="relative mb-4 px-2">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-app-muted pointer-events-none" />
            <input
              type="text"
              value={menuSearchQuery}
              onChange={(e) => setMenuSearchQuery(e.target.value)}
              placeholder="Cari menu..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-app border border-app-border bg-[#F5F9FC] text-app-ink placeholder:text-app-muted focus:outline-none focus:ring-2 focus:ring-app-accent/30 focus:border-app-accent transition-colors"
            />
          </div>
        )}
        <div className="text-xs font-semibold text-app-muted uppercase tracking-wider mb-4 px-2">Menu Utama</div>
        {displayedNavItems.map((item, index) => {
          const Icon = iconMap[item.icon] || Home;
          const isActive = location.pathname === item.path || (item.path !== `/${role}` && location.pathname.startsWith(item.path) && !item.submenu);
          const hasSubmenu = item.submenu && item.submenu.length > 0;
          const isExpanded = expandedMenus[index];
          const isParentActive = hasSubmenu && item.submenu.some(sub => location.pathname === sub.path);

          return (
            <div key={index} className="space-y-1">
              {hasSubmenu ? (
                <button
                  onClick={() => toggleSubmenu(index)}
                  className={cn(
                    "w-full group flex items-center gap-3 px-3 py-2.5 rounded-app transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200 relative overflow-hidden select-none",
                    isParentActive ? "bg-app-soft text-app-accent" : "text-app-muted hover:text-app-accent hover:bg-[#F5F9FC]"
                  )}
                >
                  <Icon className={cn("h-5 w-5 transition-colors", isParentActive ? "text-app-accent" : "text-app-muted group-hover:text-app-accent")} />
                  <span className="font-medium text-sm flex-1 text-left">{item.label}</span>
                  <ChevronDown className={cn("w-4 h-4 transition-transform duration-200 opacity-50", isExpanded ? "rotate-180" : "")} />
                </button>
              ) : item.onClick ? (
                <button
                  onClick={() => { item.onClick(); setIsSidebarOpen(false); }}
                  className="w-full group flex items-center gap-3 px-3 py-2.5 rounded-app transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200 relative overflow-hidden text-app-muted hover:text-app-accent hover:bg-[#F5F9FC]"
                >
                  <Icon className="h-5 w-5 transition-colors text-app-muted group-hover:text-app-accent" />
                  <span className="font-medium text-sm flex-1 text-left">{item.label}</span>
                </button>
              ) : (
                <NavLink
                  to={item.path}
                  end={item.path === `/${role}` || item.path === `/${role}/dashboard`}
                  className={({ isActive: linkActive }) =>
                    cn(
                      "group flex items-center gap-3 px-3 py-2.5 rounded-app transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200 relative overflow-hidden",
                      linkActive || (isActive && item.path !== `/${role}`)
                        ? ""
                        : "text-app-muted hover:text-app-accent hover:bg-[#F5F9FC]"
                    )
                  }
                  style={({ isActive: linkActive }) =>
                    linkActive || (isActive && item.path !== `/${role}`)
                      ? {
                          background: navActive.background,
                          color: navActive.color,
                          border: navActive.border,
                          borderRadius: navActive.radius,
                          boxShadow: navActive.shadow,
                          fontWeight: navActive.weight,
                        }
                      : undefined
                  }
                >
                  {({ isActive: linkActive }) => {
                    const activeState = linkActive || (isActive && item.path !== `/${role}`);
                    return (
                    <>
                      <Icon className={cn("h-5 w-5 transition-colors", activeState ? "" : "text-app-muted group-hover:text-app-accent")} style={activeState ? { color: navActive.color } : undefined} />
                      <span className="font-medium text-sm flex-1">{item.label}</span>
                      {activeState && <ChevronRight className="w-4 h-4 opacity-50" />}
                      {activeState && navActive.indicator && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 rounded-r-full" style={{ background: navActive.color }} />}
                    </>
                  )}}
                </NavLink>
              )}

              <AnimatePresence initial={false}>
                {hasSubmenu && isExpanded && (
                  <motion.div
                    key={`submenu-${index}`} // Critical for Framer Motion inside AnimatePresence
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="pl-4 pr-2 space-y-1 py-1">
                      {item.submenu.map((subItem, subIndex) => (
                        <NavLink
                          key={subIndex}
                          to={subItem.path}
                          className={({ isActive }) =>
                            cn(
                              "block px-3 py-2 rounded-app-sm text-sm font-medium transition-colors relative",
                              isActive
                                ? "bg-app-soft"
                                : "text-app-muted hover:text-app-accent hover:bg-[#F5F9FC]"
                            )
                          }
                          style={({ isActive }) => isActive ? { color: navActive.color, fontWeight: navActive.weight } : undefined}
                        >
                          {({ isActive }) => (
                            <div className="flex items-center gap-2">
                              <span className={cn("w-1.5 h-1.5 rounded-full transition-colors", isActive ? "" : "bg-app-border")} style={isActive ? { background: navActive.color } : undefined} />
                              {subItem.label}
                            </div>
                          )}
                        </NavLink>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      <div className="mt-auto p-4 border-t border-app-border relative z-10 bg-[#F5F9FC] flex-shrink-0">
        <div className="flex items-center gap-3 p-3 bg-white rounded-app border border-app-border mb-3">
          <div className="flex-shrink-0 relative">
            <img
              src={userDetails?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(userName)}&backgroundColor=1677D2`}
              alt="Avatar"
              onError={(e) => {
                const fallback = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(userName)}&backgroundColor=1677D2`;
                if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
              }}
              className="h-10 w-10 rounded-full bg-app-soft border-2 border-white shadow-sm object-cover" loading="lazy" decoding="async" />
          </div>
          <div className="overflow-hidden min-w-0">
            <p className="text-sm font-semibold text-app-ink break-words sm:truncate">
              {typeof userName === 'string' ? userName : 'User'}
            </p>
            <p className="text-xs text-app-muted break-words sm:truncate flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-[#3FBF80] rounded-full inline-block flex-shrink-0"></span>
              {(role === 'admin' || role === 'owner') && clinicInfo?.name ? clinicInfo.name : (typeof role === 'string' ? <span className="capitalize">{role}</span> : 'User')}
            </p>
          </div>
        </div>
        <Button
          onClick={handleLogout}
          variant="ghost"
          className="w-full justify-start gap-3 text-[#F16063] hover:text-[#F16063] hover:bg-[#F16063]/10 h-10 rounded-app"
        >
          <LogOut className="h-4 w-4" />
          <span className="text-sm font-medium">Keluar Aplikasi</span>
        </Button>
      </div>
    </div>
  );

  // Aplikasi Inbox (inbox.clinara.id): tanpa sidebar, topbar (cari/lonceng/pengguna), dan tombol + menu.
  // Halaman inbox mengatur layar penuhnya sendiri.
  if (isOnInboxDomain()) {
    return <div className="min-h-[100dvh] w-full">{children}</div>;
  }

  // Akun terapis memakai kerangka sendiri (rail ikon + tab bar bawah); logika menu di atas tetap dipakai bersama.
  if (role === 'therapist') {
    return (
      <TherapistShell
        navItems={finalNavItems}
        iconMap={iconMap}
        userName={userName}
        clinicInfo={clinicInfo}
        clinicId={userDetails?.clinic_id}
        onLogout={handleLogout}
        topSlot={topSlot}
      >
        {children}
      </TherapistShell>
    );
  }

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-[#F5F9FC]" style={{ fontFamily: 'var(--app-font, inherit)' }}>
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            {/* Overlay fullscreen */}
            <motion.div
              key="overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm"
              style={{ zIndex: 60 }}
            />
            {/* Sidebar */}
            <motion.aside
              key="sidebar"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed top-0 left-0 w-[280px] h-full shadow-2xl"
              style={{ zIndex: 70 }}
            >
              {renderSidebarContent()}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <aside className="hidden lg:block w-[280px] fixed h-full z-30">
        {renderSidebarContent()}
      </aside>

      <main className={cn(
        "flex-1 flex flex-col lg:ml-[280px] min-h-screen w-full max-w-full overflow-x-hidden transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200 px-0",
        isPWA && (role === 'therapist' || role === 'admin' || role === 'super_admin') ? "pt-0" : "pt-0"
      )}>

        {/* Header normal dihapus - digantikan hero banner di masing-masing halaman */}

        <div className={cn(
          "w-full max-w-[1400px] mx-auto animate-in fade-in duration-200 ease-out",
          isPWA && (role === 'therapist' || role === 'owner' || role === 'admin' || role === 'super_admin') ? "p-4 pt-4 pb-24" : "p-4 sm:p-8 pt-2"
        )}>
           <DashboardTopbar
             role={role}
             userName={userName}
             clinicName={role === 'super_admin' ? 'System Control' : (clinicInfo?.name || '')}
             navItems={finalNavItems}
             clinicId={userDetails?.clinic_id}
           />
           {children}
        </div>
      </main>

      {/* Floating Action Button — pill list 1 kolom, semua menu, scrollable — khusus PWA */}
      {(role === 'therapist' || role === 'owner' || role === 'admin' || role === 'super_admin') && (
        <>
          <AnimatePresence>
            {isFabOpen && (
              <motion.div
                key="fab-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => { setIsFabOpen(false); setFabExpandedParent(null); }}
                className="lg:hidden fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[75]"
              />
            )}
          </AnimatePresence>

        <div className="lg:hidden fixed right-4 bottom-6 z-[80] flex flex-col items-end gap-3">
          <AnimatePresence>
            {isFabOpen && (
              <motion.div
                key="fab-menu"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                transition={{ duration: 0.18 }}
                className="flex flex-col items-end gap-3 max-h-[calc(100dvh-8rem)] overflow-y-auto pr-1 pb-1"
              >
                {finalNavItems.map((item, idx) => {
                  const Icon = iconMap[item.icon] || Home;
                  const hasSubmenu = item.submenu && item.submenu.length > 0;
                  const isActive = hasSubmenu
                    ? item.submenu.some(sub => location.pathname === sub.path)
                    : location.pathname === item.path;
                  const isExpanded = fabExpandedParent === idx;

                  return (
                    <div key={idx} className="flex flex-col items-end gap-2 shrink-0 w-full">
                      <button
                        aria-expanded={hasSubmenu ? isExpanded : undefined}
                        onClick={(e) => {
                          if (hasSubmenu) {
                            setFabExpandedParent(isExpanded ? null : idx);
                            if (!isExpanded) {
                              // Setelah submenu selesai terbuka, geser daftar agar semua isinya terlihat.
                              const grup = e.currentTarget.parentElement;
                              const diam = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                              setTimeout(() => grup.scrollIntoView({ block: 'nearest', behavior: diam ? 'auto' : 'smooth' }), 200);
                            }
                            return;
                          }
                          if (item.onClick) { item.onClick(); } else { navigate(item.path); }
                          setIsFabOpen(false);
                        }}
                        className={cn(
                          "flex items-center gap-2 shrink-0 self-end transition-opacity",
                          fabExpandedParent !== null && !isExpanded && "opacity-60"
                        )}
                      >
                        <span className={cn(
                          "text-xs font-medium px-2.5 py-1.5 rounded-app-sm shadow-sm border whitespace-nowrap flex items-center gap-1",
                          isActive
                            ? "text-white"
                            : "bg-white text-slate-700 border-slate-200"
                        )} style={isActive ? { background: 'var(--app-accent, #2563eb)', borderColor: 'var(--app-accent, #2563eb)' } : undefined}>
                          {item.label}
                          {hasSubmenu && (
                            <ChevronDown className={cn("w-3 h-3 transition-transform", isExpanded && "rotate-180")} />
                          )}
                        </span>
                        <span className={cn(
                          "w-10 h-10 rounded-full flex items-center justify-center shadow-md border shrink-0",
                          isActive
                            ? "border-transparent"
                            : "bg-white border-slate-200"
                        )} style={isActive ? { background: 'var(--app-accent, #2563eb)' } : undefined}>
                          <Icon className={cn("w-4 h-4", isActive ? "text-white" : "text-slate-600")} />
                        </span>
                      </button>

                      {hasSubmenu && (
                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.15 }}
                              className="relative flex flex-col items-end overflow-hidden self-end"
                            >
                              {/* Garis penghubung, segaris dengan tengah ikon menu induk (40px) */}
                              <span aria-hidden="true" className="absolute right-[19px] inset-y-0 w-0.5 bg-white/50" />
                              {item.submenu.map((sub, subIdx) => {
                                const isSubActive = location.pathname === sub.path;
                                return (
                                  <button
                                    key={subIdx}
                                    aria-current={isSubActive ? 'page' : undefined}
                                    onClick={() => {
                                      if (sub.onClick) { sub.onClick(); } else { navigate(sub.path); }
                                      setIsFabOpen(false);
                                      setFabExpandedParent(null);
                                    }}
                                    className={cn(
                                      "relative flex items-center gap-2 min-h-[40px] shrink-0 text-sm text-white whitespace-nowrap",
                                      isSubActive ? "font-bold" : "font-medium"
                                    )}
                                  >
                                    {sub.label}
                                    <span aria-hidden="true" className="w-10 flex items-center justify-center shrink-0">
                                      <span className={cn(
                                        "rounded-full",
                                        isSubActive ? "w-4 h-4 border-[3px] border-white bg-app-accent" : "w-2.5 h-2.5 bg-white"
                                      )} />
                                    </span>
                                  </button>
                                );
                              })}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      )}
                    </div>
                  );
                })}

                {/* Pemisah + Tombol Logout */}
                <div className="w-full h-px bg-slate-200 my-0.5" />
                <button
                  onClick={() => {
                    setIsFabOpen(false);
                    handleLogout();
                  }}
                  className="flex items-center gap-2 shrink-0"
                >
                  <span className="text-xs font-medium px-2.5 py-1.5 rounded-app-sm shadow-sm border whitespace-nowrap bg-white text-red-500 border-red-200">
                    Keluar Aplikasi
                  </span>
                  <span className="w-10 h-10 rounded-full flex items-center justify-center shadow-md border shrink-0 bg-white border-red-200">
                    <LogOut className="w-4 h-4 text-red-500" />
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            onClick={() => {
              setIsFabOpen(prev => !prev);
              setFabExpandedParent(null);
            }}
            aria-label={isFabOpen ? 'Tutup menu' : 'Buka menu'}
            aria-expanded={isFabOpen}
            data-kfab={isFabOpen ? "buka" : ""}
            className={cn(
              "w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-transform shrink-0",
              isFabOpen ? "bg-slate-900 rotate-45" : ""
            )}
            style={!isFabOpen ? { background: 'var(--app-accent, #2563eb)' } : undefined}
          >
            <Plus className="w-5 h-5 text-white" />
          </button>
        </div>
        </>
      )}
    </div>
  );
};

export default DashboardLayout;
