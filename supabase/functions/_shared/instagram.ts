// DM Instagram (Instagram API with Instagram Login) untuk inbox + asisten AI.
//
// Secret edge function:
//   IG_ACCESS_TOKEN   token akun Instagram klinik (dibuat owner di Meta App Dashboard). Hanya dipakai
//                     sebagai bibit: setelah pertama dipakai, token disimpan & diperbarui di ig_accounts.
//   IG_APP_SECRET     "Instagram app secret" (untuk memeriksa tanda tangan webhook X-Hub-Signature-256).
//   IG_VERIFY_TOKEN   teks bebas yang sama dengan "Verify token" di pengaturan webhook Meta.
//   IG_CLINIC_ID      opsional; klinik pemilik akun Instagram (bawaan: Kaffah).
//
// Percakapan Instagram disimpan di wa_inbox_conversations dengan wa_id = "ig:<IGSID>" dan pesannya
// di wa_inbox_messages dengan channel = "instagram".

export const IG_GRAPH = "https://graph.instagram.com/v25.0";
export const IG_PREFIX = "ig:";
export const DEFAULT_IG_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a"; // Kaffah
const REFRESH_EVERY_MS = 7 * 24 * 3600e3;
// Batas Meta: teks DM maksimal 1000 byte UTF-8. Dipecah di bawah batas itu.
const MAX_TEXT_BYTES = 950;

export function isIgConv(conv: { wa_id?: string | null } | null | undefined): boolean {
  return String(conv?.wa_id || "").startsWith(IG_PREFIX);
}

export function igsidOf(conv: { wa_id?: string | null }): string {
  return String(conv.wa_id || "").slice(IG_PREFIX.length);
}

/** Label kontak untuk notifikasi admin (Telegram): "@username (Instagram)". */
export function igLabel(conv: { contact_name?: string | null; wa_id?: string | null }): string {
  const name = String(conv.contact_name || "").trim();
  return name ? `${name} (DM Instagram)` : "DM Instagram";
}

export function igClinicId(): string {
  return Deno.env.get("IG_CLINIC_ID") || DEFAULT_IG_CLINIC_ID;
}

const enc = new TextEncoder();

