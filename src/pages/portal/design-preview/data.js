import { useCallback, useEffect, useRef, useState } from 'react';
import { portalApi } from '@/lib/patientPortal';
import { clinicToday, clinicYmd, getClinicTimezone } from '@/lib/clinicTime';

// Lapisan data pratinjau desain. TIDAK ada data karangan: semuanya dibaca lewat portalApi yang sama
// dengan PatientPortalPage produksi (RPC portal_* dengan sesi pasien yang sah). Hanya fungsi BACA yang dipanggil
// di sini; semua aksi tulis ada di DesignPreviewPage.jsx dan secara bawaan hanya disimulasikan di memori.

export const SOURCES = {
  home: { fn: 'portal_get_home', label: 'Beranda pasien' },
  features: { fn: 'portal_get_features', label: 'Fitur klinik' },
  progress: { fn: 'portal_get_progress', label: 'Progres & riwayat sesi' },
  goals: { fn: 'portal_get_goals', label: 'Target terapi' },
  postop: { fn: 'portal_get_postop', label: 'Pemulihan & pengukuran' },
  phase: { fn: 'portal_get_phase', label: 'Fase pemulihan' },
  program: { fn: 'portal_get_program', label: 'Program latihan' },
  feedback: { fn: 'portal_list_feedback', label: 'Laporan keluhan' },
  messages: { fn: 'portal_list_messages', label: 'Chat terapis' },
  bookingOptions: { fn: 'portal_get_booking_options', label: 'Opsi terapis booking' },
  bookingSlots: { fn: 'portal_get_booking_slots', label: 'Slot booking 14 hari' },
  media: { fn: 'portal-exercise-video (Edge)', label: 'Video & ilustrasi latihan' },
};

const isEmpty = (v) => v == null || (Array.isArray(v) && v.length === 0);

// status: loading | ok | empty | error
export const usePreviewData = (session, onInvalid, api = portalApi) => {
  const [data, setData] = useState({});
  const [status, setStatus] = useState({});
  const [errors, setErrors] = useState({});
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const track = useCallback(async (key, promise) => {
    setStatus((s) => ({ ...s, [key]: 'loading' }));
    try {
      const v = await promise;
      if (!alive.current) return;
      setData((d) => ({ ...d, [key]: v }));
      setStatus((s) => ({ ...s, [key]: isEmpty(v) ? 'empty' : 'ok' }));
      setErrors((e) => ({ ...e, [key]: null }));
    } catch (e) {
      if (!alive.current) return;
      if (e.sessionInvalid) { onInvalid?.(); return; }
      setStatus((s) => ({ ...s, [key]: 'error' }));
      setErrors((x) => ({ ...x, [key]: e.message }));
    }
  }, [onInvalid]);

  const loaders = useCallback((s) => ({
    home: () => api.home(s),
    features: () => api.features(s),
    progress: () => api.progress(s),
    goals: () => api.goals(s),
    // Opsional, sama seperti produksi: fase gagal tidak boleh merusak pengukuran.
    postop: () => Promise.all([api.postop(s), api.phase(s).catch(() => null)])
      .then(([p, ph]) => (p ? { ...p, phase_info: ph } : p)),
    program: () => api.program(s),
    feedback: () => api.listFeedback(s),
    messages: () => api.listMessages(s),
    bookingOptions: () => api.bookingOptions(s),
    bookingSlots: () => api.bookingSlots(s, 14),
  }), [api]);

  const reload = useCallback((keys) => {
    if (!session) return Promise.resolve();
    const l = loaders(session);
    const list = keys ? [].concat(keys) : Object.keys(l);
    return Promise.all(list.map((k) => track(k, l[k]())));
  }, [session, loaders, track]);

  useEffect(() => { if (session) reload(); }, [session, reload]);
  return { data, status, errors, reload };
};

// Tautan video / sampul / ilustrasi (sama dengan useVideoUrls produksi, hanya baca).
export const useExerciseMedia = (session, items, api = portalApi) => {
  const [media, setMedia] = useState({ urls: {}, posters: {}, images: {}, state: 'idle' });
  const asked = useRef(new Set());
  useEffect(() => {
    if (!session || !items?.length) return;
    const ids = items.filter((i) => (i.has_video || i.has_illustration) && !asked.current.has(i.exercise_id)).map((i) => i.exercise_id);
    if (!ids.length) return;
    ids.forEach((id) => asked.current.add(id));
    setMedia((m) => ({ ...m, state: 'loading' }));
    api.videoUrls(session, ids).then((res) => {
      setMedia((m) => ({
        state: 'ok',
        urls: { ...m.urls, ...Object.fromEntries(ids.map((id) => [id, res[id]?.url ?? null])) },
        posters: { ...m.posters, ...Object.fromEntries(ids.map((id) => [id, res[id]?.poster ?? null])) },
        images: { ...m.images, ...Object.fromEntries(ids.map((id) => [id, res[id]?.images?.length ? res[id].images : res[id]?.image ? [{ step_number: 1, url: res[id].image }] : []])) },
      }));
    }).catch(() => {
      setMedia((m) => ({
        state: 'error',
        urls: { ...m.urls, ...Object.fromEntries(ids.map((id) => [id, null])) },
        posters: { ...m.posters, ...Object.fromEntries(ids.map((id) => [id, null])) },
        images: { ...m.images, ...Object.fromEntries(ids.map((id) => [id, []])) },
      }));
    });
  }, [session, items, api]);
  return media;
};

