// Webhook Facebook Page (objek "page"): DM Messenger dan komentar di postingan Page → inbox aplikasi.
//
// GET  : verifikasi Meta (hub.mode=subscribe, hub.verify_token = secret FB_WEBHOOK_VERIFY_TOKEN, balas hub.challenge).
// POST : tanda tangan X-Hub-Signature-256 diperiksa dengan kunci aplikasi Meta (IG_APP_SECRET / META_APP_SECRET,
//        app yang sama dengan Instagram). Tanda tangan salah = ditolak.
//
// Tidak ada balasan otomatis dari tahap ini (lihat _shared/fb_events.ts dan docs/FACEBOOK_PAGE.md).
// Deploy dengan verify_jwt = false (Meta tidak membawa JWT Supabase).

import { createClient } from "npm:@supabase/supabase-js@2";
import { igClinicId, validSignature } from "../_shared/instagram.ts";
import { parseComment, parseDm, storeComment, storeDm } from "../_shared/fb_events.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const MAX_BODY = 256 * 1024;

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

async function process(payload: any) {
  const db = admin();
  const clinicId = igClinicId();
  for (const entry of payload?.entry || []) {
    const pageId = String(entry?.id || "");
    if (!pageId) continue;
    for (const m of entry?.messaging || []) {
      try {
        const p = parseDm(m, pageId);
        if (p) await storeDm(db, clinicId, p);
      } catch (e) {
        console.error("[fb-webhook] pesan gagal", e);
      }
    }
    for (const change of entry?.changes || []) {
      try {
        const c = parseComment(change, pageId);
        if (c) await storeComment(db, clinicId, c);
      } catch (e) {
        console.error("[fb-webhook] komentar gagal", e);
      }
    }
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const want = Deno.env.get("FB_WEBHOOK_VERIFY_TOKEN");
    const ok = url.searchParams.get("hub.mode") === "subscribe" && !!want &&
      url.searchParams.get("hub.verify_token") === want;
    return ok
      ? new Response(url.searchParams.get("hub.challenge") || "", { status: 200 })
      : new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return new Response("Too large", { status: 413 });
  if (!(await validSignature(raw, req.headers.get("x-hub-signature-256")))) {
    console.warn("[fb-webhook] tanda tangan tidak valid");
    return new Response("Invalid signature", { status: 401 });
  }
  let payload: any;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  if (payload?.object !== "page") return new Response("ok", { status: 200 });

  // Balas 200 secepatnya (Meta mengulang bila lambat); pengolahan lanjut di belakang.
  const job = process(payload).catch((e) => console.error("[fb-webhook] gagal", e));
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(job);
  else await job;
  return new Response("ok", { status: 200 });
});
