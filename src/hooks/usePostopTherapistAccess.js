import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { canActAsPostopTherapist } from '@/lib/postopTherapist';

// {loading, allowed}: apakah owner/admin yang login harus bekerja sebagai terapis (klinik pasca operasi).
// Role lain selalu {loading:false, allowed:false} tanpa query.
export const usePostopTherapistAccess = () => {
  const { user, userDetails } = useAuth();
  const role = userDetails?.role;
  const clinicId = userDetails?.clinic_id;
  const eligible = !!user && ['owner', 'admin'].includes(role) && !!clinicId;
  const key = eligible ? `${user.id}:${clinicId}:${role}` : null;
  const [result, setResult] = useState({ key: null, allowed: false });

  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    canActAsPostopTherapist({ userId: user.id, clinicId, role }).then((allowed) => {
      if (alive) setResult({ key, allowed });
    });
    return () => { alive = false; };
  }, [key, user?.id, clinicId, role]);

  if (!eligible) return { loading: false, allowed: false };
  return result.key === key ? { loading: false, allowed: result.allowed } : { loading: true, allowed: false };
};
