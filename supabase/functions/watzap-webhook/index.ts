import { createClient } from "jsr:@supabase/supabase-js@2";
import { safeEqual } from "../_shared/internal_auth.ts";

// Penerima webhook Watzap (tahap uji): mencatat payload mentah ke watzap_webhook_events.
// Tidak mengubah data lain. Autentikasi memakai token rahasia (secret WATZAP_WEBHOOK_TOKEN)
// karena Watzap tidak mengirim JWT Supabase.
Deno.serve(async (req: Request) => {
  const expected = Deno.env.get("WATZAP_WEBHOOK_TOKEN");
  const url = new URL(req.url);
  // Header lebih disukai (tidak masuk log URL); query ?token= tetap diterima karena Watzap tidak bisa mengirim header.
  const got = req.headers.get("x-webhook-token") ?? url.searchParams.get("token") ?? "";
  if (!expected || !safeEqual(got, expected)) {
    return new Response("unauthorized", { status: 401 });
  }
  if (req.method === "GET") return new Response("ok");
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });

  const raw = await req.text();
  if (raw.length > 200_000) return new Response("payload too large", { status: 413 });

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    payload = { raw };
  }

  // Nama kolom payload belum diketahui; ambil sebaik mungkin, payload mentah tetap disimpan utuh.
  // deno-lint-ignore no-explicit-any
  const p: any = Array.isArray(payload) ? payload[0] : payload;
  const event = String(p?.event ?? p?.type ?? p?.event_type ?? p?.data?.event ?? "") || null;
  const phoneRaw = p?.phone ?? p?.to ?? p?.from ?? p?.recipient ?? p?.data?.phone ?? p?.data?.to ?? p?.data?.from ?? null;
  const phone = phoneRaw ? String(phoneRaw).replace(/\D/g, "") || null : null;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { error } = await supabase.from("watzap_webhook_events").insert({ event, phone, payload });
    if (error) console.error("insert watzap_webhook_events:", error.message);
  } catch (err) {
    console.error("watzap-webhook:", err);
  }

  // Selalu 200 agar Watzap tidak mencoba ulang atau menonaktifkan webhook.
  return new Response("ok");
});
