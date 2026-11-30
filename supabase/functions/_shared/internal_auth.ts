// Autentikasi panggilan internal (cron / trigger database / penjadwal eksternal).
// Diterima bila salah satu cocok:
//   - header x-internal-secret = nilai internal_secrets.edge_internal
//   - Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
// Pembandingan constant-time.

// deno-lint-ignore no-explicit-any
type Db = any;

export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ea = enc.encode(a);
  const eb = enc.encode(b);
  let diff = ea.length ^ eb.length;
  const n = Math.max(ea.length, eb.length);
  for (let i = 0; i < n; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

export async function isInternalCall(req: Request, admin: Db): Promise<boolean> {
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (bearer && serviceKey && safeEqual(bearer, serviceKey)) return true;

  const given = req.headers.get("x-internal-secret") || "";
  if (!given) return false;
  const { data } = await admin.from("internal_secrets").select("value").eq("name", "edge_internal").maybeSingle();
  const expected: string = data?.value || "";
  return !!expected && safeEqual(given, expected);
}
