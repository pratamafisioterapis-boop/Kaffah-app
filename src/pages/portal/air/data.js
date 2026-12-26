import { freqLabel } from '@/lib/exerciseFreq';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadDraft, loadSession, portalApi, saveDraft } from '@/lib/patientPortal';
import { clinicToday, clinicWallToDate, clinicYmd } from '@/lib/clinicTime';
import { PHASES } from '../design-preview/data';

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
    try { const v = await baca[k](session); if (hidup.current) { setData((d) => ({ ...d, [k]: v, ...(k === 'messages' && d.home ? { home: { ...d.home, unread_messages: 0 } } : {}) })); setStatus((s) => ({ ...s, [k]: 'siap' })); } }
    catch (e) { if (!hidup.current) return; if (e.sessionInvalid) onInvalid(); else setStatus((s) => (s[k] === 'siap' ? s : { ...s, [k]: 'gagal' })); }
  })), [baca, session, onInvalid]);
  return { data, status, muat, setData };
};

// Mode coba: semua data asli dibaca, tetapi tidak satu pun aksi dikirim ke server.
export const apiCoba = (api = portalApi) => ({
  ...api, coba: true,
  logExercise: async () => null, submitFeedback: async () => null, sendMessage: async () => null,
  book: async (s, therapistId, date, time) => ({ appointment_date: clinicWallToDate(date, time).toISOString(), therapist: therapistId }),
});
// Isian yang belum terkirim tersimpan di perangkat (per tautan), jadi tidak hilang saat halaman dimuat ulang.
export const useDraf = (token, nama, awal) => {
  const [v, setV] = useState(() => loadDraft(token, nama, awal) ?? awal);
  useEffect(() => { saveDraft(token, nama, v); }, [token, nama, v]);
  return [v, setV];
};
// Penolakan dari aturan server (mis. "Slot ini sudah terisi") ditampilkan apa adanya; gangguan lain memakai cadangan.
export const alasan = (e, cadangan) => (/^(P0|22|42501)/.test(e?.code || '') && e.message ? e.message : cadangan);

