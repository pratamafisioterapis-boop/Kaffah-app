// Webhook balasan (komentar) Threads → inbox aplikasi → asisten AI (balasan publik).
//
// GET  : verifikasi Meta (hub.mode=subscribe, hub.verify_token = secret THREADS_VERIFY_TOKEN, balas hub.challenge).
// POST : event object "threads" yang ditandatangani Meta (X-Hub-Signature-256 dengan THREADS_APP_SECRET).
//        Tanda tangan salah = ditolak. Balasan pasien dicatat di wa_inbox_* (channel threads, wa_id "th:<username>"),
//        lalu wa-ai-reply diberi tahu. Balasan AI hanya aktif bila owner menyalakan saklar Threads (ai_threads_enabled).
//
// Deploy dengan verify_jwt = false (Meta tidak membawa JWT Supabase).

import { createClient } from "npm:@supabase/supabase-js@2";
import { igClinicId } from "../_shared/instagram.ts";
import { parseThreadsWebhook, validThreadsSignature } from "../_shared/threads.ts";
import { handleThreadsEvent } from "../_shared/threads_events.ts";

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
  for (const ev of parseThreadsWebhook(payload)) {
    try {
      await handleThreadsEvent(db, clinicId, ev);
    } catch (e) {
      console.error("[threads-webhook] event gagal", e);
    }
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" &&
      !!Deno.env.get("THREADS_VERIFY_TOKEN") &&
      url.searchParams.get("hub.verify_token") === Deno.env.get("THREADS_VERIFY_TOKEN");
    return ok
      ? new Response(url.searchParams.get("hub.challenge") || "", { status: 200 })
      : new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return new Response("Too large", { status: 413 });
  if (!(await validThreadsSignature(raw, req.headers.get("x-hub-signature-256")))) {
    console.warn("[threads-webhook] tanda tangan tidak valid");
    return new Response("Invalid signature", { status: 401 });
  }
  let payload: any;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  if (payload?.object !== "threads") return new Response("ok", { status: 200 });

  // Balas 200 secepatnya (Meta mengulang bila lambat); pengolahan lanjut di belakang.
  const job = process(payload).catch((e) => console.error("[threads-webhook] gagal", e));
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(job);
  else await job;
  return new Response("ok", { status: 200 });
});
