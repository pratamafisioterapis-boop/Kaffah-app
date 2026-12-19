// Persetujuan posting IG dan Threads lewat bot Telegram owner.
//
// Alur:
//  - Cron 5 menit memanggil { action: "tick" }:
//      1) pagi hari H (MORNING_HOUR WITA) draf hari itu dikirim ke chat pribadi owner, dengan
//         tombol Setujui / Lewati;
//      2) draf yang sudah disetujui diposting saat jam tayangnya (scheduled_at, jam ramai);
//      3) draf yang belum disetujui saat jam tayangnya tiba ditandai expired, tidak pernah diposting.
//  - telegram-webhook meneruskan ke sini: tombol berawalan "sp:", balasan owner ke pesan draf
//    (foto/video = lampiran, teks = ganti isi), dan perintah /konten, /draf N.
//  - Tidak ada yang diposting tanpa owner menekan Setujui. Baris dry_run menjalankan alur lengkap
//    tetapi berhenti sebelum memanggil API posting.
//
// Keamanan: semua permintaan wajib header x-internal-secret = TELEGRAM_INTERNAL_SECRET (dari cron
// lewat Vault, atau dari telegram-webhook yang sudah memeriksa secret Telegram). Tombol dan balasan
// hanya diterima dari owner (TELEGRAM_CHAT_ID), di chat pribadi owner atau di grup persetujuan.
//
// Grup persetujuan: draf dikirim ke grup rute "pengajuan" (grup Pengajuan Operasional, diatur owner dengan
// /grup_pengajuan) bila sudah diatur; selain itu ke chat pribadi owner seperti sebelumnya.
//
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_INTERNAL_SECRET,
//          THREADS_ACCESS_TOKEN + THREADS_USER_ID (opsional, cadangan bila tabel threads_accounts kosong).
// Deploy dengan verify_jwt = false.

import { createClient } from "npm:@supabase/supabase-js@2";
import { FB_GRAPH, graphFor, igClinicId, igToken } from "../_shared/instagram.ts";
import { pollDecision } from "../_shared/ig_publish.ts";
import { acceptsVideo, captionMax, facebookPostRequest, GBP_DEFAULT_LOCATION, gbpLocalPostBody, platformHead, platformLabel, usesSingleCaption } from "../_shared/social_channels.ts";
import { gbpAccessToken, gbpCreateLocalPost } from "../_shared/gbp_api.ts";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const CHAT_ID = Deno.env.get("TELEGRAM_CHAT_ID") ?? "";
const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET") ?? "";
const THREADS_GRAPH = "https://graph.threads.net/v1.0";

// Chat tujuan draf: grup persetujuan (rute "pengajuan") bila ada, selain itu chat pribadi owner.
// Dibaca ulang tiap permintaan (resolveApprovalChat di Deno.serve).
const APPROVAL_ROUTE = "pengajuan";
let approvalChat = CHAT_ID;
async function resolveApprovalChat(sb: ReturnType<typeof db>) {
  try {
    const { data } = await sb.from("telegram_group_routes").select("chat_id").eq("route", APPROVAL_ROUTE).maybeSingle();
    const id = String(data?.chat_id ?? "").trim();
    approvalChat = id || CHAT_ID;
  } catch (_) {
    approvalChat = CHAT_ID;
  }
}
// Draf boleh diputuskan di chat pribadi owner (draf lama) atau di grup persetujuan, hanya oleh owner.
const okChat = (chatId: string) => chatId === CHAT_ID || chatId === approvalChat;
// Ubah pesan draf: coba di grup persetujuan dulu, lalu di chat pribadi (draf yang dikirim sebelum pindah grup).
async function tgEdit(method: string, payload: Record<string, unknown>) {
  const out = await tg(method, { ...payload, chat_id: approvalChat });
  if (out.ok || approvalChat === CHAT_ID) return out;
  return await tg(method, { ...payload, chat_id: CHAT_ID });
}
const isDraftText = (t: unknown) => /^(📣 DRAF INSTAGRAM|🧵 DRAF THREADS)/.test(String(t ?? ""));

const WITA_MS = 8 * 3600 * 1000;
export const MORNING_HOUR = 7; // draf dikirim jam 07.00 WITA
const MEDIA_BUCKET = "ig-media";
const PROCESSING_TIMEOUT_MS = 40 * 60 * 1000;
const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// deno-lint-ignore no-explicit-any
type Row = any;

function db() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

function safeEqual(a: string, b: string) {
  const ea = new TextEncoder().encode(a), eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length || ea.length === 0) return false;
  let d = 0;
  for (let i = 0; i < ea.length; i++) d |= ea[i] ^ eb[i];
  return d === 0;
}

// ---------- waktu (WITA) ----------
export function witaParts(d: Date) {
  const t = new Date(d.getTime() + WITA_MS);
  return { date: t.toISOString().slice(0, 10), hour: t.getUTCHours(), minute: t.getUTCMinutes() };
}
function labelDate(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  return `${HARI[d.getUTCDay()]} ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]}`;
}
function labelTime(ts: string) {
  const p = witaParts(new Date(ts));
  return `${String(p.hour).padStart(2, "0")}.${String(p.minute).padStart(2, "0")} WITA`;
}

// ---------- Telegram ----------
// deno-lint-ignore no-explicit-any
async function tg(method: string, payload: unknown): Promise<any> {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const out = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  if (!out.ok) console.error(`telegram ${method} gagal:`, out.description);
  return out;
}

