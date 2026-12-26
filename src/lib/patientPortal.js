import { createClient } from '@supabase/supabase-js';
import { supabase, supabaseUrl, supabaseAnonKey } from '@/lib/customSupabaseClient';

// Klien khusus pasien: selalu berperan anon, tanpa sesi. Fungsi portal untuk pasien hanya diberi izin ke anon;
// bila browser yang sama masih menyimpan login staf (mis. terapis menguji portal), klien utama mengirim peran
// authenticated dan ditolak "permission denied". Fungsi kelola tautan (staf) tetap memakai klien utama.
const portalClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'portal-anon' },
});
import { APP_DOMAIN, PUBLIC_DOMAIN } from '@/lib/domainRouting';
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';

// Portal pasien Clinara. Sisi staf memakai sesi login biasa; sisi pasien tidak
// login dan memanggil fungsi portal_* dengan token sesi dari portal_verify.
// Skema dan RPC: supabase/manual/9_portal_pasien_clinara.sql

// ---- Tautan (staf) -------------------------------------------------------

// Tautan pasien dibuat di domain klinik sendiri (bukan clinara.id): pasien yang membuka tautan di HP
// yang punya aplikasi Clinara terpasang akan melihat splash Clinara. Urutan: custom domain terverifikasi,
// subdomain klinik (xxx.clinara.id). Domain publik Kaffah HANYA untuk klinik Kaffah; klinik lain tanpa
// domain sendiri memakai domain aplikasi (clinara.id), tidak pernah kaffahphysio.id. Di dev/preview memakai origin.
export const portalBaseUrl = (clinic) => {
  const { hostname, origin } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.vercel.app')) return origin;
  if (clinic?.custom_domain && clinic.custom_domain_status === 'verified') return `https://${clinic.custom_domain}`;
  if (clinic?.subdomain) return `https://${clinic.subdomain}.${APP_DOMAIN}`;
  if (clinic?.id === KAFFAH_CLINIC_ID) return `https://${PUBLIC_DOMAIN}`;
  return `https://${APP_DOMAIN}`;
};

export const buildPortalUrl = (token, clinic) => `${portalBaseUrl(clinic)}/p/${token}`;

// Normalisasi nomor ke format wa.me (62...). Kosong jika tidak ada angka.
export const toWhatsAppNumber = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
};

// Salam menurut jam kirim di zona waktu perangkat tempat akun login (WIB/WITA/WIT mengikuti lokasi admin).
export const greetingByHour = (date = new Date()) => {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
};

// Nama panggilan di database sudah memuat sapaan (mis. "Bapak Mukhtar"), jadi dipakai apa adanya.
// Jika kosong, pakai nama lengkap.
export const patientDisplayName = (patient) =>
  String(patient?.nickname || '').trim() || String(patient?.full_name || '').trim();

// Sapaan = kata pertama nama panggilan bila berupa sapaan umum (Bapak, Ibu, Mas, Mba, Kak, ...).
// Tanpa sapaan yang dikenali (atau memakai nama lengkap), pakai "Anda".
const HONORIFICS = ['bapak', 'pak', 'ibu', 'bu', 'mas', 'mba', 'mbak', 'kak', 'ka', 'kakak', 'abang', 'bang', 'dek', 'adik', 'om', 'tante'];

export const extractHonorific = (nickname) => {
  const first = String(nickname || '').trim().split(/\s+/)[0] || '';
  const word = first.replace(/[.,]+$/, '');
  if (!HONORIFICS.includes(word.toLowerCase())) return null;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
};

// Kalimat dipecah pendek (satu ide per baris) supaya rapi di balon chat HP yang sempit.
// Kaffah memakai teks pendek yang disetujui pemiliknya; klinik lain tetap memakai teks panjang.
export const buildWhatsAppMessage = ({ clinicId, patientName, honorific, clinicName, url, now }) => {
  const clinic = clinicName || 'klinik kami';
  const you = honorific || 'Anda';
  if (clinicId === KAFFAH_CLINIC_ID) {
    return [
      `Selamat ${greetingByHour(now)}, ${patientName} 🙏`,
      '',
      `Perkembangan terapi dan latihan rumah ${you} bisa dilihat di sini:`,
      url,
      '',
      `Masuknya pakai tanggal lahir ${you} (DD-MM-YYYY). Kalau ada keluhan setelah sesi, kabari kami ya.`,
      '',
      `*${clinic}*`,
    ].join('\n');
  }
  return [
    `Selamat ${greetingByHour(now)}, ${patientName} 🙏`,
    '',
    `Terima kasih telah mempercayakan proses pemulihan Anda kepada *${clinic}*.`,
    '',
    'Kami berkomitmen memberikan pelayanan terbaik, tidak hanya saat sesi terapi, tetapi juga setelahnya.',
    '',
    `Melalui halaman khusus ini, ${you} dapat:`,
    '- memantau perkembangan terapi',
    '- melihat *home program* (latihan mandiri di rumah)',
    '',
    `🔗 ${url}`,
    '',
    '*Cara masuk:*',
    '1. Buka tautan di atas',
    `2. Masukkan tanggal lahir ${you} (DD-MM-YYYY)`,
    '',
    `Jika ada pertanyaan atau keluhan setelah sesi, jangan ragu menghubungi kami. Semoga ${you} lekas pulih dan sehat selalu.`,
    '',
    'Hormat kami,',
    `*${clinic}*`,
  ].join('\n');
};

