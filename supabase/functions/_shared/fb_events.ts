// Webhook Facebook Page: DM Messenger dan komentar di postingan Page masuk ke inbox yang sama dengan
// WhatsApp dan Instagram (wa_inbox_*). Di tahap ini TIDAK ada balasan otomatis: AI belum punya jalur kirim
// Messenger, dan komentar hanya dicatat (tidak ada yang diposting tanpa persetujuan owner).
// Lihat docs/FACEBOOK_PAGE.md.
//
// Bagian parse di bawah murni (tanpa jaringan/DB) agar bisa diuji; bagian tulis di bawahnya memakai klien Supabase.

import { describeIg } from "./instagram.ts";

export const FB_PREFIX = "fb:";
export const CHANNEL_MESSENGER = "messenger";
export const CHANNEL_COMMENT = "facebook_comment";

export type ParsedDm = {
  kind: "in" | "echo";
  psid: string;
  mid: string;
  ts: string;
  type: string;
  body: string;
  replyTo: string | null;
};

export type ParsedComment = {
  commentId: string;
  postId: string;
  fromId: string;
  fromName: string | null;
  body: string;
  ts: string;
};

export function isFbConv(conv: { wa_id?: string | null } | null | undefined): boolean {
  return !!conv?.wa_id && conv.wa_id.startsWith(FB_PREFIX);
}

function isoFromMeta(v: unknown): string {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return new Date().toISOString();
  // Messenger memakai milidetik; komentar (feed) memakai detik.
  return new Date(n < 1e12 ? n * 1000 : n).toISOString();
}

/** Satu entri `messaging` dari Messenger. Null bila bukan pesan yang perlu dicatat. */
export function parseDm(m: any, pageId: string): ParsedDm | null {
  const msg = m?.message;
  if (!msg && !m?.postback) return null; // baca, reaksi, referral: tidak dicatat
  if (msg?.is_deleted) return null;
  const echo = !!msg?.is_echo;
  const psid = String(echo ? m?.recipient?.id : m?.sender?.id || "");
  if (!psid || psid === pageId) return null;
  const mid = String(msg?.mid || m?.postback?.mid || "");
  if (!mid) return null;
  const { type, body } = describeIg(m);
  return {
    kind: echo ? "echo" : "in",
    psid,
    mid,
    ts: isoFromMeta(m?.timestamp),
    type,
    body,
    replyTo: msg?.reply_to?.mid ? String(msg.reply_to.mid) : null,
  };
}

/** Satu entri `changes` dari langganan "feed": hanya komentar baru dari orang lain yang berisi teks. */
export function parseComment(change: any, pageId: string): ParsedComment | null {
  if (change?.field !== "feed") return null;
  const v = change?.value;
  if (v?.item !== "comment" || v?.verb !== "add") return null;
  const fromId = String(v?.from?.id ?? "");
  if (!fromId || fromId === pageId) return null; // komentar dari Page sendiri
  const commentId = String(v?.comment_id ?? "");
  if (!commentId) return null;
  const body = String(v?.message ?? "").trim();
  if (!body) return null; // stiker atau gambar saja
  return {
    commentId,
    postId: String(v?.post_id ?? ""),
    fromId,
    fromName: typeof v?.from?.name === "string" && v.from.name.trim() ? v.from.name.trim() : null,
    body,
    ts: isoFromMeta(v?.created_time),
  };
}

// ---------- tulis ke inbox ----------

async function conversationFor(db: any, clinicId: string, psid: string, name: string | null) {
  const waId = `${FB_PREFIX}${psid}`;
  const { data: existing } = await db.from("wa_inbox_conversations")
    .select("*").eq("clinic_id", clinicId).eq("wa_id", waId).maybeSingle();
  if (existing) {
    if (name && !existing.contact_name) {
      await db.from("wa_inbox_conversations").update({ contact_name: name }).eq("id", existing.id);
      return { ...existing, contact_name: name };
    }
    return existing;
  }
  const { data: created, error } = await db.from("wa_inbox_conversations")
    .insert({ clinic_id: clinicId, wa_id: waId, contact_name: name })
    .select("*").single();
  if (!error) return created;
  const { data: again } = await db.from("wa_inbox_conversations")
    .select("*").eq("clinic_id", clinicId).eq("wa_id", waId).maybeSingle();
  return again;
}

/** Catat DM Messenger (masuk atau kiriman dari aplikasi Page). Tidak memanggil AI. */
export async function storeDm(db: any, clinicId: string, p: ParsedDm): Promise<void> {
  const conv = await conversationFor(db, clinicId, p.psid, null);
  if (!conv) return;
  if (p.kind === "echo") {
    const { error } = await db.from("wa_inbox_messages").insert({
      clinic_id: clinicId, conversation_id: conv.id, direction: "out", wa_message_id: p.mid,
      msg_type: p.type === "unsupported" ? "text" : p.type, body: p.body, status: "sent", status_at: p.ts,
      channel: CHANNEL_MESSENGER, origin: "admin_device", created_at: p.ts,
    });
    if (error && error.code !== "23505") console.error("[fb-webhook] catat echo gagal", error.message);
    return;
  }
  const { error } = await db.from("wa_inbox_messages").insert({
    clinic_id: clinicId, conversation_id: conv.id, direction: "in", wa_message_id: p.mid,
    msg_type: p.type, body: p.body, status: "received", channel: CHANNEL_MESSENGER,
    reply_to_wa_message_id: p.replyTo, created_at: p.ts,
  });
  if (error) {
    if (error.code === "23505") return; // Meta mengirim ulang
    throw error;
  }
  await bump(db, conv, p.ts, p.body);
}

/** Catat komentar di postingan Page. Hanya dicatat; tidak ada balasan otomatis. */
export async function storeComment(db: any, clinicId: string, c: ParsedComment): Promise<void> {
  const conv = await conversationFor(db, clinicId, c.fromId, c.fromName);
  if (!conv) return;
  const { error } = await db.from("wa_inbox_messages").insert({
    clinic_id: clinicId, conversation_id: conv.id, direction: "in", wa_message_id: c.commentId,
    msg_type: "text", body: c.body, status: "received", channel: CHANNEL_COMMENT, created_at: c.ts,
  });
  if (error) {
    if (error.code === "23505") return;
    throw error;
  }
  await bump(db, conv, c.ts, c.body);
}

async function bump(db: any, conv: any, ts: string, body: string) {
  const { error } = await db.rpc("wa_inbox_bump", { p_conversation_id: conv.id, p_ts: ts, p_preview: body.slice(0, 120) });
  if (error) {
    await db.from("wa_inbox_conversations").update({
      last_message_at: ts, last_inbound_at: ts, last_preview: body.slice(0, 120),
      unread_count: (conv.unread_count ?? 0) + 1,
    }).eq("id", conv.id);
  }
}
