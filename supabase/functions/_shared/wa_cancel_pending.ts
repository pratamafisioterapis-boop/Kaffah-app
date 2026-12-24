// Pasien bilang tidak bisa hadir pada jadwal terbooking TANPA menyebut hari/jam pengganti (kasus Reyna, 24 Des 2026).
// Jadwal dibatalkan (status cancelled), lalu pasien diminta hari dan jam pengganti. Jadwal baru dibuat lewat
// create_booking, bukan reschedule, karena jadwal yang sudah cancelled tidak dimuat lagi dan tidak bisa dipindah.
// Tanpa import Deno: diuji scripts/test-wa-cancel-pending.ts.
import { isLateNotice } from "./wa_late.ts";

/** Tag di kolom reason cancel_booking, supaya kasus ini bisa dikenali di riwayat dan di log. */
export const CANCEL_PENDING_TAG = "[pasien tidak bisa hadir; jadwal pengganti belum ditentukan]";

// Ada hari atau jam dalam pesan = pasien sudah menyebut pengganti (bukan kasus ini).
const ALT_RE = /\bjam\b|\bpukul\b|\b\d{1,2}[.:]\d{2}\b|\b\d{1,2}\s*(am|pm)\b|\b(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad)\b/i;

// Tidak bisa / belum bisa hadir, atau tidak ada yang mengantar. "tidak bisa dihubungi" bukan kasus ini.
const CANNOT_RE = /\b(tidak|tdk|gak|ga|nggak|enggak|blm|belum|g)\s*(bisa|bs|dapat|sempat)\b(?!\s*(dihubungi|diakses|dibuka))|\b(gak|ga|nggak|tidak|tdk)\s*ada\s*(yg|yang)\s*(ngantar|nganter|antar|mengantar)\b/i;

/** true bila pesan pasien menyatakan tidak bisa hadir tanpa menyebut jadwal pengganti. */
export function isCannotAttendNoAlternative(body: string): boolean {
  const t = String(body || "").trim();
  if (!t) return false;
  // Kabar telat selalu diserahkan ke admin, tidak pernah dianggap batal.
  if (isLateNotice(t)) return false;
  if (ALT_RE.test(t)) return false;
  return CANNOT_RE.test(t);
}
