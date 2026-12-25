// Ikon aplikasi portal pasien untuk hosting Cloudflare (pengganti api/portal-icon.js yang memakai sharp).
// GET ?t=<token>&s=180|192|512&m=1. Dipanggil cloudflare/worker.js, yang menyimpan hasilnya dan memakai ikon Clinara bila gagal.
// Deploy tanpa verifikasi JWT: isinya hanya logo klinik yang memang sudah tampil sebelum pasien masuk.
import { Jimp } from "npm:jimp@2.3.1";
import { buatIkon } from "./ikon.js";

const URL_SB = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const TOKEN = /^[A-Za-z0-9_-]{8,128}$/, UKURAN = [180, 192, 512], MAKS = 5 * 1024 * 1024;
const gagal = (status: number) => new Response("", { status, headers: { "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  const q = new URL(req.url).searchParams, t = q.get("t") || "", s = Number(q.get("s"));
  if (!TOKEN.test(t)) return gagal(400);
  try {
    const r = await fetch(`${URL_SB}/rest/v1/rpc/portal_get_branding`, {
      method: "POST",
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: t }),
      signal: AbortSignal.timeout(3000),
    });
    const logo = r.ok ? (await r.json())?.logo_url : null;
    if (typeof logo !== "string" || !logo.startsWith(`${URL_SB}/storage/v1/object/public/`)) return gagal(404);
    const g = await fetch(logo, { signal: AbortSignal.timeout(6000) });
    if (!g.ok || Number(g.headers.get("content-length") || 0) > MAKS) return gagal(404);
    const isi = new Uint8Array(await g.arrayBuffer());
    if (isi.length > MAKS) return gagal(404);
    const png = await buatIkon(Jimp, isi, UKURAN.includes(s) ? s : 192, q.get("m") === "1");
    return new Response(png, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=604800" } });
  } catch (e) {
    console.error("[portal-icon]", (e as Error).message);
    return gagal(404);
  }
});
