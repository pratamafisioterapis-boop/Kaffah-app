import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import SplashScreen from "@/components/SplashScreen";
import Loader from "@/components/shared/Loader";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { AuthProvider, useAuth } from '@/contexts/SupabaseAuthContext';
import Gaya from '@/gaya/Gaya';
import { diStaf } from '@/gaya/staf';
import { LayarMuat } from '@/gaya/merkuri/Merkuri';
import TanyaSuara from '@/suara/TanyaSuara';
import { Toaster } from '@/components/ui/toaster';
import ConfirmHost from '@/components/shared/ConfirmHost';
import ErrorBoundary from '@/components/ErrorBoundary';
import { supabase } from '@/lib/customSupabaseClient';
import ImpersonationBanner from '@/components/ImpersonationBanner';
import ProtectedRoute from '@/components/ProtectedRoute';
import RotasiProtectedRoute from '@/components/RotasiProtectedRoute';
import PemilihProtectedRoute from '@/components/PemilihProtectedRoute';
import KonversiDokterProtectedRoute from '@/components/KonversiDokterProtectedRoute';
import PemilihRelawanProtectedRoute from '@/components/PemilihRelawanProtectedRoute';
import PemilihDpcProtectedRoute from '@/components/PemilihDpcProtectedRoute';
import { lazyRetry } from '@/lib/lazyRetry';
import { usePostopTherapistAccess } from '@/hooks/usePostopTherapistAccess';
// Halaman publik untuk pasien (tautan WhatsApp, browser apa pun): diimpor statis agar tidak
// bergantung pada pengambilan chunk lazy yang bisa gagal di browser tertentu.
import InvoiceViewPage from '@/pages/InvoiceViewPage';
import { isStaleChunkError, reloadForStaleChunk, hardRefresh, consumeSkipSplash } from '@/lib/staleChunk';

// Read once at load: true when this page is an automatic reload (new deploy
// found after sitting idle), which should drop the user back where they were
// rather than replay the launch splash.
const SKIPS_SPLASH_THIS_LOAD = consumeSkipSplash();
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';
import { PUBLIC_DOMAIN, APP_DOMAIN, isAppOnlyPath, staysOnAppDomain, isOnAppDomain, isOnInboxDomain, isOnPublicDomain, isTenantHost } from '@/lib/domainRouting';
// DashboardLayout (framer-motion + topbar) hanya dipakai setelah login: lazy supaya
// pengunjung halaman publik tidak mengunduhnya di bundle awal.
const DashboardLayout = React.lazy(lazyRetry(() => import('@/components/DashboardLayout'), 'DashboardLayout'));
const ClinicTenantSitePage = React.lazy(lazyRetry(() => import('@/pages/clinic/ClinicTenantSitePage'), 'ClinicTenantSitePage'));
const ClinicBookingPage = React.lazy(lazyRetry(() => import('@/pages/clinic/ClinicBookingPage'), 'ClinicBookingPage'));

