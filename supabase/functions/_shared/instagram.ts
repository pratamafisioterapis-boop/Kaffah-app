// DM Instagram untuk inbox + asisten AI. Mendukung dua jenis aplikasi Meta:
//   - "Instagram API with Instagram Login" (token IGAA..., host graph.instagram.com, diperbarui tiap 60 hari)
//   - "Instagram API with Unified Login" (aplikasi baru sejak 2026; token EAA..., host graph.facebook.com,
//     kirim DM ke /{ig-user-id}/messages, tidak memakai ig_refresh_token).
// Jenisnya dikenali dari awalan token.
//
// Secret edge function:
//   IG_ACCESS_TOKEN   token akun Instagram klinik (dibuat owner di Meta App Dashboard). Hanya dipakai
//                     sebagai bibit: setelah pertama dipakai, token disimpan di ig_accounts.
//   IG_APP_SECRET     kunci rahasia aplikasi untuk memeriksa tanda tangan webhook X-Hub-Signature-256
//                     ("Instagram app secret", atau kunci rahasia aplikasi Meta untuk Unified Login).
//   IG_VERIFY_TOKEN   teks bebas yang sama dengan "Verify token" di pengaturan webhook Meta.
//   IG_CLINIC_ID      opsional; klinik pemilik akun Instagram (bawaan: Kaffah).
//   IG_USERNAME       opsional; username akun klinik bila token Unified Login memegang lebih dari satu akun.
//
// Percakapan Instagram disimpan di wa_inbox_conversations dengan wa_id = "ig:<IGSID>" dan pesannya
// di wa_inbox_messages dengan channel = "instagram".

export const IG_GRAPH = "https://graph.instagram.com/v25.0";
export const FB_GRAPH = "https://graph.facebook.com/v25.0";

/** Token aplikasi Unified Login (token sistem bisnis Meta, awalan EAA). */
export function isUnifiedToken(token: string): boolean {
  return /^EAA/.test(token);
}

/** Host Graph API yang cocok untuk token ini. */
export function graphFor(token: string): string {
  return isUnifiedToken(token) ? FB_GRAPH : IG_GRAPH;
}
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
  const seed = Deno.env.get("IG_ACCESS_TOKEN") || null;
  // Token tersimpan dipakai, kecuali secret IG_ACCESS_TOKEN sudah diganti ke jenis aplikasi lain
  // (mis. pindah dari Instagram Login ke Unified Login): token baru dari secret yang menang.
  const stored = row?.access_token || null;
  const token = stored && !(seed && isUnifiedToken(seed) !== isUnifiedToken(stored)) ? stored : seed;
  if (!token) return null;
  if (token !== stored && row) {
    await admin.from("ig_accounts").update({ access_token: token, token_refreshed_at: null, updated_at: new Date().toISOString() })
      .eq("clinic_id", clinicId);
  }
  const last = row?.token_refreshed_at ? Date.parse(row.token_refreshed_at) : 0;
  // Token Unified Login tidak diperbarui lewat ig_refresh_token.
  if (!isUnifiedToken(token) && Date.now() - last > REFRESH_EVERY_MS) {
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
    const u = new URL(`${graphFor(token)}/${encodeURIComponent(igsid)}`);
    u.searchParams.set("fields", "name,username");
    const res = await fetch(u, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
    const out = await res.json().catch(() => ({}));
    return { name: String(out?.name || "").trim(), username: String(out?.username || "").trim() };
  } catch {
    return { name: "", username: "" };
  }
}

