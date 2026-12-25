// Threads engagement semi-otomatis untuk klinik.
//
// Alur harian (cron "threads-engagement-daily", 08.00 WITA):
//  1) kedaluwarsakan draf yang tidak diputuskan dalam 48 jam;
//  2) cari utas publik terbaru per kata kunci aktif (keyword_search, search_type RECENT);
//     utas yang sudah pernah ditemukan dilewati (threads_post_id unik);
//  3) saring: aturan cepat (preFilter), lalu AI menilai apakah ini curhat keluhan pribadi (bukan iklan,
//     berita, atau akun klinik). Setiap utas dinilai sekali;
//  4) buat draf balasan AI untuk utas yang lolos, lalu kirim ke Telegram owner dengan tombol
//     Setujui / Buat ulang / Lewati. Maks DAILY_REPLY_LIMIT notifikasi per hari WITA.
//  5) Setujui → balasan diterbitkan ke Threads (reply_to_id = utas). HANYA dari tombol owner.
//
// Pemanggilan (semua lewat header x-internal-secret = TELEGRAM_INTERNAL_SECRET):
//  - { action: "run" }                 jalur harian (juga bisa dipicu manual, lewat /threads_cari)
//  - { action: "status" }              kuota API dan pemakaian hari ini (lewat /threads_kuota)
//  - { action: "enqueue", threads_post_id, text, author?, permalink?, draft? }
//                                      masukkan satu utas/komen tertentu ke antrean Telegram secara manual.
//                                      Bila `draft` diisi dan lolos aturan, dipakai apa adanya; bila tidak,
//                                      draf dibuat AI. Tetap butuh tombol Setujui di Telegram.
//  - { action: "find_enqueue", author, snippet, draft? }
//                                      cari komen dari `author` yang memuat `snippet` pada 10 unggahan
//                                      terbaru klinik, lalu masukkan ke antrean (harus tepat satu cocok).
//  - { telegram_update: {...} }        tombol te:a / te:g / te:s, dan perintah /kata, /kata_tambah, /kata_hapus
//
// Batas: maks 10 komentar tayang per hari WITA (dicek saat Setujui), dan 2.000 query keyword search per
// 24 jam (dari batas Meta 2.200 per pengguna, dicek sebelum mencari).
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_INTERNAL_SECRET, ANTHROPIC_API_KEY,
//          opsional THREADS_ENGAGEMENT_MODEL (draf, hanya model Haiku),
//          THREADS_ENGAGEMENT_CLASSIFY_MODEL (penilaian, hanya model Haiku),
//          THREADS_ACCESS_TOKEN + THREADS_USER_ID (cadangan bila tabel threads_accounts kosong).
// Deploy dengan verify_jwt = false (fungsi memeriksa secret sendiri).

import { createClient } from "npm:@supabase/supabase-js@2";
import { aturUsaha, hanyaHaiku, type Usaha } from "../_shared/ai_model.ts";

import {
  approvalText,
  avoidOpenings,
  buildClassifyUser,
  buildDraftUser,
  CLASSIFY_SYSTEM,
  DAILY_REPLY_LIMIT,
  DRAFT_ATTEMPTS,
  DRAFT_SYSTEM,
  keywordListText,
  KEYWORD_QUERY_BUDGET_24H,
  normalizeKeyword,
  parseKeywordCommand,
  parseVerdict,
  pickAngle,
  preFilter,
  SEARCH_WINDOW_HOURS,
  sanitizeReply,
  validateEngagementDraft,
  witaDayStartIso,
} from "../_shared/threads_engagement.ts";
import { clinicId, keywordSearch, ownRecentThreads, publishingLimit, publishReply, threadReplies, threadsCreds, tokenCheck, type ThreadsCreds } from "../_shared/threads_api.ts";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const CHAT_ID = String(Deno.env.get("TELEGRAM_CHAT_ID") ?? "");
const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET") ?? "";
const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const DRAFT_MODEL = hanyaHaiku(Deno.env.get("THREADS_ENGAGEMENT_MODEL"));
const CLASSIFY_MODEL = hanyaHaiku(Deno.env.get("THREADS_ENGAGEMENT_CLASSIFY_MODEL"));
const RUN_BUDGET_MS = 100_000; // berhenti sebelum batas durasi fungsi; sisa dikerjakan jalur berikutnya
const CLASSIFY_BATCH = 40;