// ---------- tampilan draf ----------
export function renderDraft(row: Row): string {
  const head = platformHead(row.platform);
  const lines: string[] = [];
  lines.push(`${head}${row.dry_run ? " (UJI COBA, tidak akan diposting)" : ""}`);
  lines.push(`${labelDate(row.post_date)} · diposting ${labelTime(row.scheduled_at)} (jam ramai) setelah Pak setujui`);
  lines.push("Kalau belum disetujui sampai jam itu, tidak diposting.");
  lines.push(`${row.code ? row.code + " · " : ""}${row.title}`);
  lines.push("");
  if (usesSingleCaption(row.platform)) {
    lines.push("Caption:");
    lines.push(row.caption || "(kosong)");
    if (row.notes) {
      lines.push("");
      lines.push(`Visual: ${row.notes}`);
    }
  } else {
    const parts = [row.caption, ...((row.parts ?? []) as string[])];
    parts.forEach((p, i) => {
      if (parts.length > 1) lines.push(i === 0 ? `[1/${parts.length}] Post utama` : `[${i + 1}/${parts.length}] Balasan`);
      lines.push(p);
      if (i === 0 && Array.isArray(row.poll) && row.poll.length) {
        lines.push(`Polling: ${row.poll.join(" / ")}`);
      }
      lines.push("");
    });
    if (row.notes) lines.push(`Catatan: ${row.notes}`);
    if (row.threads_ready === false && ["pending", "sent", "approved"].includes(row.status)) {
      lines.push("⚠️ Akun Threads belum tersambung ke aplikasi, jadi draf yang disetujui belum bisa diposting otomatis.");
    }
  }
  lines.push("");
  const media = (row.media ?? []) as { type: string }[];
  if (media.length) {
    const nImg = media.filter((m) => m.type === "image").length, nVid = media.length - nImg;
    lines.push(`📎 Terlampir: ${[nImg ? `${nImg} foto` : "", nVid ? `${nVid} video` : ""].filter(Boolean).join(", ")}` +
      (row.platform === "instagram" ? (media.length > 1 ? " (carousel)" : nVid ? " (Reel)" : " (foto)") : ""));
  } else if (row.platform === "instagram") {
    lines.push("📎 Belum ada gambar. Balas pesan ini dengan foto (beberapa foto = carousel) atau video (Reel, maks 20 MB).");
  }
  if (row.status === "sent" || row.status === "pending") {
    lines.push("✏️ Mau ubah teks? Balas pesan ini dengan teks baru" +
      (row.platform === "threads" ? " (pisahkan bagian utas dengan baris ---)." : "."));
  }
  const st = statusLine(row);
  if (st) {
    lines.push("");
    lines.push(st);
  }
  let text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length > 4000) text = text.slice(0, 3990) + "…";
  return text;
}

function statusLine(row: Row): string {
  switch (row.status) {
    case "approved": return `✅ Disetujui. Diposting otomatis ${labelTime(row.scheduled_at)} (jam ramai).`;
    case "processing": return "⏳ Sedang diposting...";
    case "published": return row.dry_run ? "🧪 Uji coba selesai: alur sampai tahap posting berjalan, tidak ada yang diposting." : `✅ Sudah tayang di ${platformLabel(row.platform)}.${row.permalink ? "\n" + row.permalink : ""}`;
    case "skipped": return "⏭ Dilewati, tidak diposting.";
    case "expired": return "⌛ Tidak disetujui sampai jam tayang, tidak diposting.";
    case "failed": return `⚠️ Gagal diposting: ${String(row.last_error ?? "").slice(0, 300)}`;
    default: return "";
  }
}

function keyboard(row: Row) {
  const id = row.id;
  if (row.status === "pending" || row.status === "sent") {
    const canApprove = !(row.needs_media && !(row.media ?? []).length);
    const first = canApprove
      ? [{ text: "✅ Setujui", callback_data: `sp:a:${id}` }, { text: "⏭ Lewati", callback_data: `sp:s:${id}` }]
      : [{ text: "⏭ Lewati", callback_data: `sp:s:${id}` }];
    const rows = [first];
    if ((row.media ?? []).length) rows.push([{ text: "🗑 Hapus lampiran", callback_data: `sp:m:${id}` }]);
    return { inline_keyboard: rows };
  }
  if (row.status === "approved") return { inline_keyboard: [[{ text: "↩️ Batalkan persetujuan", callback_data: `sp:c:${id}` }]] };
  if (row.status === "failed") return { inline_keyboard: [[{ text: "🔁 Coba lagi", callback_data: `sp:r:${id}` }, { text: "⏭ Lewati", callback_data: `sp:s:${id}` }]] };
  return { inline_keyboard: [] };
}

// Kirim (atau kirim ulang) pesan draf ke owner. Lampiran foto dikirim dulu sebagai pratinjau.
async function sendDraft(sb: ReturnType<typeof db>, row: Row, opts: { previewMedia?: boolean } = {}) {
  row = await withReady(sb, row);
  const media = (row.media ?? []) as { url: string; type: string }[];
  if (opts.previewMedia && media.length) {
    const group = media.slice(0, 10).map((m) => ({ type: m.type === "video" ? "video" : "photo", media: m.url }));
    if (group.length === 1) {
      await tg(group[0].type === "video" ? "sendVideo" : "sendPhoto", { chat_id: approvalChat, [group[0].type]: group[0].media });
    } else {
      await tg("sendMediaGroup", { chat_id: approvalChat, media: group });
    }
  }
  const status = row.status === "pending" ? "sent" : row.status;
  const out = await tg("sendMessage", {
    chat_id: approvalChat,
    text: renderDraft({ ...row, status }),
    reply_markup: keyboard({ ...row, status }),
    disable_web_page_preview: true,
  });
  if (!out.ok) return false;
  const old = row.tg_message_id;
  const { error } = await sb.from("social_posts").update({
    tg_message_id: out.result.message_id, status, updated_at: new Date().toISOString(),
  }).eq("id", row.id);
  if (error) console.error("simpan tg_message_id gagal:", error.message);
  if (old && old !== out.result.message_id) {
    await tgEdit("editMessageReplyMarkup", { message_id: old, reply_markup: { inline_keyboard: [] } });
  }
  return true;
}

