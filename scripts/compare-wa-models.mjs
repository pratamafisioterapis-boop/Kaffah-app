#!/usr/bin/env node
// Bandingkan dua model AI WhatsApp pada soal uji tetap (wa_ai_eval_cases). Murni simulasi:
// tidak ada booking yang ditulis dan tidak ada pesan WA yang dikirim.
//
// Pakai:
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/compare-wa-models.mjs --models claude-haiku-A,claude-haiku-B
//                                        [--kinds booking] [--limit 3] [--out laporan.md]
//
// --kinds: booking (default), atau campuran: booking,reply,handoff,silent
// Kunci diambil dari environment; JANGAN ditulis ke repo.
//
// Hasil: untuk tiap soal, tindakan inti (jenis, terapis, jam, pasien/nama) dari tiap model dibandingkan
// dengan model pertama (patokan). Kode keluar 1 bila ada perbedaan atau error.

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
const models = (args.models || "").split(",").map((s) => s.trim()).filter(Boolean);
const kinds = (args.kinds || "booking").split(",").map((s) => s.trim()).filter(Boolean);
const limit = Math.min(5, Math.max(1, Number(args.limit) || 3));
if (models.length < 2) {
  console.error("--models butuh minimal 2 model Haiku berbeda (server mengabaikan model lain; yang pertama jadi patokan).");
  process.exit(2);
}
const [base, ...others] = models;

async function batch(offset) {
  const res = await fetch(`${url.replace(/\/$/, "")}/functions/v1/wa-ai-reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model_compare: true, models, kinds, offset, limit }),
    signal: AbortSignal.timeout(170_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

/** Bagian tindakan yang HARUS identik. Teks keluhan/catatan boleh beda kata, jadi tidak dibandingkan. */
function core(r) {
  if (!r) return "(tidak ada hasil)";
  if (r.error) return `ERROR: ${r.error}`;
  const acts = (r.acts || []).map((a) => ({
    type: a.type,
    therapist_id: a.therapist_id ?? null,
    start: a.start ?? null,
    patient_id: a.patient_id ?? null,
    guest_name: a.guest_name ? String(a.guest_name).trim().toLowerCase() : null,
    appointment_id: a.appointment_id ?? null,
    to: a.to ?? null,
  }));
  return JSON.stringify({ handoff: !!r.handoff, acts });
}
const show = (r) => {
  if (!r) return "-";
  if (r.error) return `ERROR ${r.error}`;
  const acts = (r.acts || []).map((a) => `${a.type} ${a.start ? String(a.start).slice(0, 16) : ""} terapis=${String(a.therapist_id || "").slice(0, 8)} ${a.patient_id ? "pasien=" + String(a.patient_id).slice(0, 8) : "tamu=" + (a.guest_name || "-")}`.trim());
  return `${r.handoff ? "[HANDOFF] " : ""}${acts.join(" | ") || "(tanpa tindakan)"}${r.reply ? ` · balasan: "${String(r.reply).replace(/\s+/g, " ").slice(0, 120)}"` : ""}`;
};

const rows = [];
for (let offset = 0; ; offset += limit) {
  const { cases } = await batch(offset);
  if (!cases?.length) break;
  for (const c of cases) {
    const ref = c.results[base];
    const diffs = others.map((m) => ({ model: m, same: core(c.results[m]) === core(ref), r: c.results[m] }));
    rows.push({ c, ref, diffs });
    const flag = diffs.every((d) => d.same) && !ref?.error ? "SAMA " : "BEDA ";
    console.log(`${flag} ${c.title}`);
  }
  if (cases.length < limit) break;
}

const total = rows.length;
const bad = rows.filter((x) => x.ref?.error || x.diffs.some((d) => !d.same));
const lines = [
  `# Perbandingan model AI WhatsApp`,
  `Patokan: ${base} · Dibandingkan: ${others.join(", ")} · Jenis soal: ${kinds.join(", ")}`,
  `Soal: ${total} · Sama persis: ${total - bad.length} · Beda/error: ${bad.length}`,
  "",
];
if (!total) lines.push("Tidak ada soal uji dengan jenis itu. Tambahkan lewat koreksi owner atau tabel wa_ai_eval_cases.");
for (const x of bad) {
  lines.push(`## ${x.c.title}`, `Seharusnya (${x.c.expected_kind}): ${String(x.c.expected).slice(0, 200)}`, "Percakapan terakhir:", "```", String(x.c.transcript).split("\n").slice(-4).join("\n"), "```");
  lines.push(`- ${base} (patokan): ${show(x.ref)}`);
  for (const d of x.diffs) lines.push(`- ${d.model}: ${show(d.r)}${d.same ? "  ✔ sama" : "  ✘ BEDA"}`);
  lines.push("");
}
const report = lines.join("\n");
console.log("\n" + report);
if (args.out) writeFileSync(args.out, report);
process.exit(bad.length ? 1 : 0);
