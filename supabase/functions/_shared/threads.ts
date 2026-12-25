// Threads (komentar/balasan publik di akun klinik) untuk asisten AI.
//
// Lingkup: MEMBACA balasan (komentar) yang masuk ke postingan klinik, lalu AI membalasnya secara publik lewat
// Threads API. Threads API tidak punya DM, jadi tidak ada percakapan privat di jalur ini.
//
// Percakapan disimpan di wa_inbox_* dengan channel 'threads' dan wa_id "th:<username>" (huruf kecil).
// Setiap balasan pasien = satu pesan masuk dengan wa_message_id = id balasan Threads; balasan AI dikirim
// sebagai balasan atas id itu (reply_to_id), bukan sebagai postingan baru.
//
// Kredensial: tabel threads_accounts (token diperbarui oleh social-post-approval), cadangan secret
// THREADS_ACCESS_TOKEN dan THREADS_USER_ID. Tidak ada secret yang ditulis ke repo.

export const THREADS_GRAPH = "https://graph.threads.net/v1.0";
export const TH_PREFIX = "th:";
export const THREADS_MAX_CHARS = 500;

const enc = new TextEncoder();

export function isThreadsConv(conv: { wa_id?: string | null } | null | undefined): boolean {
  return String(conv?.wa_id || "").startsWith(TH_PREFIX);
}

/** Username pengirim dari wa_id "th:<username>". */
export function threadsUsernameOf(conv: { wa_id?: string | null }): string {
  return String(conv.wa_id || "").slice(TH_PREFIX.length);
}

/** Nama percakapan yang ditampilkan di inbox. */
export function threadsLabel(conv: { contact_name?: string | null; wa_id?: string | null }): string {
  return conv.contact_name || `@${threadsUsernameOf(conv)}`;
}

/** Username dinormalkan: tanpa "@", huruf kecil. Kosong = tidak valid. */
export function normalizeThreadsUsername(raw: unknown): string {
  return String(raw ?? "").trim().replace(/^@+/, "").toLowerCase();
}

/** X-Hub-Signature-256 webhook Threads: HMAC-SHA256(rawBody) dengan THREADS_APP_SECRET (cadangan META_APP_SECRET). */
export async function validThreadsSignature(raw: string, header: string | null): Promise<boolean> {
  const got = String(header || "").replace(/^sha256=/i, "").trim().toLowerCase();
  if (!got) return false;
  const secrets = [Deno.env.get("THREADS_APP_SECRET"), Deno.env.get("META_APP_SECRET")].filter(Boolean) as string[];
  for (const s of secrets) {
    const key = await crypto.subtle.importKey("raw", enc.encode(s), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(raw)));
    const hex = [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (hex.length === got.length) {
      let diff = 0;
      for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ got.charCodeAt(i);
      if (diff === 0) return true;
    }
  }
  return false;
}

export type ThreadsInbound = {
  id: string;          // id balasan Threads (wa_message_id)
  username: string;    // username pembalas, tanpa "@", huruf kecil
  text: string;
  timestamp: string;   // ISO
  parentId: string | null;
};

/**
 * Ambil balasan (komentar) dari payload webhook Threads. Field "replies" saja yang diproses;
 * "mentions" dan lainnya diabaikan (belum ada alur balasannya). Entri tanpa id, username, atau teks dilewati.
 * Bentuk payload mengikuti dokumentasi webhook Threads (object "threads", changes[].field "replies").
 */
export function parseThreadsWebhook(payload: any): ThreadsInbound[] {
  const out: ThreadsInbound[] = [];
  if (payload?.object !== "threads") return out;
  for (const entry of payload?.entry || []) {
    for (const ch of entry?.changes || []) {
      if (ch?.field !== "replies") continue;
      const v = ch?.value || {};
      const id = String(v.id || "").trim();
      const username = normalizeThreadsUsername(v.username);
      const text = String(v.text || "").trim();
      if (!id || !username || !text) continue;
      const ms = v.timestamp ? Date.parse(v.timestamp) : NaN;
      const parent = v.replied_to?.id ?? v.parent_post?.id ?? null;
      out.push({ id, username, text, timestamp: new Date(isNaN(ms) ? Date.now() : ms).toISOString(), parentId: parent ? String(parent) : null });
    }
  }
  return out;
}

/**
 * Pecah teks balasan menjadi potongan ≤ max karakter (batas Threads 500). Potong di spasi bila memungkinkan.
 * Teks kosong menghasilkan array kosong.
 */