// Lazy Pages
const SimpleTestPage = React.lazy(lazyRetry(() => import('@/pages/SimpleTestPage'), 'SimpleTestPage'));
const LandingPage = React.lazy(lazyRetry(() => import('@/pages/LandingPage'), 'LandingPage'));
const ClinaraLandingPage = React.lazy(lazyRetry(() => import('@/pages/clinara/ClinaraLandingPage'), 'ClinaraLandingPage'));
const LoginPage = React.lazy(lazyRetry(() => import('@/pages/LoginPage'), 'LoginPage'));
const RegisterClinicPage = React.lazy(lazyRetry(() => import('@/pages/RegisterClinicPage'), 'RegisterClinicPage'));
const ForgotPasswordPage = React.lazy(lazyRetry(() => import('@/pages/ForgotPasswordPage'), 'ForgotPasswordPage'));
const ResetPasswordPage = React.lazy(lazyRetry(() => import('@/pages/ResetPasswordPage'), 'ResetPasswordPage'));
const SmartBookingPage = React.lazy(lazyRetry(() => import('@/pages/SmartBookingPage'), 'SmartBookingPage'));
const PricingPage = React.lazy(lazyRetry(() => import('@/pages/PricingPage'), 'PricingPage'));
const AboutPage = React.lazy(lazyRetry(() => import('@/pages/AboutPage'), 'AboutPage'));
const TeamPage = React.lazy(lazyRetry(() => import('@/pages/TeamPage'), 'TeamPage'));
const LocationPage = React.lazy(lazyRetry(() => import('@/pages/LocationPage'), 'LocationPage'));
const FaqPage = React.lazy(lazyRetry(() => import('@/pages/FaqPage'), 'FaqPage'));
const PrivacyPolicyPage = React.lazy(lazyRetry(() => import('@/pages/PrivacyPolicyPage'), 'PrivacyPolicyPage'));
const SyaratLayananPage = React.lazy(lazyRetry(() => import('@/pages/SyaratLayananPage'), 'SyaratLayananPage'));
const ServicesIndexPage = React.lazy(lazyRetry(() => import('@/pages/layanan/ServicesIndexPage'), 'ServicesIndexPage'));
const ServiceDetailPage = React.lazy(lazyRetry(() => import('@/pages/layanan/ServiceDetailPage'), 'ServiceDetailPage'));
const BlogIndexPage = React.lazy(lazyRetry(() => import('@/pages/artikel/BlogIndexPage'), 'BlogIndexPage'));
const BlogArticlePage = React.lazy(lazyRetry(() => import('@/pages/artikel/BlogArticlePage'), 'BlogArticlePage'));
const PackageRecapsOwner = React.lazy(lazyRetry(() => import('@/pages/owner/PackageRecaps'), 'PackageRecapsOwner'));
const PackageRecapsAdmin = React.lazy(lazyRetry(() => import('@/pages/admin/PackageRecaps'), 'PackageRecapsAdmin'));
const InventoryStockPage = React.lazy(lazyRetry(() => import('@/pages/owner/InventoryStock'), 'InventoryStockPage'));
const InventoryTakeOutPage = React.lazy(lazyRetry(() => import('@/pages/admin/InventoryTakeOut'), 'InventoryTakeOutPage'));
const FollowUpManagementPage = React.lazy(lazyRetry(() => import('@/pages/admin/FollowUpManagementPage'), 'FollowUpManagementPage'));
const ClinaraPatientsOwner = React.lazy(lazyRetry(() => import('@/pages/owner/ClinaraPatients'), 'ClinaraPatientsOwner'));
const ClinaraPatientsAdmin = React.lazy(lazyRetry(() => import('@/pages/admin/ClinaraPatients'), 'ClinaraPatientsAdmin'));
const PatientPortalPage = React.lazy(lazyRetry(() => import('@/pages/portal/PatientPortalPage'), 'PatientPortalPage'));
const PortalDesignPreviewPage = React.lazy(lazyRetry(() => import('@/pages/portal/design-preview/DesignPreviewPage'), 'PortalDesignPreviewPage'));
const PortalAirPage = React.lazy(lazyRetry(() => import('@/pages/portal/air/AirPage'), 'PortalAirPage'));
const PatientFeedbackPage = React.lazy(lazyRetry(() => import('@/pages/PatientFeedbackPage'), 'PatientFeedbackPage'));
const FeedbackManagementOwner = React.lazy(lazyRetry(() => import('@/pages/owner/FeedbackManagement'), 'FeedbackManagementOwner'));
const FeedbackManagementAdmin = React.lazy(lazyRetry(() => import('@/pages/admin/FeedbackManagement'), 'FeedbackManagementAdmin'));

// Dashboard Imports
const OwnerDashboard = React.lazy(lazyRetry(() => import('@/pages/OwnerDashboard'), 'OwnerDashboard'));
const SuperAdminDashboard = React.lazy(lazyRetry(() => import('@/pages/SuperAdminDashboard'), 'SuperAdminDashboard'));
const AdminDashboard = React.lazy(lazyRetry(() => import('@/pages/AdminDashboard'), 'AdminDashboard'));
const AdminAsTherapist = React.lazy(lazyRetry(() => import('@/pages/admin/AdminAsTherapist'), 'AdminAsTherapist'));
const TherapistDashboard = React.lazy(lazyRetry(() => import('@/pages/TherapistDashboard'), 'TherapistDashboard'));
const RotasiApp = React.lazy(lazyRetry(() => import('@/pages/rotasi/RotasiApp'), 'RotasiApp'));
const PemilihApp = React.lazy(lazyRetry(() => import('@/pages/pemilih/PemilihApp'), 'PemilihApp'));
const KonversiDokterApp = React.lazy(lazyRetry(() => import('@/pages/konversi-dokter/KonversiDokterApp'), 'KonversiDokterApp'));
const RelawanUploadKTP = React.lazy(lazyRetry(() => import('@/pages/relawan/RelawanUploadKTP'), 'RelawanUploadKTP'));
const PemilihDpcApp = React.lazy(lazyRetry(() => import('@/pages/dpc/PemilihDpcApp'), 'PemilihDpcApp'));


