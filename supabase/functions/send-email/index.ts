import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Hanya panggilan internal yang diterima: bearer = service role key, atau header x-internal-secret
// (nilai di tabel internal_secrets, hanya terbaca service role). Sebelumnya fungsi ini bisa dipakai
// user login mana pun (termasuk akun pasien) untuk mengirim email atas nama klinik ke alamat bebas.
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function isInternalCall(req: Request): Promise<boolean> {
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (svc && bearer && safeEqual(bearer, svc)) return true;
  const given = req.headers.get("x-internal-secret") || "";
  if (!given || !svc) return false;
  const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", svc);
  const { data } = await admin.from("internal_secrets").select("value").eq("name", "edge_internal").maybeSingle();
  const expected: string = data?.value || "";
  return !!expected && safeEqual(given, expected);
}

const escapeHtml = (s: string) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");

serve(async (req) => {
  if (!(await isInternalCall(req))) {
    return new Response(JSON.stringify({ success: false, error: "Tidak diizinkan" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { to, subject, text, link, from_name } = await req.json();

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

    if (!RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY not found");
    }

    if (typeof to !== "string" || !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(to)) {
      return new Response(JSON.stringify({ success: false, error: "Alamat email tujuan tidak valid" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Pengirim memakai domain yang sudah terverifikasi di Resend (kaffahphysio.id), bukan alamat uji onboarding@resend.dev
    // yang hanya bisa mengirim ke pemilik akun Resend.
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "notifikasi@kaffahphysio.id";
    const fromName = String(from_name || "Kaffah Physiotherapy").replace(/[<>"\r\n]/g, "").trim().slice(0, 60) || "Kaffah Physiotherapy";
    const safeLink = typeof link === "string" && /^https:\/\/[^\s"<>]+$/.test(link) ? link : null;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [to],
        subject: String(subject ?? "").replace(/[\r\n]+/g, " ").slice(0, 200),
        html: `
          <div style="font-family: Arial, sans-serif; line-height:1.6;">
            <p>${escapeHtml(text)}</p>
            ${safeLink ? `<p><a href="${safeLink}">Buka aplikasi</a></p>` : ""}
            <br/>
            <p>Salam sehat,<br/><b>${escapeHtml(fromName)}</b></p>
          </div>
        `,
      }),
    });

    const data = await response.json().catch(() => ({}));

    // Resend membalas non-2xx bila email ditolak (mis. domain belum terverifikasi): jangan dianggap berhasil.
    if (!response.ok) {
      return new Response(JSON.stringify({
        success: false,
        error: data?.message || `Resend menolak (HTTP ${response.status})`,
      }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      success: true,
      data
    }), {
      headers: { "Content-Type": "application/json" },
    });

  } catch (error) {
    return new Response(JSON.stringify({
      success: false,
      error: error.message
    }), {
      status: 500,
    });
  }
});
