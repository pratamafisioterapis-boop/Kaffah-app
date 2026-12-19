// Kirim satu event booking (Schedule) atau lead (Lead) ke dataset Meta Kaffah physio.
//
// POST { event: "Lead" | "Schedule", event_id, phone? | ph_sha256? }
//   - phone: nomor mentah, di-hash di sini lalu dibuang. Hanya hash yang dikirim ke Meta.
//   - ph_sha256: hash yang sudah dihitung pemanggil (disarankan bila data ada di database).
// Pengiriman ulang dengan event_id yang sama dilewati (tabel meta_capi_events).
// Log hanya memuat nama event dan status, tidak pernah nomor atau hash.
//
// Auth: header x-internal-secret = TELEGRAM_INTERNAL_SECRET (sama dengan fungsi internal lain).
// Deploy dengan verify_jwt = false.

import { createClient } from "npm:@supabase/supabase-js@2";
import { buildCapiBody, CAPI_EVENTS, hashPhoneForMeta, isSha256Hex, sendCapiEvent, type CapiEvent } from "../_shared/meta_capi.ts";

const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET") ?? "";
const TEST_CODE = Deno.env.get("META_CAPI_TEST_EVENT_CODE") ?? null;

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const EVENT_ID = /^[A-Za-z0-9_.:-]{3,100}$/;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!SECRET || !safeEqual(req.headers.get("x-internal-secret") ?? "", SECRET)) return json({ ok: false }, 401);

  const p = await req.json().catch(() => null);
  if (!p) return json({ ok: false, error: "JSON tidak valid" }, 400);
  const event = String(p.event ?? "") as CapiEvent;
  if (!(CAPI_EVENTS as readonly string[]).includes(event)) return json({ ok: false, error: "event tidak didukung" }, 400);
  const eventId = String(p.event_id ?? "");
  if (!EVENT_ID.test(eventId)) return json({ ok: false, error: "event_id tidak valid" }, 400);

  let phoneHash: string | null = null;
  if (p.ph_sha256 !== undefined) {
    phoneHash = isSha256Hex(p.ph_sha256) ? p.ph_sha256 : null;
  } else if (p.phone !== undefined) {
    phoneHash = await hashPhoneForMeta(String(p.phone));
  }
  if (!phoneHash) return json({ ok: false, error: "nomor telepon tidak valid" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: seen } = await db.from("meta_capi_events").select("event_id, status").eq("event_id", eventId).maybeSingle();
  if (seen?.status === "sent") return json({ ok: true, duplicate: true });

  const now = Math.floor(Date.now() / 1000);
  const res = await sendCapiEvent(buildCapiBody({ event, eventId, eventTimeSec: now, phoneHash }, TEST_CODE));
  await db.from("meta_capi_events").upsert({
    event_id: eventId,
    event_name: event,
    status: res.ok ? "sent" : "failed",
    http_status: res.status,
    last_error: res.ok ? null : (res.error ?? "").slice(0, 200),
    updated_at: new Date().toISOString(),
  }, { onConflict: "event_id" });
  console.log(`[meta-capi-event] ${event} ${res.ok ? "terkirim" : "gagal"} status=${res.status}`);
  return json({ ok: res.ok, status: res.status, error: res.error }, res.ok ? 200 : 502);
});