// Pakai api.whatsapp.com/send langsung, bukan wa.me: wa.me hanya mengalihkan ke alamat ini dan
// pada pengalihan itu emoji di sebagian WhatsApp (mis. Desktop) berubah menjadi "�".
export const buildWhatsAppLink = ({ clinicId, phone, patientName, honorific, clinicName, url, now }) => {
  const text = buildWhatsAppMessage({ clinicId, patientName, honorific, clinicName, url, now });
  const number = toWhatsAppNumber(phone);
  return `https://api.whatsapp.com/send?${number ? `phone=${number}&` : ''}text=${encodeURIComponent(text)}`;
};

export const getLiveLink = async (patientId) => {
  const { data, error } = await supabase
    .from('patient_portal_links')
    .select('id, status, failed_attempts, last_opened_at, sent_at, sent_via, created_at, expires_at')
    .eq('patient_id', patientId)
    .neq('status', 'revoked')
    .maybeSingle();
  if (error) throw error;
  return data;
};

export const createLink = async (patientId) => {
  const { data, error } = await supabase.rpc('portal_create_link', { p_patient_id: patientId });
  if (error) throw error;
  return data; // { link_id, token, patient_name, phone, expires_at }
};

// Token tautan yang masih hidup untuk dikirim ulang; null untuk tautan lama yang tokennya tidak tersimpan.
export const getLinkToken = async (linkId) => {
  const { data, error } = await supabase.rpc('portal_get_link_token', { p_link_id: linkId });
  if (error) throw error;
  return data || null;
};

export const setLinkStatus =async (linkId, status) => {
  const { error } = await supabase.rpc('portal_set_link_status', { p_link_id: linkId, p_status: status });
  if (error) throw error;
};

export const markLinkSent = async (linkId, via = 'whatsapp') => {
  const { error } = await supabase.rpc('portal_mark_link_sent', { p_link_id: linkId, p_via: via });
  if (error) throw error;
};

// Barcode portal untuk dipindai pasien di depan terapis. Pasien yang belum punya tautan langsung dibuatkan; tautan yang
// terkunci, dinonaktifkan, atau perlu diganti hanya dilaporkan, supaya tautan yang sudah dipegang pasien tidak mati diam-diam.
// Hasil: { status: 'siap' | 'tanpaLahir' | 'locked' | 'disabled' | 'perluBaru', url, linkId }.
const siapkanBarcode = async (patientId, buatBaru) => {
  const { data: pasien, error } = await supabase.from('patients')
    .select('birth_date, clinics:clinic_id(id, subdomain, custom_domain, custom_domain_status)').eq('id', patientId).maybeSingle();
  if (error) throw error;
  // Tanpa data klinik alamatnya bisa salah domain, jadi lebih baik gagal daripada menampilkan barcode yang keliru.
  if (!pasien?.clinics) throw new Error('Data pasien tidak ditemukan.');
  if (!pasien.birth_date) return { status: 'tanpaLahir' };
  const link = await getLiveLink(patientId);
  if (!link || buatBaru) {
    const baru = await createLink(patientId);
    return { status: 'siap', url: buildPortalUrl(baru.token, pasien.clinics), linkId: baru.link_id };
  }
  if (link.status !== 'active') return { status: link.status, linkId: link.id };
  const habis = link.expires_at && new Date(link.expires_at).getTime() <= Date.now();
  const token = habis ? null : await getLinkToken(link.id);
  if (!token) return { status: 'perluBaru', linkId: link.id };
  return { status: 'siap', url: buildPortalUrl(token, pasien.clinics), linkId: link.id };
};

