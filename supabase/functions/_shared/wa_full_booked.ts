// Menentukan apakah satu hari "penuh" (full booked) untuk sekumpulan terapis, dan alasan tiap terapis yang tanpa slot.
// Dipakai get_available_slots di wa-ai-reply. Fungsi murni: tanpa database, diuji scripts/test-wa-full-booked.ts.

export type SlotRow = { therapist_id: string; status: string };
export type TherapistRow = { id: string; name: string; gender?: string | null };
/** Alasan yang boleh disebut ke pasien. Izin, sakit, dan lainnya sengaja tidak punya label sendiri. */
export type OffLabel = "cuti" | "libur";
export type UnavailReason = OffLabel | "tidak_praktik" | "penuh" | "libur_sebagian" | "terkunci" | "mepet" | "lewat";

export type TimeOffRow = {
  therapist_id: string;
  start_date: string;
  end_date: string;
  start_time?: string | null;
  leave_type?: string | null;
  reason?: string | null;
};

/**
 * Label libur per terapis pada satu tanggal, dari therapist_time_off (hanya yang seharian).
 * "cuti" = leave_type annual. "libur" = libur mingguan, tanggal merah, atau tukar jadwal Minggu (patokan sama dengan src/lib/api.js).
 * Izin, sakit, event, training, dan lainnya tidak masuk: itu urusan pribadi/internal terapis, jadi tidak diteruskan ke AI.
 */
export function offLabelsForDate(rows: TimeOffRow[], date: string): Map<string, OffLabel> {
  const out = new Map<string, OffLabel>();
  for (const r of rows) {
    if (r.start_time || r.start_date > date || r.end_date < date) continue;
    const reason = String(r.reason || "").trim();
    if (r.leave_type === "annual") out.set(r.therapist_id, "cuti");
    else if (
      (r.leave_type === "weekly_off" || (r.leave_type === "other" && /^(libur|tukar jadwal minggu)/i.test(reason)))
      && !out.has(r.therapist_id)
    ) out.set(r.therapist_id, "libur");
  }
  return out;
}

/** Status slot satu terapis pada satu hari. null = masih ada slot "aktif". */
export function unavailableReason(rows: SlotRow[]): "libur" | "penuh" | "libur_sebagian" | "terkunci" | null {
  if (!rows.length) return "libur";
  const st = new Set(rows.map((r) => r.status));
  if (st.has("aktif")) return null;
  if (st.has("cuti") && st.has("terisi")) return "libur_sebagian";
  if (st.has("cuti")) return "libur";
  if (st.has("terisi")) return "penuh";
  return "terkunci";
}

/**
 * Hari dianggap PENUH bila:
 * - tidak ada terapis (dalam daftar) yang masih punya slot kosong yang bisa dibooking, dan
 * - semua terapis yang praktik hari itu penuh (terapis libur/izin/cuti tidak dihitung), dan
 * - tidak ada terapis yang slotnya masih mepet, sudah lewat, atau terkunci (itu belum penuh, hanya belum bisa dibooking).
 */
export function dayFullStatus(params: {
  raw: SlotRow[];
  openIds: Set<string>;
  mepetIds: Set<string>;
  therapists: TherapistRow[];
  /** Label libur per terapis (offLabelsForDate). Terapis tanpa slot dan tanpa label = "tidak_praktik" (alasan tidak disebut). */
  offLabels?: Map<string, OffLabel>;
}): { full: boolean; terapis: string[]; reasons: { therapist: string; reason: UnavailReason }[] } {
  const { raw, openIds, mepetIds, therapists, offLabels } = params;
  const anyOpen = therapists.some((t) => openIds.has(t.id));
  const practicingFull: string[] = [];
  const reasons: { therapist: string; reason: UnavailReason }[] = [];
  let blocked = false;
  for (const t of therapists) {
    if (openIds.has(t.id)) continue; // punya slot kosong: bukan penuh
    const mine = raw.filter((r) => r.therapist_id === t.id);
    const slotReason = mepetIds.has(t.id) ? "mepet" : (unavailableReason(mine) ?? "lewat");
    const label = offLabels?.get(t.id);
    // Cuti seharian tetap "cuti" walaupun masih ada satu janji lama di hari itu.
    const isOff = slotReason === "libur" || (slotReason === "libur_sebagian" && label === "cuti");
    const reason: UnavailReason = isOff ? (label ?? "tidak_praktik") : slotReason as UnavailReason;
    reasons.push({ therapist: t.name, reason });
    if (reason === "penuh" || reason === "libur_sebagian") practicingFull.push(t.name);
    else if (!isOff) blocked = true; // mepet/lewat/terkunci: belum bisa dibooking, jangan disebut penuh
  }
  return { full: !anyOpen && !blocked && practicingFull.length > 0, terapis: practicingFull, reasons };
}