async function refreshMessage(row: Row) {
  if (!row.tg_message_id) return;
  row = await withReady(db(), row);
  await tgEdit("editMessageText", {
    message_id: row.tg_message_id,
    text: renderDraft(row),
    reply_markup: keyboard(row),
    disable_web_page_preview: true,
  });
}

async function load(sb: ReturnType<typeof db>, id: string): Promise<Row | null> {
  const { data } = await sb.from("social_posts").select("*").eq("id", id).maybeSingle();
  return data;
}

// Apakah token Threads tersedia (untuk peringatan di pesan draf Threads).
let threadsReadyCache: boolean | null = null;
async function withReady(sb: ReturnType<typeof db>, row: Row): Promise<Row> {
  if (row?.platform !== "threads") return row;
  if (threadsReadyCache === null) {
    const { data } = await sb.from("threads_accounts").select("access_token").eq("clinic_id", row.clinic_id).maybeSingle();
    threadsReadyCache = !!(data?.access_token || Deno.env.get("THREADS_ACCESS_TOKEN"));
  }
  return { ...row, threads_ready: threadsReadyCache };
}

// ---------- tombol ----------
async function handleCallback(sb: ReturnType<typeof db>, cb: Row) {
  const answer = (text: string) => tg("answerCallbackQuery", { callback_query_id: cb.id, text });
  const chatId = String(cb.message?.chat?.id ?? "");
  if (String(cb.from?.id) !== CHAT_ID || !okChat(chatId)) {
    await answer("Tidak diizinkan.");
    return { handled: true };
  }
  const m = String(cb.data ?? "").match(/^sp:([ascrm]):([0-9a-f-]{36})$/);
  if (!m) {
    await answer("Tombol tidak dikenali.");
    return { handled: true };
  }
  const [, act, id] = m;
  const row = await load(sb, id);
  if (!row) {
    await answer("Draf tidak ditemukan.");
    return { handled: true };
  }
  const now = new Date().toISOString();
  const witaToday = witaParts(new Date()).date;
  // deno-lint-ignore no-explicit-any
  let patch: Record<string, any> | null = null;
  let from: string[] = [];
  let msg = "";
  if (act === "a") {
    if (new Date(row.scheduled_at) <= new Date()) { await answer("Jam tayangnya sudah lewat, draf ini tidak diposting."); return { handled: true }; }
    if (row.needs_media && !(row.media ?? []).length) { await answer("Lampirkan gambar/video dulu (balas pesan draf dengan foto)."); return { handled: true }; }
    patch = { status: "approved", approved_at: now, last_error: null };
    from = ["pending", "sent"];
    msg = `Disetujui, tayang ${labelTime(row.scheduled_at)}`;
  } else if (act === "s") {
    patch = { status: "skipped" };
    from = ["pending", "sent", "approved", "failed"];
    msg = "Dilewati";
  } else if (act === "c") {
    patch = { status: "sent", approved_at: null };
    from = ["approved"];
    msg = "Persetujuan dibatalkan";
  } else if (act === "r") {
    if (row.post_date < witaToday) { await answer("Tanggal draf ini sudah lewat."); return { handled: true }; }
    patch = { status: "approved", last_error: null, approved_at: now };
    from = ["failed"];
    msg = "Dicoba lagi beberapa menit lagi";
  } else if (act === "m") {
    patch = { media: [] };
    from = ["pending", "sent"];
    msg = "Lampiran dihapus";
  }
  const { data: upd, error } = await sb.from("social_posts").update({ ...patch, updated_at: now })
    .eq("id", id).in("status", from).select("*").maybeSingle();
  if (error) {
    console.error("update draf gagal:", error.message);
    await answer("Gagal memproses. Coba lagi.");
    return { handled: true };
  }
  if (!upd) {
    await answer("Status draf sudah berubah.");
    await refreshMessage(row);
    return { handled: true };
  }
  await answer(msg);
  await refreshMessage({ ...upd, tg_message_id: upd.tg_message_id ?? cb.message?.message_id });
  return { handled: true };
}

