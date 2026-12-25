// Sinkron ulasan Google Business Profile (GBP) ke tabel google_business_reviews, lalu buat draf balasan AI
// dan minta persetujuan owner lewat Telegram. Balasan HANYA dipasang ke Google setelah owner menekan
// "Setujui" di Telegram.
//
// Pemanggilan:
//  - { action: "sync", clinic_id?, notify?: boolean, draft_limit?: number }
//      autentikasi: header x-internal-secret (cron / manual), ATAU JWT owner/super_admin (tombol
//      "Sinkron sekarang" di Pengaturan). Dengan JWT, clinic_id diambil dari profil pengguna, bukan body.
//      1) tarik semua ulasan (pagination, sekitar 300) lewat Business Profile Reviews API (v4);
//      2) upsert ke google_business_reviews (draf yang sudah ada tidak ditimpa);
//      3) ulasan yang sudah dibalas di Google ditandai skipped;
//      4) buat draf untuk ulasan baru tanpa balasan (maks draf_limit per jalan);
//      5) kirim draf ke Telegram owner (maks 10 per jalan, dari yang terbaru). notify=false
//         melewati langkah 5, dipakai untuk backfill ulasan lama.
//  - { telegram_update: {...} } dari telegram-webhook: tombol "gr:a:<kunci>" (setujui dan tayangkan),
//    "gr:g:<kunci>" (buat ulang draf), "gr:s:<kunci>" (lewati). Hanya dari chat owner (TELEGRAM_CHAT_ID).
//
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_INTERNAL_SECRET, GOOGLE_OAUTH_CLIENT_ID,
//          GOOGLE_OAUTH_CLIENT_SECRET, ANTHROPIC_API_KEY, opsional GBP_REPLY_MODEL, GBP_CLINIC_ID.
// Deploy dengan verify_jwt = false (fungsi memeriksa autentikasinya sendiri).

import { createClient } from "jsr:@supabase/supabase-js@2";
import { aturUsaha, hanyaHaiku } from "../_shared/ai_model.ts";
import {
  approvalMessage,
  avoidOpenings,
  buildSystemPrompt,
  buildUserPrompt,
  minCharsFor,
  endsCleanly,
  mentionsReviewerName,
  sanitizeReply,
  starToNumber,
  validateDraft,
} from "../_shared/gbp_reviews.ts";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const CHAT_ID = String(Deno.env.get("TELEGRAM_CHAT_ID") ?? "");
const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET") ?? "";
const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET") ?? "";
const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const REPLY_MODEL = hanyaHaiku(Deno.env.get("GBP_REPLY_MODEL"));
const DEFAULT_CLINIC_ID = Deno.env.get("GBP_CLINIC_ID") ?? "";
const CLINIC_NAME = "Kaffah Physiotherapy";
const DEFAULT_LOCATION = "locations/17908154809732714676";

const NOTIFY_LIMIT = 10;
const NOTIFY_WINDOW_DAYS = 30; // ulasan dalam rentang ini dikirim satu per satu begitu drafnya jadi
const MAX_PAGES = 40; // 40 x 50 = 2000 ulasan, jauh di atas perkiraan ~300
const DRAFT_ATTEMPTS = 3;
// Pembuatan draf berjalan di latar. Satu jalan berhenti setelah budget ini agar tidak melewati batas
// durasi fungsi; sisa ulasan (status none/failed) dilanjutkan oleh sinkron berikutnya.
const DRAFT_BUDGET_MS = 120_000;

type Row = Record<string, any>;

// Dipanggil dari browser (tombol Sinkron sekarang), jadi preflight OPTIONS dan header CORS wajib ada.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const db = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Telegram ----------
async function tg(method: string, payload: Record<string, unknown>): Promise<any> {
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
    [{ text: "✅ Setujui & tayangkan", callback_data: `gr:a:${key}` }],
    [{ text: "🔁 Buat ulang", callback_data: `gr:g:${key}` }, { text: "⏭ Lewati", callback_data: `gr:s:${key}` }],
  ],
});

// ---------- Google API ----------
async function googleFetch(url: string, token: string, init: RequestInit = {}): Promise<any> {
  let lastErr = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    if (res.ok) {
      const text = await res.text();
      return text ? JSON.parse(text) : {};
    }
    lastErr = `${res.status} ${(await res.text()).slice(0, 300)}`;
    // 429 = kuota per menit terlampaui (300/menit); 5xx = gangguan sementara. Coba lagi dengan jeda.
    if (res.status !== 429 && res.status < 500) break;
    await sleep(1000 * 2 ** attempt);
  }
  throw new Error(`Google API gagal: ${lastErr}`);
}