// Sends visitors to the right domain: public marketing/booking pages live on
// PUBLIC_DOMAIN, everything behind login lives on APP_DOMAIN. Both domains
// point at this same deployment, so this is the only thing keeping them
// apart. Runs on first load and on every client-side route change.
const DomainGuard = () => {
  const location = useLocation();
  const { userDetails, loading: authLoading } = useAuth();
  const isKaffahUser = userDetails?.clinic_id === KAFFAH_CLINIC_ID;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const { hostname, search, hash } = window.location;

    if (isOnAppDomain(hostname) && !staysOnAppDomain(location.pathname)) {
      // Halaman marketing Kaffah (/booking, /pricing, dst.) hanya boleh ke kaffahphysio.id
      // untuk pengguna klinik Kaffah. Selain itu (klinik lain / belum login) kembali ke
      // beranda Clinara, tidak pernah ke domain Kaffah.
      if (authLoading) return;
      if (isKaffahUser) {
        window.location.replace(`https://${PUBLIC_DOMAIN}${location.pathname}${search}${hash}`);
      } else {
        window.location.replace(`https://${APP_DOMAIN}/`);
      }
    } else if (isOnPublicDomain(hostname) && isAppOnlyPath(location.pathname)) {
      window.location.replace(`https://${APP_DOMAIN}${location.pathname}${search}${hash}`);
    }
  }, [location.pathname, authLoading, isKaffahUser]);

  return null;
};

// The Kaffah Physiotherapy landing page lives on PUBLIC_DOMAIN; the Clinara
// product landing page lives at the same "/" route on APP_DOMAIN.
//
// The installed Clinara PWA should never land on the marketing page: its
// manifest start_url is /login, but PWAs installed before that change keep
// their old start_url ("/") until the OS refreshes (or never, on iOS). So in
// standalone mode on the app domain, send "/" straight to /login, which
// already forwards signed-in users to their dashboard.
const isStandaloneDisplay = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches ||
           window.navigator.standalone === true;
  } catch {
    return false;
  }
};

const HomeRoute = () => {
  // inbox.clinara.id hanya untuk aplikasi Inbox Kaffah: tidak ada beranda marketing.
  if (isOnInboxDomain()) return <Navigate to="/inbox" replace />;
  if (isOnAppDomain()) {
    if (isStandaloneDisplay()) return <Navigate to="/login" replace />;
    return <ClinaraLandingPage />;
  }
  return <LandingPage />;
};

// Loading Component
const adaSesi = () => { try { return !!localStorage.getItem('kaffah-auth-token'); } catch { return false; } };
// Halaman staf (dan pintu masuknya bila sudah pernah login) dan portal pasien memakai Merkuri; halaman publik tetap.
const LoadingFallback = () => (diStaf() || /^\/p\//.test(window.location.pathname) || (/^\/(login)?$/.test(window.location.pathname) && adaSesi()) ? <LayarMuat /> : (
  <div
    className="fixed inset-0 flex flex-col items-center justify-center z-50 bg-slate-50 bg-cover bg-center bg-no-repeat"
    style={{ backgroundImage: "url('/loading-bg.jpg')" }}
  >
    <div className="relative z-10 flex flex-col items-center gap-6">
      <Loader size="lg" />
      <div className="flex flex-col items-center gap-2">
        <p className="text-slate-800 text-base font-bold uppercase tracking-[0.3em]">Memuat...</p>
        <p className="text-slate-400 text-sm">Mohon tunggu sebentar</p>
      </div>
    </div>
  </div>
));

