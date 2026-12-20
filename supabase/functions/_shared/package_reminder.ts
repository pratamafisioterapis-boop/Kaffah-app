// Logika pengingat paket pintar (murni, tanpa akses database).
// Waktu pengingat mengikuti ritme tiap pasien, bukan jadwal tetap:
// - ritme = target manual terapis, atau pace 8 minggu terakhir, atau default (paket <=3 sesi 1x/minggu, >3 sesi 2x/minggu)
// - pengingat muncul saat pasien melewati ritmenya (jarak sejak sesi terakhir), saat sisa sesi
//   tidak akan habis sebelum masa berlaku, saat jarak antar sesi melebar, atau di hari-hari terakhir.
// Aturan tetap:
// - Pasien yang punya janji mendatang dilewati.
// - Paket RU (nama berakhiran " RU", tanpa masa berlaku) ikut logika yang sama, tetapi hasilnya
//   "manual": muncul di daftar Follow Up untuk dikirim terapis lewat tautan WA, tidak dikirim otomatis.
// - Jeda minimal 7 hari antar pengingat untuk paket yang sama; paket RU terus muncul selama masih ada sisa sesi.

export const MIN_GAP_DAYS_BETWEEN_REMINDERS = 7;
export const MIN_DAYS_SINCE_LAST_SESSION = 3;
export const OVERDUE_FACTOR = 1.5;
export const LAST_CALL_DAYS = 3;
export const WIDENING_RATIO = 1.5;
const DAY_MS = 24 * 60 * 60 * 1000;
const PACE_WINDOW_DAYS = 56; // 8 minggu

export interface PackageInput {
  package_name: string | null;
  sessions_remaining: number;
  total_sessions: number;
  start_date?: string | null; // YYYY-MM-DD, dipakai bila belum ada sesi
  end_date: string | null; // YYYY-MM-DD; null untuk paket RU
  target_sesi_per_minggu?: number | null; // override manual terapis
}

export interface PackageContext {
  sessionDates: string[]; // tanggal sesi yang sudah lewat, YYYY-MM-DD, urut bebas
  hasUpcomingAppointment: boolean;
  lastReminderAt: string | null; // ISO timestamp
  now: Date;
}

export type ReminderTrigger = "melewati ritme" | "sesi tidak akan habis" | "jarak sesi melebar" | "hari terakhir";

export type ReminderDecision =
  | { action: "skip"; reason: string }
  | {
      action: "remind";
      manual: boolean; // true = paket RU, dikirim terapis lewat tautan WA
      trigger: ReminderTrigger;
      daysLeft: number | null; // null untuk paket tanpa masa berlaku
      paceSesiPerMinggu: number; // ritme yang disarankan ke pasien (1-3)
      paceSource: "manual" | "observed" | "default";
    };

export function isNoExpiryPackage(label: string | null | undefined): boolean {
  return /\bRU\s*$/i.test(String(label ?? "").trim());
}

export function defaultPacePerWeek(totalSessions: number): number {
  return totalSessions > 3 ? 2 : 1;
}

function utcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function daysUntil(now: Date, isoDate: string): number {
  return Math.round((new Date(isoDate + "T00:00:00Z").getTime() - utcDay(now)) / DAY_MS);
}

function daysSince(now: Date, isoDate: string): number {
  return -daysUntil(now, isoDate);
}

// Pace teramati: jumlah sesi dalam 8 minggu terakhir / 8. Null jika data terlalu sedikit.
export function observedPacePerWeek(sessionDates: string[], now: Date): number | null {
  const cutoff = now.getTime() - PACE_WINDOW_DAYS * DAY_MS;
  const inWindow = sessionDates.filter((d) => {
    const t = new Date(d + "T00:00:00Z").getTime();
    return t >= cutoff && t <= now.getTime();
  });
  if (inWindow.length < 3) return null;
  // Pembagi = rentang aktif pasien (dari sesi pertama di jendela sampai sekarang), 2-8 minggu,
  // supaya pasien yang baru mulai tidak dianggap lambat.
  const earliest = Math.min(...inWindow.map((d) => new Date(d + "T00:00:00Z").getTime()));
  const spanWeeks = Math.min(PACE_WINDOW_DAYS / 7, Math.max(2, (now.getTime() - earliest) / DAY_MS / 7));
  return Math.round((inWindow.length / spanWeeks) * 10) / 10;
}