// ---------- balasan owner (lampiran / ganti teks) dan perintah ----------
async function downloadTelegramFile(fileId: string): Promise<{ bytes: Uint8Array; path: string } | string> {
  const info = await tg("getFile", { file_id: fileId });
  if (!info.ok) return info.description?.includes("too big") ? "File lebih dari 20 MB, terlalu besar untuk bot Telegram." : "File tidak bisa diambil dari Telegram.";
  const path = String(info.result.file_path);
  const res = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${path}`);
  if (!res.ok) return "File tidak bisa diunduh dari Telegram.";
  return { bytes: new Uint8Array(await res.arrayBuffer()), path };
}

export function splitThreadsText(text: string): string[] {
  return text.split(/\n\s*-{3,}\s*\n/).map((s) => s.trim()).filter(Boolean);
}

async function handleMessage(sb: ReturnType<typeof db>, msg: Row) {
  if (!okChat(String(msg.chat?.id)) || String(msg.from?.id) !== CHAT_ID) return { handled: false };
  const msgChat = msg.chat.id;
  const text = String(msg.text ?? "").trim();
  const reply = (t: string) => tg("sendMessage", { chat_id: msgChat, text: t, reply_to_message_id: msg.message_id, allow_sending_without_reply: true, disable_web_page_preview: true });

  if (!msg.reply_to_message) {
    if (/^\/konten(?:@\w+)?\s*$/i.test(text)) {
      await reply(await upcomingList(sb));
      return { handled: true };
    }
    const dm = text.match(/^\/draf(?:@\w+)?\s+(\d{1,2})\s*$/i);
    if (dm) {
      const list = await upcomingRows(sb);
      const row = list[Number(dm[1]) - 1];
      if (!row) { await reply("Nomor draf tidak ada. Ketik /konten untuk melihat daftar."); return { handled: true }; }
      if (!["pending", "sent", "approved", "failed"].includes(row.status)) {
        await reply(`Draf itu sudah ${row.status === "published" ? "tayang" : "selesai"}.`);
        return { handled: true };
      }
      await sendDraft(sb, row, { previewMedia: true });
      return { handled: true };
    }
    return { handled: false };
  }

  // Hanya balasan ke pesan draf (id pesan bisa sama antara chat pribadi dan grup).
  if (!isDraftText(msg.reply_to_message.text)) return { handled: false };
  const replyId = msg.reply_to_message.message_id;
  const { data: row } = await sb.from("social_posts").select("*").eq("tg_message_id", replyId).maybeSingle();
  if (!row) return { handled: false };
  if (!["pending", "sent"].includes(row.status)) {
    await reply(row.status === "approved"
      ? "Draf ini sudah disetujui. Tekan ↩️ Batalkan persetujuan dulu kalau mau mengubah."
      : "Draf ini sudah selesai, tidak bisa diubah.");
    return { handled: true };
  }

  // Lampiran foto/video
  const photo = Array.isArray(msg.photo) && msg.photo.length ? msg.photo[msg.photo.length - 1] : null;
  const doc = msg.document && /^(image|video)\//.test(String(msg.document.mime_type ?? "")) ? msg.document : null;
  const video = msg.video ?? (doc && String(doc.mime_type).startsWith("video/") ? doc : null);
  const image = photo ?? (doc && String(doc.mime_type).startsWith("image/") ? doc : null);
  if (image || video) {
    const isVideo = !!video && !image;
    if (isVideo && !acceptsVideo(row.platform)) {
      await reply(row.platform === "threads"
        ? "Untuk Threads saat ini hanya foto yang bisa dilampirkan."
        : `Untuk ${platformLabel(row.platform)} hanya foto yang bisa dilampirkan.`);
      return { handled: true };
    }
    const fileId = (image ?? video).file_id;
    const dl = await downloadTelegramFile(fileId);
    if (typeof dl === "string") { await reply(`⚠️ ${dl}`); return { handled: true }; }
    const ext = (dl.path.split(".").pop() || (isVideo ? "mp4" : "jpg")).toLowerCase();
    const okExt = isVideo ? ["mp4", "mov"] : ["jpg", "jpeg", "png"];
    if (!okExt.includes(ext)) {
      await reply(isVideo ? "⚠️ Video harus .mp4 atau .mov." : "⚠️ Foto harus JPG atau PNG. Kirim sebagai foto biasa (bukan file) supaya otomatis JPG.");
      return { handled: true };
    }
    const key = `social-posts/${row.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const contentType = isVideo ? (ext === "mov" ? "video/quicktime" : "video/mp4") : (ext === "png" ? "image/png" : "image/jpeg");
    const up = await sb.storage.from(MEDIA_BUCKET).upload(key, dl.bytes, { contentType, upsert: false });
    if (up.error) { console.error("upload media gagal:", up.error.message); await reply("⚠️ Gagal menyimpan file. Coba kirim lagi."); return { handled: true }; }
    const url = sb.storage.from(MEDIA_BUCKET).getPublicUrl(key).data.publicUrl;
    const { data: n, error } = await sb.rpc("social_post_add_media", { p_id: row.id, p_item: { url, type: isVideo ? "video" : "image" } });
    if (error || n === null) { await reply("⚠️ Gagal menyimpan lampiran."); return { handled: true }; }
    await tg("setMessageReaction", { chat_id: msgChat, message_id: msg.message_id, reaction: [{ type: "emoji", emoji: "👍" }] });
    // Album datang beberapa pesan sekaligus: tunggu sebentar lalu perbarui pesan draf sekali dengan jumlah terbaru.
    await new Promise((r) => setTimeout(r, 1500));
    const fresh = await load(sb, row.id);
    if (fresh) await refreshMessage(fresh);
    return { handled: true };
  }

  // Ganti teks
  if (text) {
    // deno-lint-ignore no-explicit-any
    let patch: Record<string, any>;
    if (usesSingleCaption(row.platform)) {
      const max = captionMax(row.platform);
      if (text.length > max) { await reply(`⚠️ Teks maksimal ${max} karakter.`); return { handled: true }; }
      patch = { caption: text };
    } else {
      const parts = splitThreadsText(text);
      const tooLong = parts.findIndex((p) => p.length > 500);
      if (tooLong >= 0) { await reply(`⚠️ Bagian ${tooLong + 1} lebih dari 500 karakter. Pecah dengan baris --- .`); return { handled: true }; }
      patch = { caption: parts[0], parts: parts.slice(1) };
    }
    const { data: upd } = await sb.from("social_posts").update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", row.id).in("status", ["pending", "sent"]).select("*").maybeSingle();
    if (!upd) { await reply("Status draf sudah berubah, teks tidak diganti."); return { handled: true }; }
    await sendDraft(sb, upd);
    return { handled: true };
  }
  return { handled: false };
}