// Auth Error Boundary
class AuthErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, componentStack: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Auth Context Error Boundary Caught:", error, errorInfo);
    // Simpan lokasi komponen/baris kode penyebab supaya tampil di layar error
    // dan bisa difoto user untuk diagnosis.
    this.setState({ componentStack: String(errorInfo?.componentStack || '').trim().split('\n').slice(0, 6).join('\n') });

    // AuthProvider wraps the whole routed app, so it's the boundary that
    // actually catches stale-chunk errors from lazy-loaded routes/pages
    // after a new deploy (ErrorBoundary further up never sees them). Reload
    // once instead of stranding the user on this dead-end screen.
    // "Cannot access 'X' before initialization" (TDZ) is included here too:
    // it's what a mismatched mix of old/new hashed chunks looks like when
    // the browser serves some modules from a previous deploy alongside
    // freshly built ones.
    if (isStaleChunkError(error) && !reloadForStaleChunk('stale-chunk-auth-boundary')) {
      // Reload biasa sudah habis jatahnya / baru saja dilakukan, tapi chunk masih
      // gagal dimuat (cache HTTP / service worker masih memegang versi lama).
      // Coba sekali lagi dengan membersihkan cache + URL segar, lalu menyerah
      // ke layar error. Dibatasi 1x per 10 menit agar tidak jadi loop.
      try {
        const last = Number(sessionStorage.getItem('stale-chunk-hard-refresh') || 0);
        if (Date.now() - last > 10 * 60 * 1000) {
          sessionStorage.setItem('stale-chunk-hard-refresh', String(Date.now()));
          hardRefresh();
        }
      } catch { /* sessionStorage tidak tersedia: tampilkan layar error */ }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-red-50 p-4">
          <div className="text-center bg-white p-8 rounded-xl shadow-lg max-w-md border border-red-100">
            <h2 className="text-xl font-bold text-red-800 mb-4 flex items-center justify-center gap-2">
              <span className="bg-red-100 p-2 rounded-full">⚠️</span>
              System Initialization Error
            </h2>
            <p className="text-slate-600 mb-6 text-sm">
              Login gagal dimuat. Cek internet, lalu muat ulang.
            </p>
            {this.state.error && (
              <p className="mb-6 text-left text-xs font-mono text-red-700 bg-red-50 border border-red-100 rounded-lg p-3 break-words whitespace-pre-wrap">
                {this.state.error.message || String(this.state.error)}
              </p>
            )}
            {(this.state.componentStack || this.state.error?.stack) && (
              <p className="mb-6 text-left text-[10px] leading-snug font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3 break-all whitespace-pre-wrap max-h-40 overflow-auto">
                {[this.state.componentStack, String(this.state.error?.stack || '').split('\n').slice(1, 4).join('\n')].filter(Boolean).join('\n---\n')}
              </p>
            )}
            <div className="space-y-3">
               <button 
                 onClick={() => (isStaleChunkError(this.state.error) ? hardRefresh() : window.location.reload())}
                 className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium"
               >
                 Refresh Application
               </button>
               <button 
                 onClick={async () => {
                    localStorage.clear();
                    await hardRefresh();
                 }}
                 className="w-full px-4 py-2 text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors text-sm"
               >
                 Clear Cache & Login
               </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children; 
  }
}

