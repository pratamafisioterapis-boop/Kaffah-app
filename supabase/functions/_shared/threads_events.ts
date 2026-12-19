// Ingest balasan (komentar) Threads masuk ke inbox, lalu beri tahu asisten AI.
// Dipisah dari threads-webhook/index.ts agar bisa diuji tanpa menjalankan server.
import { TH_PREFIX, normalizeThreadsUsername, threadsCreds, type ThreadsInbound } from "./threads.ts";
import { notifyAi } from "./ig_events.ts";

export type ThreadsOpts = { notifyAi?: (conversationId: string, messageId: string) => Promise<void> };

async function conversationFor(db: any, clinicId: string, username: string) {
  const waId = `${TH_PREFIX}${username}`;
  const { data: existing } = await db.from("wa_inbox_conversations")
    .select("*").eq("clinic_id", clinicId).eq("wa_id", waId).maybeSingle();
  if (existing) return existing;
  const { data: created, error } = await db.from("wa_inbox_conversations")
    .insert({ clinic_id: clinicId, wa_id: waId, contact_name: `@${username}` })
    .select("*").single();
  if (!error) return created;
  // Dua komentar dari akun yang sama bersamaan: pakai baris yang sudah dibuat.
  const { data: again } = await db.from("wa_inbox_conversations")
    .select("*").eq("clinic_id", clinicId).eq("wa_id", waId).maybeSingle();
  return again;
}

/**
 * Catat satu balasan Threads sebagai pesan masuk (channel 'threads') lalu minta AI menyusun balasan publik.
 * Balasan dari akun klinik sendiri dilewati (username THREADS_USERNAME / threads_accounts, atau id yang sudah
 * tercatat sebagai pesan keluar): AI tidak boleh membalas kiriman dirinya atau kiriman admin.
 */
export async function handleThreadsEvent(db: any, clinicId: string, ev: ThreadsInbound, opts: ThreadsOpts = {}) {
  const creds = await threadsCreds(db, clinicId);
  if (creds?.username && normalizeThreadsUsername(ev.username) === creds.username) return;
  // Balasan AI/admin yang sudah tercatat sebagai pesan keluar (id sama): jangan dibalas lagi (cegah loop).
  const { data: ownOut } = await db.from("wa_inbox_messages").select("id")
    .eq("clinic_id", clinicId).eq("wa_message_id", ev.id).eq("direction", "out").maybeSingle();
  if (ownOut) return;

  const conv = await conversationFor(db, clinicId, ev.username);
  if (!conv) return;

  const { data: row, error } = await db.from("wa_inbox_messages").insert({
    clinic_id: clinicId, conversation_id: conv.id, direction: "in", wa_message_id: ev.id,
    msg_type: "text", body: ev.text, status: "received", channel: "threads",
    reply_to_wa_message_id: ev.parentId,
    created_at: ev.timestamp,
  }).select("id").single();
  if (error) {
    if (error.code === "23505") return; // Meta mengirim ulang: sudah tercatat
    throw error;
  }
  const preview = ev.text.slice(0, 120);
  const { error: bumpErr } = await db.rpc("wa_inbox_bump", { p_conversation_id: conv.id, p_ts: ev.timestamp, p_preview: preview });
  if (bumpErr) {
    await db.from("wa_inbox_conversations").update({
      last_message_at: ev.timestamp, last_inbound_at: ev.timestamp, last_preview: preview,
      unread_count: (conv.unread_count ?? 0) + 1,
    }).eq("id", conv.id);
  }
  await (opts.notifyAi ?? notifyAi)(conv.id, row.id);
}