// Satu pasien satu permintaan: dua permintaan bersamaan bisa membuat dua tautan, dan yang tampil justru yang sudah mati.
const barcodeBerjalan = new Map();
export const ambilBarcodePortal = (patientId, { buatBaru = false } = {}) => {
  const ada = barcodeBerjalan.get(patientId);
  if (ada) return ada;
  const janji = siapkanBarcode(patientId, buatBaru).finally(() => barcodeBerjalan.delete(patientId));
  barcodeBerjalan.set(patientId, janji);
  return janji;
};

// QR dibuat di browser; tautannya tidak dikirim ke layanan luar.
export const gambarQr = async (url) => {
  const m = await import('qrcode');
  return (m.default || m).toDataURL(url, { width: 640, margin: 2, errorCorrectionLevel: 'M' });
};

// ---- Pasien (tanpa login) ------------------------------------------------

const sessionKey = (token) => `clinara-portal:${token}`;

export const loadSession = (token) => {
  try { return window.localStorage.getItem(sessionKey(token)); } catch { return null; }
};
export const saveSession = (token, session) => {
  try { window.localStorage.setItem(sessionKey(token), session); } catch { /* mode privat: sesi tidak tersimpan */ }
};
// Keluar/sesi berakhir: hapus sesi beserta draf dan tab terakhir milik tautan ini (bisa berisi keluhan pasien).
export const clearSession = (token) => {
  try {
    const ls = window.localStorage;
    Object.keys(ls).filter((k) => k === sessionKey(token) || k.startsWith(`${sessionKey(token)}:`)).forEach((k) => ls.removeItem(k));
    if (ls.getItem(LAST_KEY) === token) ls.removeItem(LAST_KEY);
  } catch { /* abaikan */ }
};

// Tautan portal yang terakhir dibuka di perangkat ini. Aplikasi Clinara umum (start_url /login) yang dibuka di HP pasien
// tanpa login staf memakainya untuk langsung masuk ke portal, bukan ke halaman login.
const LAST_KEY = 'clinara-portal-last';
const LAST_TS_KEY = 'clinara-portal-last-ts';
const STAFF_TS_KEY = 'clinara-staff-ts';
export const rememberPortal = (token) => {
  try { window.localStorage.setItem(LAST_KEY, token); window.localStorage.setItem(LAST_TS_KEY, String(Date.now())); } catch { /* abaikan */ }
};
// Tandai bahwa perangkat ini dipakai staf (login/dashboard), supaya perangkat staf tidak dilempar ke portal pasien.
export const markStaffUse = () => { try { window.localStorage.setItem(STAFF_TS_KEY, String(Date.now())); } catch { /* abaikan */ } };
// Token portal terakhir bila portal dibuka lebih baru daripada pemakaian staf terakhir; selain itu null.
export const lastPortalToken = () => {
  try {
    const ls = window.localStorage;
    const t = ls.getItem(LAST_KEY);
    if (!t || !loadSession(t)) return null;
    if (Number(ls.getItem(LAST_TS_KEY) || 0) <= Number(ls.getItem(STAFF_TS_KEY) || 0)) return null;
    return t;
  } catch { return null; }
};