// deno-lint-ignore no-explicit-any
type Row = any;

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

function safeEqual(a: string, b: string) {
  const ea = new TextEncoder().encode(a), eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length || ea.length === 0) return false;
  let d = 0;
  for (let i = 0; i < ea.length; i++) d |= ea[i] ^ eb[i];
  return d === 0;
}

const db = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

// ---------- Telegram ----------
async function tg(method: string, payload: Record<string, unknown>): Promise<Row> {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const out = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  if (!out.ok) console.error(`telegram ${method} gagal:`, out.description);
  return out;
}

const keyboard = (key: string) => ({
  inline_keyboard: [
    [{ text: "✅ Setujui & balas", callback_data: `te:a:${key}` }],
    [{ text: "🔁 Buat ulang", callback_data: `te:g:${key}` }, { text: "⏭ Lewati", callback_data: `te:s:${key}` }],
  ],
});

// ---------- Claude ----------
async function callClaude(model: string, system: string, user: string, maxTokens: number, usaha: Usaha): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": ANTHROPIC_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: maxTokens, ...aturUsaha(model, usaha), system, messages: [{ role: "user", content: user }] }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${data?.error?.message ?? ""}`.slice(0, 300));
  return String(data?.content?.find((c: Row) => c.type === "text")?.text ?? "");
}

/** Draf yang lolos aturan, atau alasan gagalnya. `recent` = draf terbaru, untuk menghindari pengulangan. */
async function makeDraft(keyword: string, text: string, recent: string[]): Promise<{ text: string } | { error: string }> {
  let lastReason = "";
  for (let i = 0; i < DRAFT_ATTEMPTS; i++) {
    const user = buildDraftUser({ keyword, text, angle: pickAngle(), avoid: avoidOpenings(recent) }) +
      (lastReason ? `\nCatatan: draf sebelumnya ditolak karena ${lastReason}. Tulis ulang.` : "");
    const draft = sanitizeReply(await callClaude(DRAFT_MODEL, DRAFT_SYSTEM, user, 2500, "medium"));
    const reason = validateEngagementDraft(draft, recent);
    if (!reason) return { text: draft };
    lastReason = reason;
  }
  return { error: `draf ditolak setelah ${DRAFT_ATTEMPTS} percobaan: ${lastReason}` };
}

async function recentDrafts(sb: Row): Promise<string[]> {
  const { data } = await sb.from("threads_engagement_items").select("draft_text")
    .not("draft_text", "is", null).order("updated_at", { ascending: false }).limit(30);
  return (data ?? []).map((r: Row) => String(r.draft_text));
}

// ---------- kuota ----------
async function keywordUsageSince(sb: Row, sinceIso: string): Promise<number> {
  const { count } = await sb.from("threads_engagement_api_log").select("*", { count: "exact", head: true })
    .eq("kind", "keyword_search").gte("created_at", sinceIso);
  return count ?? 0;
}

/** Komentar yang sudah tayang hari ini, ditambah yang sedang diterbitkan. Dipakai untuk batas 10 per hari. */
async function replyUsageToday(sb: Row): Promise<number> {
  const start = witaDayStartIso();
  const { count: posted } = await sb.from("threads_engagement_items").select("*", { count: "exact", head: true })
    .eq("status", "posted").gte("posted_at", start);
  const { count: inflight } = await sb.from("threads_engagement_items").select("*", { count: "exact", head: true })
    .eq("status", "approved");
  return (posted ?? 0) + (inflight ?? 0);
}

/** Draf yang sudah dikirim ke Telegram hari ini, apa pun keputusannya (termasuk Lewati), untuk batas notifikasi. */
async function notifiedToday(sb: Row): Promise<number> {
  const { count } = await sb.from("threads_engagement_items").select("*", { count: "exact", head: true })
    .not("notified_at", "is", null).gte("notified_at", witaDayStartIso());
  return count ?? 0;
}

