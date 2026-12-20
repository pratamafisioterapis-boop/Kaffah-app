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
  sessionDates: [iso(-12)] as string[],
  hasUpcomingAppointment: false,
  lastReminderAt: null as string | null,
  now,
  ...over,
});
const pkg = (over: Partial<Parameters<typeof decideReminder>[0]> = {}) => ({
  package_name: "Paket 6",
  sessions_remaining: 2,
  total_sessions: 6,
  start_date: iso(-40),
  end_date: iso(40),
  target_sesi_per_minggu: null,
  ...over,
});

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

t("RU detected by suffix only", () => {
  assert.equal(isNoExpiryPackage("Paket 8 RU"), true);
  assert.equal(isNoExpiryPackage("Paket 8 ru "), true);
  assert.equal(isNoExpiryPackage("Paket RU Plus"), false);
});

t("no fixed H-7/H-14 schedule: a patient on rhythm is NOT reminded even 14 days before expiry", () => {
  const d = decideReminder(pkg({ end_date: iso(14), sessions_remaining: 1 }), ctx({ sessionDates: [iso(-3), iso(-6), iso(-10)] }));
  assert.equal(d.action, "skip");
});

t("patient who passed own rhythm is reminded (2x/week -> overdue after 6 days)", () => {
  const d = decideReminder(pkg(), ctx({ sessionDates: [iso(-7)] }));
  assert.equal(d.action, "remind");
  if (d.action === "remind") assert.equal(d.trigger, "melewati ritme");
});

t("1x/week package (<=3 sessions) is overdue only after ~11 days", () => {
  const p = pkg({ total_sessions: 3, sessions_remaining: 1, end_date: iso(60) });
  assert.equal(decideReminder(p, ctx({ sessionDates: [iso(-8)] })).action, "skip");
  assert.equal(decideReminder(p, ctx({ sessionDates: [iso(-11)] })).action, "remind");
});

t("recently treated (<3 days) is never reminded", () => {
  const d = decideReminder(pkg({ end_date: iso(5), sessions_remaining: 5 }), ctx({ sessionDates: [iso(-1)] }));
  assert.equal(d.action, "skip");
});

t("upcoming appointment skips patient", () => {
  assert.equal(decideReminder(pkg(), ctx({ sessionDates: [iso(-20)], hasUpcomingAppointment: true })).action, "skip");
});

t("sessions will not run out before expiry -> reminded with higher recommended frequency", () => {
  const d = decideReminder(pkg({ sessions_remaining: 6, end_date: iso(14) }), ctx({ sessionDates: [iso(-4)] }));
  assert.equal(d.action, "remind");
  if (d.action === "remind") {
    assert.equal(d.trigger, "sesi tidak akan habis");
    assert.equal(d.paceSesiPerMinggu, 3);
  }
});

t("last call in final 3 days when sessions remain", () => {
  const d = decideReminder(pkg({ sessions_remaining: 1, end_date: iso(2), total_sessions: 3 }), ctx({ sessionDates: [iso(-4)] }));
  assert.equal(d.action, "remind");
});

t("cooldown: not reminded twice within 7 days", () => {
  const d = decideReminder(pkg(), ctx({ sessionDates: [iso(-20)], lastReminderAt: new Date(now.getTime() - 2 * 86400000).toISOString() }));
  assert.equal(d.action, "skip");
});

t("RU package keeps appearing as manual reminders, without expiry", () => {
  const p = pkg({ package_name: "Paket 8 RU", end_date: null, total_sessions: 8, sessions_remaining: 5 });
  const d = decideReminder(p, ctx({ sessionDates: [iso(-9)] }));
  assert.equal(d.action, "remind");
  if (d.action === "remind") {
    assert.equal(d.manual, true);
    assert.equal(d.daysLeft, null);
  }
  const later = decideReminder(p, ctx({ sessionDates: [iso(-9)], lastReminderAt: new Date(now.getTime() - 8 * 86400000).toISOString() }));
  assert.equal(later.action, "remind");
});

t("RU on rhythm is not shown", () => {
  const p = pkg({ package_name: "Paket 8 RU", end_date: null, total_sessions: 8, sessions_remaining: 5 });
  assert.equal(decideReminder(p, ctx({ sessionDates: [iso(-4)] })).action, "skip");
});

t("non-RU without end_date is skipped", () => {
  assert.equal(decideReminder(pkg({ end_date: null }), ctx()).action, "skip");
});

t("no session yet: counts from package start date", () => {
  const d = decideReminder(pkg({ start_date: iso(-9) }), ctx({ sessionDates: [] }));
  assert.equal(d.action, "remind");
});

t("default pace: <=3 sessions 1x/week, >3 sessions 2x/week", () => {
  assert.equal(defaultPacePerWeek(3), 1);
  assert.equal(defaultPacePerWeek(4), 2);
});

t("observed pace needs at least 3 sessions in 8 weeks", () => {
  assert.equal(observedPacePerWeek(["2026-12-01", "2026-12-08"], now), null);
  assert.equal(observedPacePerWeek(["2026-11-01", "2026-11-10", "2026-11-20", "2026-12-01"], now), 0.6);
});

t("widening gaps detected (every 4 days, then 7 days)", () => {
  const dates = ["2026-10-01", "2026-10-05", "2026-10-09", "2026-10-13", "2026-10-17", "2026-10-24"];
  assert.equal(isGapWidening(dates), true);
  assert.equal(isGapWidening(["2026-10-01", "2026-10-05", "2026-10-09", "2026-10-13", "2026-10-17", "2026-10-21"]), false);
});

console.log(`\n${n} tests passed`);
