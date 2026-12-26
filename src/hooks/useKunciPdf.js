import { useCallback, useEffect, useState } from 'react';
import { bacaKunciPdf } from '@/lib/laporanTerapi/kirim';

/** Kunci PDF per SOAP: { [record_id]: alasan | null }; belum ada di hasil = belum termuat. Oke datang dari Telegram, jadi dibaca ulang tiap 30 detik. */
export const useKunciPdf = (recordIds) => {
  const kunciIds = recordIds.join(',');
  const [peta, setPeta] = useState({});
  const muat = useCallback(async () => {
    const hasil = await bacaKunciPdf(kunciIds.split(','));
    setPeta(hasil);
    return hasil;
  }, [kunciIds]);
  useEffect(() => {
    if (!kunciIds) return undefined;
    const coba = () => muat().catch((err) => console.warn('[useKunciPdf]', err));
    coba();
    const jeda = setInterval(() => { if (!document.hidden) coba(); }, 30000);
    return () => clearInterval(jeda);
  }, [kunciIds, muat]);
  return peta;
};
