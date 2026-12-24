// Kirim notifikasi Telegram ke pemilik klinik (chat pribadi).
//
// Dipanggil dari trigger/cron Postgres lewat net.http_post, jadi fungsi ini
// harus di-deploy dengan --no-verify-jwt dan dijaga sendiri oleh header
// x-internal-secret (sama dengan secret TELEGRAM_INTERNAL_SECRET).
//
// Body: { "event": "booking_baru", "text": "isi pesan", "clinic_id": "<uuid>" }
//   atau { "event": "laporan_malam", "texts": ["pesan 1", "pesan 2"], ... }
//   - text dikirim apa adanya (teks biasa, tanpa parse_mode, supaya karakter
//     seperti _ atau * dari nama pasien tidak merusak pesan).
//
// Pemisahan grup: event tertentu bisa dialihkan ke grup Telegram sendiri lewat secret
// (lihat EVENT_ROUTES). Urutan tujuan: tabel telegram_group_routes (diisi owner dengan
// mengetik /grup_<nama> di grup), lalu secret cadangan, lalu TELEGRAM_CHAT_ID.
//   feedback_baru -> rute "feedback" (grup Feedback Pasien), cadangan TELEGRAM_FEEDBACK_CHAT_ID
//   gudang_ambil  -> rute "gudang_ambil" (admin ambil barang gudang)
//   gudang_stok, gudang_stok_menipis -> rute "gudang_stok" (stok gudang owner + peringatan menipis/habis)
//   cash_setoran, cash_kas_kecil -> rute "cash" (grup cash dipegang admin, hanya notifikasi)
//   booking_owner_sendiri, booking_dihapus, dan salinan push owner yang berjudul NEW APPOINTMENT /
//   CANCELLED / RESCHEDULED (event push_owner) -> rute "booking" (grup Booking)
//   salinan push owner berjudul pengajuan (cuti/izin terapis, tukar shift/jadwal, template SOAP, pengecualian) -> rute
//   "pengajuan" (grup Pengajuan, /grup_pengajuan) dengan tombol Setujui/Tolak
//   waiting_list_baru, waiting_list_ubah -> rute "waiting_list" (grup Waiting List; peringatan slot kosong
//   dikirim langsung oleh wa-ai-reply ke rute yang sama)
//   laporan_keuangan, laporan_operasional -> rute dengan nama yang sama (laporan malam dipisah dua grup)
//   error_sistem -> rute "error_sistem" (grup Error Sistem; error baru dari aplikasi untuk super admin)
//
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_INTERNAL_SECRET,
//          TELEGRAM_FEEDBACK_CHAT_ID (opsional)
import { createClient } from "npm:@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
const CHAT_ID = Deno.env.get("TELEGRAM_CHAT_ID");
const INTERNAL_SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET");

// event -> rute grup (+ secret cadangan). Tambah baris baru untuk memisah grup berikutnya.
const EVENT_ROUTES: Record<string, { route: string; secret: string }> = {
  feedback_baru: { route: "feedback", secret: "TELEGRAM_FEEDBACK_CHAT_ID" },
  gudang_ambil: { route: "gudang_ambil", secret: "TELEGRAM_GUDANG_AMBIL_CHAT_ID" },
  gudang_stok: { route: "gudang_stok", secret: "TELEGRAM_GUDANG_STOK_CHAT_ID" },
  gudang_stok_menipis: { route: "gudang_stok", secret: "TELEGRAM_GUDANG_STOK_CHAT_ID" },
  cash_setoran: { route: "cash", secret: "TELEGRAM_CASH_CHAT_ID" },
  cash_kas_kecil: { route: "cash", secret: "TELEGRAM_CASH_CHAT_ID" },
  booking_owner_sendiri: { route: "booking", secret: "TELEGRAM_BOOKING_CHAT_ID" },
  booking_dihapus: { route: "booking", secret: "TELEGRAM_BOOKING_CHAT_ID" },
  pengajuan_owner: { route: "pengajuan", secret: "TELEGRAM_PENGAJUAN_CHAT_ID" },
  waiting_list_baru: { route: "waiting_list", secret: "TELEGRAM_WAITING_LIST_CHAT_ID" },
  waiting_list_ubah: { route: "waiting_list", secret: "TELEGRAM_WAITING_LIST_CHAT_ID" },
  laporan_keuangan: { route: "laporan_keuangan", secret: "TELEGRAM_LAPORAN_KEUANGAN_CHAT_ID" },
  laporan_operasional: { route: "laporan_operasional", secret: "TELEGRAM_LAPORAN_OPERASIONAL_CHAT_ID" },
  error_sistem: { route: "error_sistem", secret: "TELEGRAM_ERROR_SISTEM_CHAT_ID" },
};
async function chatIdForEvent(
  event: string,
  supabase: ReturnType<typeof createClient>,
): Promise<string> {
  const r = EVENT_ROUTES[event];
  if (r) {
    try {
      const { data } = await supabase
        .from("telegram_group_routes").select("chat_id").eq("route", r.route).maybeSingle();
      const id = String((data as any)?.chat_id ?? "").trim();
      if (id) return id;
    } catch (_) { /* pakai cadangan */ }
    const fromSecret = (Deno.env.get(r.secret) || "").trim();
    if (fromSecret) return fromSecret;
  }
  return CHAT_ID!;
}

