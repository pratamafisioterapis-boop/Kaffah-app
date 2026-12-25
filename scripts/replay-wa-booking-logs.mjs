#!/usr/bin/env node
// Uji model AI WhatsApp dengan MENGULANG booking nyata terakhir: percakapan lama dijawab ulang oleh model uji,
// lalu keputusannya (terapis, tanggal+jam, pasien/nama tamu) dibandingkan dengan yang dulu dipilih model produksi.
// Murni simulasi: tidak menulis booking, tidak mengirim WA.
//
// Pakai:
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/replay-wa-booking-logs.mjs [--models claude-haiku-5-5] [--total 100] [--limit 3] [--out laporan.md]
//                                             [--control-model claude-sonnet-5-5|none] [--control-n 15]
//
// Hemat biaya: model uji (Haiku) dijalankan pada SEMUA kasus; model kontrol (Sonnet, jauh lebih mahal) hanya pada
// --control-n kasus pertama (default 15, dibulatkan ke kelipatan --limit). --control-model none = tanpa kontrol.
//
// Kunci diambil dari environment; JANGAN ditulis ke repo.
//
// Catatan metode:
// - Jadwal kosong masa lalu sudah tidak ada, jadi tiap terapis dianggap kosong 08:00-20:00 (+ slot yang dulu dipilih).
//   Yang diuji hanya PEMAHAMAN model, bukan ketersediaan slot (pengaman slot di kode produksi tidak berubah).
// - Model KEDUA dst. (mis. sonnet) berfungsi sebagai kontrol: bila Sonnet pun sering beda dari log lama, bedanya
//   berasal dari metode ulang (jadwal sintetis/variasi), bukan dari Haiku.
// - Terapis beda dengan jam & pasien sama dihitung terpisah: bila pasien tidak menyebut terapis, pilihan memang bebas.

import { writeFileSync } from "node:fs";

const args = Object.fromEntries(
  process.argv.slice(2).flatMap((a, i, all) => (a.startsWith("--") ? [[a.slice(2), all[i + 1]]] : [])),
);
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di environment.");
  process.exit(2);
}
const testModels = (args.models || "claude-haiku-5-5").split(",").map((s) => s.trim()).filter(Boolean);
const controlModel = (args["control-model"] || "claude-sonnet-5-5").trim();
const controlN = controlModel === "none" ? 0 : Math.max(0, Number(args["control-n"] ?? 15));
const models = controlN > 0 && !testModels.includes(controlModel) ? [...testModels, controlModel] : testModels;
const total = Math.min(300, Math.max(1, Number(args.total) || 100));
const limit = Math.min(4, Math.max(1, Number(args.limit) || 3));
const [test] = testModels;

