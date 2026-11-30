// MCP server (Streamable HTTP, tanpa sesi) agar Claude bisa memakai nomor Bablast (0852-4596-5745).
// Dipasang sebagai konektor custom di claude.ai: https://<project>.supabase.co/functions/v1/bablast-mcp?token=<BABLAST_MCP_TOKEN>
//
// Tool:
//  - bablast_send_text      kirim teks lewat WABA Bablast (hanya dalam 24 jam sejak chat terakhir pasien)
//  - bablast_recent_messages baca pesan terbaru jalur Bablast dari inbox (wa_inbox_messages, channel='bablast')
//
// Secret: BABLAST_WABA_API_KEY (sudah dipakai wa-ai-reply), BABLAST_MCP_TOKEN (baru, acak >= 32 karakter).
// Deploy: --no-verify-jwt (keamanan dijaga token di URL). Peta provider: docs/WA_PROVIDERS.md.

import { adminClient, ensureConversation, normalizePhone, windowOpen } from "../_shared/wa.ts";

const H = { "Content-Type": "application/json" };
const rpc = (id: unknown, result: unknown) => new Response(JSON.stringify({ jsonrpc: "2.0", id, result }), { headers: H });
const rpcErr = (id: unknown, code: number, message: string) =>
  new Response(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }), { headers: H });
const text = (t: string, isError = false) => ({ content: [{ type: "text", text: t }], isError });

const TOOLS = [
  {
    name: "bablast_send_text",
    description:
      "Kirim pesan teks ke pasien lewat nomor WABA Bablast (0852-4596-5745). Pesan NYATA ke orang lain. Hanya boleh bila pasien chat ke nomor ini dalam 24 jam terakhir; di luar itu ditolak (butuh template Meta). Kirim isi persis seperti diminta pengguna.",
    inputSchema: {
      type: "object",
      properties: {
        phone: { type: "string", description: "Nomor tujuan (0812..., 62812..., +62 812...)" },
        message: { type: "string", description: "Isi pesan (maks 4096 karakter)" },
      },
      required: ["phone", "message"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  },
  {
    name: "bablast_recent_messages",
    description: "Baca pesan terbaru pada jalur Bablast dari inbox klinik (masuk dan keluar). Data pasien: tampilkan seperlunya.",
    inputSchema: {
      type: "object",
      properties: {
        phone: { type: "string", description: "Opsional: filter satu nomor pasien" },
        limit: { type: "number", description: "Jumlah pesan, 1-50 (bawaan 20)" },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

async function clinicId(admin: ReturnType<typeof adminClient>): Promise<string> {
  const { data } = await admin.from("wa_watzap_config").select("clinic_id").limit(1).maybeSingle();
  if (!data?.clinic_id) throw new Error("Klinik tidak ditemukan");
  return data.clinic_id;
}

async function sendText(args: any) {
  const key = Deno.env.get("BABLAST_WABA_API_KEY");
  if (!key) return text("BABLAST_WABA_API_KEY belum diatur", true);
  const to = normalizePhone(String(args?.phone || ""));
  const body = String(args?.message || "").trim();
  if (to.length < 8) return text("Nomor tujuan tidak valid", true);
  if (!body) return text("Isi pesan kosong", true);
  if (body.length > 4096) return text("Pesan terlalu panjang (maks 4096 karakter)", true);

  const admin = adminClient();
  const cid = await clinicId(admin);
  const conv = await ensureConversation(admin, cid, to);
  if (!windowOpen(conv.last_inbound_at)) {
    return text("Ditolak: di luar jendela 24 jam sejak pesan terakhir pasien. WhatsApp hanya mengizinkan template yang disetujui Meta.", true);
  }

  const res = await fetch("https://api.bablast.id/waba/send", {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ phone: to, message: body }),
  });
  let out: any = {};
  try { out = JSON.parse(await res.text()); } catch { /* kosong */ }
  const ok = res.ok && out?.success === true;
  const now = new Date().toISOString();
  await admin.from("wa_inbox_messages").insert({
    clinic_id: cid,
    conversation_id: conv.id,
    direction: "out",
    msg_type: "text",
    body,
    wa_message_id: ok ? (out?.data?.messages?.[0]?.id ?? null) : null,
    status: ok ? "sent" : "failed",
    error_message: ok ? null : String(out?.message || `HTTP ${res.status}`).slice(0, 500),
    status_at: now,
    sent_by: null,
    channel: "bablast",
  });
  if (!ok) return text(`Bablast menolak: ${out?.message || res.status}`, true);
  await admin.from("wa_inbox_conversations")
    .update({ last_message_at: now, last_preview: body.slice(0, 120) }).eq("id", conv.id);
  return text(`Terkirim ke ${to} lewat Bablast.`);
}

async function recentMessages(args: any) {
  const admin = adminClient();
  const cid = await clinicId(admin);
  const limit = Math.min(Math.max(Number(args?.limit) || 20, 1), 50);
  let q = admin.from("wa_inbox_messages")
    .select("created_at, direction, body, status, conversation_id, wa_inbox_conversations(wa_id, contact_name)")
    .eq("clinic_id", cid).eq("channel", "bablast")
    .order("created_at", { ascending: false }).limit(limit);
  if (args?.phone) {
    const { data: c } = await admin.from("wa_inbox_conversations").select("id")
      .eq("clinic_id", cid).eq("wa_id", normalizePhone(String(args.phone))).maybeSingle();
    if (!c) return text("Belum ada percakapan dengan nomor itu.");
    q = q.eq("conversation_id", c.id);
  }
  const { data, error } = await q;
  if (error) return text(`Gagal membaca: ${error.message}`, true);
  const lines = (data || []).map((m: any) =>
    `${m.created_at} ${m.direction === "in" ? "←" : "→"} ${m.wa_inbox_conversations?.wa_id ?? "?"} (${m.wa_inbox_conversations?.contact_name ?? "-"}): ${m.body ?? ""}`
  );
  return text(lines.length ? lines.join("\n") : "Belum ada pesan Bablast.");
}

Deno.serve(async (req) => {
  const expected = Deno.env.get("BABLAST_MCP_TOKEN") || "";
  const token = new URL(req.url).searchParams.get("token") || "";
  if (expected.length < 32 || token !== expected) return new Response("Forbidden", { status: 403 });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let m: any;
  try { m = await req.json(); } catch { return rpcErr(null, -32700, "Parse error"); }
  const id = m?.id ?? null;
  if (m?.id === undefined) return new Response(null, { status: 202 }); // notifikasi

  try {
    switch (m.method) {
      case "initialize":
        return rpc(id, {
          protocolVersion: m.params?.protocolVersion || "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: { name: "bablast", version: "1.0.0" },
        });
      case "ping": return rpc(id, {});
      case "tools/list": return rpc(id, { tools: TOOLS });
      case "tools/call": {
        const { name, arguments: a } = m.params || {};
        if (name === "bablast_send_text") return rpc(id, await sendText(a));
        if (name === "bablast_recent_messages") return rpc(id, await recentMessages(a));
        return rpcErr(id, -32602, "Tool tidak dikenal");
      }
      default: return rpcErr(id, -32601, "Method tidak ditemukan");
    }
  } catch (e) {
    return rpc(id, text(`Galat: ${e instanceof Error ? e.message : String(e)}`, true));
  }
});