// Splash only ever makes sense once we know whether there's someone to
// greet — showing it before we know that meant it played on the login
// screen too, for people who weren't signed in yet. It now waits for the
// auth check to settle and fires exactly when a user becomes present:
// immediately on cold launch with a restored session, or right after a
// fresh sign-in — never while the login form itself is showing.
const AppSplashGate = () => {
  const { user, loading: authLoading, isImpersonating } = useAuth();
  const [showSplash, setShowSplash] = useState(false);
  const prevUserIdRef = useRef(undefined);
  const greetedUserIdRef = useRef(null);
  const wasImpersonatingRef = useRef(false);
  useEffect(() => {
    const reset = () => { greetedUserIdRef.current = null; };
    window.addEventListener('kaffah:signed-out', reset);
    return () => window.removeEventListener('kaffah:signed-out', reset);
  }, []);
  // Until the auth check settles, a PWA launch with a stored session would
  // flash the login form before the splash appears. Cover the screen with the
  // splash backdrop meanwhile. `settled` flips once we know whether a splash
  // follows (or there is nobody signed in), with a timeout as a safety net.
  const [settled, setSettled] = useState(false);
  const hasStoredSession = useMemo(() => {
    try { return !!localStorage.getItem('kaffah-auth-token'); } catch { return false; }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 12000);
    return () => clearTimeout(t);
  }, []);

  const isPWA = useMemo(() => {
    try {
      // Shareable public links (e.g. a patient's feedback link) should open
      // straight to their content even when tapped from inside the
      // installed PWA -- they're one-off pages opened by someone outside
      // the clinic, not a login into the app.
      if (window.location.pathname.startsWith('/feedback/')) return false;
      // Portal pasien (Clinara) di PWA: langsung ke isi, tanpa splash klinik.
      if (window.location.pathname.startsWith('/p/')) return false;
      return window.matchMedia('(display-mode: standalone)').matches ||
             window.navigator.standalone === true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!isPWA || authLoading) return;

    const currentUserId = user?.id || null;
    // Hopping between accounts (owner switcher / remote login) is not a
    // fresh launch, so skip the splash for it.
    const isAccountHop = isImpersonating || wasImpersonatingRef.current;
    // After a long idle the session can drop out and come back (token refresh
    // failing once, then recovering) while the app is still open. That is the
    // same person returning, not a launch, so don't replay the splash when
    // they open another menu. Only a deliberate logout resets this.
    if (currentUserId && greetedUserIdRef.current !== currentUserId && !isAccountHop && !SKIPS_SPLASH_THIS_LOAD) {
      setShowSplash(true);
    }
    if (currentUserId && !isAccountHop) greetedUserIdRef.current = currentUserId;
    prevUserIdRef.current = currentUserId;
    wasImpersonatingRef.current = isImpersonating;
    setSettled(true);
  }, [isPWA, authLoading, user, isImpersonating]);

  if (!showSplash) {
    if (isPWA && hasStoredSession && !settled) {
      return <LayarMuat zIndex={999999} />;
    }
    return null;
  }
  return <SplashScreen onDone={() => setShowSplash(false)} />;
};

// Klinik sport medicine: owner/admin yang punya profil terapis diarahkan ke dashboard terapis.
// Super admin yang sedang impersonasi dikecualikan supaya tetap bisa melihat tampilan owner/admin.
const PostopRoleRedirect = () => {
  const { pathname } = useLocation();
  const { isImpersonating } = useAuth();
  const { allowed } = usePostopTherapistAccess();
  const inStaffArea = (pathname === '/owner' || pathname.startsWith('/owner/') || pathname === '/admin' || pathname.startsWith('/admin/'))
    && !pathname.startsWith('/admin/as-therapist');
  if (allowed && !isImpersonating && inStaffArea) return <Navigate to="/therapist" replace />;
  return null;
};

// Titik masuk aplikasi "Inbox Kaffah" (start_url manifest-inbox.json): arahkan ke inbox sesuai peran.
const InboxStartRoute = () => {
  const { userDetails } = useAuth();
  const base = userDetails?.role === 'admin' ? '/admin' : '/owner';
  return <Navigate to={`${base}/inbox`} replace />;
};

// Di inbox.clinara.id, setelah login pengguna tidak berhenti di dashboard: langsung ke Inbox WhatsApp.
const InboxHostRedirect = () => {
  const { pathname } = useLocation();
  const { userDetails } = useAuth();
  if (!isOnInboxDomain()) return null;
  const role = userDetails?.role;
  if (role === 'admin' && (pathname === '/admin' || pathname === '/admin/')) return <Navigate to="/admin/inbox" replace />;
  if (role === 'owner' && (pathname === '/owner' || pathname === '/owner/')) return <Navigate to="/owner/inbox" replace />;
  return null;
};

// /therapist terbuka untuk terapis; owner/admin hanya bila klinik pasca operasi dan punya profil terapis.
const TherapistRoute = ({ children }) => {
  const { userDetails } = useAuth();
  const { loading, allowed } = usePostopTherapistAccess();
  if (loading) return <LoadingFallback />;
  const roles = allowed ? ['therapist', 'physiotherapist', userDetails?.role] : ['therapist', 'physiotherapist'];
  return <ProtectedRoute allowedRoles={roles}>{children}</ProtectedRoute>;
};

