// Booking AI yang baru dibuat untuk nomor/percakapan ini. Dipakai peringatan "Booking mungkin belum selesai"
// (wa-ai-reply/index.ts) supaya percakapan yang SUDAH dibooking beberapa menit sebelumnya tidak dilaporkan lagi.
// Sengaja tanpa import agar bisa diuji langsung. Aturan nomor sama dengan normalizePhone() di wa.ts: 08…, 62…, +62…
// dan nomor yang memakai tanda baca (0815-2269-9732) dicocokkan lewat 9 digit terakhir.

/** Berapa menit ke belakang sebuah booking AI masih dihitung sebagai "baru dibuat" di percakapan ini. */
export const RECENT_AI_BOOKING_MIN = 30;

/** 9 digit terakhir nomor. "" bila nomor tidak valid (kurang dari 9 digit). */
export function phoneTail9(raw: string | null | undefined): string {
  const d = String(raw || "").replace(/\D/g, "");
  return d.length >= 9 ? d.slice(-9) : "";
}

export type ApptRow = {
  guest_phone?: string | null;
  booker_phone?: string | null;
  patient_id?: string | null;
  created_at?: string | null;
  status?: string | null;
  action_by_role?: string | null;
  booking_source?: string | null;
};

/**
 * Murni (tanpa database): apakah ada booking yang dibuat AI, bukan dibatalkan, dan dibuat dalam `windowMs` terakhir,
 * yang milik nomor ini (guest_phone atau booker_phone) atau pasien yang terdaftar di nomor ini?
 */
export function hasRecentAiBooking(
  rows: ApptRow[],
  waTail: string,
  nowMs: number,
  windowMs: number,
  patientIds: Set<string>,
): boolean {
  if (!waTail) return false;
  return rows.some((r) => {
    if (r.status === "cancelled") return false;
    if (r.action_by_role !== "ai" && r.booking_source !== "ai_whatsapp") return false;
    const created = Date.parse(String(r.created_at || ""));
    if (!Number.isFinite(created)) return false;
    const age = nowMs - created;
    if (age < -60_000 || age > windowMs) return false; // toleransi jam server sedikit
    const samePhone = phoneTail9(r.guest_phone) === waTail || phoneTail9(r.booker_phone) === waTail;
    const samePatient = !!r.patient_id && patientIds.has(r.patient_id);
    return samePhone || samePatient;
  });
}

/** Tautan chat WhatsApp ke pasien (https://wa.me/<nomor dengan 62>). "" untuk percakapan non-WA atau nomor tidak valid. */
export function waMeLink(waId: string | null | undefined): string {
  const d = String(waId || "").replace(/\D/g, "");
  return d.length >= 9 ? `https://wa.me/${d}` : "";
}

/** Teks peringatan Telegram: kesimpulan di atas, detail dan tautan chat di bawah. */
export function unfinishedAlertText(p: {
  conclusion: string;
  name: string;
  waId: string | null | undefined;
  reason: string;
  tail: string;
  reply: string;
}): string {
  const link = waMeLink(p.waId);
  const digits = String(p.waId || "").replace(/\D/g, "");
  const lines = [
    "⚠️ Booking mungkin belum selesai",
    `Kesimpulan: ${p.conclusion}`,
    "",
    `Pasien: ${p.name}${digits ? ` (${digits})` : ""}`,
  ];
  if (link) lines.push(`Chat WA: ${link}`);
  lines.push(
    `Alasan: ${p.reason}`,
    "",
    "Percakapan terakhir:",
    p.tail,
    "",
    `Balasan AI: ${p.reply ? p.reply.replace(/\s+/g, " ").slice(0, 300) : "(tidak ada balasan ke pasien)"}`,
    "Mohon dicek dan dibooking manual bila perlu.",
  );
  return lines.join("\n");
}

/** Berapa menit alarm "booking belum selesai" untuk nomor yang sama ditahan (tidak dikirim ulang). */
export const ALERT_COOLDOWN_MIN = 120;

/**
 * Apakah PASIEN sendiri menyebut jam (mis. "boleh dijam 15.00", "jam 3")? Baris klinik (daftar jadwal berisi "09.00"
 * dst.) TIDAK dihitung, karena itu bukan pilihan pasien. Transkrip: "[waktu] Pasien: ..." / "[waktu] Klinik: ...".
 */
export function patientStatedTime(lines: string[]): boolean {
  return lines.some((l) => {
    const m = l.match(/\] Pasien:(.*)$/); // hanya isi pesan pasien; stempel waktu "[11:28]" diabaikan
    return !!m && /(\b(jam|pukul)\s*\d|\b\d{1,2}[.:]\d{2}\b)/i.test(m[1]);
  });
}
