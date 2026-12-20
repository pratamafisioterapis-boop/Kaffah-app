// Penjadwal pengingat paket pintar. MODE UJI COBA: hanya menghitung keputusan dan mencatat
// ke package_reminder_log. Tidak ada pesan WhatsApp yang dikirim dari sini.
//
// Dua lapis pengaman sebelum pengiriman bisa dinyalakan:
// 1. PACKAGE_REMINDER_TEMPLATE_APPROVED harus diubah menjadi true setelah Meta menyetujui
//    template paket_sisa_sesi.
// 2. wa_ai_settings.package_reminder_enabled harus true untuk klinik tersebut.
// Pengiriman sendiri belum dibangun; saat ini scanner hanya mencatat (dry_run = true).

import { decideReminder, type PackageContext, type PackageInput } from "./package_reminder.ts";
import { greetingFor } from "./wa_followup.ts";
import { normalizePhone } from "./wa.ts";

export const PACKAGE_REMINDER_TEMPLATE_NAME = "paket_sisa_sesi";
// Disetujui Meta 2026-12-20 (kategori MARKETING). Pengiriman tetap butuh
// wa_ai_settings.package_reminder_enabled = true.
export const PACKAGE_REMINDER_TEMPLATE_APPROVED = true;

const DAY_MS = 24 * 60 * 60 * 1000;

// Kirim satu pengingat lewat template Watzap. Mengembalikan null bila berhasil, atau pesan galat.
async function sendPackageTemplate(admin: any, clinicId: string, phone: string, vars: Record<string, string>): Promise<string | null> {
  const { data: wa } = await admin.from("wa_settings")
    .select("api_key, number_key").eq("clinic_id", clinicId).maybeSingle();
  if (!wa?.api_key || !wa.number_key || wa.number_key === "ALL") return "Watzap belum tersambung";
  const res = await fetch("https://api.watzap.id/v1/waba_send_message_template", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      api_key: wa.api_key,
      number_key: wa.number_key,
      phone_no: normalizePhone(phone),
      template_name: PACKAGE_REMINDER_TEMPLATE_NAME,
      template_language: "id",
      parameter: [vars],
    }),
  });
  let out: any = {};
  try { out = JSON.parse(await res.text()); } catch { /* kosong */ }
  if (res.ok && out?.ack === "successfully") return null;
  return String(out?.message || `HTTP ${res.status}`).slice(0, 300);
}

export async function packageReminderScan(admin: any, now: Date = new Date()) {
  const { data: settings } = await admin
    .from("wa_ai_settings")
    .select("clinic_id")
    .eq("package_reminder_enabled", true);
  const clinicIds: string[] = (settings ?? []).map((s: any) => s.clinic_id);
  if (clinicIds.length === 0) return { processed: 0, dryRun: true };

  const dryRun = !PACKAGE_REMINDER_TEMPLATE_APPROVED;
  const { data: pkgs } = await admin
    .from("package_tracking")
    .select("id, clinic_id, patient_id, package_name, sessions_remaining, total_sessions, end_date, target_sesi_per_minggu, last_reminder_at, patient:patients(full_name, phone)")
    .in("clinic_id", clinicIds)
    .eq("status", "aktif")
    .not("end_date", "is", null)
    .gt("sessions_remaining", 0);

  const rows = (pkgs ?? []) as any[];
  if (rows.length === 0) return { processed: 0, dryRun };

  const patientIds = [...new Set(rows.map((p) => p.patient_id))];
  const since = new Date(now.getTime() - 56 * DAY_MS).toISOString();
  const { data: appts } = await admin
    .from("appointments")
    .select("patient_id, appointment_date, status")
    .in("patient_id", patientIds)
    .in("status", ["confirmed", "rescheduled"])
    .gte("appointment_date", since);

  const byPatient = new Map<string, { dates: string[]; upcoming: boolean }>();
  for (const a of (appts ?? []) as any[]) {
    const entry = byPatient.get(a.patient_id) ?? { dates: [], upcoming: false };
    const when = new Date(a.appointment_date);
    if (when.getTime() > now.getTime()) entry.upcoming = true;
    else entry.dates.push(when.toISOString().slice(0, 10));
    byPatient.set(a.patient_id, entry);
  }

  const logRows: any[] = [];
  for (const p of rows) {
    const info = byPatient.get(p.patient_id) ?? { dates: [], upcoming: false };
    const pkg: PackageInput = {
      package_name: p.package_name,
      sessions_remaining: p.sessions_remaining,
      total_sessions: p.total_sessions,
      end_date: p.end_date,
      target_sesi_per_minggu: p.target_sesi_per_minggu,
    };
    const ctx: PackageContext = {
      sessionDates: info.dates,
      hasUpcomingAppointment: info.upcoming,
      lastReminderAt: p.last_reminder_at,
      now,
    };
    const d = decideReminder(pkg, ctx);
    logRows.push({
      clinic_id: p.clinic_id,
      package_id: p.id,
      patient_id: p.patient_id,
      decision: d.action === "remind" ? "remind" : d.action === "flag_therapist" ? "flag_therapist" : "skip",
      reason: d.action === "remind" ? `H-${d.offsetDays}` : d.reason,
      offset_days: d.action === "remind" ? d.offsetDays : null,
      pace_sesi_per_minggu: d.action === "remind" ? d.paceSesiPerMinggu : null,
      pace_source: d.action === "remind" ? d.paceSource : null,
      dry_run: dryRun,
    });
  }

  // Catat hanya keputusan yang bukan "skip" berulang, agar log tidak membengkak tiap menit:
  // remind dan flag_therapist dicatat paling banyak sekali per paket per hari.
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);
  const { data: recent } = await admin
    .from("package_reminder_log")
    .select("package_id, decision")
    .in("package_id", rows.map((p) => p.id))
    .gte("created_at", todayStart.toISOString());
  const already = new Set((recent ?? []).map((r: any) => `${r.package_id}|${r.decision}`));
  const toInsert = logRows.filter((r) => r.decision === "skip" ? false : !already.has(`${r.package_id}|${r.decision}`));

  // Kirim hanya untuk keputusan "remind" yang belum tercatat hari ini.
  const byId = new Map(rows.map((p) => [p.id, p]));
  let sent = 0;
  for (const r of toInsert) {
    if (r.decision !== "remind" || dryRun) continue;
    const p: any = byId.get(r.package_id);
    const phone = p?.patient?.phone;
    if (!phone) { r.reason = "tidak ada nomor pasien"; r.decision = "skip"; continue; }
    const name = String(p.patient?.full_name || "Pasien").trim();
    const err = await sendPackageTemplate(admin, r.clinic_id, phone, {
      waktu: greetingFor(now).replace(/^Selamat /, ""),
      nama: name,
      jumlah_sesi: String(p.sessions_remaining),
      sisa_hari: String(r.offset_days),
      frekuensi: String(Math.max(1, Math.round(r.pace_sesi_per_minggu ?? 1))),
    });
    if (err) {
      r.reason = `gagal kirim: ${err}`;
    } else {
      sent++;
      await admin.from("package_tracking").update({ last_reminder_at: now.toISOString() }).eq("id", r.package_id);
    }
    r.dry_run = false;
  }
  // Keputusan "skip" tidak dicatat (sudah disaring di atas); sisanya dicatat.
  const finalRows = toInsert.filter((r) => r.decision !== "skip");
  if (finalRows.length > 0) {
    const { error } = await admin.from("package_reminder_log").insert(finalRows);
    if (error) throw new Error(`package_reminder_log: ${error.message}`);
  }
  return { processed: rows.length, logged: finalRows.length, sent, dryRun };
}
