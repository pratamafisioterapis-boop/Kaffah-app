import { getClinicTimezone, clinicYmd, clinicWallToDate } from '@/lib/clinicTime';
// Pengingat SOAP untuk terapis: SOAP harus diisi sebelum slot sesi berakhir (homecare: sampai 23.59 hari kunjungan, zona klinik).
// Slot memakai jadwal asli (appointment_date + duration_minutes), jadi sesi 13.00-14.30
// dihitung 90 menit. Sesi 60 menit tetap dihitung 90 menit untuk batas SOAP. Hanya relevan di klinik SOAP-first (soap_completed_at terisi oleh trigger).

export const REMINDER_WARN_MIN = 15;
export const REMINDER_CRIT_MIN = 5;
const DEFAULT_SLOT_MIN = 60;
// Durasi untuk pengaturan SOAP minimal 90 menit, walau slot booking-nya 60 menit
// (mis. slot 14.30-15.30). Batas SOAP tidak boleh lebih pendek dari sesi standar.
export const SOAP_MIN_DURATION = 90;
export const soapDurationMin = (durationMinutes) => {
  const d = Number(durationMinutes) > 0 ? Number(durationMinutes) : DEFAULT_SLOT_MIN;
  return Math.max(d, SOAP_MIN_DURATION);
};
const OPEN_STATUSES = ['confirmed', 'rescheduled'];

// Homecare: batas SOAP sampai akhir hari kunjungan (23.59 zona klinik), bukan akhir slot.
export const homecareDeadline = (startMs) => {
  const tz = getClinicTimezone();
  const ymd = clinicYmd(new Date(startMs), tz);
  const [y, m, d] = ymd.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return clinicWallToDate(next, '00:00', tz).getTime() - 60000;
};

export const slotOf = (appointment) => {
  if (!appointment?.appointment_date) return null;
  const start = new Date(appointment.appointment_date).getTime();
  if (Number.isNaN(start)) return null;
  if (appointment.is_homecare) {
    const end = homecareDeadline(start);
    return { start, end, durationMin: Math.round((end - start) / 60000) };
  }
  const duration = soapDurationMin(appointment.duration_minutes);
  return { start, end: start + duration * 60000, durationMin: duration };
};

export const fmtClock = (ms) => {
  try {
    return new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: getClinicTimezone() });
  } catch {
    return '-';
  }
};

export const reminderLevel = (remainingMin) => {
  if (remainingMin <= REMINDER_CRIT_MIN) return 'crit';
  if (remainingMin <= REMINDER_WARN_MIN) return 'warn';
  return 'info';
};

// sessions: hasil normalisasi useTherapistToday. Mengembalikan sesi yang paling mendesak, atau null.
// Sesi yang masih berjalan didahulukan (sisa waktu paling sedikit), lalu sesi yang sudah lewat tanpa SOAP.
export const pickReminder = (sessions, now) => {
  const open = (sessions || []).filter((s) => s.slot && !s.soapDone && s.apptOpen && now >= s.slot.start);
  if (open.length === 0) return null;
  const ongoing = open.filter((s) => now < s.slot.end).sort((a, b) => a.slot.end - b.slot.end);
  const session = ongoing[0] || open.sort((a, b) => a.slot.end - b.slot.end)[0];
  const remainingMin = Math.ceil((session.slot.end - now) / 60000);
  const elapsed = Math.min(1, Math.max(0, (now - session.slot.start) / (session.slot.end - session.slot.start)));
  return { session, remainingMin, level: reminderLevel(remainingMin), progress: elapsed };
};

export const isApptOpen = (status) => OPEN_STATUSES.includes(status);