async function accessToken(refreshToken: string): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.error === "invalid_grant" ? "Akses Google kedaluwarsa, hubungkan ulang Google Business Profile" : `Token Google gagal: ${data.error ?? res.status}`);
  }
  return data.access_token;
}

/** Cari accounts/{id} yang memiliki lokasi GBP klinik. Hasilnya disimpan di google_business_settings. */
async function resolveAccount(token: string, location: string): Promise<string> {
  const accounts = await googleFetch("https://mybusinessaccountmanagement.googleapis.com/v1/accounts", token);
  for (const a of accounts.accounts ?? []) {
    let pageToken = "";
    do {
      const q = new URLSearchParams({ readMask: "name,title", pageSize: "100" });
      if (pageToken) q.set("pageToken", pageToken);
      const page = await googleFetch(`https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?${q}`, token);
      if ((page.locations ?? []).some((l: Row) => l.name === location)) return a.name as string;
      pageToken = page.nextPageToken ?? "";
    } while (pageToken);
  }
  throw new Error(`Lokasi ${location} tidak ditemukan di akun Google yang terhubung`);
}

async function listReviews(token: string, account: string, location: string) {
  const all: Row[] = [];
  let pageToken = "";
  let totalReviewCount: number | null = null;
  let averageRating: number | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const q = new URLSearchParams({ pageSize: "50" });
    if (pageToken) q.set("pageToken", pageToken);
    const data = await googleFetch(`https://mybusiness.googleapis.com/v4/${account}/${location}/reviews?${q}`, token);
    all.push(...(data.reviews ?? []));
    totalReviewCount = data.totalReviewCount ?? totalReviewCount;
    averageRating = data.averageRating ?? averageRating;
    pageToken = data.nextPageToken ?? "";
    if (!pageToken) break;
    await sleep(250); // menjaga agar tetap jauh di bawah 300 permintaan per menit
  }
  return { reviews: all, totalReviewCount, averageRating };
}