// ---------------------------------------------------------------- Helper tampilan (logika sama dengan portal produksi)
// Jam dan tanggal menurut zona klinik, bukan zona HP pasien. Tanggal saja dikirim sebagai 'yyyy-MM-dd' (tanpa T00:00:00).
export const fmtDate = (d, opts = { day: 'numeric', month: 'short' }) => new Date(d).toLocaleDateString('id-ID', { ...opts, timeZone: getClinicTimezone() });
export const fmtTime = (d) => new Date(d).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: getClinicTimezone() }).replace(':', '.');
export const dotTime = (t) => String(t || '').replace(':', '.');
export const dayOf = (iso) => new Date(`${iso}T00:00:00`);
export const shortName = (n) => String(n || '').split(',')[0].trim();
export const initials = (n) => (n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export const greeting = () => {
  const h = new Date().getHours();
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
};
export const daysUntil = (d) => {
  const n = Math.round((new Date(clinicYmd(d)) - new Date(clinicToday())) / 86400000);
  return n <= 0 ? 'hari ini' : n === 1 ? 'besok' : `${n} hari lagi`;
};
export const toSteps = (t) => {
  const lines = String(t || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const parts = lines.length > 1 ? lines : String(t || '').split(/(?<=[.!?])\s+(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts.map((x) => x.replace(/^\d+[.)]\s*/, '')) : null;
};
export const fmtVal = (n) => (n == null ? '-' : Number(Number(n).toFixed(1)).toString());

// Empat fase: ditentukan dari rata-rata progres target terapi (identik dengan PatientPortalPage.journeyOf).
export const PHASES = [
  ['Redakan nyeri', 'Nyeri berkurang dan gerak terasa aman'],
  ['Pulihkan gerak', 'Gerak sehari-hari kembali lancar'],
  ['Bangun kekuatan', 'Otot penopang dikuatkan untuk aktivitas lebih berat'],
  ['Kembali aktif', 'Target utama tercapai, kembali beraktivitas penuh'],
];
const PHASE_CUTS = [0, 25, 50, 80, 100];
export const journeyOf = (goals) => {
  if (!goals?.length) return null;
  const avg = goals.reduce((a, g) => a + (g.progress || 0), 0) / goals.length;
  if (avg >= 100) return { idx: 3, pct: 100, avg: 100, done: true };
  const idx = Math.min(3, PHASE_CUTS.findIndex((c, k) => avg < PHASE_CUTS[k + 1]));
  const pct = Math.round(((avg - PHASE_CUTS[idx]) / (PHASE_CUTS[idx + 1] - PHASE_CUTS[idx])) * 100);
  return { idx, pct, avg: Math.round(avg), done: false };
};

// Pengelompokan pengukuran dari portal_get_postop. Tidak ada kolom "jenis"; dikelompokkan dari nama/satuan.
export const classifyMeasure = (m) => {
  const t = `${m.code || ''} ${m.name || ''}`.toLowerCase();
  const u = String(m.unit || '').toLowerCase();
  if (/kekuat|strength|\bmmt\b|grip|genggam|force|\blsi\b|\botot\b|hop/.test(t) || ['kg', 'n', 'lbs', 'lb'].includes(u)) return 'strength';
  if (/\brom\b|fleksi|flexion|ekstensi|extension|abduksi|abduction|rotasi|rotation|lingkup|range|dorsi|plantar/.test(t) || u.includes('°') || u.startsWith('deg') || u === 'derajat') return 'rom';
  return 'other';
};

export const buildNotifications = (data, doneToday) => {
  const out = [];
  const h = data.home;
  if (!h) return out;
  if (h.unread_messages > 0) out.push({ id: 'msg', icon: 'chat', tone: 'blue', title: `${h.unread_messages} pesan baru dari terapis`, text: 'Buka Chat untuk membaca balasan.', go: 'chat' });
  if (h.next_appointment) out.push({ id: 'appt', icon: 'calendar', tone: 'blue', title: `Sesi berikutnya ${daysUntil(h.next_appointment.appointment_date)}`, text: `${fmtDate(h.next_appointment.appointment_date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${fmtTime(h.next_appointment.appointment_date)}`, go: 'home' });
  const left = (h.program_total || 0) - doneToday;
  if (h.program_total > 0 && left > 0) out.push({ id: 'ex', icon: 'dumbbell', tone: 'teal', title: `Sisa ${left} latihan hari ini`, text: 'Lanjutkan program dari terapis Anda.', go: 'program' });
  if (h.latest_note) out.push({ id: 'note', icon: 'note', tone: 'warm', title: 'Catatan dari terapis', text: h.latest_note, go: 'home' });
  if (h.latest_education) out.push({ id: 'edu', icon: 'book', tone: 'teal', title: 'Panduan di rumah tersedia', text: 'Edukasi dari SOAP terbaru terapis.', go: 'education' });
  return out;
};