async function upcomingRows(sb: ReturnType<typeof db>): Promise<Row[]> {
  const today = witaParts(new Date()).date;
  const until = witaParts(new Date(Date.now() + 7 * 86400000)).date;
  const { data } = await sb.from("social_posts").select("*")
    .eq("clinic_id", igClinicId()).eq("dry_run", false)
    .gte("post_date", today).lte("post_date", until)
    .order("scheduled_at", { ascending: true });
  return data ?? [];
}

const STATUS_ID: Record<string, string> = {
  pending: "menunggu", sent: "menunggu setuju", approved: "disetujui", processing: "diposting",
  published: "tayang", skipped: "dilewati", expired: "lewat", failed: "gagal",
};

async function upcomingList(sb: ReturnType<typeof db>): Promise<string> {
  const rows = await upcomingRows(sb);
  if (!rows.length) return "Belum ada draf untuk 7 hari ke depan.";
  const lines = ["Draf 7 hari ke depan:"];
  rows.forEach((r, i) => {
    const media = r.needs_media ? ((r.media ?? []).length ? " 📎" : " (belum ada gambar)") : "";
    lines.push(`${i + 1}. ${labelDate(r.post_date)} ${labelTime(r.scheduled_at).replace(" WITA", "")} ${platformLabel(r.platform)}: ${r.title} [${STATUS_ID[r.status] ?? r.status}]${media}`);
  });
  lines.push("");
  lines.push("Ketik /draf N untuk membuka draf nomor N sekarang (lampirkan gambar atau setujui lebih awal).");
  return lines.join("\n");
}

// ---------- penerbitan ----------
type Step = { done: true; externalId: string; permalink?: string } | { done: false; wait?: boolean; error?: string; progress?: Row };

