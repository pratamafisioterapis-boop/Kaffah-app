import assert from "node:assert/strict";
import {
  decideReminder,
  isNoExpiryPackage,
  defaultPacePerWeek,
  observedPacePerWeek,
  isGapWidening,
} from "../supabase/functions/_shared/package_reminder.ts";

const now = new Date("2026-12-20T03:00:00Z");
const iso = (days: number) => new Date(now.getTime() + days * 86400000).toISOString().slice(0, 10);
const ctx = (over: Partial<Parameters<typeof decideReminder>[1]> = {}) => ({
  sessionDates: [] as string[],
  hasUpcomingAppointment: false,
  lastReminderAt: null,
  now,
  ...over,
});
const pkg = (over: Partial<Parameters<typeof decideReminder>[0]> = {}) => ({
  package_name: "Paket 6",
  sessions_remaining: 2,
  total_sessions: 6,
  end_date: iso(14),
  target_sesi_per_minggu: null,
  ...over,
});

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

t("RU detected by suffix, not by word 'recovery'", () => {
  assert.equal(isNoExpiryPackage("Paket 8 RU"), true);
  assert.equal(isNoExpiryPackage("Paket 8 ru "), true);
  assert.equal(isNoExpiryPackage("Paket RU Plus"), false);
});

t("RU is never reminded automatically", () => {
  const d = decideReminder(pkg({ package_name: "Paket 8 RU", end_date: iso(7) }), ctx());
  assert.equal(d.action, "skip");
});

t("no end_date means no reminder", () => {
  assert.equal(decideReminder(pkg({ end_date: null }), ctx()).action, "skip");
});

t("upcoming appointment skips patient", () => {
  const d = decideReminder(pkg(), ctx({ hasUpcomingAppointment: true }));
  assert.equal(d.action, "skip");
});

t("reminds on H-14 with default pace", () => {
  const d = decideReminder(pkg({ sessions_remaining: 2, end_date: iso(14) }), ctx());
  assert.equal(d.action, "remind");
  if (d.action === "remind") {
    assert.equal(d.offsetDays, 14);
    assert.equal(d.paceSesiPerMinggu, 2);
    assert.equal(d.paceSource, "default");
  }
});

t("skips non-reminder day", () => {
  assert.equal(decideReminder(pkg({ end_date: iso(10) }), ctx()).action, "skip");
});

t("skips if reminded within 7 days", () => {
  const d = decideReminder(pkg({ end_date: iso(14) }), ctx({ lastReminderAt: new Date(now.getTime() - 2 * 86400000).toISOString() }));
  assert.equal(d.action, "skip");
});

t("manual target overrides observed pace", () => {
  const d = decideReminder(pkg({ target_sesi_per_minggu: 3, end_date: iso(7) }), ctx());
  assert.equal(d.action, "remind");
  if (d.action === "remind") assert.equal(d.paceSource, "manual");
});

t("projection: remaining sessions cannot finish in time -> therapist flag, not patient", () => {
  const d = decideReminder(pkg({ sessions_remaining: 10, end_date: iso(14) }), ctx());
  assert.equal(d.action, "flag_therapist");
});

t("default pace: <=3 sessions 1x/week, >3 sessions 2x/week", () => {
  assert.equal(defaultPacePerWeek(3), 1);
  assert.equal(defaultPacePerWeek(4), 2);
});

t("observed pace needs at least 3 sessions in 8 weeks", () => {
  assert.equal(observedPacePerWeek(["2026-12-01", "2026-12-08"], now), null);
  const p = observedPacePerWeek(["2026-11-01", "2026-11-10", "2026-11-20", "2026-12-01"], now);
  assert.equal(p, 0.5);
});

t("widening gaps detected (every 4 days, then 7 days)", () => {
  const dates = ["2026-10-01", "2026-10-05", "2026-10-09", "2026-10-13", "2026-10-17", "2026-10-24"];
  assert.equal(isGapWidening(dates), true);
  assert.equal(isGapWidening(["2026-10-01", "2026-10-05", "2026-10-09", "2026-10-13", "2026-10-17", "2026-10-21"]), false);
});

console.log(`\n${n} tests passed`);
