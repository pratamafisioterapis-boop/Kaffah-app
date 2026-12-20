// Penjadwal pengingat paket pintar (lihat _shared/package_reminder.ts untuk aturan waktunya).
//
// - Paket biasa: dikirim otomatis lewat template Watzap paket_sisa_sesi_v2.
// - Paket RU (tanpa masa berlaku): TIDAK dikirim otomatis. Muncul sebagai kartu di tab Paket
//   (Follow Up Management, follow_up_type = 'package_manual') untuk dikirim terapis lewat tautan WA.
//
// Pengaman: wa_ai_settings.package_reminder_enabled harus true untuk klinik tersebut, dan
// PACKAGE_REMINDER_TEMPLATE_APPROVED harus true. Pengiriman otomatis dibatasi per hari.

import { decideReminder, type PackageContext, type PackageInput } from "./package_reminder.ts";
import { greetingFor } from "./wa_followup.ts";
import { normalizePhone } from "./wa.ts";

export const PACKAGE_REMINDER_TEMPLATE_NAME = "paket_sisa_sesi_v2";
// Disetujui Meta 2026-12-20 (kategori MARKETING).
export const PACKAGE_REMINDER_TEMPLATE_APPROVED = true;
// Batas pesan template otomatis per klinik per hari, supaya tidak ada lonjakan kiriman.
export const MAX_AUTO_SENDS_PER_DAY = 8;

const DAY_MS = 24 * 60 * 60 * 1000;

