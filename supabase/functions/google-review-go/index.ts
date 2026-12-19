// Link pendek Google Review Kaffah: https://kaffahphysio.id/g/<kode> (rewrite di vercel.json).
// Mencatat satu klik (kode, waktu) ke google_review_clicks lalu meneruskan (302) ke target_url.
// Deploy tanpa JWT: supabase functions deploy google-review-go --no-verify-jwt --project-ref dqkejdamagvlhqvxaqej
// Tidak menyimpan IP atau user agent. Kegagalan pencatatan tidak menghalangi pasien sampai ke Google.
import { createClient } from "npm:@supabase/supabase-js@2";

const CODE_RE = /^[a-f0-9]{8,16}$/;

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") || "").trim().toLowerCase();
  if (!CODE_RE.test(code)) {
    return new Response("Tautan tidak valid.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: link, error } = await supabase
    .from("google_review_links")
    .select("code, target_url")
    .eq("code", code)
    .maybeSingle();

  if (error || !link) {
    return new Response("Tautan tidak ditemukan.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  try {
    const { error: insErr } = await supabase.from("google_review_clicks").insert({ code });
    if (insErr) console.error("[google-review-go] gagal mencatat klik", insErr.message);
  } catch (e) {
    console.error("[google-review-go] gagal mencatat klik", e);
  }

  return new Response(null, {
    status: 302,
    headers: { Location: link.target_url, "Cache-Control": "no-store" },
  });
});