// Tautan video, sampul, dan ilustrasi. Tautan bertanda tangan berlaku 1 jam: ulang(id) meminta yang baru saat pemutaran gagal.
// Tautan yang sama diingat di perangkat 50 menit: membuka portal lagi tidak menunggu server, dan berkas yang sudah diunduh dipakai ulang
// dari cache browser. Terhapus bersama sesi (clearSession); hanya disimpan bila sesi pasien memang tersimpan.
const UMUR_MEDIA = 50 * 60000;
const ingatan = (token) => Object.fromEntries(Object.entries(loadDraft(token, 'media', null) || {}).filter(([, x]) => Date.now() - x?.at < UMUR_MEDIA));
export const useMedia = (token, session, items, api) => {
  const [m, setM] = useState({ urls: {}, posters: {}, images: {} }), diminta = useRef(new Set()), terakhir = useRef({});
  const ingat = useCallback((baru) => { if (!api.coba && loadSession(token) === session) saveDraft(token, 'media', { ...ingatan(token), ...baru }); }, [token, session, api]);
  const url = useCallback((id, u) => setM((x) => ({ ...x, urls: { ...x.urls, [id]: u } })), []);
  const satu = useCallback((id) => (api.videoUrl ? api.videoUrl(session, id) : Promise.reject(new Error('tidak ada'))).then((u) => url(id, u)).catch(() => url(id, null)), [api, session, url]);
  const ulang = useCallback((id) => {
    if (Date.now() - (terakhir.current[id] || 0) < 60000) { url(id, null); return; } // tautan baru pun gagal: jangan diulang terus
    terakhir.current[id] = Date.now(); if (ingatan(token)[id]) ingat({ [id]: null }); satu(id);
  }, [satu, url, token, ingat]);
  useEffect(() => {
    const perlu = (items || []).filter((i) => (i.has_video || i.has_illustration) && !diminta.current.has(i.exercise_id)); if (!perlu.length) return;
    perlu.forEach((i) => diminta.current.add(i.exercise_id));
    const pasang = (daftar, r) => {
      const isi = (f) => Object.fromEntries(daftar.map((id) => [id, f(id)]));
      setM((x) => ({
        urls: { ...x.urls, ...isi((id) => r[id]?.url ?? null) }, posters: { ...x.posters, ...isi((id) => r[id]?.poster ?? null) },
        images: { ...x.images, ...isi((id) => (r[id]?.images?.length ? r[id].images : r[id]?.image ? [{ step_number: 1, url: r[id].image }] : [])) },
      }));
    };
    const lama = api.coba ? {} : ingatan(token), ada = (i) => { const x = lama[i.exercise_id]; return !!x && (i.has_video ? !!x.url : !!(x.images?.length || x.image)); };
    const siap = perlu.filter(ada).map((i) => i.exercise_id); if (siap.length) pasang(siap, lama);
    const ids = perlu.filter((i) => !ada(i)).map((i) => i.exercise_id); if (!ids.length) return;
    const isi = (f) => Object.fromEntries(ids.map((id) => [id, f(id)]));
    api.videoUrls(session, ids).then((r) => {
      pasang(ids, r); const at = Date.now(); ingat(Object.fromEntries(ids.filter((id) => r[id]).map((id) => [id, { ...r[id], at }])));
    }).catch(() => { setM((x) => ({ ...x, posters: { ...x.posters, ...isi(() => null) }, images: { ...x.images, ...isi(() => []) } })); ids.forEach(satu); });
  }, [items, token, session, api, satu, ingat]);
  return useMemo(() => ({ ...m, ulang }), [m, ulang]);
};
export const TAG = ['Nyeri saat berjalan', 'Kaku pagi hari', 'Bengkak', 'Nyeri naik tangga', 'Terasa lemah', 'Sulit tidur'];
// Pilihan keluhan dan contoh cerita mengikuti ukuran utama (ukuranUtama.js); nyeri memakai TAG.
const TAG_LAIN = {
  sesak: ['Batuk', 'Banyak dahak', 'Sesak saat berjalan', 'Sesak saat berbaring', 'Cepat lelah', 'Sulit tidur'],
  pusing: ['Pusing saat bangun', 'Sempoyongan', 'Mual', 'Telinga berdenging', 'Hampir jatuh', 'Sulit tidur'],
  kesemutan: ['Baal', 'Kesemutan malam hari', 'Genggaman lemah', 'Barang mudah jatuh', 'Terasa terbakar', 'Sulit tidur'],
  kedutan: ['Mata sering menutup', 'Mata berair', 'Sulit membaca', 'Bertambah saat tegang', 'Sulit tidur'],
  lelah: ['Cepat lelah', 'Badan lemas', 'Sulit konsentrasi', 'Pegal', 'Sulit tidur'],
  wajah: ['Mata sulit menutup', 'Mata kering atau berair', 'Minum menetes', 'Bicara kurang jelas', 'Wajah terasa kaku', 'Nyeri belakang telinga'],
  aktivitas: ['Terasa lemah', 'Kaku', 'Cepat lelah', 'Bengkak', 'Nyeri', 'Hampir jatuh', 'Sulit tidur'],
};
const CERITA = { nyeri: 'nyeri setelah menyetir 1 jam', sesak: 'sesak setelah naik tangga', pusing: 'pusing saat menoleh ke kanan', kesemutan: 'jari kesemutan saat mengetik', kedutan: 'berkedut lebih sering saat lelah', lelah: 'lelah setelah berjalan 10 menit', wajah: 'mata perih saat bangun tidur', aktivitas: 'sudah bisa berjalan ke kamar mandi' };
/** Dua diagnosa: empat pilihan dari masing-masing. */
export const pilihanKeluhan = (ukuran) => [...new Set(ukuran.flatMap((u) => (TAG_LAIN[u.kunci] || TAG).slice(0, ukuran.length > 1 ? 4 : undefined)))];
export const contohCerita = (ukuran) => CERITA[ukuran[0]?.kunci] || CERITA.nyeri;
/** Fase pertama hanya menyebut nyeri bila nyeri memang ukuran utamanya. */
export const fasePemulihan = (ukuran) => (ukuran.some((u) => u.kunci === 'nyeri') ? PHASES : [['Kurangi keluhan', 'Keluhan berkurang dan gerak terasa aman'], ...PHASES.slice(1)]);
export const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const hariIni = (d) => clinicYmd(d) === clinicToday();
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

// Latihan yang dihitung hari ini: yang dijadwalkan, ditambah yang tetap dikerjakan. Server lama tidak mengirim due_today.
export const untukHariIni = (program) => (program || []).filter((e) => e.due_today !== false || e.done_today);
export const takaran = (e) => [e.dose, freqLabel(e.freq)].filter(Boolean).join(' · ');