/** Bandingkan X-Hub-Signature-256 dengan HMAC-SHA256(rawBody, secret). */
export async function validSignature(raw: string, header: string | null): Promise<boolean> {
  const got = String(header || "").replace(/^sha256=/i, "").trim().toLowerCase();
  if (!got) return false;
  const secrets = [Deno.env.get("IG_APP_SECRET"), Deno.env.get("META_APP_SECRET")].filter(Boolean) as string[];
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

/**
 * Token akun Instagram klinik. Sumber: ig_accounts (token terbaru) atau secret IG_ACCESS_TOKEN (bibit).
 * Token jangka panjang berlaku 60 hari; diperbarui otomatis bila terakhir diperbarui lebih dari 7 hari lalu.
 */
export async function igToken(admin: any, clinicId: string): Promise<string | null> {
  const { data: row } = await admin.from("ig_accounts")
    .select("access_token, token_refreshed_at").eq("clinic_id", clinicId).maybeSingle();
  const token = row?.access_token || Deno.env.get("IG_ACCESS_TOKEN") || null;
  if (!token) return null;
  const last = row?.token_refreshed_at ? Date.parse(row.token_refreshed_at) : 0;
  if (Date.now() - last > REFRESH_EVERY_MS) {
    try {
      const u = new URL("https://graph.instagram.com/refresh_access_token");
      u.searchParams.set("grant_type", "ig_refresh_token");
      u.searchParams.set("access_token", token);
      const res = await fetch(u, { signal: AbortSignal.timeout(15000) });
      const out = await res.json().catch(() => ({}));
      const fresh = res.ok && typeof out?.access_token === "string" ? out.access_token : null;
      await admin.from("ig_accounts").upsert({
        clinic_id: clinicId,
        access_token: fresh || token,
        // Gagal diperbarui (mis. token baru < 24 jam): dicoba lagi besok, bukan setiap pesan.
        token_refreshed_at: fresh ? new Date().toISOString() : new Date(Date.now() - REFRESH_EVERY_MS + 24 * 3600e3).toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "clinic_id" });
      if (!fresh) console.error("[instagram] token belum bisa diperbarui", res.status, out?.error?.message);
      return fresh || token;
    } catch (e) {
      console.error("[instagram] perbarui token gagal", e);
    }
  }
  return token;
}

/** Profil pengirim DM (nama + username). Kosong bila Meta menolak. */
export async function igProfile(token: string, igsid: string): Promise<{ name: string; username: string }> {
  try {
    const u = new URL(`${IG_GRAPH}/${encodeURIComponent(igsid)}`);
    u.searchParams.set("fields", "name,username");
    const res = await fetch(u, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
    const out = await res.json().catch(() => ({}));
    return { name: String(out?.name || "").trim(), username: String(out?.username || "").trim() };
  } catch {
    return { name: "", username: "" };
  }
}

/** Pecah teks panjang menjadi beberapa DM (batas byte Meta), utamakan batas paragraf lalu kalimat. */
export function splitIgText(text: string): string[] {
  const bytes = (s: string) => enc.encode(s).length;
  if (bytes(text) <= MAX_TEXT_BYTES) return [text];
  const out: string[] = [];
  let cur = "";
  const pieces = text.split(/(\n\n+|(?<=[.!?])\s+)/);
  for (const p of pieces) {
    if (bytes(cur + p) <= MAX_TEXT_BYTES) { cur += p; continue; }
    if (cur.trim()) out.push(cur.trim());
    cur = p;
    while (bytes(cur) > MAX_TEXT_BYTES) {
      let cut = cur.length;
      while (cut > 0 && bytes(cur.slice(0, cut)) > MAX_TEXT_BYTES) cut = Math.floor(cut * 0.9);
      out.push(cur.slice(0, cut).trim());
      cur = cur.slice(cut);
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export type IgSendResult = { ok: boolean; messageIds: string[]; error: string };

/** Kirim DM (teks atau gambar dari URL) ke pengirim Instagram. */
export async function igSend(
  token: string,
  igsid: string,
  message: { text: string } | { image: string },
): Promise<IgSendResult> {
  const payloads = "text" in message
    ? splitIgText(message.text).map((t) => ({ text: t }))
    : [{ attachment: { type: "image", payload: { url: message.image } } }];
  const ids: string[] = [];
  for (const m of payloads) {
    const res = await fetch(`${IG_GRAPH}/me/messages`, {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ recipient: { id: igsid }, message: m }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out?.message_id) {
      return { ok: false, messageIds: ids, error: String(out?.error?.message || `HTTP ${res.status}`).slice(0, 500) };
    }
    ids.push(String(out.message_id));
  }
  return { ok: true, messageIds: ids, error: "" };
}

/**
 * Kirim DM dan catat di inbox sebagai pesan keluar (channel instagram). sentBy null = balasan otomatis AI.
 * Echo webhook dari pesan yang sama tidak menggandakan baris (wa_message_id unik).
 */
export async function igSendAndRecord(
  admin: any,
  clinicId: string,
  conv: { id: string; wa_id: string },
  message: { text: string } | { image: string; title?: string },
  sentBy: string | null,
): Promise<IgSendResult> {
  const token = await igToken(admin, clinicId);
  const now = new Date().toISOString();
  const body = "text" in message ? message.text : `[gambar] ${message.title || ""}`.trim();
  const msgType = "text" in message ? "text" : "image";
  const r: IgSendResult = token
    ? await igSend(token, igsidOf(conv), "text" in message ? { text: message.text } : { image: message.image })
    : { ok: false, messageIds: [], error: "Token Instagram belum diatur (IG_ACCESS_TOKEN)" };
  const row = {
    clinic_id: clinicId,
    conversation_id: conv.id,
    direction: "out",
    msg_type: msgType,
    body,
    channel: "instagram",
    sent_by: sentBy,
    origin: null,
    status_at: now,
  };
  if (!r.ok) {
    await admin.from("wa_inbox_messages").insert({ ...row, status: "failed", error_message: r.error });
    return r;
  }
  // Satu baris per DM terkirim; isi lengkap di baris pertama, potongan berikutnya ditandai.
  const parts = "text" in message ? splitIgText(message.text) : [body];
  for (let i = 0; i < r.messageIds.length; i++) {
    const rec = { ...row, body: parts[i] ?? body, wa_message_id: r.messageIds[i], status: "sent" };
    const { error } = await admin.from("wa_inbox_messages").insert(rec);
    if (error?.code === "23505") {
      // Echo webhook sempat tercatat lebih dulu sebagai balasan dari HP: koreksi jadi kiriman aplikasi.
      await admin.from("wa_inbox_messages")
        .update({ sent_by: sentBy, origin: null, status: "sent" })
        .eq("wa_message_id", r.messageIds[i]);
    }
  }
  await admin.from("wa_inbox_conversations")
    .update({ last_message_at: now, last_preview: body.slice(0, 120) }).eq("id", conv.id);
  return r;
}

/** Isi pesan untuk inbox + jenis pesan (teks/tombol diproses AI; lampiran diserahkan ke admin). */
export function describeIg(m: any): { type: string; body: string } {
  const msg = m.message || {};
  if (m.postback) return { type: "button", body: String(m.postback.title || m.postback.payload || "") };
  if (msg.quick_reply) return { type: "button", body: String(msg.text || msg.quick_reply.payload || "") };
  if (typeof msg.text === "string" && msg.text.trim() && !msg.attachments?.length) return { type: "text", body: msg.text };
  const a = msg.attachments?.[0];
  if (a) {
    const t = String(a.type || "file");
    const label: Record<string, string> = {
      image: "🖼️ Gambar", video: "🎬 Video", audio: "🎤 Pesan suara", file: "📄 Dokumen",
      share: "🔗 Postingan dibagikan", story_mention: "📣 Menyebut di story", reel: "🎬 Reel dibagikan",
      ig_reel: "🎬 Reel dibagikan", sticker: "Stiker",
    };
    const kind = t === "image" ? "image" : t === "video" || t === "reel" || t === "ig_reel" ? "video" : t === "audio" ? "audio" : t === "sticker" ? "sticker" : "document";
    const caption = typeof msg.text === "string" && msg.text.trim() ? `\n${msg.text}` : "";
    return { type: kind, body: `${label[t] || `[lampiran ${t}]`}${caption}` };
  }
  if (msg.reply_to?.story) return { type: "text", body: String(msg.text || "(membalas story)") };
  return { type: "unsupported", body: "[pesan Instagram tidak didukung]" };
}