// Isian yang belum terkirim (form keluhan, chat, catatan booking) dan tab aktif disimpan di perangkat
// supaya tidak hilang saat halaman di-refresh atau aplikasi ditutup. null = hapus.
const draftKey = (token, name) => `${sessionKey(token)}:${name}`;
export const loadDraft = (token, name, fallback) => {
  try {
    const raw = window.localStorage.getItem(draftKey(token, name));
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
};
export const saveDraft = (token, name, value) => {
  try {
    if (value == null) window.localStorage.removeItem(draftKey(token, name));
    else window.localStorage.setItem(draftKey(token, name), JSON.stringify(value));
  } catch { /* mode privat: draf tidak tersimpan */ }
};

const call = async (fn, args) => {
  const { data, error } = await portalClient.rpc(fn, args);
  if (error) {
    const err = new Error(error.message);
    err.code = error.code;
    // 28000 = sesi tidak valid (dinonaktifkan admin atau tautan diganti)
    err.sessionInvalid = error.code === '28000';
    throw err;
  }
  return data;
};

export const portalApi = {
  branding: (token) => call('portal_get_branding', { p_token: token }),
  verify: (token, birthDate) => call('portal_verify', { p_token: token, p_birth_date: birthDate }),
  logout: (session) => call('portal_logout', { p_session: session }),
  // Serah-terima sesi ke aplikasi terpasang (PWA): kode sekali pakai dari sesi yang sedang aktif.
  issueHandoff: (session) => call('portal_issue_handoff', { p_session: session }),
  redeemHandoff: (token, code) => call('portal_redeem_handoff', { p_token: token, p_code: code }),
  home: (session) => call('portal_get_home', { p_session: session }),
  // Fitur yang aktif untuk klinik ini, mis. { booking_enabled }.
  features: (session) => call('portal_get_features', { p_session: session }),
  progress: (session) => call('portal_get_progress', { p_session: session }),
  goals: (session) => call('portal_get_goals', { p_session: session }),
  // Pemulihan pasca operasi (null bila pasien tidak punya episode aktif).
  postop: (session) => call('portal_get_postop', { p_session: session }),
  // Fase pemulihan berjalan: { no, total, label } atau null.
  phase: (session) => call('portal_get_phase', { p_session: session }),
  program: (session) => call('portal_get_program', { p_session: session }),
  // set: { selesai, target } dari mode hitung set (target null = dosis tidak menyebut jumlah set)
  logExercise: (session, exerciseId, done, durationSeconds = null, feedback = null, set = null) =>
    call('portal_log_exercise', {
      p_session: session, p_exercise_id: exerciseId, p_done: done,
      ...(durationSeconds != null ? { p_duration: Math.round(durationSeconds) } : {}),
      ...(feedback?.pain != null ? { p_pain: feedback.pain } : {}),
      ...(feedback?.note ? { p_note: feedback.note } : {}),
      ...(set ? { p_sets: set.selesai, p_sets_target: set.target ?? null } : {}),
    }),
  // Tautan putar bertanda tangan dari Edge Function (cek sesi, fitur klinik, dan program pasien di server).
  videoUrl: async (session, exerciseId) => {
    const { data, error } = await portalClient.functions.invoke('portal-exercise-video', {
      body: { session, exercise_id: exerciseId },
    });
    if (error || !data?.url) throw new Error('Video belum bisa diputar. Coba lagi nanti.');
    return data.url;
  },
  // Semua latihan sekaligus: { [kode]: { url, poster } }. poster null = sampul belum dibuat.
  videoUrls: async (session, exerciseIds) => {
    const items = {};
    const ids = [...new Set(exerciseIds)];
    for (let offset = 0; offset < ids.length; offset += 50) {
      const { data, error } = await portalClient.functions.invoke('portal-exercise-video', {
        body: { session, exercise_ids: ids.slice(offset, offset + 50) },
      });
      if (error || !data?.items) throw new Error('Media latihan belum bisa dimuat. Coba lagi nanti.');
      Object.assign(items, data.items);
    }
    return items;
  },
  submitFeedback: (session, vas, tags, message, ukuran = null) =>
    call('portal_submit_feedback', { p_session: session, p_vas: vas, p_tags: tags, p_message: message, p_ukuran: ukuran }),
  // Portal dibuka, aplikasi dipasang, latihan dimulai (laporan owner, docs/LAPORAN_PORTAL.md).
  catat: (session, jenis, { perangkat = null, cara = null, latihan = null } = {}) =>
    call('portal_catat', { p_session: session, p_jenis: jenis, p_perangkat: perangkat, p_cara: cara, p_exercise_id: latihan }),
  listFeedback: (session) => call('portal_list_feedback', { p_session: session }),
  listMessages: (session) => call('portal_list_messages', { p_session: session }),
  sendMessage: (session, body) => call('portal_send_message', { p_session: session, p_body: body }),
  // Booking jadwal: terapis terakhir lebih dulu, slot kosong 14 hari, lalu pesan slot.
  bookingOptions: (session) => call('portal_get_booking_options', { p_session: session }),
  bookingSlots: (session, days = 14) => call('portal_get_booking_slots', { p_session: session, p_days: days }),
  book: async (session, therapistId, date, time, note) => {
    const res = await call('portal_book_appointment', {
      p_session: session, p_therapist_id: therapistId, p_date: date, p_time: time, p_note: note || null,
    });
    // Notifikasi WhatsApp ke klinik, sama seperti booking online lainnya. Gagal kirim tidak membatalkan booking.
    portalClient.functions
      .invoke('process-booking-whatsapp-now', { body: { appointment_id: res.appointment_id, is_homecare: false, disable_whatsapp: false } })
      .catch(() => {});
    return res;
  },
};

// Satu warna brand (#rrggbb) -> hue 0..360 untuk seluruh palet portal.
export const hexToHue = (hex, fallback = 200) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return fallback;
  const x = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((x * 60 + 360) % 360);
};
