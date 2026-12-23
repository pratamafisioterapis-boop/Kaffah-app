// Jadwal tahan (slot hold) untuk agent WA. Tanpa import Deno: diuji scripts/test-wa-slot-hold.ts.
// Aturan (disetujui owner, 23 Des 2026): hold lepas otomatis 24 jam sejak dibuat atau saat jam jadwalnya lewat;
// hold dibuat admin/owner; saat pasien setuju, AI mengonversinya lewat slot_hold_convert.

export type SlotHoldRow = {
  id: string;
  therapist_name?: string | null;
  hold_start: string;
  duration_minutes: number;
  patient_name: string;
  patient_phone?: string | null;
  extra_phones?: string[] | null;
  patient_id?: string | null;
  status: string;
  expires_at: string;
};

/** Batas berlaku hold: 24 jam sejak dibuat, tetapi tidak lewat jam jadwalnya. */
export function holdExpiresAt(createdAt: Date, start: Date): Date {
  const day = createdAt.getTime() + 24 * 3600_000;
  return new Date(Math.min(day, start.getTime()));
}

/** Batas berlaku hold "sampai pasien membalas": sampai jam jadwalnya (lewat itu hold lepas sendiri). */
export function holdUntilReplyExpiry(start: Date): Date {
  return start;
}

/** Hold yang masih bisa dikonversi pada saat `now`. */
export function isHoldUsable(h: Pick<SlotHoldRow, "status" | "expires_at" | "hold_start">, now: Date): boolean {
  return h.status === "active" && Date.parse(h.expires_at) > now.getTime() && Date.parse(h.hold_start) > now.getTime();
}

/** Nomor hold cocok dengan nomor chat (9 digit terakhir, sama seperti pencocokan lain di agent). */
export function holdPhoneMatches(holdPhone: string | null | undefined, waId: string): boolean {
  const a = String(holdPhone || "").replace(/\D/g, "");
  const b = String(waId || "").replace(/\D/g, "");
  if (a.length < 9 || b.length < 9) return false;
  return a.slice(-9) === b.slice(-9);
}

/** Nomor chat cocok dengan nomor utama atau salah satu nomor tambahan (mis. nomor keluarga) di hold. */
export function holdChatMatches(h: { patient_phone?: string | null; extra_phones?: string[] | null }, waId: string): boolean {
  if (holdPhoneMatches(h.patient_phone, waId)) return true;
  return (h.extra_phones || []).some((p) => holdPhoneMatches(p, waId));
}

/** Teks ringkas untuk prompt agent: jadwal tahan yang dimiliki pasien di chat ini. */
export function describeHold(h: SlotHoldRow, fmt: (iso: string) => string): string {
  const who = h.therapist_name ? ` dengan ${h.therapist_name}` : "";
  return `- ${fmt(h.hold_start)}${who} (${h.duration_minutes} menit), hold_id=${h.id}`;
}
