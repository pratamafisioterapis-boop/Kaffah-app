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
import { describeIg, IG_PREFIX, igClinicId, igProfile, igSetup, igToken, validSignature } from "../_shared/instagram.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const MAX_BODY = 256 * 1024;
const ECHO_WAIT_MS = 5000;
const ECHO_DEDUP_MS = 3 * 60 * 1000;

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

async function conversationFor(db: any, clinicId: string, igsid: string) {
  const waId = `${IG_PREFIX}${igsid}`;
  const { data: existing } = await db.from("wa_inbox_conversations")
    .select("*").eq("clinic_id", clinicId).eq("wa_id", waId).maybeSingle();
  if (existing) return existing;
  let contactName: string | null = null;
  const token = await igToken(db, clinicId);
  if (token) {
    const p = await igProfile(token, igsid);
    contactName = p.username ? `@${p.username}${p.name ? ` (${p.name})` : ""}` : (p.name || null);
  }
  const { data: created, error } = await db.from("wa_inbox_conversations")
    .insert({ clinic_id: clinicId, wa_id: waId, contact_name: contactName })
    .select("*").single();
  if (!error) return created;
  const { data: again } = await db.from("wa_inbox_conversations")
    .select("*").eq("clinic_id", clinicId).eq("wa_id", waId).maybeSingle();
  return again;
}

async function notifyAi(conversationId: string, messageId: string) {
  try {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/wa-ai-reply`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify({ conversation_id: conversationId, message_id: messageId }),
      signal: AbortSignal.timeout(5000),
    });
    await res.text();
  } catch (e) {
    console.error("[ig-webhook] notifyAi gagal", e);
  }
}

async function handleEvent(db: any, clinicId: string, accountId: string, m: any) {
  const msg = m.message;
  if (!msg && !m.postback) return; // seen, reaction, referral, dll.: tidak dicatat
  if (msg?.is_deleted) return;
  const echo = !!msg?.is_echo;
  const igsid = String(echo ? m.recipient?.id : m.sender?.id || "");
  if (!igsid || igsid === accountId) return;
  const mid = String(msg?.mid || m.postback?.mid || "");
  if (!mid) return;
  const ts = m.timestamp ? new Date(Number(m.timestamp)).toISOString() : new Date().toISOString();
  const { type, body } = describeIg(m);

  const conv = await conversationFor(db, clinicId, igsid);
  if (!conv) return;

  if (echo) {
    // Kiriman AI/aplikasi tercatat sendiri saat dikirim; tunggu sebentar agar baris itu ada dulu.
    await new Promise((r) => setTimeout(r, ECHO_WAIT_MS));
    const { data: known } = await db.from("wa_inbox_messages").select("id").eq("wa_message_id", mid).maybeSingle();
    if (known) return;
    // Pada Unified Login, ID pesan di respons kirim dan di event echo bisa berbeda penulisannya
    // (awalan base64 lain), jadi cek ID saja meloloskan duplikat. Cadangan: kiriman aplikasi (AI/admin
    // dari dasbor, origin null) ke percakapan yang sama dengan isi identik dalam 3 menit terakhir.
    if (type === "text" || type === "button") {
      const since = new Date(Date.parse(ts) - ECHO_DEDUP_MS).toISOString();
      const { data: sameApp } = await db.from("wa_inbox_messages").select("id")
        .eq("conversation_id", conv.id).eq("direction", "out").eq("channel", "instagram")
        .is("origin", null).eq("body", body).gte("created_at", since).limit(1);
      if (sameApp?.length) return;
    }
    const { error } = await db.from("wa_inbox_messages").insert({
      clinic_id: clinicId, conversation_id: conv.id, direction: "out", wa_message_id: mid,
      msg_type: type === "unsupported" ? "text" : type, body, status: "sent", status_at: ts,
      channel: "instagram", origin: "admin_device", created_at: ts,
    });
    if (error && error.code !== "23505") console.error("[ig-webhook] catat echo gagal", error.message);
    else await db.from("wa_inbox_conversations").update({ last_message_at: ts, last_preview: body.slice(0, 120) }).eq("id", conv.id);
    return;
  }

  const { data: row, error } = await db.from("wa_inbox_messages").insert({
    clinic_id: clinicId, conversation_id: conv.id, direction: "in", wa_message_id: mid,
    msg_type: type, body, status: "received", channel: "instagram",
    reply_to_wa_message_id: msg?.reply_to?.mid ? String(msg.reply_to.mid) : null,
    created_at: ts,
  }).select("id").single();
  if (error) {
    if (error.code === "23505") return; // Meta mengirim ulang: sudah tercatat
    throw error;
  }
  const { error: bumpErr } = await db.rpc("wa_inbox_bump", { p_conversation_id: conv.id, p_ts: ts, p_preview: body.slice(0, 120) });
  if (bumpErr) {
    await db.from("wa_inbox_conversations").update({
      last_message_at: ts, last_inbound_at: ts, last_preview: body.slice(0, 120),
      unread_count: (conv.unread_count ?? 0) + 1,
    }).eq("id", conv.id);
  }
  // AI hanya membaca teks dan tombol; lampiran ditangani admin (sama seperti WhatsApp).
  if (type === "text" || type === "button") await notifyAi(conv.id, row.id);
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
