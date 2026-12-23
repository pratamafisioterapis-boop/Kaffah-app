import React, { Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';

const Asisten = lazy(() => import('./Asisten'));

// Dipasang di akar aplikasi supaya percakapan tetap jalan saat pindah halaman. Hanya untuk owner Kaffah.
export default function TanyaSuara() {
  const { pathname } = useLocation(); const { userDetails, impersonationOrigin } = useAuth();
  if (userDetails?.role !== 'owner' || userDetails.clinic_id !== KAFFAH_CLINIC_ID || impersonationOrigin || !/^\/owner(\/|$)/.test(pathname)) return null;
  return createPortal(<Suspense fallback={null}><Asisten /></Suspense>, document.body);
}
