// Balas pesan pasien dari inbox aplikasi, lewat NOMOR YANG SAMA dengan tempat pasien menghubungi.
//
// POST { conversation_id, channel: 'waba' | 'bablast', body } dengan JWT staf klinik (owner/admin).
//   waba    → Watzap waba_send_message (api_key/number_key dari wa_settings)
//   bablast → Bablast https://api.bablast.id/waba/send (wa_settings.bablast_api_key per klinik)
// Teks bebas hanya boleh dalam 24 jam sejak pesan terakhir pasien DI NOMOR ITU (aturan Meta).
// Jendela dihitung per nomor: pasien yang chat ke Bablast tidak membuka jendela Watzap, dan sebaliknya.
//   instagram → DM Instagram (percakapan wa_id "ig:<IGSID>"), lewat Instagram API (token di ig_accounts).
// Pesan keluar dicatat dengan sent_by + channel, sehingga AI (wa-ai-reply) melihatnya sebagai balasan admin.

import {
  adminClient,
  CORS,
  getCaller,
  json,
  normalizePhone,
  windowOpen,
} from "../_shared/wa.ts";
import { igSendAndRecord, isIgConv } from "../_shared/instagram.ts";

const KAFFAH_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a";

const STAFF = ["owner", "admin", "super_admin"];

/**
 * Adaptive knowledge: simpan pasangan pesan pasien terakhir + balasan admin ini (hanya bila klinik
 * mengaktifkan wa_ai_settings.adaptive_enabled). Balasan dengan nomor telepon atau pesan pasien yang
 * sudah lebih dari 48 jam lalu dilewati.
 */