// Salinan push owner (event push_owner) yang berisi booking baru / cancelled / reschedule ikut ke grup Booking.
const BOOKING_PUSH_RE = /^🔔\s*(✅ NEW APPOINTMENT|❌ CANCELLED|🔄 RESCHEDULED)/;

// Salinan push owner berisi pengajuan dari admin/terapis ikut ke grup Pengajuan (dengan tombol Setujui/Tolak).
// Cuti/izin: judul baru menyebut jenisnya ("Pengajuan Cuti Terapis", "Pengajuan Izin Sakit Terapis"); judul lama
// "Pengajuan Izin Terapis" tetap dikenali. Judulnya dibuat notify_leave_request.
const PENGAJUAN_PUSH_RE = /^🔔\s*\P{L}*\s*Pengajuan ((?:Cuti|Izin)(?: \p{L}+)* Terapis|Template SOAP|Tukar Shift|Tukar Jadwal|pengecualian)/u;

// Hanya klinik ini yang boleh memicu notifikasi.
const ALLOWED_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a";
const MAX_LEN = 4000; // batas Telegram 4096
const DEDUPE_SECONDS = 60; // teks identik dalam jendela ini dianggap dobel

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Perbandingan waktu-konstan agar secret tidak bisa ditebak lewat timing.
function safeEqual(a: string, b: string) {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);

  if (!BOT_TOKEN || !CHAT_ID || !INTERNAL_SECRET) {
    return json({ ok: false, error: "Secret Telegram belum lengkap" }, 500);
  }

  const provided = req.headers.get("x-internal-secret") || "";
  if (!safeEqual(provided, INTERNAL_SECRET)) {
    return json({ ok: false, error: "Tidak diizinkan" }, 401);
  }

  // `text` = satu pesan; `texts` = beberapa pesan yang dikirim berurutan
  // (maks. 5), mis. laporan malam 1/2 dan 2/2.
  let payload: { event?: string; text?: string; texts?: string[]; clinic_id?: string };
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "Body bukan JSON" }, 400);
  }

  const event = String(payload.event || "umum").slice(0, 60);
  const raw = Array.isArray(payload.texts) ? payload.texts : [payload.text];
  const items = raw
    .map((t) => String(t ?? "").trim())
    .filter((t) => t.length > 0)
    .slice(0, 5);
  if (items.length === 0) return json({ ok: false, error: "text wajib diisi" }, 400);
  if (payload.clinic_id && payload.clinic_id !== ALLOWED_CLINIC_ID) {
    return json({ ok: false, error: "Klinik tidak diizinkan" }, 403);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const eventChat = await chatIdForEvent(event, supabase);
  let bookingChat: string | null = null;
  let pengajuanChat: string | null = null;

  let allSent = true;
  let firstError: string | null = null;
  let duplicates = 0;

  // Berurutan (await di dalam loop) supaya pesan 1/2 selalu tiba sebelum 2/2.
  for (const text of items) {
    const message = text.length > MAX_LEN ? text.slice(0, MAX_LEN) + "…" : text;

    // Guard anti-dobel: teks yang sama dalam jendela DEDUPE_SECONDS hanya
    // dikirim sekali. Penandanya atomik di database, jadi dua permintaan
    // serentak (mis. dua jalur push untuk satu kejadian) tetap lolos satu.
    // Kalau pengecekan itu sendiri gagal, pesan tetap dikirim (lebih baik
    // dobel daripada hilang).
    let dedupeKey: string | null = null;
    try {
      dedupeKey = await sha256Hex(message);
      const { data: fresh, error: claimErr } = await supabase.rpc("tg_dedupe_claim", {
        p_key: dedupeKey,
        p_window_seconds: DEDUPE_SECONDS,
        p_sample: message,
      });
      if (!claimErr && fresh === false) {
        duplicates++;
        continue;
      }
    } catch (_) { /* lanjut kirim */ }

    // Notifikasi pengajuan override: tambahkan tombol Setujui/Tolak kalau pengajuan
    // pending-nya dapat dipastikan (tepat satu yang cocok dengan baris "nama - alasan").
    let replyMarkup: unknown = undefined;
    if (message.includes("Pengajuan pengecualian")) {
      try {
        const line = (message.split("\n")[1] ?? "").trim();
        const { data: pend } = await supabase
          .from("soap_overrides")
          .select("id, requested_by_name, reason")
          .eq("clinic_id", ALLOWED_CLINIC_ID)
          .eq("status", "pending");
        const hits = (pend ?? []).filter((r: any) => `${r.requested_by_name ?? "Admin"} - ${String(r.reason).trim()}` === line);
        if (hits.length === 1) {
          replyMarkup = { inline_keyboard: [[
            { text: "✅ Setujui", callback_data: `ov:a:${hits[0].id}` },
            { text: "❌ Tolak", callback_data: `ov:r:${hits[0].id}` },
          ]] };
        }
      } catch (_) { /* kirim tanpa tombol */ }
    }

    let targetChat = eventChat;
    if (event === "push_owner" && BOOKING_PUSH_RE.test(message)) {
      bookingChat = bookingChat ?? await chatIdForEvent("booking_owner_sendiri", supabase);
      targetChat = bookingChat;
    }
    if (event === "push_owner" && PENGAJUAN_PUSH_RE.test(message)) {
      pengajuanChat = pengajuanChat ?? await chatIdForEvent("pengajuan_owner", supabase);
      targetChat = pengajuanChat;
      // Tombol untuk jenis pengajuan lain (pengecualian sudah ditangani di atas): hanya bila tepat satu
      // pengajuan pending cocok dengan teksnya, kalau tidak, putuskan lewat aplikasi.
      if (!replyMarkup && !message.includes("Pengajuan pengecualian")) {
        try {
          const { data: found } = await supabase.rpc("tg_find_pending_request", { p_text: message });
          const f = found as { kind?: string; id?: string } | null;
          if (f?.kind && f?.id) {
            replyMarkup = { inline_keyboard: [[
              { text: "✅ Setujui", callback_data: `rq:${f.kind}:a:${f.id}` },
              { text: "❌ Tolak", callback_data: `rq:${f.kind}:r:${f.id}` },
            ]] };
          }
        } catch (_) { /* kirim tanpa tombol */ }
      }
    }

    let status = "failed";
    let error: string | null = null;
    try {
      const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: targetChat,
          text: message,
          disable_web_page_preview: true,
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) status = "sent";
      else error = String(data?.description || `HTTP ${res.status}`).slice(0, 300);
    } catch (e) {
      error = String((e as Error)?.message || e).slice(0, 300);
    }

    if (status !== "sent") {
      allSent = false;
      firstError = firstError ?? error;
      // Pengiriman gagal: lepas penanda agar percobaan ulang tidak tertahan.
      if (dedupeKey) {
        try { await supabase.from("telegram_dedupe").delete().eq("key", dedupeKey); } catch (_) { /* abaikan */ }
      }
    }

    // Catat hasil; kegagalan mencatat tidak boleh mengubah respons ke pemanggil.
    try {
      await supabase.from("telegram_logs").insert({
        clinic_id: ALLOWED_CLINIC_ID,
        event,
        message,
        status,
        error,
      });
    } catch (_) { /* abaikan */ }
  }

  return json(
    { ok: allSent, sent: items.length - duplicates, duplicates, error: firstError },
    allSent ? 200 : 502,
  );
});