export function splitThreadsReply(text: string, max = THREADS_MAX_CHARS): string[] {
  const t = String(text || "").trim();
  if (!t) return [];
  if (t.length <= max) return [t];
  const parts: string[] = [];
  let rest = t;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(" ", max);
    if (cut < max * 0.5) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

export type ThreadsCreds = { token: string; uid: string; username: string };

/** Token dan id akun Threads klinik: tabel threads_accounts, lalu secret THREADS_ACCESS_TOKEN / THREADS_USER_ID. */
export async function threadsCreds(admin: any, clinicId: string): Promise<ThreadsCreds | null> {
  const { data } = await admin.from("threads_accounts").select("*").eq("clinic_id", clinicId).maybeSingle();
  const token = String(data?.access_token ?? "") || (Deno.env.get("THREADS_ACCESS_TOKEN") ?? "");
  if (!token) return null;
  const uid = String(data?.threads_user_id ?? "") || (Deno.env.get("THREADS_USER_ID") ?? "me");
  const username = normalizeThreadsUsername(data?.username ?? Deno.env.get("THREADS_USERNAME") ?? "");
  return { token, uid, username };
}

export type ThreadsSendResult = { ok: boolean; messageIds: string[]; error: string };

/**
 * Balas satu komentar secara publik: buat kontainer balasan (reply_to_id) lalu publikasikan, per potongan.
 * Potongan berikutnya membalas potongan sebelumnya, supaya tetap berurutan di utas.
 */
export async function threadsReply(
  creds: ThreadsCreds,
  replyToId: string,
  text: string,
  fetchFn: typeof fetch = fetch,
): Promise<ThreadsSendResult> {
  const parts = splitThreadsReply(text);
  if (!parts.length) return { ok: false, messageIds: [], error: "teks kosong" };
  const ids: string[] = [];
  let target = replyToId;
  for (const part of parts) {
    const c = await fetchFn(`${THREADS_GRAPH}/${creds.uid}/threads`, {
      method: "POST",
      body: new URLSearchParams({ media_type: "TEXT", text: part, reply_to_id: target, access_token: creds.token }),
    });
    const cj: any = await c.json().catch(() => ({}));
    if (!c.ok || !cj?.id) return { ok: false, messageIds: ids, error: cj?.error?.message ?? `HTTP ${c.status} (buat balasan)` };
    const p = await fetchFn(`${THREADS_GRAPH}/${creds.uid}/threads_publish`, {
      method: "POST",
      body: new URLSearchParams({ creation_id: String(cj.id), access_token: creds.token }),
    });
    const pj: any = await p.json().catch(() => ({}));
    if (!p.ok || !pj?.id) return { ok: false, messageIds: ids, error: pj?.error?.message ?? `HTTP ${p.status} (publikasi balasan)` };
    ids.push(String(pj.id));
    target = String(pj.id);
  }
  return { ok: true, messageIds: ids, error: "" };
}

/**
 * Kirim balasan ke komentar pasien dan catat hasilnya di inbox (satu baris per potongan, seperti DM Instagram).
 * Balasan dikirim ke komentar TERAKHIR pasien di percakapan itu.
 */
export async function threadsSendAndRecord(
  admin: any,
  clinicId: string,
  conv: { id: string; wa_id: string },
  text: string,
  sentBy: string | null,
): Promise<ThreadsSendResult> {
  const { data: last } = await admin.from("wa_inbox_messages").select("wa_message_id")
    .eq("conversation_id", conv.id).eq("direction", "in").eq("channel", "threads")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const now = new Date().toISOString();
  const creds = await threadsCreds(admin, clinicId);
  const r: ThreadsSendResult = !last?.wa_message_id
    ? { ok: false, messageIds: [], error: "belum ada komentar pasien untuk dibalas" }
    : creds
    ? await threadsReply(creds, String(last.wa_message_id), text)
    : { ok: false, messageIds: [], error: "Token Threads belum diatur" };
  const parts = splitThreadsReply(text);
  const row = { clinic_id: clinicId, conversation_id: conv.id, direction: "out", msg_type: "text", channel: "threads", sent_by: sentBy, origin: null, status_at: now };
  if (!r.ok) {
    await admin.from("wa_inbox_messages").insert({ ...row, body: parts[0] ?? text, status: "failed", error_message: r.error });
    return r;
  }
  for (let i = 0; i < r.messageIds.length; i++) {
    const { error } = await admin.from("wa_inbox_messages").insert({ ...row, body: parts[i] ?? text, wa_message_id: r.messageIds[i], status: "sent" });
    if (error?.code === "23505") {
      // Echo webhook sudah tercatat lebih dulu: koreksi jadi kiriman aplikasi/AI.
      await admin.from("wa_inbox_messages").update({ sent_by: sentBy, origin: null, status: "sent" }).eq("wa_message_id", r.messageIds[i]);
    }
  }
  await admin.from("wa_inbox_conversations").update({ last_message_at: now, last_preview: text.slice(0, 120) }).eq("id", conv.id);
  return r;
}
