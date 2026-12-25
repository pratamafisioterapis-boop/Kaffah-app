// Penanganan event webhook DM Instagram (dipisah dari ig-webhook/index.ts agar bisa diuji tanpa menjalankan server).
import { describeIg, IG_PREFIX, igProfile, igToken } from "./instagram.ts";

export const ECHO_WAIT_MS = 5000;
export const ECHO_DEDUP_MS = 3 * 60 * 1000;

export type HandleOpts = { echoWaitMs?: number; notifyAi?: (conversationId: string, messageId: string) => Promise<void> };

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

export async function notifyAi(conversationId: string, messageId: string) {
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

export async function handleEvent(db: any, clinicId: string, accountId: string, m: any, opts: HandleOpts = {}) {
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
    await new Promise((r) => setTimeout(r, opts.echoWaitMs ?? ECHO_WAIT_MS));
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
  if (type === "text" || type === "button") await (opts.notifyAi ?? notifyAi)(conv.id, row.id);
}

