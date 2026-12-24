import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { portalApi } from '@/lib/patientPortal';

export * from '../design-preview/data';

// Data portal dibaca lewat portalApi yang sama dengan portal pasien. Tiap kunci dimuat saat tab yang memakainya dibuka.
// Chat sengaja tidak dimuat otomatis: server menandai pesan terapis sudah dibaca begitu daftarnya diambil.
export const useData = (session, onInvalid, api) => {
  const [data, setData] = useState({}), [status, setStatus] = useState({}); const hidup = useRef(true);
  useEffect(() => { hidup.current = true; return () => { hidup.current = false; }; }, []);
  const baca = useMemo(() => ({
    home: api.home, features: api.features, progress: api.progress, goals: api.goals, program: api.program, feedback: api.listFeedback, messages: api.listMessages,
    postop: (s) => Promise.all([api.postop(s), api.phase(s).catch(() => null)]).then(([p, f]) => (p ? { ...p, phase_info: f } : null)),
    booking: (s) => Promise.all([api.bookingOptions(s), api.bookingSlots(s, 14)]).then(([opsi, slot]) => ({ opsi, slot: slot || [] })),
  }), [api]);
  const muat = useCallback((...kunci) => Promise.all(kunci.map(async (k) => {
    setStatus((s) => (s[k] === 'siap' ? s : { ...s, [k]: 'muat' }));
    try { const v = await baca[k](session); if (hidup.current) { setData((d) => ({ ...d, [k]: v })); setStatus((s) => ({ ...s, [k]: 'siap' })); } }
    catch (e) { if (!hidup.current) return; if (e.sessionInvalid) onInvalid(); else setStatus((s) => (s[k] === 'siap' ? s : { ...s, [k]: 'gagal' })); }
  })), [baca, session, onInvalid]);
  return { data, status, muat, setData };
};

// Mode coba: semua data asli dibaca, tetapi tidak satu pun aksi dikirim ke server.
export const apiCoba = (api = portalApi) => ({
  ...api, coba: true,
  logExercise: async () => null, submitFeedback: async () => null, sendMessage: async () => null,
  book: async (s, therapistId, date, time) => ({ appointment_date: new Date(`${date}T${time}`).toISOString(), therapist: therapistId }),
});
export const TAG = ['Nyeri saat berjalan', 'Kaku pagi hari', 'Bengkak', 'Nyeri naik tangga', 'Terasa lemah', 'Sulit tidur'];
export const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const hariIni = (d) => new Date(d).toDateString() === new Date().toDateString();
export const panggil = (n) => String(n || '').split(',')[0].replace(/^Ft\.?\s*/i, '').trim().split(/\s+/)[0] || 'terapis';

// Edukasi SOAP berupa daftar -> kelompok; bukan daftar = tampil apa adanya. Aturan sama dengan PatientPortalPage.
const PENANDA = /^\s*[-•*]\s+/;
export const urai = (teks) => {
  const baris = String(teks || '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!baris.some((l) => PENANDA.test(l))) return null;
  const g = { lakukan: [], hindari: [], hubungi: [] };
  baris.map((l) => l.replace(PENANDA, '')).forEach((l) => {
    if (/^(informasikan|segera|hubungi)\b/i.test(l) || /kesemutan|kelemahan/i.test(l)) g.hubungi.push(l);
    else if (/^hindari\b/i.test(l)) g.hindari.push(l); else g.lakukan.push(l);
  });
  return g;
};
