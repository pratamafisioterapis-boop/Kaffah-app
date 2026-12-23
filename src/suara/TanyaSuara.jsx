import React, { Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';

const Asisten = lazy(() => import('./Asisten'));

// Dipasang di akar aplikasi supaya percakapan tetap jalan saat pindah halaman. Hanya untuk akun owner.
export default function TanyaSuara() {
  const { pathname } = useLocation(); const { userDetails, impersonationOrigin } = useAuth();
  if (userDetails?.role !== 'owner' || impersonationOrigin || !/^\/owner(\/|$)/.test(pathname)) return null;
  return createPortal(<Suspense fallback={null}><Asisten /></Suspense>, document.body);
}