// ---------- Draf AI ----------
async function callClaude(system: string, user: string): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": ANTHROPIC_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: REPLY_MODEL,
      max_tokens: 3000, // termasuk token berpikir
      ...aturUsaha(REPLY_MODEL, "medium"),
      system,
      messages: [{ role: "user", content: user }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${data?.error?.message ?? ""}`.slice(0, 300));
  return String(data?.content?.find((c: Row) => c.type === "text")?.text ?? "");
}

/** Buat draf yang lolos aturan (tanpa tanda seru, tidak generik). `recent` = draf terbaru klinik. */
async function makeDraft(row: Row, recent: string[]): Promise<{ text: string } | { error: string }> {
  const system = buildSystemPrompt(CLINIC_NAME);
  const minChars = minCharsFor(row.comment);
  let lastReason = "";
  for (let i = 0; i < DRAFT_ATTEMPTS; i++) {
    const user = buildUserPrompt({
      reviewerName: row.reviewer_name ?? null,
      anonymous: !!row.is_anonymous,
      stars: Number(row.star_rating),
      comment: row.comment ?? null,
      avoid: avoidOpenings(recent),
    }) + (lastReason ? `\nCatatan: draf sebelumnya ditolak karena ${lastReason}. Tulis ulang.` : "");
    const text = sanitizeReply(await callClaude(system, user));
    const check = validateDraft(text, recent, minChars);
    if (!check.ok) {
      lastReason = check.reason;
      continue;
    }
    // Nama penulis dari Google tidak boleh muncul di balasan (bisa tidak sesuai nama aslinya).
    if (mentionsReviewerName(text, row.reviewer_name)) {
      lastReason = "menyebut nama penulis";
      continue;
    }
    return { text };
  }
  return { error: `draf ditolak setelah ${DRAFT_ATTEMPTS} percobaan: ${lastReason}` };
}

async function recentDrafts(sb: ReturnType<typeof db>, clinicId: string): Promise<string[]> {
  const { data } = await sb
    .from("google_business_reviews")
    .select("draft_reply")
    .eq("clinic_id", clinicId)
    .not("draft_reply", "is", null)
    .order("create_time", { ascending: false, nullsFirst: false })
    .limit(30);
  return (data ?? []).map((r: Row) => String(r.draft_reply));
}

// ---------- Sinkron ----------
/** Jalankan tugas di latar bila runtime mendukung (respons sudah kembali), jika tidak tunggu di tempat. */
function inBackground(task: Promise<unknown>): void {
  const er = (globalThis as Row).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(task.catch((e: unknown) => console.error("gbp latar gagal:", e)));
  else task.catch((e: unknown) => console.error("gbp latar gagal:", e));
}

async function sync(sb: ReturnType<typeof db>, clinicId: string, opts: { notify: boolean }) {
  const { data: settings } = await sb.from("google_business_settings").select("*").eq("clinic_id", clinicId).maybeSingle();
  if (!settings?.refresh_token) return { ok: false, error: "Google Business Profile belum dihubungkan" };
  if (settings.enabled === false) return { ok: false, error: "Sinkron ulasan dimatikan" };

  const location: string = settings.location_name || DEFAULT_LOCATION;
  try {
    const token = await accessToken(settings.refresh_token);
    const account: string = settings.account_name || (await resolveAccount(token, location));
    if (!settings.account_name) {
      await sb.from("google_business_settings").update({ account_name: account }).eq("clinic_id", clinicId);
    }

    const { reviews, totalReviewCount, averageRating } = await listReviews(token, account, location);
    const nowIso = new Date().toISOString();
    const rows = reviews.map((r: Row) => ({
      review_id: String(r.reviewId ?? String(r.name ?? "").split("/").pop()),
      clinic_id: clinicId,
      review_name: r.name,
      reviewer_name: r.reviewer?.displayName ?? null,
      is_anonymous: !!r.reviewer?.isAnonymous,
      star_rating: starToNumber(r.starRating),
      comment: r.comment ?? null,
      create_time: r.createTime ?? null,
      update_time: r.updateTime ?? null,
      google_reply: r.reviewReply?.comment ?? null,
      google_reply_time: r.reviewReply?.updateTime ?? null,
      synced_at: nowIso,
    }));

    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from("google_business_reviews").upsert(rows.slice(i, i + 200), { onConflict: "review_id" });
      if (error) throw new Error(`simpan ulasan gagal: ${error.message}`);
    }
    // Sudah dibalas di Google (oleh siapa pun): tidak perlu draf lagi.
    await sb
      .from("google_business_reviews")
      .update({ draft_status: "skipped" })
      .eq("clinic_id", clinicId)
      .not("google_reply", "is", null)
      .in("draft_status", ["none", "pending", "failed"]);

    // Ulasan yang belum punya draf (baru, atau gagal sebelumnya) dikerjakan di latar.
    const { data: todo } = await sb
      .from("google_business_reviews")
      .select("review_id, reviewer_name, is_anonymous, star_rating, comment, create_time")
      .eq("clinic_id", clinicId)
      .is("google_reply", null)
      .in("draft_status", ["none", "failed"])
      .order("create_time", { ascending: false, nullsFirst: false })
      .limit(500);

    // Perbaikan draf lama (nama penulis), lalu pembuatan draf baru. Keduanya di latar: setiap 10 draf
    // yang siap langsung dikirim ke Telegram, tanpa perlu menekan Sinkron berulang kali.
    const notified = 0;
    inBackground((async () => {
      if (opts.notify) await reissueNamed(sb, clinicId);
      await draftRun(sb, clinicId, opts.notify);
    })());

    await sb.from("google_business_settings").update({
      last_synced_at: nowIso,
      last_sync_status: "ok",
      last_sync_error: null,
      last_total_reviews: totalReviewCount ?? rows.length,
      last_average_rating: averageRating ?? null,
      updated_at: nowIso,
    }).eq("clinic_id", clinicId);

    return { ok: true, fetched: rows.length, drafts_queued: (todo ?? []).length, background: true };
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    console.error("gbp sync gagal:", msg);
    await sb.from("google_business_settings").update({
      last_sync_status: "error", last_sync_error: msg.slice(0, 500), updated_at: new Date().toISOString(),
    }).eq("clinic_id", clinicId);
    return { ok: false, error: msg };
  }
}

/**
 * Buat draf (status none) satu per satu sampai budget habis. Setiap NOTIFY_LIMIT draf yang siap langsung
 * dikirim ke Telegram. Bila masih ada sisa, sinkron lanjutan dipanggil sendiri (tanpa menarik ulang dari Google)
 * sampai tidak ada lagi draf status none. Draf yang gagal (status failed) tidak diulang otomatis.
 */
async function draftRun(sb: ReturnType<typeof db>, clinicId: string, notify: boolean) {
  const started = Date.now();
  const { data: todo } = await sb
    .from("google_business_reviews")
    .select("review_id, reviewer_name, is_anonymous, star_rating, comment, create_time")
    .eq("clinic_id", clinicId)
    .is("google_reply", null)
    .eq("draft_status", "none")
    .order("create_time", { ascending: false, nullsFirst: false })
    .limit(500);
  const recent = await recentDrafts(sb, clinicId);
  let drafted = 0;
  let draftFailed = 0;
  let ready = 0;
  let stoppedEarly = false;
  for (const row of todo ?? []) {
    if (Date.now() - started > DRAFT_BUDGET_MS) { stoppedEarly = true; break; }
    const out = await makeDraft(row, recent);
    if ("text" in out) {
      recent.unshift(out.text);
      await sb.from("google_business_reviews").update({
        draft_reply: out.text, draft_status: "pending", draft_model: REPLY_MODEL, draft_error: null,
      }).eq("review_id", row.review_id);
      drafted++;
      ready++;
      // Review baru (30 hari terakhir) langsung dikirim begitu drafnya jadi; arsip lama dikirim per NOTIFY_LIMIT.
      const isRecent = !!row.create_time && new Date(row.create_time).getTime() >= Date.now() - NOTIFY_WINDOW_DAYS * 86400000;
      if (notify && (isRecent || ready >= NOTIFY_LIMIT)) {
        await flushPending(sb, clinicId);
        ready = 0;
      }
    } else {
      draftFailed++;
      await sb.from("google_business_reviews").update({ draft_status: "failed", draft_error: out.error }).eq("review_id", row.review_id);
    }
  }
  if (notify && ready > 0) await flushPending(sb, clinicId);
  console.log(`gbp draf latar: dibuat ${drafted}, gagal ${draftFailed}, sisa ${stoppedEarly ? "ada" : "tidak"}`);
  if (stoppedEarly) await continueDrafting(clinicId, notify);
}

/** Panggil sinkron lanjutan (action continue) di fungsi ini sendiri, memakai secret internal yang sudah dimiliki. */
async function continueDrafting(clinicId: string, notify: boolean) {
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/gbp-reviews-sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-internal-secret": SECRET },
    body: JSON.stringify({ action: "continue", clinic_id: clinicId, notify }),
  });
  if (!res.ok) console.error("sinkron lanjutan gagal:", res.status);
}

/** Kirim semua draf yang sudah siap, NOTIFY_LIMIT per putaran, sampai tidak ada yang tersisa. */
async function flushPending(sb: ReturnType<typeof db>, clinicId: string) {
  let sent = 0;
  do {
    sent = await notifyPending(sb, clinicId);
  } while (sent > 0);
}

/**
 * Draf yang sudah terkirim ke Telegram tetapi memuat nama penulis: buat ulang dan perbarui pesannya
 * (tombol tetap sama, memakai short_key yang sama).
 */
async function reissueNamed(sb: ReturnType<typeof db>, clinicId: string): Promise<number> {
  const { data } = await sb
    .from("google_business_reviews")
    .select("*")
    .eq("clinic_id", clinicId)
    .eq("draft_status", "pending")
    .not("telegram_message_id", "is", null)
    .limit(200);
  const named = (data ?? []).filter(
    (r: Row) => mentionsReviewerName(String(r.draft_reply ?? ""), r.reviewer_name) || !endsCleanly(String(r.draft_reply ?? "")),
  );
  if (named.length === 0) return 0;
  const recent = await recentDrafts(sb, clinicId);
  const chatId = await approvalChatId(sb);
  let fixed = 0;
  for (const row of named) {
    const out = await makeDraft(row, recent);
    if (!("text" in out)) {
      console.error("perbaikan draf gagal:", out.error);
      continue;
    }
    recent.unshift(out.text);
    await sb.from("google_business_reviews").update({ draft_reply: out.text, draft_model: REPLY_MODEL, draft_error: null }).eq("review_id", row.review_id);
    await tg("editMessageText", {
      chat_id: chatId,
      message_id: row.telegram_message_id,
      text: approvalMessage({ ...viewOf(row), draft: out.text }),
      reply_markup: keyboard(row.short_key),
      disable_web_page_preview: true,
    });
    fixed++;
  }
  return fixed;
}

/** Chat tujuan persetujuan ulasan: grup yang didaftarkan owner lewat /grup_ulasan, atau chat owner. */
async function approvalChatId(sb: ReturnType<typeof db>): Promise<string> {
  const { data } = await sb.from("telegram_group_routes").select("chat_id").eq("route", "gbp_reviews").maybeSingle();
  return String(data?.chat_id ?? CHAT_ID);
}

/** Kirim draf yang belum pernah dikirim ke Telegram, dari yang terbaru. Maks NOTIFY_LIMIT per pemanggilan. */
async function notifyPending(sb: ReturnType<typeof db>, clinicId: string): Promise<number> {
  const { data } = await sb
    .from("google_business_reviews")
    .select("*")
    .eq("clinic_id", clinicId)
    .eq("draft_status", "pending")
    .is("telegram_message_id", null)
    .order("create_time", { ascending: false })
    .limit(NOTIFY_LIMIT);
  let sent = 0;
  const chatId = await approvalChatId(sb);
  for (const row of data ?? []) {
    // Draf yang masih memuat nama penulis atau terpotong dibuat ulang dulu, jangan dikirim.
    if (mentionsReviewerName(String(row.draft_reply ?? ""), row.reviewer_name) || !endsCleanly(String(row.draft_reply ?? ""))) {
      const fresh = await makeDraft(row, await recentDrafts(sb, clinicId));
      if (!("text" in fresh)) continue;
      row.draft_reply = fresh.text;
      await sb.from("google_business_reviews").update({ draft_reply: fresh.text }).eq("review_id", row.review_id);
    }
    const key = row.short_key ?? crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    if (!row.short_key) await sb.from("google_business_reviews").update({ short_key: key }).eq("review_id", row.review_id);
    const out = await tg("sendMessage", {
      chat_id: chatId,
      text: approvalMessage(viewOf(row)),
      reply_markup: keyboard(key),
      disable_web_page_preview: true,
    });
    if (out.ok) {
      await sb.from("google_business_reviews").update({ telegram_message_id: out.result?.message_id ?? null }).eq("review_id", row.review_id);
      sent++;
    }
  }
  return sent;
}

function viewOf(row: Row) {
  const reviewer = row.is_anonymous || !row.reviewer_name ? "Anonim" : row.reviewer_name;
  const when = row.create_time
    ? new Date(row.create_time).toLocaleDateString("id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "short", year: "numeric" })
    : "-";
  return {
    reviewer,
    stars: Number(row.star_rating) || 0,
    when,
    comment: row.comment ?? null,
    draft: row.draft_reply ?? "",
  };
}

// ---------- Tombol Telegram ----------
async function handleCallback(sb: ReturnType<typeof db>, cb: Row) {
  const answer = (text: string) => tg("answerCallbackQuery", { callback_query_id: cb.id, text, show_alert: false });
  const fromId = String(cb.from?.id ?? "");
  // Diizinkan: tombol dari grup persetujuan (anggota grup), atau dari chat owner.
  const fromGroup = String(cb.message?.chat?.id ?? "") === (await approvalChatId(sb));
  if (!fromGroup && (!CHAT_ID || fromId !== CHAT_ID)) return answer("Tidak diizinkan");

  const m = /^gr:([asg]):([A-Za-z0-9]{6,32})$/.exec(String(cb.data ?? ""));
  if (!m) return answer("Tombol tidak dikenal");
  const [, action, key] = m;
  const chatId = cb.message?.chat?.id;
  const msgId = cb.message?.message_id;

  const { data: row } = await sb.from("google_business_reviews").select("*").eq("short_key", key).maybeSingle();
  if (!row) return answer("Ulasan tidak ditemukan");

  if (action === "s") {
    if (row.draft_status !== "pending") return answer("Sudah diproses");
    await sb.from("google_business_reviews").update({ draft_status: "skipped" }).eq("review_id", row.review_id);
    await tg("editMessageText", { chat_id: chatId, message_id: msgId, text: `${cb.message?.text ?? ""}\n\n⏭ Dilewati`, reply_markup: { inline_keyboard: [] } });
    return answer("Dilewati");
  }

  if (action === "g") {
    if (row.draft_status !== "pending") return answer("Sudah diproses");
    const recent = await recentDrafts(sb, row.clinic_id);
    const out = await makeDraft(row, recent);
    if (!("text" in out)) return answer(`Gagal membuat draf: ${out.error}`.slice(0, 180));
    await sb.from("google_business_reviews").update({ draft_reply: out.text, draft_model: REPLY_MODEL, draft_error: null }).eq("review_id", row.review_id);
    await tg("editMessageText", {
      chat_id: chatId, message_id: msgId, text: approvalMessage({ ...viewOf(row), draft: out.text }), reply_markup: keyboard(key), disable_web_page_preview: true,
    });
    return answer("Draf baru dibuat");
  }

  // action === "a": setujui lalu tayangkan. Klaim dulu agar tidak terkirim dua kali.
  const { data: claimed } = await sb
    .from("google_business_reviews")
    .update({ draft_status: "approved", approved_at: new Date().toISOString(), post_attempts: row.post_attempts + 1 })
    .eq("review_id", row.review_id)
    .eq("draft_status", "pending")
    .select("review_id")
    .maybeSingle();
  if (!claimed) return answer("Sudah diproses");

  try {
    const { data: settings } = await sb.from("google_business_settings").select("refresh_token, account_name, location_name").eq("clinic_id", row.clinic_id).single();
    if (!settings?.refresh_token) throw new Error("Google Business Profile belum dihubungkan");
    const token = await accessToken(settings.refresh_token);
    await googleFetch(`https://mybusiness.googleapis.com/v4/${row.review_name}/reply`, token, {
      method: "PUT",
      body: JSON.stringify({ comment: row.draft_reply }),
    });
    const now = new Date().toISOString();
    await sb.from("google_business_reviews").update({
      draft_status: "posted", posted_at: now, google_reply: row.draft_reply, google_reply_time: now, post_error: null,
    }).eq("review_id", row.review_id);
    await tg("editMessageText", { chat_id: chatId, message_id: msgId, text: `${cb.message?.text ?? ""}\n\n✅ Tayang di Google`, reply_markup: { inline_keyboard: [] } });
    return answer("Balasan tayang di Google");
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    console.error("gbp posting gagal:", msg);
    // Kembalikan ke pending agar owner bisa mencoba lagi dengan tombol yang sama.
    await sb.from("google_business_reviews").update({ draft_status: "pending", post_error: msg.slice(0, 500) }).eq("review_id", row.review_id);
    return answer(`Gagal tayang: ${msg}`.slice(0, 180));
  }
}

