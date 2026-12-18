// Zona waktu klinik: satu sumber untuk seluruh aplikasi (tidak ada lagi 'Asia/Makassar' / '+8 jam' tertanam).
// Nilainya dari kolom clinics.timezone (diatur owner di Pengaturan > Jam Buka Klinik) dan dimuat saat login
// oleh SupabaseAuthContext lewat setClinicTimezone(). Bawaan database: Praxis = WIB, klinik lain = WITA.
import { useSyncExternalStore } from 'react';

export const CLINIC_TIMEZONES = [
  { value: 'Asia/Jakarta', label: 'WIB', name: 'Waktu Indonesia Barat', offsetHours: 7 },
  { value: 'Asia/Makassar', label: 'WITA', name: 'Waktu Indonesia Tengah', offsetHours: 8 },
  { value: 'Asia/Jayapura', label: 'WIT', name: 'Waktu Indonesia Timur', offsetHours: 9 },
];

// Dipakai hanya sebelum zona klinik berhasil dimuat (sama dengan bawaan kolom di database).
export const DEFAULT_CLINIC_TIMEZONE = 'Asia/Makassar';
const STORAGE_KEY = 'clinicTimezone';

const isValid = (tz) => CLINIC_TIMEZONES.some((t) => t.value === tz);

const readStored = () => {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return isValid(v) ? v : DEFAULT_CLINIC_TIMEZONE;
  } catch { return DEFAULT_CLINIC_TIMEZONE; }
};

let current = readStored(); // cache lokal agar tidak berkedip WITA -> WIB saat halaman dibuka
const listeners = new Set();

export const getClinicTimezone = () => current;

export const setClinicTimezone = (tz) => {
  const next = isValid(tz) ? tz : DEFAULT_CLINIC_TIMEZONE;
  if (next === current) return;
  current = next;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* abaikan */ }
  listeners.forEach((fn) => fn());
};

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

// Komponen yang menampilkan label zona ikut ter-render ulang saat owner mengganti zona.
export const useClinicTimezone = () => {
  const tz = useSyncExternalStore(subscribe, getClinicTimezone, getClinicTimezone);
  return { timezone: tz, label: tzLabel(tz) };
};

export const tzInfo = (tz = current) => CLINIC_TIMEZONES.find((t) => t.value === tz) || CLINIC_TIMEZONES[1];
export const tzLabel = (tz = current) => tzInfo(tz).label; // 'WIB' | 'WITA' | 'WIT'
export const tzOffsetHours = (tz = current) => tzInfo(tz).offsetHours;

const toDate = (v) => (v instanceof Date ? v : new Date(v));

// 'yyyy-MM-dd' menurut zona klinik.
export const clinicYmd = (value = new Date(), tz = current) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(toDate(value));

export const clinicToday = (tz = current) => clinicYmd(new Date(), tz);

// 'HH:mm' menurut zona klinik.
export const clinicHm = (value = new Date(), tz = current) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(toDate(value));

// Bagian tanggal/jam menurut zona klinik: { y, m, d, h, mi, s, dow (0=Minggu) }.
export const clinicParts = (value = new Date(), tz = current) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short',
  }).formatToParts(toDate(value));
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const dows = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    y: Number(get('year')), m: Number(get('month')), d: Number(get('day')),
    h: Number(get('hour')), mi: Number(get('minute')), s: Number(get('second')),
    dow: dows.indexOf(get('weekday')),
  };
};

// Tanggal 'yyyy-MM-dd' bergeser n hari dari hari ini (zona klinik).
export const clinicYmdOffset = (days, tz = current) => {
  const [y, m, d] = clinicToday(tz).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

// Waktu dinding klinik ('yyyy-MM-dd', 'HH:mm') -> Date (instan UTC). Kebalikan dari clinicYmd + clinicHm.
export const clinicWallToDate = (ymd, hm = '00:00', tz = current) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, mi] = hm.split(':').map(Number);
  let guess = Date.UTC(y, m - 1, d, h, mi) - tzOffsetHours(tz) * 3600e3;
  // Zona Indonesia tanpa DST, offset tetap; satu langkah koreksi cukup.
  const p = clinicParts(new Date(guess), tz);
  const diff = Date.UTC(y, m - 1, d, h, mi) - Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi);
  guess += diff;
  return new Date(guess);
};

// Date yang digeser ke zona klinik: baca dengan getter UTC (getUTCDate, getUTCHours, toISOString) untuk
// mendapat tanggal/jam dinding klinik, tidak bergantung zona perangkat.
export const clinicShifted = (value = new Date(), tz = current) =>
  new Date(toDate(value).getTime() + tzOffsetHours(tz) * 3600e3);

// Jam tetap yang dinyatakan dalam WIB (mis. cron di server berbasis UTC) -> 'HH:mm' di zona klinik.
export const wibHmInClinicTz = (hm, tz = current) => {
  const [h, m] = hm.split(':').map(Number);
  const total = (h * 60 + m + (tzOffsetHours(tz) - 7) * 60 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
