// Menyalin balasan admin (diketik dari HP/dasbor Watzap) ke inbox aplikasi.
//
// Webhook Watzap WABA hanya meneruskan pesan MASUK, jadi balasan admin dari HP tidak pernah tercatat.
// Sebelumnya hanya wa-ai-reply yang menyalinnya, dan hanya saat AI memproses pesan pasien itu.
// Fungsi ini dipanggil aplikasi saat chat dibuka dan berkala selama terbuka (JWT staf klinik).
//
// POST { conversation_id } -> { success, inserted }
// Pesan sistem/otomatis (template, kuesioner, konfirmasi jadwal, kwitansi) tidak disalin: sudah tampil
// lewat jalur otomatis (wa_inbox_automated_messages).

import { adminClient, CORS, getCaller, json } from "../_shared/wa.ts";
import { watzapHistory } from "../_shared/watzap-history.ts";

const STAFF = ["owner", "admin", "super_admin"];
const LOOKBACK_MS = 7 * 24 * 3600e3;
const AUTOMATED = /kuesioner kepuasan|permintaan perubahan jadwal|terima kasih sudah melakukan booking|ingin mengingatkan bahwa sesi|kwitansi terapi|terima kasih atas konfirmasinya ya|laporan harian klinik|mengingatkan jadwal terapi homecare/i;
const norm = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const admin = adminClient();
  try {
    const caller = await getCaller(req, admin);
    if (!caller) return json({ success: false, error: "Tidak terautentikasi" }, 401);
    if (!STAFF.includes(caller.role) || !caller.clinicId) return json({ success: false, error: "Tidak punya akses" }, 403);
    const p = await req.json().catch(() => ({}));
    if (!p.conversation_id) return json({ success: false, error: "conversation_id wajib" }, 400);

    const { data: conv } = await admin.from("wa_inbox_conversations")
      .select("id, wa_id").eq("id", p.conversation_id).eq("clinic_id", caller.clinicId).maybeSingle();
    if (!conv) return json({ success: false, error: "Percakapan tidak ditemukan" }, 404);

    const { items } = await watzapHistory(admin, caller.clinicId, conv.wa_id);
    const since = Date.now() - LOOKBACK_MS;
    const cand = (items || [])
      .filter((i: any) => i.is_from_me === true && i.type !== "template" && String(i.message || "").trim() && i.message_id != null)
      .map((i: any) => ({
        id: `wz-${i.message_id}`,
        t: Date.parse(`${String(i.timestamp).replace(" ", "T")}+07:00`),
        text: String(i.message).trim(),
      }))
      .filter((c) => Number.isFinite(c.t) && c.t >= since && !AUTOMATED.test(c.text));
    if (!cand.length) return json({ success: true, inserted: 0 });

    const { data: existing } = await admin.from("wa_inbox_messages")
      .select("wa_message_id, body").eq("conversation_id", conv.id).eq("direction", "out")
      .gte("created_at", new Date(since - 3600e3).toISOString());
    const ids = new Set((existing || []).map((m: any) => m.wa_message_id).filter(Boolean));
    const heads = new Set((existing || []).map((m: any) => norm(String(m.body || "")).slice(0, 40)));
    const rows = cand
      .filter((c) => !ids.has(c.id) && !heads.has(norm(c.text).slice(0, 40)))
      .map((c) => {
        const iso = new Date(c.t).toISOString();
        return {
          clinic_id: caller.clinicId, conversation_id: conv.id, direction: "out", msg_type: "text",
          body: c.text, wa_message_id: c.id, status: "sent", status_at: iso, channel: "waba", created_at: iso,
          origin: "admin_device",
        };
      });
    if (!rows.length) return json({ success: true, inserted: 0 });
    const { error } = await admin.from("wa_inbox_messages")
      .upsert(rows, { onConflict: "wa_message_id", ignoreDuplicates: true });
    if (error) return json({ success: false, error: error.message }, 500);
    return json({ success: true, inserted: rows.length });
  } catch (e) {
    return json({ success: false, error: String((e as Error).message || e).slice(0, 300) }, 502);
  }
});
