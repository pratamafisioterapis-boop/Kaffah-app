// Webhook DM Instagram (Instagram API with Instagram Login) → inbox aplikasi → asisten AI.
//
// GET  : verifikasi Meta (hub.mode=subscribe, hub.verify_token = secret IG_VERIFY_TOKEN, balas hub.challenge).
//        ?setup=<IG_VERIFY_TOKEN> : sambungkan akun klinik ke webhook messages & laporkan statusnya (JSON).
// POST : event "messages" ditandatangani Meta (X-Hub-Signature-256 dengan IG_APP_SECRET). Tanda tangan
//        salah = ditolak. Pesan pasien dicatat di wa_inbox_* (channel instagram, wa_id "ig:<IGSID>"),
//        lalu wa-ai-reply diberi tahu, persis seperti pesan WhatsApp dari Watzap.
// Echo (pesan yang dikirim akun klinik, mis. admin membalas dari aplikasi Instagram di HP) dicatat
// sebagai balasan admin, supaya AI tahu chat itu sudah ditangani dan tidak membalas dobel.
//
// Deploy dengan verify_jwt = false (Meta tidak membawa JWT Supabase).

import { createClient } from "npm:@supabase/supabase-js@2";
import { igClinicId, igSetup, validSignature } from "../_shared/instagram.ts";
import { handleEvent } from "../_shared/ig_events.ts";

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
    const accountId = String(entry?.id || "");
    if (accountId) {
      // Catat ID akun Instagram klinik (sekali) untuk diagnosa & pemetaan.
      await db.from("ig_accounts").upsert(
        { clinic_id: clinicId, ig_user_id: accountId, updated_at: new Date().toISOString() },
        { onConflict: "clinic_id", ignoreDuplicates: false },
      ).then(({ error }: any) => error && console.error("[ig-webhook] simpan akun gagal", error.message));
    }
    for (const m of entry?.messaging || []) {
      try {
        await handleEvent(db, clinicId, accountId, m);
      } catch (e) {
        console.error("[ig-webhook] event gagal", e);
      }
    }
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET" && url.searchParams.has("setup")) {
    const want = Deno.env.get("IG_VERIFY_TOKEN");
    if (!want || url.searchParams.get("setup") !== want) return new Response("Forbidden", { status: 403 });
    const out = await igSetup(admin(), igClinicId()).catch((e) => ({ ok: false, pesan: String(e?.message || e) }));
    return new Response(JSON.stringify(out, null, 2), {
      status: 200, headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" &&
      !!Deno.env.get("IG_VERIFY_TOKEN") &&
      url.searchParams.get("hub.verify_token") === Deno.env.get("IG_VERIFY_TOKEN");
    return ok
      ? new Response(url.searchParams.get("hub.challenge") || "", { status: 200 })
      : new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return new Response("Too large", { status: 413 });
  if (!(await validSignature(raw, req.headers.get("x-hub-signature-256")))) {
    console.warn("[ig-webhook] tanda tangan tidak valid");
    return new Response("Invalid signature", { status: 401 });
  }
  let payload: any;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  if (payload?.object !== "instagram") return new Response("ok", { status: 200 });

  // Balas 200 secepatnya (Meta mengulang bila lambat); pengolahan lanjut di belakang.
  const job = process(payload).catch((e) => console.error("[ig-webhook] gagal", e));
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(job);
  else await job;
  return new Response("ok", { status: 200 });
});
