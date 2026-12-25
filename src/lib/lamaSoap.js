// Lama pengisian SOAP: detik saat form terlihat dan dipakai. Jeda tanpa sentuhan lebih dari 60 detik tidak dihitung.
import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/customSupabaseClient';

const LANGKAH = 5, DIAM = 60;

/** Ref { detik, mulai }. detik diteruskan dari draf lewat ref yang sama bila isian dipulihkan. */
export const useLamaSoap = (aktif) => {
  const ref = useRef({ detik: 0, mulai: new Date().toISOString() });
  useEffect(() => {
    if (!aktif) return undefined;
    let sentuh = Date.now();
    const catat = () => { sentuh = Date.now(); };
    const acara = ['pointerdown', 'keydown', 'input', 'scroll'];
    acara.forEach((a) => document.addEventListener(a, catat, { passive: true, capture: true }));
    const t = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - sentuh < DIAM * 1000) ref.current.detik += LANGKAH;
    }, LANGKAH * 1000);
    return () => { clearInterval(t); acara.forEach((a) => document.removeEventListener(a, catat, { capture: true })); };
  }, [aktif]);
  return ref;
};

/** Tidak pernah menggagalkan simpan SOAP: kegagalan mencatat diabaikan. */
export const simpanLamaSoap = async ({ recordId, clinicId, jenis, lama }) => {
  if (!recordId || !clinicId) return;
  try {
    await supabase.from('soap_fill_times').insert({
      medical_record_id: recordId, clinic_id: clinicId, visit_kind: jenis, opened_at: lama.mulai, active_seconds: Math.min(86400, Math.round(lama.detik)),
    });
  } catch { /* hanya catatan */ }
};
