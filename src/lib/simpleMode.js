// Mode sederhana (klinik pemantauan pasca operasi): helper murni untuk hari, pasien, dan diagnosa.
import { format, addDays, startOfWeek } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

export const fromIso = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const toIso = (d) => format(d, 'yyyy-MM-dd');
export const addDaysIso = (s, n) => toIso(addDays(fromIso(s), n));
export const weekDaysIso = (s) => {
  const start = startOfWeek(fromIso(s), { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => toIso(addDays(start, i)));
};
export const dayLabel = (s) => format(fromIso(s), 'EEEE, d MMMM yyyy', { locale: idLocale });
export const shortDay = (s) => format(fromIso(s), 'EEE', { locale: idLocale });
export const dayNum = (s) => format(fromIso(s), 'd');
export const shortDate = (s) => format(fromIso(s), 'd MMM yyyy', { locale: idLocale });

export const ageFromIso = (birth, today) => {
  if (!birth) return null;
  const b = fromIso(birth);
  const t = today ? fromIso(today) : new Date();
  let age = t.getFullYear() - b.getFullYear();
  const before = t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate());
  if (before) age -= 1;
  return age >= 0 ? age : null;
};

export const cleanPhone = (p) => String(p || '').replace(/[^\d+]/g, '');
export const parseDiagnosis = (text) =>
  String(text || '').split(/[,;\n]/).map((t) => t.trim()).filter(Boolean);
export const diagnosisText = (d) =>
  (Array.isArray(d) ? d.filter(Boolean).join(', ') : (d || ''));
// Buang karakter yang merusak filter pencarian PostgREST.
export const safeSearch = (q) => String(q || '').replace(/[%,()*]/g, ' ').trim();

// Diagnosa dari SOAP berupa ID (UUID) dari daftar diagnosa klinik, atau teks bebas.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => UUID_RE.test(String(v || ''));
const asArray = (d) => {
  if (Array.isArray(d)) return d;
  if (typeof d === 'string' && d) { try { const j = JSON.parse(d); return Array.isArray(j) ? j : [d]; } catch { return [d]; } }
  return [];
};
export const collectDiagnosisIds = (rows) =>
  [...new Set((rows || []).flatMap((r) => asArray(r.diagnosis)).filter(isUuid))];
// Teks diagnosa untuk tampilan; ID yang tidak ditemukan labelnya disembunyikan (jangan tampilkan kode acak).
export const diagnosisLabelText = (d, labelById = {}) =>
  asArray(d).map((x) => (isUuid(x) ? labelById[x] : x)).filter(Boolean).join(', ');