/** Owner/super_admin dari JWT pemanggil. Mengembalikan clinic_id, atau null bila tidak berhak. */
async function ownerClinicFromJwt(req: Request, sb: ReturnType<typeof db>): Promise<string | null> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data: caller, error } = await sb.auth.getUser(jwt);
  if (error || !caller?.user) return null;
  const { data: profile } = await sb.from("users").select("role, clinic_id").eq("id", caller.user.id).single();
  if (!profile || !["owner", "super_admin"].includes(profile.role) || !profile.clinic_id) return null;
  return String(profile.clinic_id);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);

  const sb = db();
  const internal = SECRET.length > 0 && safeEqual(req.headers.get("x-internal-secret") ?? "", SECRET);
  const body = await req.json().catch(() => ({}));

  // Balasan Telegram (tombol gr:) hanya dari telegram-webhook, yang memakai secret internal.
  if (body?.telegram_update?.callback_query) {
    if (!internal) return json({ ok: false }, 401);
    try {
      await handleCallback(sb, body.telegram_update.callback_query);
      return json({ handled: true });
    } catch (e) {
      console.error("gbp callback gagal:", (e as Error)?.message || e);
      return json({ handled: false });
    }
  }

  // Sinkron lanjutan: dipanggil fungsi ini sendiri (draftRun) untuk sisa draf, hanya dengan secret internal.
  if (body?.action === "continue") {
    if (!internal) return json({ ok: false }, 401);
    const clinicId = String(body.clinic_id ?? "");
    if (!clinicId) return json({ ok: false, error: "clinic_id kosong" }, 400);
    inBackground(draftRun(sb, clinicId, body.notify !== false));
    return json({ ok: true, continued: true });
  }

  if (body?.action === "sync") {
    let clinicId: string;
    if (internal) {
      clinicId = String(body.clinic_id ?? DEFAULT_CLINIC_ID);
    } else {
      const own = await ownerClinicFromJwt(req, sb);
      if (!own) return json({ ok: false, error: "Forbidden" }, 401);
      clinicId = own;
    }
    if (!clinicId) return json({ ok: false, error: "clinic_id kosong (set GBP_CLINIC_ID atau kirim clinic_id)" }, 400);
    const out = await sync(sb, clinicId, { notify: body.notify !== false });
    return json(out, out.ok ? 200 : 500);
  }

  return json({ ok: false, error: "action tidak dikenal" }, 400);
});