// Teks pengingat manual untuk paket RU (tanpa kalimat masa berlaku).
export function manualReminderText(salam: string, nama: string, sisaSesi: number, frekuensi: number): string {
  return `${salam} ${nama}, paket terapi Anda masih tersisa ${sisaSesi} sesi. Terapi yang teratur, sekitar ${frekuensi} kali seminggu, membantu pemulihan berjalan lebih konsisten, sehingga kami menyarankan untuk menjadwalkan sesi berikutnya dalam waktu dekat. Apabila keluhan Anda sudah membaik, sisa sesi juga dapat digunakan oleh anggota keluarga Anda. Silakan hubungi kami untuk pengaturannya.`;
}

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
    .select("id, clinic_id, patient_id, package_name, sessions_remaining, total_sessions, start_date, end_date, target_sesi_per_minggu, last_reminder_at, patient:patients(full_name, nickname, phone)")
    .in("clinic_id", clinicIds)
    .in("status", ["aktif", "diperpanjang"])
    .gt("sessions_remaining", 0);

  const rows = (pkgs ?? []) as any[];
  if (rows.length === 0) return { processed: 0, dryRun };

  // Tanggal sesi diambil dari rekap harian PER PAKET (bukan dari janji pemilik), supaya sesi yang
  // dipakai anggota keluarga ikut terhitung. Pemakai lain paket juga dicek janji mendatangnya.
  const sinceDate = new Date(now.getTime() - 56 * DAY_MS).toISOString().slice(0, 10);
  const { data: recaps } = await admin
    .from("daily_recaps")
    .select("package_tracking_id, recap_date, actual_patient_id, status, is_package_purchase")
    .in("package_tracking_id", rows.map((p) => p.id))
    .gte("recap_date", sinceDate);

  const todayIso = now.toISOString().slice(0, 10);
  const usage = new Map<string, { dates: string[]; users: Set<string> }>();
  for (const r of (recaps ?? []) as any[]) {
    if (r.status === "cancelled" || r.is_package_purchase === true) continue;
    const day = String(r.recap_date).slice(0, 10);
    if (day > todayIso) continue;
    const entry = usage.get(r.package_tracking_id) ?? { dates: [], users: new Set<string>() };
    entry.dates.push(day);
    if (r.actual_patient_id) entry.users.add(r.actual_patient_id);
    usage.set(r.package_tracking_id, entry);
  }

  const patientIds = [...new Set([
    ...rows.map((p) => p.patient_id as string),
    ...[...usage.values()].flatMap((u) => [...u.users]),
  ])];
  const { data: appts } = await admin
    .from("appointments")
    .select("patient_id, appointment_date, status")
    .in("patient_id", patientIds)
    .in("status", ["confirmed", "rescheduled"])
    .gt("appointment_date", now.toISOString());
  const hasUpcomingBy = new Set<string>((appts ?? []).map((a: any) => a.patient_id));

  // Keputusan yang sudah tercatat hari ini (agar tidak dobel) dan jumlah kiriman otomatis hari ini.
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);
  const { data: recent } = await admin
    .from("package_reminder_log")
    .select("package_id, decision, reason")
    .in("package_id", rows.map((p) => p.id))
    .gte("created_at", todayStart.toISOString());
  const already = new Set((recent ?? []).map((r: any) => r.package_id));
  let autoSentToday = (recent ?? []).filter((r: any) => r.decision === "remind" && !String(r.reason).includes("manual")).length;

  // Tab Paket hanya menampilkan entri bertanggal hari ini (WITA). Kartu RU yang belum dikerjakan
  // digulung ke hari ini supaya terus muncul sampai terapis menanganinya; kartu baru tidak dibuat
  // selama kartu lama masih menunggu.
  const todayWita = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data: pendingManual } = await admin
    .from("follow_up_queue")
    .select("id, source_id, scheduled_date")
    .eq("follow_up_type", "package_manual")
    .eq("status", "pending")
    .in("clinic_id", clinicIds);
  const hasPendingManual = new Set<string>((pendingManual ?? []).map((r: any) => r.source_id));
  const staleIds = (pendingManual ?? []).filter((r: any) => r.scheduled_date < todayWita).map((r: any) => r.id);
  if (staleIds.length > 0) {
    await admin.from("follow_up_queue").update({ scheduled_date: todayWita }).in("id", staleIds);
  }

  const salam = greetingFor(now);
  const logRows: any[] = [];
  let sent = 0;
  let manualQueued = 0;

  for (const p of rows) {
    if (already.has(p.id) || hasPendingManual.has(p.id)) continue;
    const u = usage.get(p.id) ?? { dates: [], users: new Set<string>() };
    const info = {
      dates: u.dates,
      upcoming: hasUpcomingBy.has(p.patient_id) || [...u.users].some((id) => hasUpcomingBy.has(id)),
    };
    const pkg: PackageInput = {
      package_name: p.package_name,
      sessions_remaining: p.sessions_remaining,
      total_sessions: p.total_sessions,
      start_date: p.start_date,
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
    if (d.action !== "remind") continue; // keputusan "skip" tidak dicatat

    const phone = p.patient?.phone;
    // Sapaan memakai panggilan (sudah memuat Mba/Mas/Ibu/Bapak), bukan nama lengkap.
    const nama = String(p.patient?.nickname || p.patient?.full_name || "Pasien").trim();
    const log: any = {
      clinic_id: p.clinic_id,
      package_id: p.id,
      patient_id: p.patient_id,
      decision: "remind",
      reason: `${d.trigger}${d.manual ? " (manual)" : ""}`,
      offset_days: d.daysLeft,
      pace_sesi_per_minggu: d.paceSesiPerMinggu,
      pace_source: d.paceSource,
      dry_run: dryRun,
    };

    // Klaim atomik: dua penyapu bisa berjalan bersamaan, jadi hanya yang berhasil mengubah
    // last_reminder_at dari nilai yang dibacanya yang boleh mengirim. Yang kalah melewati paket ini.
    const claim = async (): Promise<boolean> => {
      let q = admin.from("package_tracking").update({ last_reminder_at: now.toISOString() }).eq("id", p.id);
      q = p.last_reminder_at == null ? q.is("last_reminder_at", null) : q.eq("last_reminder_at", p.last_reminder_at);
      const { data: won } = await q.select("id");
      return Array.isArray(won) && won.length > 0;
    };
    const releaseClaim = async () => {
      await admin.from("package_tracking").update({ last_reminder_at: p.last_reminder_at ?? null }).eq("id", p.id);
    };

    if (!dryRun) {
      if (!phone) {
        log.reason = `${log.reason}; tidak ada nomor pasien`;
      } else if (!d.manual && autoSentToday >= MAX_AUTO_SENDS_PER_DAY) {
        continue; // batas harian tercapai; dicoba lagi besok (tidak dicatat)
      } else if (!(await claim())) {
        continue; // proses lain sudah menangani paket ini
      } else if (d.manual) {
        // Paket RU: kartu manual di tab Paket, dikirim terapis lewat tautan WA.
        const { error } = await admin.from("follow_up_queue").insert({
          clinic_id: p.clinic_id,
          patient_id: p.patient_id,
          phone_number: phone,
          follow_up_type: "package_manual",
          source_id: p.id,
          source_table: "package_tracking",
          message_content: manualReminderText(salam, nama, p.sessions_remaining, d.paceSesiPerMinggu),
          status: "pending",
          scheduled_date: todayWita,
          scheduled_time: "10:00",
        });
        if (error && error.code !== "23505") {
          log.reason = `${log.reason}; gagal antre: ${error.message}`.slice(0, 300);
          await releaseClaim();
        } else {
          manualQueued++;
        }
      } else {
        const err = await sendPackageTemplate(admin, p.clinic_id, phone, {
          waktu: salam.replace(/^Selamat /, ""),
          nama,
          jumlah_sesi: String(p.sessions_remaining),
          sisa_hari: String(d.daysLeft ?? ""),
          frekuensi: String(d.paceSesiPerMinggu),
        });
        autoSentToday++;
        if (err) {
          log.reason = `${log.reason}; gagal kirim: ${err}`.slice(0, 300);
          await releaseClaim();
        } else {
          sent++;
        }
      }
    }
    logRows.push(log);
  }

  if (logRows.length > 0) {
    const { error } = await admin.from("package_reminder_log").insert(logRows);
    if (error) throw new Error(`package_reminder_log: ${error.message}`);
  }
  return { processed: rows.length, logged: logRows.length, sent, manualQueued, dryRun };
}
