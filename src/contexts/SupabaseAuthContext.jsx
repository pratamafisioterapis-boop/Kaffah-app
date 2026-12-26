import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { fetchClinicRow } from '@/lib/clinicRow';
import { setClinicTimezone } from '@/lib/clinicTime';
// pushNotifications (firebase messaging ±230 kB) dimuat dinamis agar tidak masuk bundle awal.
const loadPush = () => import('@/lib/pushNotifications');
import { useToast } from '@/components/ui/use-toast';
import { normalizeRole } from '@/lib/roles';
import { initLightLoadMode, refreshLightLoadMode, isLightLoadModeEnabled } from '@/lib/lightLoadMode';

const AuthContext = createContext(undefined);

const IMPERSONATION_ORIGIN_KEY = 'impersonation_origin_session';

// Disimpan di localStorage (bukan sessionStorage): sesi Supabase sendiri ada
// di localStorage, jadi kalau PWA ditutup/di-minimize lalu dibuka lagi, data
// asal owner harus ikut bertahan. Kalau tidak, aplikasi terlihat login
// sebagai akun yang dituju padahal sebenarnya masih remote dari owner.
const readImpersonationOrigin = () => {
  try {
    const raw = localStorage.getItem(IMPERSONATION_ORIGIN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

// Buka lagi sesi akun asal (owner / super admin). Bila token akun yang sedang dibuka kebetulan
// sedang diperbarui, setSession menjawab dengan sesi akun itu tanpa error; ulangi sekali.
const pulihkanAsal = async (origin) => {
  for (let i = 0; i < 2; i++) {
    const { data, error } = await supabase.auth.setSession({
      access_token: origin.access_token,
      refresh_token: origin.refresh_token,
    });
    if (error) throw error;
    if (!origin.admin_email || data?.session?.user?.email === origin.admin_email) return;
  }
  throw new Error('Akun asal belum terbuka. Coba lagi.');
};

// Bungkus panggilan Supabase dengan batas waktu supaya `loading` tidak
// tersangkut selamanya kalau getSession()/query hang tanpa resolve atau reject
// (mis. IndexedDB terkunci di PWA, service worker basi, atau koneksi lambat).
const TIMEOUT_MESSAGE = 'Waktu permintaan habis';
const withTimeout = (promise, ms = 8000) =>
  Promise.race([
    promise,
    new Promise((resolve) =>
      setTimeout(() => resolve({ data: null, error: new Error(TIMEOUT_MESSAGE) }), ms)
    ),
  ]);

export const AuthProvider = ({ children }) => {
  const { toast } = useToast();
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [userDetails, setUserDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  // True while hopping between accounts (impersonation in/out), until the
  // new account's profile is loaded — keeps route guards from judging the
  // new session by the previous account's role.
  const [isSwitching, setIsSwitching] = useState(false);
  const switchFromIdRef = useRef(null);
  // Akun yang dituju saat pindah akun. Pindah dari akun hasil impersonasi
  // memulihkan sesi owner sesaat sebelum masuk ke akun tujuan; tanpa target,
  // owner transien itu dianggap "sudah pindah" dan halaman admin/terapis
  // dinilai dengan role owner (Access Denied).
  const switchTargetIdRef = useRef(null);
  const userIdRef = useRef(null);
  const [clinicName, setClinicName] = useState(null);
  const isPWA = useMemo(() => {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator?.standalone === true
  );
}, []);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [impersonationOrigin, setImpersonationOrigin] = useState(readImpersonationOrigin);

  // Ref to track if we are currently handling a session update to prevent loops
  const isHandlingSession = useRef(false);
  const pendingSession = useRef(null);
  const retryCount = useRef(0);
  const MAX_RETRIES = 3;

  // Monitor online status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

    // Also clear supabase specific keys
    const clearLocalState = useCallback(() => {
  setUser(null);
  setSession(null);
  setUserDetails(null);
  initLightLoadMode({ userId: null, role: null, clinicId: null });
  retryCount.current = 0;
}, []);


  // Fetch additional user details from public.users table
  const fetchUserDetails = useCallback(async (userId) => {
    try {
      if (!userId) return null;
      if (!navigator.onLine) return null;

      console.log(`[AuthContext] Fetching user details for: ${userId}`);
      const { data, error } = await withTimeout(
        supabase.from('users').select('*').eq('id', userId).single()
      );

      if (error) {
        if (error.message !== 'Failed to fetch' && !error.message.includes('Network request failed')) {
            console.warn('[AuthContext] User details fetch warning:', error.message);
        }
        return null;
      }
      return data ? { ...data, role: normalizeRole(data.role) } : data;
    } catch (error) {
      console.error('[AuthContext] Unexpected error fetching user details:', error);
      return null;
    }
  }, []);

  // Centralized session handler
  const handleSession = useCallback(async (currentSession) => {
    // Jangan buang sesi yang datang saat handler masih berjalan (mis. pindah
    // akun: setSession lalu verifyOtp beruntun) — proses yang terbaru setelahnya.
    if (isHandlingSession.current) {
      pendingSession.current = { session: currentSession };
      return;
    }
    isHandlingSession.current = true;

    try {
      if (!currentSession) {
          clearLocalState();
          return;
      }

      // Basic validation of session structure
      if (!currentSession.user || !currentSession.access_token) {
        console.warn("[AuthContext] Invalid session structure detected during handleSession");
        clearLocalState();
        return;
      }

      // Check if session is expired
      if (currentSession.expires_at && currentSession.expires_at * 1000 < Date.now()) {
         console.log("[AuthContext] Session expired, attempting refresh...");
         const { data, error } = await supabase.auth.refreshSession();
         if (error || !data.session) {
             // Keep the original error so a transient network failure is
             // retried below instead of wiping the login.
             throw error || new Error("Session refresh failed");
         }
         currentSession = data.session;
      }

      setSession(currentSession);
      const currentUser = currentSession.user;
      setUser(currentUser);

      // Verify auth.uid() availability implicitly by ensuring user exists
      if (currentUser && currentUser.id) {
        console.log("[AuthContext] Session handled successfully for user:", currentUser.id);
        const details = await fetchUserDetails(currentUser.id);
        // Admin-only display mode: work out the trimmed view before the
        // dashboards mount, so they never flash the real numbers first.
        await withTimeout(
          initLightLoadMode({ userId: currentUser.id, role: details?.role, clinicId: details?.clinic_id }),
          8000
        ).catch(() => {});
        setUserDetails(details);

      } else {
        console.error("[AuthContext] Critical: Session exists but user ID is missing");
        setUserDetails(null);
      }
      
      // Reset retry count on successful session handle
      retryCount.current = 0;
    } catch (err) {
      console.error("[AuthContext] Error handling session:", err);
      
      const isNetworkError =
        err.name === 'AuthRetryableFetchError' ||
        err.message === 'Failed to fetch' ||
        err.message?.includes('Network request failed');
      
      if (isNetworkError && retryCount.current < MAX_RETRIES) {
        retryCount.current++;
        console.log(`[AuthContext] Retrying session handle (${retryCount.current}/${MAX_RETRIES})...`);
        setTimeout(() => {
            isHandlingSession.current = false;
            handleSession(currentSession);
        }, 1000 * retryCount.current);
        return; 
      } else {
        console.error("[AuthContext] Max retries reached or non-retryable error. Clearing state.");
        clearLocalState();
      }
    } finally {
      setLoading(false);
      isHandlingSession.current = false;
      if (pendingSession.current) {
        const next = pendingSession.current.session;
        pendingSession.current = null;
        handleSession(next);
      }
    }
  }, [fetchUserDetails, clearLocalState]);

  // Initialize Auth & Setup Listener
  useEffect(() => {
    let mounted = true;
    console.log("[AuthContext] Initializing...");
    
    const initializeAuth = async () => {
      try {
        // Attempt to recover session from local storage first (implicit in getSession)
        // Cold start of the installed PWA on a slow network can make the first
        // getSession() blow past the timeout. That is not "logged out" - the
        // session is still in storage - so retry before giving up.
        let { data, error } = await withTimeout(supabase.auth.getSession());
        for (let attempt = 0; attempt < 2 && mounted && !data?.session && error?.message === TIMEOUT_MESSAGE; attempt++) {
          ({ data, error } = await withTimeout(supabase.auth.getSession(), 15000));
        }

        if (error) {
           console.warn(`[AuthContext] Session initialization error:`, error.message);
           if (
  error.message.includes('refresh_token_not_found') ||
  error.message.includes('Invalid Refresh Token')
) {
  await supabase.auth.signOut();
  if (mounted) clearLocalState();
}
        }

        if (mounted) {
          if (data?.session) {
            // Hanya saat aplikasi baru dibuka: asal impersonasi yang tersimpan
            // tapi sesi aktif sudah akun asalnya sendiri = basi. Jangan cek di
            // handleSession — saat pindah akun sesi owner dipulihkan sesaat dan
            // asalnya akan ikut terhapus.
            const storedOrigin = readImpersonationOrigin();
            if (storedOrigin?.admin_email && storedOrigin.admin_email === data.session.user?.email) {
              try { localStorage.removeItem(IMPERSONATION_ORIGIN_KEY); } catch { /* ignore */ }
              setImpersonationOrigin(null);
            }
            await handleSession(data.session);
          } else {
            // Tidak ada session — tapi jika offline, jangan paksa logout
            // Biarkan user tetap di halaman, tunggu koneksi kembali
            if (!navigator.onLine || error?.message === TIMEOUT_MESSAGE) {
              console.log('[AuthContext] Offline/timeout on init, skipping clearLocalState');
            } else {
              clearLocalState();
            }
          }
        }
      } catch (error) {
        console.error('[AuthContext] Unexpected error checking auth session:', error);
        if (mounted) clearLocalState();
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initializeAuth();

    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, currentSession) => {
        if (!mounted) return;
        console.log(`[AuthContext] Auth state changed: ${event}`);
        
        // Sync across tabs
        if (event === 'SIGNED_OUT' || event === 'USER_DELETED') {
            clearLocalState();
            setLoading(false);
        } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
            await handleSession(currentSession);
        } else if (event === 'TOKEN_REFRESH_ERROR') {
            console.error('[AuthContext] Token refresh error detected, attempting recovery...');
            // Jangan langsung logout — coba refresh manual dulu
            try {
              const { data: recovered, error: recoverErr } = await supabase.auth.refreshSession();
              if (!recoverErr && recovered?.session) {
                console.log('[AuthContext] Session recovered after TOKEN_REFRESH_ERROR');
                await handleSession(recovered.session);
                return;
              }
            } catch (e) {
              console.error('[AuthContext] Recovery attempt failed:', e);
            }
            // Hanya logout jika recovery benar-benar gagal
            await supabase.auth.signOut();
            clearLocalState();
            setLoading(false);
            toast({
              variant: "destructive",
              title: "Sesi Berakhir",
              description: "Silakan login kembali untuk melanjutkan.",
            });
        }
      }
    );

    // Saat kembali online, coba recover session
    const handleReconnect = async () => {
      console.log('[AuthContext] Back online, attempting session recovery...');
      const { data, error } = await supabase.auth.getSession();
      if (!error && data?.session && mounted) {
        await handleSession(data.session);
      }
    };
    window.addEventListener('online', handleReconnect);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      window.removeEventListener('online', handleReconnect);
    };
  }, [handleSession, clearLocalState, toast]);

  const signUp = useCallback(async (email, password, options) => {
    if (!isOnline) {
        return { data: null, error: { message: "Tidak ada koneksi internet. Mohon periksa jaringan Anda." } };
    }
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options,
      });

      if (error) throw error;
      return { data, error: null };
    } catch (error) {
      console.error("[AuthContext] Sign up error:", error);
      return { data: null, error };
    }
  }, [isOnline]);

  const signIn = useCallback(async (email, password) => {
    if (!isOnline) {
        return { data: null, error: { message: "Tidak ada koneksi internet. Mohon periksa jaringan Anda." } };
    }
    try {
      if (!email || !password) {
        throw new Error("Email and password are required.");
      }

      console.log(`[AuthContext] Attempting to sign in: ${email}`);
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message === 'Invalid login credentials') {
          throw new Error('Email atau password salah. Silakan coba lagi.');
        }
        throw error;
      }
      
      console.log(`[AuthContext] Sign in successful`);
      return { data, error: null };
    } catch (error) {
      console.error("[AuthContext] Sign in error:", error);
      return { data: null, error };
    }
  }, [isOnline]);

  const signOut = useCallback(async () => {
    try {
      console.log("[AuthContext] Signing out...");
      try { localStorage.removeItem(IMPERSONATION_ORIGIN_KEY); } catch { /* ignore */ }
      setImpersonationOrigin(null);
      const { error } = await supabase.auth.signOut();
      clearLocalState();
      // Lets the PWA splash tell a deliberate logout (greet again on the next
      // login) from the session blipping out while the app sat idle.
      try { window.dispatchEvent(new Event('kaffah:signed-out')); } catch { /* ignore */ }
      if (error) console.error("[AuthContext] Server sign out error:", error);
      return { error: null };
    } catch (error) {
      console.error("[AuthContext] Sign out exception:", error);
      clearLocalState();
      return { error };
    }
  }, [clearLocalState]);

  const refreshSession = useCallback(async () => {
    if (!isOnline) {
        return { data: null, error: { message: "Tidak ada koneksi internet." } };
    }
    switchFromIdRef.current = userIdRef.current;
    switchTargetIdRef.current = null;
    setIsSwitching(true);
    try {
      const { data: currentSessionData } = await supabase.auth.getSession();
      
      if (!currentSessionData?.session?.refresh_token) {
         console.warn("[AuthContext] No refresh token available for manual refresh.");
         await signOut();
         return { data: null, error: new Error("No session to refresh") };
      }

      const { data, error } = await supabase.auth.refreshSession();
      
      if (error) {
        if (error.message.includes('refresh_token_not_found') || error.message.includes('Invalid Refresh Token')) {
            console.error("[AuthContext] Refresh token invalid during manual refresh. Signing out.");
            await signOut();
            toast({
                variant: "destructive",
                title: "Sesi Kadaluarsa",
                description: "Mohon login kembali."
            });
        }
        throw error;
      }
      
      if (data.session) {
        await handleSession(data.session);
      }
      return { data, error: null };
    } catch (error) {
      console.error("[AuthContext] Manual refresh session error:", error);
      return { data: null, error };
    }
  }, [handleSession, signOut, isOnline, toast]);

  // Super-admin "remote login": generates a session for another account
  // via the impersonate-user edge function (no password ever involved),
  // stashing the caller's own tokens so they can be restored afterwards.
  const impersonateUser = useCallback(async (targetUserId) => {
    if (!isOnline) {
      return { error: { message: "Tidak ada koneksi internet. Mohon periksa jaringan Anda." } };
    }
    switchFromIdRef.current = userIdRef.current;
    switchTargetIdRef.current = targetUserId;
    setIsSwitching(true);
    try {
      // Already impersonating as an owner: restore the owner's own session
      // first so they can hop straight to another account.
      const existingOrigin = readImpersonationOrigin();
      const isOwnerHop = existingOrigin?.origin_role === 'owner';
      if (isOwnerHop) {
        await pulihkanAsal(existingOrigin);
      }
      const { data: currentSessionData } = await supabase.auth.getSession();
      const originSession = currentSessionData?.session;
      if (!originSession?.access_token || !originSession?.refresh_token) {
        throw new Error("Sesi Anda tidak ditemukan. Silakan login ulang.");
      }

      const { data, error } = await supabase.functions.invoke('impersonate-user', {
        body: { target_user_id: targetUserId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.token_hash || !data?.email) {
        throw new Error("Gagal membuat sesi remote.");
      }

      const originPayload = {
        access_token: originSession.access_token,
        refresh_token: originSession.refresh_token,
        admin_email: originSession.user?.email || null,
        origin_role: isOwnerHop ? 'owner' : (userDetails?.role || null),
        origin_clinic_id: (isOwnerHop ? existingOrigin.origin_clinic_id : userDetails?.clinic_id) || null,
        // Super admin -> owner -> admin/terapis: remember the super admin
        // origin one level up so "Akun Owner" and then "Kembali ke Super Admin"
        // both keep working.
        parent: (isOwnerHop ? existingOrigin.parent : existingOrigin) || null,
      };
      localStorage.setItem(IMPERSONATION_ORIGIN_KEY, JSON.stringify(originPayload));
      setImpersonationOrigin(originPayload);

      const { error: verifyError } = await supabase.auth.verifyOtp({
        token_hash: data.token_hash,
        type: 'magiclink',
      });
      if (verifyError) {
        localStorage.removeItem(IMPERSONATION_ORIGIN_KEY);
        setImpersonationOrigin(null);
        throw verifyError;
      }

      return { error: null, target: data.target };
    } catch (error) {
      console.error("[AuthContext] Impersonate error:", error);
      setIsSwitching(false);
      return { error };
    }
  }, [isOnline, userDetails?.role, userDetails?.clinic_id]);

  const stopImpersonation = useCallback(async () => {
    switchFromIdRef.current = userIdRef.current;
    switchTargetIdRef.current = null;
    setIsSwitching(true);
    try {
      const origin = readImpersonationOrigin();
      if (!origin) {
        setIsSwitching(false);
        return { error: new Error("Tidak ada sesi super admin tersimpan.") };
      }
      // Gagal = asalnya tetap tersimpan, supaya masih bisa kembali di percobaan berikutnya.
      await pulihkanAsal(origin);
      // Hopped from an impersonated owner (super admin -> owner -> terapis):
      // going back lands on the owner, still impersonated by the super admin.
      if (origin.parent) {
        localStorage.setItem(IMPERSONATION_ORIGIN_KEY, JSON.stringify(origin.parent));
        setImpersonationOrigin(origin.parent);
      } else {
        localStorage.removeItem(IMPERSONATION_ORIGIN_KEY);
        setImpersonationOrigin(null);
      }
      return { error: null };
    } catch (error) {
      console.error("[AuthContext] Stop impersonation error:", error);
      setIsSwitching(false);
      return { error };
    }
  }, []);

  const isImpersonating = !!impersonationOrigin;

  useEffect(() => { userIdRef.current = user?.id || null; }, [user?.id]);

  useEffect(() => {
    if (!isSwitching) return;
    const target = switchTargetIdRef.current;
    if (user?.id && user.id !== switchFromIdRef.current && (!target || user.id === target) && userDetails?.id === user.id) {
      setIsSwitching(false);
      return;
    }
    // Safety net so a failed profile fetch can never leave the UI stuck.
    const t = setTimeout(() => setIsSwitching(false), 8000);
    return () => clearTimeout(t);
  }, [isSwitching, user?.id, userDetails?.id]);

  // Perbarui sebagian data profil di memori (mis. avatar_url) tanpa reload.
  const updateUserDetails = useCallback((patch) => {
    setUserDetails((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const role = useMemo(() => {
    return normalizeRole(userDetails?.role || user?.user_metadata?.role) || 'guest';
  }, [userDetails, user]);

  useEffect(() => {
    let active = true;
    const fetchClinicName = async () => {
      if (!userDetails?.clinic_id) { if (active) setClinicName(null); return; }
      const { data } = await fetchClinicRow(userDetails.clinic_id);
      if (active) {
        setClinicName(data?.name || null);
        if (data?.timezone) setClinicTimezone(data.timezone);
      }
    };
    fetchClinicName();
    return () => { active = false; };
  }, [userDetails?.clinic_id]);
  // Keep the admin-only trimmed view current as days roll over and new
  // visits are recorded.
  useEffect(() => {
    if (!userDetails?.clinic_id) return undefined;
    const tick = () => { if (isLightLoadModeEnabled()) refreshLightLoadMode(userDetails.clinic_id); };
    const id = setInterval(tick, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [userDetails?.clinic_id]);

  const foregroundListenerAttached = useRef(false);

  useEffect(() => {
    if (foregroundListenerAttached.current) return;
    foregroundListenerAttached.current = true;
    loadPush().then((m) => m.listenForegroundNotifications()).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    // While viewing as another account, keep this device's push token bound
    // to the real signed-in user (the owner); registering it for the viewed
    // account would delete the owner's token and stop their notifications.
    if (isImpersonating) return;
    loadPush().then((m) => m.registerPushNotifications(user.id)).catch(() => {});
  }, [user?.id, isImpersonating]);
  const value = useMemo(() => ({
    user,
    session,
    userDetails,
    updateUserDetails,
    clinicName,
    role,
    loading,
    isOnline,
    signUp,
    signIn,
    signOut,
    refreshSession,
    impersonateUser,
    stopImpersonation,
    isImpersonating,
    isSwitching,
    impersonationOrigin,
  }), [user, session, userDetails, updateUserDetails, clinicName, role, loading, isOnline, signUp, signIn, signOut, refreshSession, impersonateUser, stopImpersonation, isImpersonating, isSwitching, impersonationOrigin]);
  
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};