async function learnFromStaffReply(admin: any, a: {
  clinicId: string; convId: string; channel: string; body: string; replyId: string | null; userId: string;
}) {
  if (!a.replyId) return;
  const { data: st } = await admin.from("wa_ai_settings").select("adaptive_enabled").eq("clinic_id", a.clinicId).maybeSingle();
  if (!st?.adaptive_enabled) return;
  const { data: inbound } = await admin.from("wa_inbox_messages")
    .select("body, created_at")
    .eq("conversation_id", a.convId).eq("direction", "in").eq("msg_type", "text")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const patient = String(inbound?.body || "").trim();
  const reply = a.body.trim();
  if (!inbound || patient.length < 4 || reply.length < 3) return;
  if (Date.now() - Date.parse(inbound.created_at) > 48 * 3600 * 1000) return;
  if (/\d{8,}/.test(patient) || /\d{8,}/.test(reply)) return;
  const { error } = await admin.from("wa_ai_learned_replies").insert({
    clinic_id: a.clinicId,
    conversation_id: a.convId,
    reply_message_id: a.replyId,
    channel: a.channel,
    patient_message: patient.slice(0, 400),
    admin_reply: reply.slice(0, 600),
    admin_user_id: a.userId,
  });
  if (error) console.error("[wa-inbox-send] simpan balasan belajar gagal", error.message);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const admin = adminClient();
  try {
    const caller = await getCaller(req, admin);
    if (!caller) return json({ success: false, error: "Tidak terautentikasi" }, 401);
    if (!STAFF.includes(caller.role) || !caller.clinicId) {
      return json({ success: false, error: "Tidak punya akses" }, 403);
    }

    const p = await req.json().catch(() => ({}));
    const body = String(p.body || "").trim();
    let channel = String(p.channel || "");
    const conversationId = String(p.conversation_id || "");
    if (!body) return json({ success: false, error: "Isi pesan kosong" }, 400);
    if (body.length > 4096) return json({ success: false, error: "Pesan terlalu panjang (maks 4096 karakter)" }, 400);
    if (channel !== "waba" && channel !== "bablast" && channel !== "instagram") {
      return json({ success: false, error: "Nomor pengirim tidak valid" }, 400);
    }

    // Percakapan harus milik klinik pemanggil.
    const { data: conv } = await admin.from("wa_inbox_conversations")
      .select("id, clinic_id, wa_id")
      .eq("id", conversationId).eq("clinic_id", caller.clinicId).maybeSingle();
    if (!conv) return json({ success: false, error: "Percakapan tidak ditemukan" }, 404);
    // Percakapan Instagram selalu dibalas lewat DM Instagram, apa pun pilihan nomor di layar.
    if (isIgConv(conv)) channel = "instagram";
    else if (channel === "instagram") return json({ success: false, error: "Percakapan ini bukan DM Instagram" }, 400);

    // Jendela 24 jam per nomor.
    const { data: lastIn } = await admin.from("wa_inbox_messages")
      .select("created_at")
      .eq("conversation_id", conv.id).eq("channel", channel).eq("direction", "in")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!windowOpen(lastIn?.created_at)) {
      return json({
        success: false,
        error: channel === "instagram"
          ? "Di luar jendela 24 jam sejak pesan terakhir pasien di DM Instagram. Instagram tidak mengizinkan balasan setelah 24 jam."
          : "Di luar jendela 24 jam sejak pesan terakhir pasien di nomor ini. WhatsApp hanya mengizinkan template yang disetujui Meta.",
      }, 409);
    }

    if (channel === "instagram") {
      if (body.length > 1000 * 4) return json({ success: false, error: "Pesan terlalu panjang untuk DM Instagram" }, 400);
      const r = await igSendAndRecord(admin, caller.clinicId, conv, { text: body }, caller.userId);
      if (!r.ok) return json({ success: false, error: `Instagram menolak: ${r.error}` }, 502);
      return json({ success: true, data: { wa_message_id: r.messageIds[0] ?? null, conversation_id: conv.id, channel } });
    }

    const to = normalizePhone(conv.wa_id);
    let ok = false;
    let wamid: string | null = null;
    let reason = "";

    if (channel === "waba") {
      const { data: wa } = await admin.from("wa_settings")
        .select("api_key, number_key, inbox_enabled")
        .eq("clinic_id", caller.clinicId).maybeSingle();
      if (!wa?.inbox_enabled || !wa.api_key || !wa.number_key || wa.number_key === "ALL") {
        return json({ success: false, error: "Inbox WhatsApp (Watzap) belum diaktifkan untuk klinik ini." }, 412);
      }
      const res = await fetch("https://api.watzap.id/v1/waba_send_message", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: wa.api_key, number_key: wa.number_key, phone_no: to, message: body }),
      });
      let out: any = {};
      try { out = JSON.parse(await res.text()); } catch { /* kosong */ }
      // Watzap membalas HTTP 200 juga untuk penolakan; yang menentukan adalah ack.
      ok = res.ok && out?.ack === "successfully";
      wamid = out?.wamid ?? null;
      reason = String(out?.message || `HTTP ${res.status}`);
    } else {
      // Kunci Bablast per klinik (wa_settings.bablast_api_key). Secret lama hanya untuk klinik Kaffah.
      const { data: bw } = await admin.from("wa_settings").select("bablast_api_key")
        .eq("clinic_id", caller.clinicId).maybeSingle();
      const key = String(bw?.bablast_api_key || "").trim() ||
        (caller.clinicId === KAFFAH_CLINIC_ID ? (Deno.env.get("BABLAST_WABA_API_KEY") || "") : "");
      if (!key) return json({ success: false, error: "Nomor Bablast belum dikonfigurasi untuk klinik ini." }, 412);
      const res = await fetch("https://api.bablast.id/waba/send", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ phone: to, message: body }),
      });
      let out: any = {};
      try { out = JSON.parse(await res.text()); } catch { /* kosong */ }
      ok = res.ok && out?.success === true;
      wamid = out?.data?.messages?.[0]?.id ?? null;
      reason = String(out?.message || `HTTP ${res.status}`);
    }

    const now = new Date().toISOString();
    const row = {
      clinic_id: caller.clinicId,
      conversation_id: conv.id,
      direction: "out",
      msg_type: "text",
      body,
      channel,
      sent_by: caller.userId,
    };

    if (!ok) {
      await admin.from("wa_inbox_messages").insert({
        ...row,
        status: "failed",
        error_message: reason.slice(0, 500),
        status_at: now,
      });
      return json({
        success: false,
        error: `${channel === "waba" ? "Watzap" : "Bablast"} menolak: ${reason}`,
      }, 502);
    }

    const [inserted] = await Promise.all([
      admin.from("wa_inbox_messages").insert({
        ...row,
        wa_message_id: wamid,
        status: "sent",
        status_at: now,
      }).select("id").maybeSingle(),
      admin.from("wa_inbox_conversations").update({
        last_message_at: now,
        last_preview: body.slice(0, 120),
      }).eq("id", conv.id),
    ]);
    try {
      await learnFromStaffReply(admin, {
        clinicId: caller.clinicId, convId: conv.id, channel, body,
        replyId: inserted?.data?.id ?? null, userId: caller.userId,
      });
    } catch (e) {
      console.error("[wa-inbox-send] belajar dari balasan admin gagal", e);
    }

    return json({ success: true, data: { wa_message_id: wamid, conversation_id: conv.id, channel } });
  } catch (e) {
    console.error("[wa-inbox-send]", e);
    return json({ success: false, error: "Terjadi kesalahan di server" }, 500);
  }
});
