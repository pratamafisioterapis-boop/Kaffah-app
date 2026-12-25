import { useEffect, useState } from 'react';
import { ambilSaran } from '@/lib/saranPlan';

const cache = new Map();

/** Saran untuk diagnosa terpilih; dimuat saat Plan tampil. Tampilannya di PlanChecklist. diagnosa: [{ id, label }]. */
export const useSaranPlan = (diagnosa, region, clinicId, aktif) => {
  const [grup, setGrup] = useState(null);
  const kunci = JSON.stringify([clinicId, diagnosa, region || null]);
  useEffect(() => {
    if (!aktif || !diagnosa.length) return undefined;
    let alive = true;
    setGrup(cache.get(kunci) || null);
    if (cache.has(kunci)) return undefined;
    Promise.all(diagnosa.map(async (d) => ({ label: d.label, ...(await ambilSaran({ ...d, region, clinicId })) })))
      .then((hasil) => { cache.set(kunci, hasil); if (alive) setGrup(hasil); })
      .catch(() => { if (alive) setGrup([]); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci, aktif]);
  return diagnosa.length ? grup : [];
};