// Jarak antar sesi yang melebar (mis. 4 hari -> 7 hari).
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
  const noExpiry = isNoExpiryPackage(pkg.package_name);
  if (!noExpiry && !pkg.end_date) return { action: "skip", reason: "tanpa masa berlaku" };
  if (pkg.sessions_remaining <= 0) return { action: "skip", reason: "sisa sesi habis" };
  if (ctx.hasUpcomingAppointment) return { action: "skip", reason: "ada janji mendatang" };

  const daysLeft = noExpiry || !pkg.end_date ? null : daysUntil(ctx.now, pkg.end_date);
  if (daysLeft !== null && daysLeft < 0) return { action: "skip", reason: "sudah lewat masa berlaku" };

  const observed = observedPacePerWeek(ctx.sessionDates, ctx.now);
  const manualTarget = pkg.target_sesi_per_minggu ?? null;
  const pace = manualTarget ?? observed ?? defaultPacePerWeek(pkg.total_sessions);
  const paceSource: "manual" | "observed" | "default" =
    manualTarget != null ? "manual" : observed != null ? "observed" : "default";

  // Sesi terakhir yang sudah lewat; bila belum ada, hitung dari tanggal mulai paket.
  const past = [...ctx.sessionDates].sort();
  const lastSession = past.length ? past[past.length - 1] : (pkg.start_date ?? null);
  const sinceLast = lastSession ? daysSince(ctx.now, lastSession) : null;

  // Baru saja terapi: jangan ditagih lagi.
  if (sinceLast !== null && sinceLast < MIN_DAYS_SINCE_LAST_SESSION) {
    return { action: "skip", reason: "baru saja terapi" };
  }

  const expectedGapDays = 7 / pace;
  const overdueAfter = Math.max(MIN_DAYS_SINCE_LAST_SESSION, Math.ceil(expectedGapDays * OVERDUE_FACTOR));
  const weeksLeft = daysLeft === null ? null : daysLeft / 7;
  const atRisk = weeksLeft !== null && pkg.sessions_remaining > pace * weeksLeft;

  let trigger: ReminderTrigger | null = null;
  if (sinceLast !== null && sinceLast >= overdueAfter) trigger = "melewati ritme";
  else if (atRisk) trigger = "sesi tidak akan habis";
  else if (isGapWidening(ctx.sessionDates)) trigger = "jarak sesi melebar";
  else if (daysLeft !== null && daysLeft <= LAST_CALL_DAYS) trigger = "hari terakhir";

  if (!trigger) return { action: "skip", reason: "sesuai ritme" };

  if (ctx.lastReminderAt) {
    const sinceMs = ctx.now.getTime() - new Date(ctx.lastReminderAt).getTime();
    if (sinceMs < MIN_GAP_DAYS_BETWEEN_REMINDERS * DAY_MS) {
      return { action: "skip", reason: "pengingat terakhir kurang dari 7 hari lalu" };
    }
  }

  // Ritme yang disarankan: cukup untuk menghabiskan sisa sesi sebelum masa berlaku, maksimal 3x/minggu.
  const needed = weeksLeft && weeksLeft > 0 ? pkg.sessions_remaining / weeksLeft : pace;
  const recommended = Math.min(3, Math.max(1, Math.round(Math.max(pace, needed))));

  return { action: "remind", manual: noExpiry, trigger, daysLeft, paceSesiPerMinggu: recommended, paceSource };
}