// ---------- Telegram: kirim draf ----------
// Tujuan draf: grup yang didaftarkan lewati /grup_threads (route threads_engagement); cadangan chat pribadi owner.
async function draftChatId(sb: Row): Promise<string> {
  const { data } = await sb.from("telegram_group_routes").select("chat_id").eq("route", "threads_engagement").maybeSingle();
  const group = String(data?.chat_id ?? "").trim();
  return group || CHAT_ID;
}

async function notify(sb: Row, row: Row, text: string) {
  const payload = { text, reply_markup: keyboard(row.short_key), disable_web_page_preview: true };
  const target = await draftChatId(sb);
  let out = await tg("sendMessage", { chat_id: target, ...payload });
  if (!out.ok && target !== CHAT_ID) {
    // Grup tidak bisa dijangkau (mis. bot dikeluarkan): kirim ke chat pribadi owner.
    out = await tg("sendMessage", { chat_id: CHAT_ID, ...payload });
  }
  if (!out.ok) return false;
  await sb.from("threads_engagement_items").update({
    tg_message_id: out.result?.message_id ?? null, status: "sent", notified_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", row.id);
  return true;
}

function viewOf(row: Row, draft: string) {
  return {
    keyword: row.keyword,
    author: row.author_username,
    text: row.post_text,
    when: row.post_timestamp
      ? new Date(row.post_timestamp).toLocaleString("id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " WITA"
      : "-",
    permalink: row.permalink,
    draft,
  };
}

// ---------- jalur harian ----------
async function run(sb: Row) {
  const started = Date.now();
  const now = new Date();
  const staleCut = new Date(now.getTime() - SEARCH_WINDOW_HOURS * 3600e3).toISOString();

  // 1) kedaluwarsakan
  await sb.from("threads_engagement_items").update({ status: "expired", updated_at: now.toISOString() })
    .in("status", ["pending", "sent"]).lt("post_timestamp", staleCut);
  await sb.from("threads_engagement_items").update({ verdict: "rejected", verdict_reason: "lewat batas waktu", updated_at: now.toISOString() })
    .is("verdict", null).lt("post_timestamp", staleCut);

  // 2) cek kuota pencarian
  const used = await keywordUsageSince(sb, new Date(now.getTime() - 24 * 3600e3).toISOString());
  let budget = KEYWORD_QUERY_BUDGET_24H - used;
  const summary: Row = { keyword_queries: 0, found: 0, new_items: 0, accepted: 0, rejected: 0, drafted: 0, notified: 0, errors: [] as string[] };
  const clinic = clinicId();
  const creds = await threadsCreds(sb, clinic);
  if (!creds) return { ok: false, error: "token Threads belum ada" };
  const { data: acc } = await sb.from("threads_accounts").select("username").eq("clinic_id", clinic).maybeSingle();
  const ownUsername = String(acc?.username ?? "");

  // 3) cari per kata kunci aktif
  if (budget <= 0) {
    summary.skipped = "kuota keyword search 24 jam habis";
  } else {
    const { data: kws } = await sb.from("threads_engagement_keywords").select("keyword").eq("active", true).order("keyword");
    const sinceUnix = Math.floor((now.getTime() - SEARCH_WINDOW_HOURS * 3600e3) / 1000);
    for (const { keyword } of kws ?? []) {
      if (budget <= 0 || Date.now() - started > RUN_BUDGET_MS) break;
      const out = await keywordSearch(creds.token, keyword, sinceUnix);
      // Dihitung sebagai pemakaian walau gagal, supaya kuota tidak terlampaui oleh percobaan ulang.
      await sb.from("threads_engagement_api_log").insert({ kind: "keyword_search", keyword });
      budget--;
      summary.keyword_queries++;
      if (!out.ok) {
        summary.errors.push(`${keyword}: ${out.error}`);
        // 4 = batas aplikasi, 17 = batas pengguna, 613 = batas panggilan. Berhenti, lanjut besok.
        if ([4, 17, 613].includes(Number(out.code))) break;
        continue;
      }
      const rows = out.posts
        .filter((p: Row) => p?.id && String(p.text ?? "").trim())
        .map((p: Row) => ({
          threads_post_id: String(p.id), keyword, author_username: p.username ?? null,
          post_text: String(p.text), permalink: p.permalink ?? null, post_timestamp: p.timestamp ?? null,
        }));
      summary.found += rows.length;
      if (rows.length) {
        // Hanya baris baru yang dikembalikan; utas yang sudah ada dibiarkan (tidak diproses ulang).
        const { data: ins, error } = await sb.from("threads_engagement_items")
          .upsert(rows, { onConflict: "threads_post_id", ignoreDuplicates: true }).select("id");
        if (error) summary.errors.push(`simpan utas: ${error.message}`);
        summary.new_items += ins?.length ?? 0;
      }
    }
  }

  // 4) nilai utas yang belum dinilai (sekali per utas)
  const { data: todo } = await sb.from("threads_engagement_items").select("*")
    .is("verdict", null).order("created_at", { ascending: true }).limit(CLASSIFY_BATCH);
  for (const row of todo ?? []) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    const pre = preFilter({ text: row.post_text, username: row.author_username, timestamp: row.post_timestamp }, ownUsername, now);
    let verdict: "accepted" | "rejected";
    let reason: string;
    if (pre) {
      verdict = "rejected"; reason = pre;
    } else {
      try {
        const raw = await callClaude(CLASSIFY_MODEL, CLASSIFY_SYSTEM, buildClassifyUser(row.keyword, row.post_text), 1200, "low");
        const v = parseVerdict(raw);
        if (v.ok) { verdict = v.accept ? "accepted" : "rejected"; reason = v.reason; }
        else { verdict = "rejected"; reason = "gagal dinilai AI"; }
      } catch (e) {
        // Jangan tandai permanen bila AI sedang gangguan: biarkan belum dinilai, dicoba jalur berikutnya.
        summary.errors.push(`nilai AI: ${(e as Error).message}`.slice(0, 200));
        break;
      }
    }
    await sb.from("threads_engagement_items").update({ verdict, verdict_reason: reason.slice(0, 200), updated_at: new Date().toISOString() }).eq("id", row.id);
    verdict === "accepted" ? summary.accepted++ : summary.rejected++;
  }

  // 5) buat draf dan kirim ke Telegram, dibatasi kuota notifikasi harian
  const notifyBudget = DAILY_REPLY_LIMIT - (await notifiedToday(sb));
  if (notifyBudget > 0) {
    const { data: queue } = await sb.from("threads_engagement_items").select("*")
      .eq("verdict", "accepted").eq("status", "none").order("post_timestamp", { ascending: false, nullsFirst: false })
      .limit(notifyBudget);
    const recent = await recentDrafts(sb);
    for (const row of queue ?? []) {
      if (Date.now() - started > RUN_BUDGET_MS) break;
      const key = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
      const out = await makeDraft(row.keyword, row.post_text, recent);
      if (!("text" in out)) {
        await sb.from("threads_engagement_items").update({ status: "failed", draft_error: out.error, draft_attempts: row.draft_attempts + 1, updated_at: new Date().toISOString() }).eq("id", row.id);
        continue;
      }
      recent.unshift(out.text);
      summary.drafted++;
      await sb.from("threads_engagement_items").update({
        draft_text: out.text, draft_model: DRAFT_MODEL, draft_error: null, status: "pending", short_key: key,
        draft_attempts: row.draft_attempts + 1, updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      const sent = await notify(sb, { ...row, short_key: key }, approvalText(viewOf(row, out.text)));
      if (sent) summary.notified++;
    }
  }
  summary.duration_ms = Date.now() - started;
  summary.keyword_budget_left = budget;
  console.log("threads-engagement run:", JSON.stringify(summary));
  return { ok: true, ...summary };
}

// ---------- tombol ----------
async function handleCallback(sb: Row, cb: Row) {
  const answer = (text: string) => tg("answerCallbackQuery", { callback_query_id: cb.id, text: text.slice(0, 180) });
  if (!CHAT_ID || String(cb.from?.id ?? "") !== CHAT_ID) return answer("Tidak diizinkan");
  const m = /^te:([asg]):([a-f0-9]{12})$/.exec(String(cb.data ?? ""));
  if (!m) return answer("Tombol tidak dikenal");
  const [, action, key] = m;
  const msgId = cb.message?.message_id;
  // Edit selalu di chat tempat pesan draf berada (grup atau chat pribadi owner).
  const chatId = cb.message?.chat?.id ?? CHAT_ID;
  const original = String(cb.message?.text ?? "");

  const { data: row } = await sb.from("threads_engagement_items").select("*").eq("short_key", key).maybeSingle();
  if (!row) return answer("Utas tidak ditemukan");

  if (action === "s") {
    const { data: upd } = await sb.from("threads_engagement_items").update({ status: "skipped", updated_at: new Date().toISOString() })
      .eq("id", row.id).in("status", ["sent", "pending"]).select("id").maybeSingle();
    if (!upd) return answer("Sudah diproses");
    await tg("editMessageText", { chat_id: chatId, message_id: msgId, text: `${original}\n\n⏭ Dilewati`, reply_markup: { inline_keyboard: [] }, disable_web_page_preview: true });
    return answer("Dilewati");
  }

  if (action === "g") {
    if (row.status !== "sent") return answer("Sudah diproses");
    const recent = await recentDrafts(sb);
    const out = await makeDraft(row.keyword, row.post_text, recent);
    if (!("text" in out)) return answer(`Gagal membuat draf: ${out.error}`);
    await sb.from("threads_engagement_items").update({ draft_text: out.text, draft_model: DRAFT_MODEL, draft_error: null, updated_at: new Date().toISOString() }).eq("id", row.id);
    await tg("editMessageText", { chat_id: chatId, message_id: msgId, text: approvalText(viewOf(row, out.text)), reply_markup: keyboard(key), disable_web_page_preview: true });
    return answer("Draf baru dibuat");
  }

  // action === "a": cek batas harian, klaim, lalu terbitkan.
  if (row.status !== "sent") return answer("Sudah diproses");
  if ((await replyUsageToday(sb)) >= DAILY_REPLY_LIMIT) {
    return answer(`Batas ${DAILY_REPLY_LIMIT} komentar hari ini sudah tercapai. Coba lagi besok.`);
  }
  const { data: claimed } = await sb.from("threads_engagement_items")
    .update({ status: "approved", approved_at: new Date().toISOString(), post_attempts: row.post_attempts + 1 })
    .eq("id", row.id).eq("status", "sent").select("id").maybeSingle();
  if (!claimed) return answer("Sudah diproses");

  try {
    const creds = await threadsCreds(sb, row.clinic_id ?? clinicId());
    if (!creds) throw new Error("token Threads belum ada");
    const replyId = await publishReply(creds as ThreadsCreds, row.threads_post_id, row.draft_text);
    const now = new Date().toISOString();
    await sb.from("threads_engagement_items").update({ status: "posted", posted_at: now, reply_id: replyId, post_error: null, updated_at: now }).eq("id", row.id);
    await tg("editMessageText", { chat_id: chatId, message_id: msgId, text: `${original}\n\n✅ Tayang di Threads`, reply_markup: { inline_keyboard: [] }, disable_web_page_preview: true });
    return answer("Balasan tayang di Threads");
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    console.error("threads-engagement posting gagal:", msg);
    // Kembali ke sent agar owner bisa mencoba lagi dengan tombol yang sama.
    await sb.from("threads_engagement_items").update({ status: "sent", post_error: msg.slice(0, 500), approved_at: null, updated_at: new Date().toISOString() }).eq("id", row.id);
    return answer(`Gagal tayang: ${msg}`);
  }
}

// ---------- jalur manual: masukkan satu utas/komen ke antrean ----------
async function enqueue(sb: Row, body: Row) {
  const postId = String(body?.threads_post_id ?? "").trim();
  const text = String(body?.text ?? "").trim();
  if (!postId || !text) return { ok: false, error: "threads_post_id dan text wajib diisi" };
  const permalink = body?.permalink ? String(body.permalink) : null;
  const author = body?.author ? String(body.author).replace(/^@/, "") : null;

  // Utas yang sudah ada di antrean tidak diproses ulang.
  const { data: existing } = await sb.from("threads_engagement_items").select("id, status").eq("threads_post_id", postId).maybeSingle();
  if (existing) return { ok: false, error: `sudah ada di antrean (status: ${existing.status})` };

  const { data: row, error } = await sb.from("threads_engagement_items").insert({
    threads_post_id: postId, keyword: "manual", author_username: author, post_text: text, permalink,
    post_timestamp: null, verdict: "accepted", verdict_reason: "dimasukkan manual",
  }).select("*").single();
  if (error || !row) return { ok: false, error: `simpan utas: ${error?.message ?? "tidak diketahui"}` };

  let draft: string;
  if (body?.draft && String(body.draft).trim()) {
    draft = sanitizeReply(String(body.draft));
    const reason = validateEngagementDraft(draft, await recentDrafts(sb));
    if (reason) {
      await sb.from("threads_engagement_items").update({ status: "failed", draft_error: `draf manual ditolak: ${reason}`, updated_at: new Date().toISOString() }).eq("id", row.id);
      return { ok: false, error: `draf manual ditolak: ${reason}` };
    }
  } else {
    const out = await makeDraft("manual", text, await recentDrafts(sb));
    if (!("text" in out)) {
      await sb.from("threads_engagement_items").update({ status: "failed", draft_error: out.error, draft_attempts: 1, updated_at: new Date().toISOString() }).eq("id", row.id);
      return { ok: false, error: out.error };
    }
    draft = out.text;
  }

  const key = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  await sb.from("threads_engagement_items").update({
    draft_text: draft, draft_model: body?.draft ? "manual" : DRAFT_MODEL, draft_error: null, status: "pending",
    short_key: key, draft_attempts: 1, updated_at: new Date().toISOString(),
  }).eq("id", row.id);
  const sent = await notify(sb, { ...row, short_key: key }, approvalText(viewOf({ ...row, post_timestamp: null }, draft)));
  return sent
    ? { ok: true, id: row.id, notified: true }
    : { ok: false, error: "draf tersimpan, tetapi gagal dikirim ke Telegram" };
}

// ---------- jalur manual: cari komen di unggahan klinik, lalu masukkan ke antrean ----------
// Mencari balasan pada 10 unggahan terbaru klinik. Harus tepat satu cocok (username + cuplikan teks).
async function findAndEnqueue(sb: Row, body: Row) {
  const author = String(body?.author ?? "").replace(/^@/, "").trim().toLowerCase();
  const snippet = String(body?.snippet ?? "").trim().toLowerCase();
  if (!author || !snippet) return { ok: false, error: "author dan snippet wajib diisi" };

  const creds = await threadsCreds(sb, clinicId());
  if (!creds) return { ok: false, error: "token Threads belum ada" };
  const own = await ownRecentThreads(creds, 10);
  if (!own.ok) return { ok: false, error: `ambil unggahan: ${own.error}` };

  const matches: Row[] = [];
  for (const post of own.posts) {
    const rep = await threadReplies(creds, String(post.id));
    if (!rep.ok) continue;
    for (const r of rep.replies) {
      if (String(r.username ?? "").toLowerCase() === author && String(r.text ?? "").toLowerCase().includes(snippet)) {
        matches.push(r);
      }
    }
  }
  if (matches.length === 0) return { ok: false, error: "komen tidak ditemukan di 10 unggahan terbaru" };
  if (matches.length > 1) {
    return { ok: false, error: "lebih dari satu komen cocok, persempit cuplikan", candidates: matches.map((m) => ({ id: m.id, text: m.text })) };
  }
  const m = matches[0];
  return enqueue(sb, {
    threads_post_id: String(m.id), text: String(m.text), author: m.username, permalink: m.permalink ?? null,
    draft: body?.draft ?? null,
  });
}

// ---------- perintah ----------
async function handleMessage(sb: Row, msg: Row): Promise<boolean> {
  if (String(msg.chat?.id) !== CHAT_ID || String(msg.from?.id) !== CHAT_ID) return false;
  const text = String(msg.text ?? "").trim();
  const reply = (t: string) => tg("sendMessage", { chat_id: CHAT_ID, text: t, disable_web_page_preview: true });

  const kw = parseKeywordCommand(text);
  if (kw) {
    if (kw.cmd === "list") {
      const { data } = await sb.from("threads_engagement_keywords").select("keyword, active").order("keyword");
      await reply(keywordListText((data ?? []).map((r: Row) => ({ keyword: r.keyword, active: r.active }))));
    } else if (kw.cmd === "invalid") {
      await reply(kw.reason);
    } else if (kw.cmd === "add") {
      const { error } = await sb.from("threads_engagement_keywords").upsert({ keyword: kw.keyword, active: true, updated_at: new Date().toISOString() });
      await reply(error ? "⚠️ Gagal menyimpan kata kunci." : `✅ Kata kunci "${kw.keyword}" aktif. Ikut dicari pada pencarian berikutnya.`);
    } else {
      const { data, error } = await sb.from("threads_engagement_keywords").update({ active: false, updated_at: new Date().toISOString() })
        .eq("keyword", normalizeKeyword(kw.keyword)).select("keyword").maybeSingle();
      await reply(error ? "⚠️ Gagal mengubah kata kunci." : data ? `⏸ Kata kunci "${kw.keyword}" dinonaktifkan.` : "Kata kunci itu tidak ada. Ketik /kata untuk melihat daftar.");
    }
    return true;
  }
  if (/^\/threads_kuota(?:@\w+)?\s*$/i.test(text)) {
    await reply(await statusText(sb));
    return true;
  }
  if (/^\/threads_cari(?:@\w+)?\s*$/i.test(text)) {
    await reply("🔎 Mencari utas sekarang...");
    const out = await run(sb);
    await reply(out.ok
      ? `Selesai. Kata kunci dicari: ${out.keyword_queries}, utas baru: ${out.new_items}, keluhan lolos: ${out.accepted}, draf dikirim: ${out.notified}.` +
        (out.skipped ? `\n${out.skipped}.` : "") + (out.errors?.length ? `\n⚠️ ${out.errors.slice(0, 3).join("\n⚠️ ")}` : "")
      : `⚠️ ${out.error}`);
    return true;
  }
  return false;
}

/** Ringkasan kuota API dan pemakaian hari ini, untuk /threads_kuota. Tanpa rahasia. */
async function statusText(sb: Row): Promise<string> {
  const used = await keywordUsageSince(sb, new Date(Date.now() - 24 * 3600e3).toISOString());
  const replies = await replyUsageToday(sb);
  const notified = await notifiedToday(sb);
  const lines = [
    "Kuota Threads engagement",
    `• Pencarian kata kunci 24 jam terakhir: ${used} dari ${KEYWORD_QUERY_BUDGET_24H} (batas Meta 2.200 per pengguna)`,
    `• Komentar tayang hari ini (WITA): ${replies} dari ${DAILY_REPLY_LIMIT}`,
    `• Draf dikirim ke Telegram hari ini: ${notified} dari ${DAILY_REPLY_LIMIT}`,
  ];
  const creds = await threadsCreds(sb, clinicId());
  if (!creds) {
    lines.push("• Token Threads: belum ada");
  } else {
    const t = await tokenCheck(creds);
    lines.push(t.ok ? `• Token Threads: aktif${t.username ? ` (@${t.username})` : ""}` : `• Token Threads: ${t.error}`);
    const pl = await publishingLimit(creds);
    if (pl?.quota_usage !== undefined) lines.push(`• Kuota publikasi Threads 24 jam: ${pl.quota_usage} dari ${pl.config?.quota_total ?? "?"}`);
  }
  return lines.join("\n");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!BOT_TOKEN || !CHAT_ID || !SECRET) return json({ ok: false, error: "Secret Telegram belum lengkap" }, 500);
  if (!safeEqual(req.headers.get("x-internal-secret") ?? "", SECRET)) return json({ ok: false }, 401);
  const body = await req.json().catch(() => ({}));
  const sb = db();
  try {
    if (body?.telegram_update) {
      const u = body.telegram_update;
      if (u.callback_query) {
        await handleCallback(sb, u.callback_query);
        return json({ handled: true });
      }
      if (u.message) return json({ handled: await handleMessage(sb, u.message) });
      return json({ handled: false });
    }
    const action = String(body?.action ?? "");
    if (action === "run") return json(await run(sb), 200);
    if (action === "status") return json({ ok: true, text: await statusText(sb) });
    if (action === "enqueue") return json(await enqueue(sb, body), 200);
    if (action === "find_enqueue") return json(await findAndEnqueue(sb, body), 200);
    return json({ ok: false, error: "action tidak dikenal" }, 400);
  } catch (e) {
    console.error("threads-engagement gagal:", (e as Error)?.message || e);
    return json({ ok: false, error: (e as Error)?.message }, 500);
  }
});
