// Logika pengingat paket pintar (murni, tanpa akses database).
// Dipakai oleh penjadwal; belum mengirim pesan apa pun.
// Aturan utama:
// - Paket RU (nama berakhiran " RU") tidak pernah diingatkan otomatis.
// - Paket tanpa end_date tidak diingatkan.
// - Pasien yang punya janji mendatang dilewati.
// - Template hanya dipakai setelah disetujui Meta (dicek penjadwal, bukan di sini).

export const REMINDER_OFFSETS_DAYS = [30, 14, 7, 1];
export const MIN_GAP_DAYS_BETWEEN_REMINDERS = 7;
export const WIDENING_RATIO = 1.5;
const DAY_MS = 24 * 60 * 60 * 1000;
const PACE_WINDOW_DAYS = 56; // 8 minggu

export interface PackageInput {
  package_name: string | null;
  sessions_remaining: number;
  total_sessions: number;
  end_date: string | null; // YYYY-MM-DD
  target_sesi_per_minggu?: number | null; // override manual terapis
}

export interface PackageContext {
  sessionDates: string[]; // tanggal sesi selesai/terjadwal, YYYY-MM-DD, urut bebas
  hasUpcomingAppointment: boolean;
  lastReminderAt: string | null; // ISO timestamp
  now: Date;
}

export type ReminderDecision =
  | { action: "skip"; reason: string }
  | { action: "remind"; offsetDays: number; paceSesiPerMinggu: number; paceSource: "manual" | "observed" | "default" }
  | { action: "flag_therapist"; reason: string };

export function isNoExpiryPackage(label: string | null | undefined): boolean {
  return /\bRU\s*$/i.test(String(label ?? "").trim());
}

export function defaultPacePerWeek(totalSessions: number): number {
  return totalSessions > 3 ? 2 : 1;
}

function daysBetween(a: Date, bIsoDate: string): number {
  const b = new Date(bIsoDate + "T00:00:00Z").getTime();
  const aDay = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
  return Math.round((b - aDay) / DAY_MS);
}

// Pace teramati: jumlah sesi dalam 8 minggu terakhir / 8. Null jika data terlalu sedikit.
export function observedPacePerWeek(sessionDates: string[], now: Date): number | null {
  const cutoff = now.getTime() - PACE_WINDOW_DAYS * DAY_MS;
  const inWindow = sessionDates.filter((d) => {
    const t = new Date(d + "T00:00:00Z").getTime();
    return t >= cutoff && t <= now.getTime();
  });
  if (inWindow.length < 3) return null;
  return Math.round((inWindow.length / (PACE_WINDOW_DAYS / 7)) * 10) / 10;
}

// Ada tidaknya jarak antar sesi yang melebar (mis. 4 hari → 7 hari). Untuk ditinjau terapis.
export function isGapWidening(sessionDates: string[]): boolean {
  const sorted = [...sessionDates].sort();
  if (sorted.length < 5) return false;
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    gaps.push(
      (new Date(sorted[i] + "T00:00:00Z").getTime() - new Date(sorted[i - 1] + "T00:00:00Z").getTime()) / DAY_MS,
    );
  }
  const last = gaps[gaps.length - 1];
  const baseline = gaps.slice(0, -1).sort((a, b) => a - b);
  const median = baseline[Math.floor(baseline.length / 2)];
  return median > 0 && last / median > WIDENING_RATIO;
}

export function decideReminder(pkg: PackageInput, ctx: PackageContext): ReminderDecision {
  if (isNoExpiryPackage(pkg.package_name)) return { action: "skip", reason: "paket RU: diingatkan terapis manual" };
  if (!pkg.end_date) return { action: "skip", reason: "tanpa masa berlaku" };
  if (pkg.sessions_remaining <= 0) return { action: "skip", reason: "sisa sesi habis" };
  if (ctx.hasUpcomingAppointment) return { action: "skip", reason: "ada janji mendatang" };

  const daysLeft = daysBetween(ctx.now, pkg.end_date);
  if (daysLeft < 0) return { action: "skip", reason: "sudah lewat masa berlaku" };

  const observed = observedPacePerWeek(ctx.sessionDates, ctx.now);
  const manual = pkg.target_sesi_per_minggu ?? null;
  const pace = manual ?? observed ?? defaultPacePerWeek(pkg.total_sessions);
  const paceSource: "manual" | "observed" | "default" = manual != null ? "manual" : observed != null ? "observed" : "default";

  // Proyeksi: sisa sesi tidak akan habis sebelum masa berlaku berakhir.
  const weeksLeft = daysLeft / 7;
  if (pkg.sessions_remaining > pace * weeksLeft) {
    return { action: "flag_therapist", reason: "proyeksi sisa sesi tidak habis sebelum masa berlaku" };
  }

  if (isGapWidening(ctx.sessionDates)) {
    return { action: "flag_therapist", reason: "jarak antar sesi melebar" };
  }

  if (!REMINDER_OFFSETS_DAYS.includes(daysLeft)) {
    return { action: "skip", reason: `bukan jadwal pengingat (H-${daysLeft})` };
  }

  if (ctx.lastReminderAt) {
    const sinceMs = ctx.now.getTime() - new Date(ctx.lastReminderAt).getTime();
    if (sinceMs < MIN_GAP_DAYS_BETWEEN_REMINDERS * DAY_MS) {
      return { action: "skip", reason: "pengingat terakhir kurang dari 7 hari lalu" };
    }
  }

  return { action: "remind", offsetDays: daysLeft, paceSesiPerMinggu: pace, paceSource };
}