function App() {
  useEffect(() => {
    // App mounted successfully — clear the stale-chunk reload guards so a
    // future deploy can trigger one more auto-reload if needed, instead of
    // being permanently blocked by a guard tripped earlier this tab session.
    sessionStorage.removeItem('stale-chunk-reloaded');
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith('lazy-retry-reloaded-'))
      .forEach((key) => sessionStorage.removeItem(key));
  }, []);

  // A clinic's own subdomain (kliniksehat.clinara.id) or verified custom
  // domain (kliniksehat.com) gets its own minimal branded site instead of
  // the full platform routing below - that routing assumes it's serving
  // either the SaaS app or the single reference clinic's marketing site.
  if (isTenantHost()) {
    return (
      <Router>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            <Route path="/booking" element={<ClinicBookingPage />} />
            <Route path="/p/:token" element={<PatientPortalPage />} />
            <Route path="/p/:token/design-preview" element={<PortalDesignPreviewPage />} />
            <Route path="/p/:token/air" element={<PortalAirPage />} />
            <Route path="*" element={<ClinicTenantSitePage />} />
          </Routes>
        </Suspense>
        <Toaster />
      </Router>
    );
  }

  if (!supabase) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white p-6 rounded-lg shadow-sm border border-red-200 text-center max-w-md">
          <h2 className="text-lg font-bold text-red-600 mb-2">Configuration Error</h2>
          <p className="text-slate-600 text-sm">
             Aplikasi gagal terhubung ke server. Muat ulang halaman.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <AuthErrorBoundary>
        <AuthProvider>
          <ThemeProvider>

  

          {/* Always-mounted (never unmounts on route changes, unlike per-page
              Helmets), so it must already carry the right brand for the
              current domain - otherwise its later re-renders (e.g. the
              splash screen's onDone toggling App's own state) can win
              react-helmet's tag-resolution race and flip the tab back to
              Kaffah branding on clinara.id after a page-level Helmet had
              already set the correct title. */}
          {isOnAppDomain() ? (
            <Helmet>
              <title>Clinara — Better Care. Smarter Management.</title>
              <meta name="description" content="Clinara adalah Healthcare Management Platform yang membantu klinik dan pusat terapi mengelola pasien, tenaga kesehatan, jadwal, layanan, komunikasi, dan data dalam satu sistem terintegrasi." />
              <meta name="theme-color" content="#0f2a4a" />
              <link rel="manifest" href="/manifest-clinara.json" />
            </Helmet>
          ) : (
            <Helmet>
              <title>Kaffah Physiotherapy - Klinik Fisioterapi Terpercaya di Balikpapan</title>
              <meta name="description" content="Kaffah Physiotherapy - klinik fisioterapi di Batu Ampar, Balikpapan Utara. Terapis bersertifikat SIPF, pendekatan evidence-based." />
              <meta name="theme-color" content="#1e3a5f" />
              <meta name="facebook-domain-verification" content="mbetron48yku8aj5ixdi8u68irh8sf" />
              <link rel="manifest" href="/manifest.json" />
            </Helmet>
          )}
          <Router>
            <Gaya />
            <TanyaSuara />
            <DomainGuard />
            <AppSplashGate />
            <ImpersonationBanner />
            <PostopRoleRedirect />
            <InboxHostRedirect />
            {/* <PWAInstallPrompt /> */}
            <Suspense fallback={<LoadingFallback />}>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<HomeRoute />} />
                <Route path="/test" element={<SimpleTestPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterClinicPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/booking" element={<SmartBookingPage />} />
                <Route path="/book" element={<Navigate to="/booking" replace />} />
                <Route path="/booking/smart" element={<Navigate to="/booking" replace />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/tentang-kami" element={<AboutPage />} />
                <Route path="/tim-fisioterapis" element={<TeamPage />} />
                <Route path="/lokasi" element={<LocationPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/kebijakan-privasi" element={<PrivacyPolicyPage />} />
                <Route path="/syarat-layanan" element={<SyaratLayananPage />} />
                <Route path="/layanan" element={<ServicesIndexPage />} />
                <Route path="/layanan/:slug" element={<ServiceDetailPage />} />
                <Route path="/artikel" element={<BlogIndexPage />} />
                <Route path="/artikel/:slug" element={<BlogArticlePage />} />
                <Route path="/i/:recapId" element={<InvoiceViewPage />} />
                <Route path="/feedback/:token" element={<PatientFeedbackPage />} />
                <Route path="/p/:token" element={<PatientPortalPage />} />
                <Route path="/p/:token/design-preview" element={<PortalDesignPreviewPage />} />
                <Route path="/p/:token/air" element={<PortalAirPage />} />
                
                {/* Protected Routes */}
                <Route
                  path="/inbox"
                  element={
                    <ProtectedRoute allowedRoles={['owner', 'admin', 'super_admin']}>
                      <InboxStartRoute />
                    </ProtectedRoute>
                  }
                />
                <Route
  path="/admin/appointment-booking"
  element={<Navigate to="/admin/appointments" replace />}
/>

                <Route
                  path="/owner/package-recaps"
                  element={
                    <ProtectedRoute allowedRoles={['owner', 'super_admin']}>
                      <PackageRecapsOwner />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/owner/inventory"
                  element={
                    <ProtectedRoute allowedRoles={['owner', 'super_admin']}>
                      <InventoryStockPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/owner/feedback"
                  element={
                    <ProtectedRoute allowedRoles={['owner', 'super_admin']}>
                      <FeedbackManagementOwner />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/admin/feedback"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <FeedbackManagementAdmin />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/owner/clinara-pasien"
                  element={
                    <ProtectedRoute allowedRoles={['owner', 'super_admin']}>
                      <ClinaraPatientsOwner />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/admin/clinara-pasien"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <ClinaraPatientsAdmin />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/follow-up"
                  element={
                    <ProtectedRoute allowedRoles={['admin', 'owner', 'super_admin']}>
                      <DashboardLayout>
                        <FollowUpManagementPage />
                      </DashboardLayout>
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/owner/*"
                  element={
                    <ProtectedRoute allowedRoles={['owner']}>
                      <OwnerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/super-admin/*"
                  element={
                    <ProtectedRoute allowedRoles={['super_admin']}>
                      <SuperAdminDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
  path="/admin/package-recaps"
  element={
    <ProtectedRoute allowedRoles={['admin']}>
      <PackageRecapsAdmin />
    </ProtectedRoute>
  }
/>
                <Route
  path="/admin/inventory-takeout"
  element={
    <ProtectedRoute allowedRoles={['admin']}>
      <InventoryTakeOutPage />
    </ProtectedRoute>
  }
/>
                <Route
                  path="/admin/*"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />
                
                <Route
                  path="/admin/as-therapist/*"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminAsTherapist />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/therapist/*"
                  element={
                    <TherapistRoute>
                      <TherapistDashboard />
                    </TherapistRoute>
                  }
                />

                <Route
                  path="/rotasi/*"
                  element={
                    <RotasiProtectedRoute>
                      <RotasiApp />
                    </RotasiProtectedRoute>
                  }
                />

                <Route
                  path="/pemilih/*"
                  element={
                    <PemilihProtectedRoute>
                      <PemilihApp />
                    </PemilihProtectedRoute>
                  }
                />

                <Route
                  path="/konversi-dokter/*"
                  element={
                    <KonversiDokterProtectedRoute>
                      <KonversiDokterApp />
                    </KonversiDokterProtectedRoute>
                  }
                />

                <Route
                  path="/relawan"
                  element={
                    <PemilihRelawanProtectedRoute>
                      <RelawanUploadKTP />
                    </PemilihRelawanProtectedRoute>
                  }
                />

                <Route
                  path="/pemilih-dpc"
                  element={
                    <PemilihDpcProtectedRoute>
                      <PemilihDpcApp />
                    </PemilihDpcProtectedRoute>
                  }
                />

                {/* Fallback Route */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Router>
          <Toaster />
          <ConfirmHost />
        </ThemeProvider>
        </AuthProvider>
      </AuthErrorBoundary>
    </ErrorBoundary>
  );
}

export default App;