async function igPublishStep(sb: ReturnType<typeof db>, row: Row): Promise<Step> {
  const clinicId = row.clinic_id;
  const token = await igToken(sb, clinicId);
  const { data: acc } = await sb.from("ig_accounts").select("ig_user_id").eq("clinic_id", clinicId).maybeSingle();
  if (!token || !acc?.ig_user_id) return { done: false, error: "token atau akun Instagram belum diatur" };
  const base = graphFor(token);
  const ig = acc.ig_user_id;
  const media = (row.media ?? []) as { url: string; type: string }[];
  if (!media.length) return { done: false, error: "belum ada gambar/video" };
  const prog = { ...(row.progress ?? {}) };

  const post = async (path: string, params: Record<string, string>) => {
    const res = await fetch(`${base}/${path}`, { method: "POST", body: new URLSearchParams({ ...params, access_token: token }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.id) throw new Error(`${path}: ${JSON.stringify(j.error?.message ?? j.error ?? j).slice(0, 300)}`);
    return String(j.id);
  };
  const statusOf = async (id: string) => {
    const res = await fetch(`${base}/${id}?fields=status_code&access_token=${encodeURIComponent(token)}`);
    const j = await res.json().catch(() => ({}));
    return pollDecision(j.status_code);
  };

  try {
    if (!prog.container) {
      if (media.length === 1) {
        const m = media[0];
        prog.container = await post(`${ig}/media`, m.type === "video"
          ? { media_type: "REELS", video_url: m.url, caption: row.caption ?? "" }
          : { image_url: m.url, caption: row.caption ?? "" });
      } else {
        const children: string[] = prog.children ?? [];
        for (let i = children.length; i < media.length; i++) {
          const m = media[i];
          children.push(await post(`${ig}/media`, m.type === "video"
            ? { media_type: "VIDEO", video_url: m.url, is_carousel_item: "true" }
            : { image_url: m.url, is_carousel_item: "true" }));
          prog.children = children;
        }
        for (const c of children) {
          const d = await statusOf(c);
          if (d === "fail") throw new Error("salah satu lampiran carousel ditolak Instagram");
          if (d === "wait") return { done: false, wait: true, progress: prog };
        }
        prog.container = await post(`${ig}/media`, { media_type: "CAROUSEL", children: children.join(","), caption: row.caption ?? "" });
      }
    }
    const d = await statusOf(prog.container);
    if (d === "fail") throw new Error("Instagram menolak memproses media");
    if (d === "wait") return { done: false, wait: true, progress: prog };
    const mediaId = await post(`${ig}/media_publish`, { creation_id: prog.container });
    let permalink: string | undefined;
    try {
      const r = await fetch(`${base}/${mediaId}?fields=permalink&access_token=${encodeURIComponent(token)}`);
      permalink = (await r.json())?.permalink;
    } catch { /* tidak wajib */ }
    return { done: true, externalId: mediaId, permalink };
  } catch (e) {
    return { done: false, error: (e as Error).message, progress: prog };
  }
}

// Google Business Profile: satu localPost ke lokasi klinik. Akun dan lokasi diambil dari sinkron ulasan
// (google_business_settings); foto pertama dipakai bila ada (Google hanya menerima satu foto per post di sini).
async function gbpPublishStep(sb: ReturnType<typeof db>, row: Row): Promise<Step> {
  const { data: s } = await sb.from("google_business_settings")
    .select("refresh_token, account_name, location_name").eq("clinic_id", row.clinic_id).maybeSingle();
  if (!s?.refresh_token) return { done: false, error: "Google Business Profile belum dihubungkan" };
  if (!s.account_name) return { done: false, error: "akun GBP belum tercatat, jalankan Sinkron ulasan dari Pengaturan dulu" };
  const media = (row.media ?? []) as { url: string; type: string }[];
  const built = gbpLocalPostBody(row.caption ?? "", media.find((m) => m.type !== "video")?.url);
  if (!built.ok) return { done: false, error: built.error };
  try {
    const token = await gbpAccessToken(s.refresh_token);
    const parent = `${s.account_name}/${s.location_name || GBP_DEFAULT_LOCATION}`;
    const res = await gbpCreateLocalPost(token, parent, built.value);
    return { done: true, externalId: res.name, permalink: res.searchUrl };
  } catch (e) {
    return { done: false, error: (e as Error).message };
  }
}

// Facebook Page: teks saja → /feed; dengan foto → /photos. Page Access Token dari System User (secret).
// Catatan: bila jaringan terputus setelah Meta menerima posting, percobaan ulang bisa menggandakan posting.
// Karena itu baris gagal diperiksa dulu di halaman Page sebelum "Coba lagi".
async function facebookPublishStep(_sb: ReturnType<typeof db>, row: Row): Promise<Step> {
  const pageId = Deno.env.get("FB_PAGE_ID") ?? "";
  const token = Deno.env.get("FB_PAGE_ACCESS_TOKEN") ?? "";
  if (!pageId || !token) return { done: false, error: "FB_PAGE_ID / FB_PAGE_ACCESS_TOKEN belum diatur" };
  const media = (row.media ?? []) as { url: string; type: string }[];
  const built = facebookPostRequest(row.caption ?? "", media.find((m) => m.type !== "video")?.url);
  if (!built.ok) return { done: false, error: built.error };
  try {
    const res = await fetch(`${FB_GRAPH}/${pageId}/${built.value.path}`, {
      method: "POST",
      body: new URLSearchParams({ ...built.value.params, access_token: token }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.id) {
      return { done: false, error: `Facebook menolak posting: ${String(j.error?.message ?? `HTTP ${res.status}`).slice(0, 300)}` };
    }
    const postId = String(j.post_id ?? j.id);
    let permalink: string | undefined;
    try {
      const r = await fetch(`${FB_GRAPH}/${postId}?fields=permalink_url&access_token=${encodeURIComponent(token)}`);
      permalink = (await r.json())?.permalink_url;
    } catch { /* tidak wajib */ }
    return { done: true, externalId: postId, permalink };
  } catch (e) {
    return { done: false, error: `Facebook tidak bisa dihubungi: ${(e as Error).message}` };
  }
}

async function threadsCreds(sb: ReturnType<typeof db>, clinicId: string): Promise<{ token: string; uid: string } | null> {
  const { data } = await sb.from("threads_accounts").select("*").eq("clinic_id", clinicId).maybeSingle();
  let token = String(data?.access_token ?? "") || (Deno.env.get("THREADS_ACCESS_TOKEN") ?? "");
  const uid = String(data?.threads_user_id ?? "") || (Deno.env.get("THREADS_USER_ID") ?? "me");
  if (!token) return null;
  if (!data?.access_token) {
    // Token dari secret dipindah ke tabel supaya bisa diperbarui otomatis sebelum habis (60 hari).
    await sb.from("threads_accounts").upsert({
      clinic_id: clinicId, access_token: token, threads_user_id: uid === "me" ? null : uid,
      token_refreshed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }, { onConflict: "clinic_id" });
    return { token, uid };
  }
  // Token panjang Threads berlaku 60 hari; perbarui bila sudah lebih dari 30 hari.
  if (data?.access_token && (!data.token_refreshed_at || Date.now() - new Date(data.token_refreshed_at).getTime() > 30 * 86400000)) {
    try {
      const r = await fetch(`https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(token)}`);
      const j = await r.json();
      if (j?.access_token) {
        token = j.access_token;
        await sb.from("threads_accounts").update({ access_token: token, token_refreshed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("clinic_id", clinicId);
      }
    } catch (e) { console.error("refresh token Threads gagal:", (e as Error).message); }
  }
  return { token, uid };
}

async function threadsPublishStep(sb: ReturnType<typeof db>, row: Row): Promise<Step> {
  const creds = await threadsCreds(sb, row.clinic_id);
  if (!creds) return { done: false, error: "akun Threads belum tersambung ke aplikasi (token Threads belum ada)" };
  const { token, uid } = creds;
  const texts = [row.caption, ...((row.parts ?? []) as string[])].map((t) => String(t ?? "").trim()).filter(Boolean);
  const prog = { ...(row.progress ?? {}) };
  const published: string[] = prog.published ?? [];
  const media = ((row.media ?? []) as { url: string; type: string }[]).filter((m) => m.type === "image");
  try {
    for (let i = published.length; i < texts.length; i++) {
      // deno-lint-ignore no-explicit-any
      const params: Record<string, any> = { text: texts[i], access_token: token };
      if (i === 0 && media.length === 1) { params.media_type = "IMAGE"; params.image_url = media[0].url; }
      else params.media_type = "TEXT";
      if (i === 0 && Array.isArray(row.poll) && row.poll.length >= 2) {
        const keys = ["option_a", "option_b", "option_c", "option_d"];
        const poll: Record<string, string> = {};
        row.poll.slice(0, 4).forEach((o: string, k: number) => { poll[keys[k]] = String(o).slice(0, 25); });
        params.poll_attachment = JSON.stringify(poll);
      }
      if (i > 0) params.reply_to_id = published[i - 1];
      const c = await fetch(`${THREADS_GRAPH}/${uid}/threads`, { method: "POST", body: new URLSearchParams(params) });
      const cj = await c.json().catch(() => ({}));
      if (!c.ok || !cj.id) throw new Error(`buat post ${i + 1}: ${JSON.stringify(cj.error?.message ?? cj).slice(0, 300)}`);
      if (params.media_type === "IMAGE") await new Promise((r) => setTimeout(r, 8000));
      else await new Promise((r) => setTimeout(r, 2000));
      const p = await fetch(`${THREADS_GRAPH}/${uid}/threads_publish`, { method: "POST", body: new URLSearchParams({ creation_id: String(cj.id), access_token: token }) });
      const pj = await p.json().catch(() => ({}));
      if (!p.ok || !pj.id) throw new Error(`terbitkan post ${i + 1}: ${JSON.stringify(pj.error?.message ?? pj).slice(0, 300)}`);
      published.push(String(pj.id));
      prog.published = published;
      await sb.from("social_posts").update({ progress: prog, updated_at: new Date().toISOString() }).eq("id", row.id);
    }
    let permalink: string | undefined;
    try {
      const r = await fetch(`${THREADS_GRAPH}/${published[0]}?fields=permalink&access_token=${encodeURIComponent(token)}`);
      permalink = (await r.json())?.permalink;
    } catch { /* tidak wajib */ }
    return { done: true, externalId: published[0], permalink };
  } catch (e) {
    return { done: false, error: (e as Error).message + (published.length ? ` (${published.length} bagian sudah tayang, coba lagi melanjutkan sisanya)` : ""), progress: prog };
  }
}

async function publishRow(sb: ReturnType<typeof db>, row: Row) {
  const now = new Date();
  if (row.status === "approved") {
    // Klaim baris agar pemanggilan bersamaan tidak memposting dua kali.
    const { data: claimed } = await sb.from("social_posts")
      .update({ status: "processing", attempts: (row.attempts ?? 0) + 1, updated_at: now.toISOString(), progress: { ...(row.progress ?? {}), started_at: (row.progress ?? {}).started_at ?? now.toISOString() } })
      .eq("id", row.id).eq("status", "approved").select("*").maybeSingle();
    if (!claimed) return { id: row.id, skipped: "sudah diklaim" };
    row = claimed;
    await refreshMessage(row);
  }
  let step: Step;
  if (row.dry_run) {
    step = { done: true, externalId: "dry-run" };
  } else {
    step = row.platform === "instagram" ? await igPublishStep(sb, row)
      : row.platform === "gbp" ? await gbpPublishStep(sb, row)
      : row.platform === "facebook" ? await facebookPublishStep(sb, row)
      : await threadsPublishStep(sb, row);
  }
  if (step.done) {
    const { data: fin } = await sb.from("social_posts").update({
      status: "published", external_id: step.externalId, permalink: step.permalink ?? null,
      published_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString(),
    }).eq("id", row.id).select("*").maybeSingle();
    if (fin) {
      await refreshMessage(fin);
      await tg("sendMessage", {
        chat_id: approvalChat,
        text: fin.dry_run
          ? `🧪 Uji coba: "${fin.title}" sampai tahap posting, tidak ada yang diposting.`
          : `✅ Sudah tayang di ${platformLabel(fin.platform)}: ${fin.title}${fin.permalink ? "\n" + fin.permalink : ""}`,
        reply_to_message_id: fin.tg_message_id ?? undefined,
        allow_sending_without_reply: true,
        disable_web_page_preview: true,
      });
    }
    return { id: row.id, published: true };
  }
  const started = new Date((step.progress ?? row.progress ?? {}).started_at ?? row.updated_at).getTime();
  if (step.wait && Date.now() - started < PROCESSING_TIMEOUT_MS) {
    await sb.from("social_posts").update({ progress: step.progress, updated_at: new Date().toISOString() }).eq("id", row.id);
    return { id: row.id, waiting: true };
  }
  const err = step.error ?? "media belum selesai diproses Instagram";
  // Lanjutkan dari bagian terakhir saat dicoba lagi; container IG yang setengah jadi dibuang.
  const keep = row.platform === "threads" ? (step.progress ?? row.progress) : {};
  const { data: fin } = await sb.from("social_posts").update({
    status: "failed", last_error: err, progress: keep, updated_at: new Date().toISOString(),
  }).eq("id", row.id).select("*").maybeSingle();
  if (fin) {
    await refreshMessage(fin);
    await tg("sendMessage", {
      chat_id: approvalChat,
      text: `⚠️ Gagal posting ke ${platformLabel(fin.platform)}: ${fin.title}\n${err.slice(0, 500)}`,
      reply_to_message_id: fin.tg_message_id ?? undefined,
      allow_sending_without_reply: true,
    });
  }
  return { id: row.id, failed: err };
}

// ---------- tick ----------
async function tick(sb: ReturnType<typeof db>) {
  const now = new Date();
  const w = witaParts(now);
  const out: Row = { sent: 0, expired: 0, published: [] as unknown[] };

  // 1) kedaluwarsa: jam tayang sudah lewat tanpa persetujuan (tidak pernah diposting)
  const { data: stale } = await sb.from("social_posts").update({ status: "expired", updated_at: now.toISOString() })
    .in("status", ["pending", "sent"]).lte("scheduled_at", now.toISOString()).select("*");
  for (const r of stale ?? []) { await refreshMessage(r); out.expired++; }

  // 2) kirim draf hari ini mulai jam pagi
  if (w.hour >= MORNING_HOUR) {
    const { data: todays } = await sb.from("social_posts").select("*")
      .eq("status", "pending").eq("post_date", w.date).is("tg_message_id", null)
      .order("scheduled_at", { ascending: true }).limit(10);
    for (const r of todays ?? []) { if (await sendDraft(sb, r, { previewMedia: true })) out.sent++; }
  }

  // 3) terbitkan yang disetujui dan sudah waktunya, atau lanjutkan yang sedang diproses
  const { data: due } = await sb.from("social_posts").select("*")
    .in("status", ["approved", "processing"]).lte("scheduled_at", now.toISOString())
    .order("scheduled_at", { ascending: true }).limit(3);
  for (const r of due ?? []) out.published.push(await publishRow(sb, r));
  return out;
}

// ---------- status (tanpa membuka rahasia) ----------
async function statusReport(sb: ReturnType<typeof db>) {
  const clinicId = igClinicId();
  const res: Row = { telegram: !!(BOT_TOKEN && CHAT_ID), instagram: null, threads: null };
  const token = await igToken(sb, clinicId);
  const { data: acc } = await sb.from("ig_accounts").select("ig_user_id, username").eq("clinic_id", clinicId).maybeSingle();
  if (token && acc?.ig_user_id) {
    const r = await fetch(`${graphFor(token)}/${acc.ig_user_id}/content_publishing_limit?fields=quota_usage,config&access_token=${encodeURIComponent(token)}`);
    const j = await r.json().catch(() => ({}));
    res.instagram = r.ok ? { ok: true, username: acc.username, quota: j?.data?.[0] ?? null } : { ok: false, error: j?.error?.message ?? `HTTP ${r.status}` };
  } else res.instagram = { ok: false, error: "token/akun belum ada" };
  const creds = await threadsCreds(sb, clinicId);
  if (creds) {
    const r = await fetch(`${THREADS_GRAPH}/${creds.uid}?fields=id,username&access_token=${encodeURIComponent(creds.token)}`);
    const j = await r.json().catch(() => ({}));
    res.threads = r.ok ? { ok: true, username: j.username } : { ok: false, error: j?.error?.message ?? `HTTP ${r.status}` };
  } else res.threads = { ok: false, error: "token Threads belum ada" };
  return res;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!BOT_TOKEN || !CHAT_ID || !SECRET) return json({ ok: false, error: "Secret Telegram belum lengkap" }, 500);
  if (!safeEqual(req.headers.get("x-internal-secret") ?? "", SECRET)) return json({ ok: false }, 401);
  const body = await req.json().catch(() => ({}));
  const sb = db();
  await resolveApprovalChat(sb);
  try {
    if (body?.telegram_update) {
      const u = body.telegram_update;
      if (u.callback_query) return json(await handleCallback(sb, u.callback_query));
      if (u.message) return json(await handleMessage(sb, u.message));
      return json({ handled: false });
    }
    const action = String(body?.action ?? "");
    if (action === "tick") return json(await tick(sb));
    if (action === "status") return json(await statusReport(sb));
    if (action === "send") {
      // Kirim satu draf sekarang (dipakai untuk uji): { action: "send", id }
      const row = await load(sb, String(body?.id ?? ""));
      if (!row) return json({ error: "tidak ditemukan" }, 404);
      return json({ ok: await sendDraft(sb, row, { previewMedia: true }) });
    }
    if (action === "simulate_approve") {
      // Uji jalur tombol Setujui tanpa menekan di Telegram. Hanya untuk baris dry_run.
      const row = await load(sb, String(body?.id ?? ""));
      if (!row?.dry_run) return json({ error: "hanya untuk draf uji (dry_run)" }, 400);
      const cb = { id: "0", from: { id: Number(CHAT_ID) || CHAT_ID }, message: { chat: { id: Number(approvalChat) || approvalChat }, message_id: row.tg_message_id }, data: `sp:a:${row.id}` };
      // Samakan tipe id dengan cara Telegram mengirim (angka) tanpa mengubah perbandingan string.
      return json(await handleCallback(sb, cb));
    }
    if (action === "simulate_media") {
      // Uji jalur lampiran: kirim satu foto contoh ke owner, lalu proses seolah owner membalas draf dengan foto itu.
      // Hanya untuk baris dry_run. Body: { action, id, image_url }
      const row = await load(sb, String(body?.id ?? ""));
      if (!row?.dry_run || !row.tg_message_id) return json({ error: "hanya untuk draf uji (dry_run) yang sudah dikirim" }, 400);
      const sent = await tg("sendPhoto", { chat_id: approvalChat, photo: String(body?.image_url ?? ""), caption: "Foto contoh untuk uji lampiran (tidak diposting)", reply_to_message_id: row.tg_message_id });
      if (!sent.ok) return json({ error: sent.description }, 400);
      const fake = { ...sent.result, from: { id: CHAT_ID }, chat: { id: approvalChat }, reply_to_message: { message_id: row.tg_message_id, text: renderDraft(row) } };
      const r = await handleMessage(sb, fake);
      return json({ ...r, row: await load(sb, row.id) });
    }
    return json({ error: "action tidak dikenal" }, 400);
  } catch (e) {
    console.error("social-post-approval gagal:", (e as Error)?.message || e);
    return json({ ok: false, error: (e as Error)?.message }, 500);
  }
});