/** Cari akun Instagram milik token langsung dari Meta: { id, username }. */
export async function igLookupAccount(token: string): Promise<{ id: string; username: string; error: string }> {
  try {
    const u = isUnifiedToken(token)
      ? new URL(`${FB_GRAPH}/me/assigned_instagram_accounts`)
      : new URL(`${IG_GRAPH}/me`);
    u.searchParams.set("fields", isUnifiedToken(token) ? "id,username" : "user_id,username");
    const res = await fetch(u, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return { id: "", username: "", error: String(out?.error?.message || `HTTP ${res.status}`).slice(0, 300) };
    let acc = out;
    if (Array.isArray(out?.data)) {
      // Lebih dari satu akun Instagram di token ini: pilih sesuai secret IG_USERNAME, jangan menebak.
      const want = String(Deno.env.get("IG_USERNAME") || "").replace(/^@/, "").toLowerCase();
      const list = out.data as any[];
      acc = list.length === 1 ? list[0] : list.find((a) => want && String(a?.username || "").toLowerCase() === want);
      if (!acc) {
        const names = list.map((a) => `@${a?.username || a?.id}`).join(", ");
        return {
          id: "", username: "",
          error: list.length ? `Token ini punya beberapa akun Instagram (${names}); isi secret IG_USERNAME dengan akun klinik` : "Token ini belum punya akun Instagram",
        };
      }
    }
    const id = String(acc?.user_id || acc?.id || "");
    return { id, username: String(acc?.username || ""), error: id ? "" : "Meta tidak mengembalikan akun Instagram untuk token ini" };
  } catch (e) {
    return { id: "", username: "", error: String((e as Error)?.message || e).slice(0, 300) };
  }
}

/** ID akun Instagram klinik: dari ig_accounts, atau dicari ke Meta lalu disimpan. */
export async function igAccountId(admin: any, clinicId: string, token: string): Promise<string> {
  const { data: row } = await admin.from("ig_accounts").select("ig_user_id").eq("clinic_id", clinicId).maybeSingle();
  if (row?.ig_user_id) return String(row.ig_user_id);
  const acc = await igLookupAccount(token);
  if (!acc.id) {
    console.error("[instagram] ID akun tidak ditemukan", acc.error);
    return "";
  }
  await admin.from("ig_accounts").upsert({
    clinic_id: clinicId, ig_user_id: acc.id, username: acc.username || null, updated_at: new Date().toISOString(),
  }, { onConflict: "clinic_id" });
  return acc.id;
}

/**
 * Sambungkan akun klinik ke webhook "messages" (subscribed_apps) dan catat ID + username-nya.
 * Dipanggil dari tautan penyiapan ig-webhook. Aman diulang.
 */
export async function igSetup(admin: any, clinicId: string): Promise<Record<string, unknown>> {
  const token = await igToken(admin, clinicId);
  if (!token) return { ok: false, langkah: "token", pesan: "IG_ACCESS_TOKEN belum diisi di Supabase" };
  const mode = isUnifiedToken(token) ? "unified_login" : "instagram_login";
  const acc = await igLookupAccount(token);
  if (!acc.id) return { ok: false, mode, langkah: "akun", pesan: acc.error };
  await admin.from("ig_accounts").upsert({
    clinic_id: clinicId, ig_user_id: acc.id, username: acc.username || null, updated_at: new Date().toISOString(),
  }, { onConflict: "clinic_id" });
  const target = isUnifiedToken(token) ? acc.id : "me";
  const u = new URL(`${graphFor(token)}/${encodeURIComponent(target)}/subscribed_apps`);
  u.searchParams.set("subscribed_fields", "messages");
  const res = await fetch(u, { method: "POST", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  const out = await res.json().catch(() => ({}));
  const subscribed = res.ok && out?.success !== false;
  return {
    ok: subscribed,
    mode,
    akun: acc.username ? `@${acc.username}` : acc.id,
    webhook_messages: subscribed ? "tersambung" : String(out?.error?.message || `HTTP ${res.status}`).slice(0, 300),
    kunci_rahasia_terisi: !!(Deno.env.get("IG_APP_SECRET") || Deno.env.get("META_APP_SECRET")),
  };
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
  accountId = "",
): Promise<IgSendResult> {
  // Unified Login wajib menyebut ID akun Instagram klinik; Instagram Login cukup "me".
  const sender = isUnifiedToken(token) ? accountId : "me";
  if (!sender) return { ok: false, messageIds: [], error: "ID akun Instagram klinik belum diketahui" };
  const payloads = "text" in message
    ? splitIgText(message.text).map((t) => ({ text: t }))
    : [{ attachment: { type: "image", payload: { url: message.image } } }];
  const ids: string[] = [];
  for (const m of payloads) {
    const res = await fetch(`${graphFor(token)}/${encodeURIComponent(sender)}/messages`, {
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
  const accountId = token && isUnifiedToken(token) ? await igAccountId(admin, clinicId, token) : "";
  const now = new Date().toISOString();
  const body = "text" in message ? message.text : `[gambar] ${message.title || ""}`.trim();
  const msgType = "text" in message ? "text" : "image";
  const r: IgSendResult = token
    ? await igSend(token, igsidOf(conv), "text" in message ? { text: message.text } : { image: message.image }, accountId)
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

// ---------------------------------------------------------------------------------------------
// Teks balasan & jeda DM Instagram yang sudah disepakati dengan owner. Sengaja fungsi murni di sini
// (bukan di wa-ai-reply) agar bisa dikunci dengan tes: mengubah kata-katanya harus lewat perubahan tes.
// ---------------------------------------------------------------------------------------------

/** Kalimat inti saat pasien Instagram diarahkan ke WhatsApp klinik (disepakati owner). */
export const IG_HANDOFF_SENTENCE = "Silakan klik link WA di bawah ini, pesan akan dilanjutkan oleh admin WA klinik kami";

/** Jeda balas DM Instagram (detik): lebih cepat dari WhatsApp tetapi masih wajar untuk manusia. WhatsApp tidak memakainya. */
export const IG_MIN_DELAY_SECONDS = 15;
export const IG_DEFAULT_FIRST_DELAY_SECONDS = 20;
export function igFirstDelaySeconds(envValue: string | undefined | null): number {
  const n = Number(envValue);
  return Math.max(IG_MIN_DELAY_SECONDS, Number.isFinite(n) && n > 0 ? n : IG_DEFAULT_FIRST_DELAY_SECONDS);
}

/** Salam sesuai jam dinding klinik: pagi sampai 10.59, siang 11.00-14.59, sore 15.00-17.59, malam sesudahnya. */
export function salamUntukJam(minutesOfDay: number): string {
  const jam = minutesOfDay / 60;
  return jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
}

function waDigits(raw: string): string {
  let p = String(raw || "").replace(/\D/g, "");
  if (p.startsWith("0")) p = "62" + p.slice(1);
  else if (p.startsWith("8")) p = "62" + p;
  return p;
}

/**
 * Tautan wa.me ke WhatsApp klinik dengan pesan pembuka siap kirim: salam sesuai jam, nama + akun Instagram
 * pengirim, lalu keperluan jadwal. contactName berbentuk "@username (Nama)", "@username", atau "Nama".
 * Tanpa tanda baca di ujung dan ( ) ! ' * . ikut di-encode: pengurai tautan Instagram bisa memutus URL di sana.
 */
export function igWaLink(wa: string, clinicName: string, contactName: string | null | undefined, minutesOfDay: number): string {
  const raw = String(contactName || "").trim();
  const username = raw.match(/@([A-Za-z0-9._]+)/)?.[1] || "";
  const nama = (raw.match(/\(([^)]+)\)/)?.[1] || (username ? "" : raw)).trim();
  const siapa = nama && username ? `${nama} (Instagram @${username})` : username ? `pengguna Instagram @${username}` : nama;
  const teks = `${salamUntukJam(minutesOfDay)}, ${siapa ? `saya ${siapa}` : "saya dari Instagram"}. ` +
    `Saya ingin lanjut untuk menjadwalkan terapi di ${clinicName || "klinik"}`;
  const enc = encodeURIComponent(teks).replace(/[()!'*.]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `https://wa.me/${waDigits(wa)}?text=${enc}`;
}

/** Domain link pendek /wa/<kode> (rewrite di vercel.json ke api/wa-link.js). */
export const SHORT_LINK_BASE_DEFAULT = "https://kaffahphysio.id";
const SHORT_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; // tanpa 0/O, 1/l/I
export const SHORT_CODE_LENGTH = 8;

/** Kode acak 8 karakter (57^8 ≈ 1,1e14 kemungkinan): cukup sulit ditebak, tetap pendek di DM. */
export function shortWaCode(len = SHORT_CODE_LENGTH): string {
  const bytes = new Uint8Array(len * 2);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length && out.length < len; i++) {
    if (bytes[i] < 228) out += SHORT_ALPHABET[bytes[i] % 57]; // 228 = 4*57: tanpa bias modulo
  }
  while (out.length < len) out += SHORT_ALPHABET[Math.floor(Math.random() * 57)];
  return out;
}

export function shortWaUrl(base: string | null | undefined, code: string): string {
  const b = String(base || SHORT_LINK_BASE_DEFAULT).trim().replace(/\/+$/, "");
  return `${b}/wa/${code}`;
}

/**
 * Ganti tautan wa.me panjang dengan link pendek /wa/<kode>. Teks lengkapnya disimpan di wa_short_links;
 * percakapan yang sama dengan teks yang sama memakai kode yang sama. Gagal simpan = tetap tautan panjang.
 */
// deno-lint-ignore no-explicit-any
export async function shortenWaLink(db: any, opts: { clinicId: string; conversationId?: string | null; longUrl: string; base?: string | null }): Promise<string> {
  const { clinicId, conversationId, longUrl } = opts;
  if (!longUrl.startsWith("https://wa.me/")) return longUrl;
  try {
    if (conversationId) {
      const { data: old } = await db.from("wa_short_links").select("code")
        .eq("conversation_id", conversationId).eq("target_url", longUrl).limit(1).maybeSingle();
      if (old?.code) return shortWaUrl(opts.base, old.code);
    }
    for (let i = 0; i < 3; i++) {
      const code = shortWaCode();
      const { error } = await db.from("wa_short_links")
        .insert({ code, clinic_id: clinicId, conversation_id: conversationId || null, target_url: longUrl });
      if (!error) return shortWaUrl(opts.base, code);
      if (error.code !== "23505") break; // selain kode bentrok: jangan diulang
    }
  } catch { /* tetap tautan panjang */ }
  return longUrl;
}

// ---------------------------------------------------------------------------------------------
// Booking langsung di DM Instagram (arahan owner 19 Des 2026): boleh diselesaikan di DM, tetapi WAJIB
// nomor HP, nama lengkap, dan keluhan. Link WA hanya cadangan.
// ---------------------------------------------------------------------------------------------

/** Nomor HP Indonesia (08…, 628…, +62 8…, 8…) -> "628…"; selain nomor seluler yang wajar -> null. */
export function igNormalizePhone(raw: string | null | undefined): string | null {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  if (!/^628\d{8,12}$/.test(d)) return null;
  return d;
}

/** Nama lengkap yang layak dipakai: minimal satu kata 3 huruf, bukan sekadar sapaan/panggilan atau akun IG. */
export function igValidFullName(raw: string | null | undefined): boolean {
  const s = String(raw || "").trim();
  if (!s || s.startsWith("@") || /\d/.test(s)) return false;
  const words = s.toLowerCase().replace(/[^a-z\u00c0-\u024f' .-]/g, " ").split(/[\s.]+/).filter(Boolean)
    .filter((w) => !/^(ka|kak|kakak|bu|ibu|pak|bapak|mas|mbak|mba|mb|om|tante|dik|adik|bunda|mama|papa|ayah)$/.test(w));
  return words.some((w) => w.replace(/[^a-z\u00c0-\u024f]/g, "").length >= 3);
}

/** Arahan utama DM Instagram: layani dan booking di DM; link WA hanya cadangan. */
export function igBookingInstruction(opts: { link: string; phone?: string | null; name?: string | null; registered?: boolean | null }): string {
  const known = opts.phone
    ? `DATA PASIEN DM INI SUDAH TERCATAT (dari set_patient_data): nama ${opts.name || "-"}, HP ${opts.phone}${opts.registered ? ", cocok dengan pasien terdaftar (pakai patient_id dari set_patient_data)" : ", pasien baru (booking dengan guest_name)"}. Tidak perlu ditanya ulang kecuali pasien mengoreksi; bila dikoreksi, panggil set_patient_data lagi. `
    : "";
  const cadangan = igHandoffInstruction(opts.link);
  return "Chat ini lewat DM Instagram. LAYANI LANGSUNG DI DM sampai selesai, termasuk booking; JANGAN langsung melempar ke WhatsApp. " +
    "Jawab pertanyaan (layanan, harga, lokasi, jam buka, terapis, jadwal kosong lewat get_available_slots, flyer), tanyakan keluhannya, dan tawarkan jadwal seperti admin. " +
    "BOOKING DI DM: sebelum create_booking WAJIB sudah punya tiga hal: (1) nomor HP/WhatsApp aktif, (2) nama lengkap pasien, (3) keluhan. " +
    "Tanyakan yang belum ada dengan singkat dan ramah dalam satu pesan, mis. \"Boleh dibantu nama lengkap, nomor HP/WA, dan keluhannya kak? Agar kami bisa reservasikan jadwalnya\" (yang sudah disebut tidak perlu ditanya ulang). " +
    "Begitu pasien memberi nomor HP dan nama lengkap, panggil set_patient_data (phone, full_name) SEBELUM create_booking. Hasilnya menyebut pasien terdaftar (patient_id) atau pasien baru. " +
    "Aturan jadwal sama seperti WhatsApp: pakai jadwal dari get_available_slots; bila pasien bertanya \"bisa jam X?\" jawab bahwa bisa lalu \"berkenan kami jadwalkan?\" dan create_booking HANYA setelah pasien mengiyakan; isi complaint dan session_kind sesuai keluhan. " +
    "Setelah create_booking berhasil, tulis konfirmasi singkat di DM ini (nama, hari, tanggal, jam, terapis) dan sampaikan bahwa konfirmasi juga dikirim ke WhatsApp nomor tersebut. " +
    "Cek/ubah/batal jadwal yang SUDAH ada dan pertanyaan klinis/riwayat terapi tidak bisa di DM (alatnya tidak tersedia), dan data pasien lama TIDAK boleh dibuka di DM. " +
    `LINK WA HANYA CADANGAN, dipakai bila pasien minta lanjut lewat WhatsApp, ingin cek/ubah/batal jadwal yang sudah ada, atau bertanya hal klinis/riwayat terapinya: ${cadangan}. Selain itu JANGAN kirim link WA. ` +
    known +
    "Jangan pernah mengaku sudah membooking sebelum create_booking berhasil. Bila ragu atau pasien keberatan, panggil handoff_to_admin. Format teks biasa tanpa markdown, singkat seperti chat Instagram.";
}

/** Arahan ke AI untuk mengajak pasien Instagram lanjut ke WhatsApp klinik. Tanpa tautan = ajakan biasa. */
export function igHandoffInstruction(link: string): string {
  return link
    ? `ajak lanjut lewat WhatsApp klinik dengan ramah, dengan kalimat inti "${IG_HANDOFF_SENTENCE}" ` +
      "(boleh disesuaikan sedikit agar luwes, maknanya tetap; jangan menjanjikan AI yang mencatat jadwal), lalu sertakan tautan ini PERSIS apa adanya, " +
      "satu baris sendiri di akhir balasan (tanpa tanda baca atau teks apa pun sesudahnya), tanpa markdown, tanpa diubah atau dipersingkat, " +
      `tanpa menulis nomor terpisah (tautannya sudah membuka chat dengan pesan pembuka siap kirim ke admin WhatsApp klinik): ${link}`
    : "ajak lanjut lewat WhatsApp klinik dengan ramah";
}
