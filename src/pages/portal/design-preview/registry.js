// Daftar halaman pratinjau: nomor mengikuti daftar permintaan (1-21), lalu halaman tambahan dari aplikasi yang ada.
// `nav` = menu utama yang disorot; `sources` = kunci di data.js SOURCES (peta halaman -> sumber data nyata).
export const PAGES = {
  auth: { no: 1, title: 'Login Pasien', screen: 'auth', sources: [] , desc: 'Gerbang tanggal lahir (portal_verify), tampilan baru.' },
  home: { no: 2, title: 'Beranda', screen: 'home', nav: 'home', sources: ['home', 'goals', 'features'] },
  progress: { no: 3, title: 'Progres Pemulihan', short: 'Progres', screen: 'progress', params: { tab: 'ringkasan' }, nav: 'progress', sources: ['progress', 'goals', 'postop'] },
  pain: { no: 4, title: 'Grafik Nyeri', screen: 'progress', params: { tab: 'nyeri' }, nav: 'progress', sources: ['progress', 'feedback'] },
  rom: { no: 5, title: 'ROM Progress', short: 'ROM', screen: 'progress', params: { tab: 'rom' }, nav: 'progress', sources: ['postop'] },
  strength: { no: 6, title: 'Muscle Strength Progress', short: 'Kekuatan Otot', screen: 'progress', params: { tab: 'kekuatan' }, nav: 'progress', sources: ['postop'] },
  sessions: { no: 7, title: 'Riwayat Sesi Terapi', short: 'Riwayat Sesi', screen: 'progress', params: { tab: 'sesi' }, nav: 'progress', sources: ['progress'] },
  diagnosis: { no: 8, title: 'Riwayat Diagnosis', short: 'Diagnosis', screen: 'progress', params: { tab: 'diagnosis' }, nav: 'progress', sources: ['progress'] },
  program: { no: 9, title: 'Program Latihan', screen: 'program', nav: 'program', sources: ['program', 'media'] },
  exercise: { no: 10, title: 'Detail Latihan', screen: 'exercise', nav: 'program', sources: ['program', 'media'] },
  video: { no: 11, title: 'Video / Demonstrasi Latihan', short: 'Video Latihan', screen: 'video', nav: 'program', sources: ['program', 'media'] },
  timer: { no: 12, title: 'Timer Latihan', screen: 'timer', nav: 'program', sources: ['program', 'media'] },
  feedback: { no: 13, title: 'Feedback Setelah Latihan', short: 'Selesai Latihan', screen: 'feedback', nav: 'program', sources: ['program'] },
  complaint: { no: 14, title: 'Keluhan / Symptom Tracker', short: 'Keluhan', screen: 'complaint', params: { tab: 'lapor' }, nav: 'complaint', sources: ['feedback'] },
  'complaints-history': { no: 15, title: 'Riwayat Keluhan', screen: 'complaint', params: { tab: 'riwayat' }, nav: 'complaint', sources: ['feedback'] },
  chat: { no: 16, title: 'Chat dengan Fisioterapis', short: 'Chat', screen: 'chat', nav: 'chat', sources: ['messages', 'home'] },
  booking: { no: 17, title: 'Booking Jadwal', screen: 'booking', params: { step: 2 }, nav: 'home', sources: ['bookingOptions', 'bookingSlots', 'features'] },
  therapist: { no: 18, title: 'Pilih Fisioterapis', screen: 'booking', params: { step: 1 }, nav: 'home', sources: ['bookingOptions'] },
  profile: { no: 19, title: 'Profil Pasien', screen: 'profile', nav: 'profile', sources: ['home', 'progress'] },
  notifications: { no: 20, title: 'Notifikasi', screen: 'notifications', nav: 'notifications', sources: ['home', 'program'] },
  settings: { no: 21, title: 'Pengaturan Akun', screen: 'settings', nav: 'settings', sources: ['features'] },
  goals: { no: 22, title: 'Target Terapi', screen: 'progress', params: { tab: 'target' }, nav: 'progress', sources: ['goals'], extra: true },
  education: { no: 23, title: 'Panduan di Rumah (Edukasi)', short: 'Panduan Rumah', screen: 'education', nav: 'home', sources: ['home'], extra: true },
  'booking-confirm': { no: 24, title: 'Konfirmasi Booking', short: 'Konfirmasi', screen: 'booking', params: { step: 3 }, nav: 'home', sources: ['bookingOptions', 'bookingSlots'], extra: true },
  states: { no: 25, title: 'Status: Memuat, Kosong, Galat', short: 'Status UI', screen: 'states', nav: 'home', sources: [], extra: true },
};

export const GROUPS = [
  ['Akses', ['auth']],
  ['Beranda & Progres', ['home', 'progress', 'goals', 'pain', 'rom', 'strength', 'sessions', 'diagnosis']],
  ['Latihan', ['program', 'exercise', 'video', 'timer', 'feedback', 'education']],
  ['Keluhan & Chat', ['complaint', 'complaints-history', 'chat']],
  ['Jadwal', ['therapist', 'booking', 'booking-confirm']],
  ['Akun', ['profile', 'notifications', 'settings']],
  ['Sistem', ['states']],
];

export const MAIN_NAV = [
  ['home', 'Beranda', 'home'], ['progress', 'Progres', 'progress'], ['program', 'Latihan', 'program'],
  ['complaint', 'Keluhan', 'complaint'], ['chat', 'Chat', 'chat'],
];