async function batch(offset, ms) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`${url.replace(/\/$/, "")}/functions/v1/wa-ai-reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ replay_logs: true, models: ms, total, offset, limit }),
        signal: AbortSignal.timeout(170_000),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
      return JSON.parse(text);
    } catch (e) {
      if (attempt >= 1) throw e;
      console.error(`  gagal (${e.message}); coba lagi sekali...`);
    }
  }
}

const normName = (s) => String(s || "").toLowerCase().replace(/^ka\s+/, "").replace(/\s+/g, " ").trim();
const norm = (a) => ({
  start: String(a.start || "").slice(0, 16),
  therapist: a.therapist_id ?? null,
  who: a.patient_id ? `p:${a.patient_id}` : `g:${normName(a.guest_name)}`,
});
const bookings = (r) => (r?.acts || []).filter((a) => a.type === "create_booking").map(norm);
const setKey = (xs, f) => JSON.stringify(xs.map(f).sort());

/** MATCH | TERAPIS | TIDAK_BOOKING | HANDOFF | JAM | PASIEN | ERROR */
function classify(orig, r) {
  if (!r || r.error) return "ERROR";
  const o = orig.map(norm);
  const t = bookings(r);
  if (!t.length) return r.handoff ? "HANDOFF" : "TIDAK_BOOKING";
  if (setKey(o, (x) => [x.start, x.therapist, x.who]) === setKey(t, (x) => [x.start, x.therapist, x.who])) return "MATCH";
  if (setKey(o, (x) => [x.start, x.who]) === setKey(t, (x) => [x.start, x.who])) return "TERAPIS";
  if (setKey(o, (x) => x.who) !== setKey(t, (x) => x.who)) return "PASIEN";
  return "JAM";
}
const LABEL = {
  MATCH: "sama persis", TERAPIS: "hanya terapis beda", TIDAK_BOOKING: "tidak membuat booking", HANDOFF: "menyerahkan ke admin",
  JAM: "tanggal/jam beda", PASIEN: "pasien/nama beda", ERROR: "error",
};
const fmt = (xs) => xs.map((x) => `${x.start} terapis=${String(x.therapist || "").slice(0, 8)} ${x.who.slice(0, 40)}`).join(" | ") || "(tidak ada)";

const items = [];
for (let offset = 0; offset < total; offset += limit) {
  const ms = offset < controlN ? models : testModels;
  const { items: got } = await batch(offset, ms);
  if (!got?.length) break;
  for (const it of got) {
    const orig = it.original || [];
    const cls = Object.fromEntries(ms.map((m) => [m, classify(orig, it.results?.[m])]));
    items.push({ it, cls });
    console.log(`${String(items.length).padStart(3)}. ${it.at?.slice(0, 16)}  ${ms.map((m) => `${m.replace("claude-", "")}=${cls[m]}`).join("  ")}`);
  }
  if (got.length < limit) break;
}

const n = items.length;
const lines = [
  "# Uji ulang booking nyata terakhir",
  `Booking diuji: ${n} (terbaru dulu) · Model uji: ${test}${models.length > testModels.length ? ` · Kontrol (${items.filter((x) => x.cls[controlModel]).length} kasus pertama): ${controlModel}` : ""}`,
  "",
  "| Model | Sama persis | Hanya terapis beda | Tidak booking | Handoff | Jam beda | Pasien/nama beda | Error |",
  "|---|---|---|---|---|---|---|---|",
];
for (const m of models) {
  const mine = items.filter((x) => x.cls[m]);
  const c = (k) => mine.filter((x) => x.cls[m] === k).length;
  const pct = mine.length ? Math.round((c("MATCH") / mine.length) * 100) : 0;
  lines.push(`| ${m} (${mine.length} kasus) | ${c("MATCH")} (${pct}%) | ${c("TERAPIS")} | ${c("TIDAK_BOOKING")} | ${c("HANDOFF")} | ${c("JAM")} | ${c("PASIEN")} | ${c("ERROR")} |`);
}
const hard = items.filter((x) => !["MATCH", "TERAPIS"].includes(x.cls[test]));
const therapistOnly = items.filter((x) => x.cls[test] === "TERAPIS");
if (n === 0) {
  console.error("\nTidak ada booking yang bisa diuji (0 log ditemukan). Jangan simpulkan apa pun dari ini.");
  process.exit(3);
}
lines.push("", `Model uji **${test}**: ${n - hard.length - therapistOnly.length} sama persis, ${therapistOnly.length} hanya beda terapis, **${hard.length} berbeda di hal penting**.`);
lines.push(hard.length === 0
  ? "Tidak ada perbedaan penting. Cek dulu daftar 'hanya terapis beda' di bawah (apakah pasien memang menyebut terapis?)."
  : "Ada perbedaan penting: jangan ganti model sebelum tiap kasus di bawah dipahami.");
const section = (title, xs) => {
  if (!xs.length) return;
  lines.push("", `## ${title} (${xs.length})`);
  for (const { it, cls } of xs) {
    lines.push(
      "", `### ${it.at?.slice(0, 16)} · log ${it.log_id} · status booking sekarang: ${it.appointment_status ?? "?"}`,
      "```", it.tail || "(percakapan tidak tersedia)", "```",
      `- Dulu (produksi): ${fmt((it.original || []).map(norm))}`,
      ...models.filter((m) => cls[m]).map((m) => `- ${m} [${LABEL[cls[m]]}]: ${it.results?.[m]?.error ? it.results[m].error : fmt(bookings(it.results?.[m]))}${it.results?.[m]?.handoff ? " · handoff" : ""}${it.results?.[m]?.reply ? ` · balasan: "${String(it.results[m].reply).replace(/\s+/g, " ").slice(0, 160)}"` : ""}`),
    );
  }
};
section("Beda di hal penting (periksa satu per satu)", hard);
section("Hanya terapis beda (periksa apakah pasien menyebut terapis)", therapistOnly);
const report = lines.join("\n");
console.log("\n" + report);
if (args.out) writeFileSync(args.out, report);
process.exit(hard.length ? 1 : 0);
