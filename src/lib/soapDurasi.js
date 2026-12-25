// Durasi untuk pengaturan SOAP minimal 90 menit, walau slot booking-nya 60 menit
// (mis. slot 14.30-15.30). Batas SOAP tidak boleh lebih pendek dari sesi standar.
const DEFAULT_SLOT_MIN = 60;
export const SOAP_MIN_DURATION = 90;
export const soapDurationMin = (durationMinutes) => {
  const d = Number(durationMinutes) > 0 ? Number(durationMinutes) : DEFAULT_SLOT_MIN;
  return Math.max(d, SOAP_MIN_DURATION);
};
