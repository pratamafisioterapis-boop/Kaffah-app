import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { fetchClinicRow } from '@/lib/clinicRow';

// Mode sederhana = klinik pemantauan pasca operasi (clinics.postop_enabled).
// Hasilnya {loading, simple}. Selama loading jangan tampilkan halaman penuh agar tidak berkedip.
export const useSimpleMode = () => {
  const { userDetails } = useAuth();
  const clinicId = userDetails?.clinic_id;
  const [state, setState] = useState({ loading: !!clinicId, simple: false });

  useEffect(() => {
    if (!clinicId) { setState({ loading: false, simple: false }); return undefined; }
    let alive = true;
    Promise.resolve(fetchClinicRow(clinicId))
      .then(({ data }) => { if (alive) setState({ loading: false, simple: data?.postop_enabled === true }); })
      .catch(() => { if (alive) setState({ loading: false, simple: false }); });
    return () => { alive = false; };
  }, [clinicId]);

  return state;
};
