// Hubungkan Google Business Profile klinik (scope business.manage) lewat OAuth.
//
// - POST { action: "start" } dengan JWT owner/super_admin -> { url } untuk dibuka di browser.
// - GET ?code&state (redirect dari Google) -> simpan refresh_token ke google_business_settings,
//   lalu arahkan kembali ke halaman pengaturan.
//
// Redirect URI yang harus didaftarkan di Google Cloud (project "Invoice kaffah", OAuth client yang sama
// dengan google-drive-oauth-*): {SUPABASE_URL}/functions/v1/gbp-oauth
// Secrets: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// Deploy dengan verify_jwt = false (callback dibuka tanpa JWT; start memeriksa JWT sendiri).

import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
const CLIENT_SECRET = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/gbp-oauth`;
const SCOPE = "https://www.googleapis.com/auth/business.manage https://www.googleapis.com/auth/userinfo.email";
const APP_SETTINGS_URL = "https://kaffahphysio.id/owner/settings";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function redirectWithStatus(status: string, message?: string) {
  const url = new URL(APP_SETTINGS_URL);
  url.searchParams.set("tab", "google_business");
  url.searchParams.set("gbp_status", status);
  if (message) url.searchParams.set("gbp_message", message);
  return new Response(null, { status: 302, headers: { Location: url.toString() } });
}

const admin = () => createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function startFlow(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing Authorization header" }, 401);
  if (!CLIENT_ID) return json({ error: "GOOGLE_OAUTH_CLIENT_ID belum diset di secrets Supabase" }, 400);

  const sb = admin();
  const { data: callerData, error: callerErr } = await sb.auth.getUser(authHeader.replace("Bearer ", ""));
  if (callerErr || !callerData?.user) return json({ error: "Invalid session" }, 401);

  const { data: profile } = await sb.from("users").select("role, clinic_id").eq("id", callerData.user.id).single();
  if (!profile) return json({ error: "Profil pengguna tidak ditemukan" }, 403);
  if (!["owner", "super_admin"].includes(profile.role)) {
    return json({ error: "Forbidden: hanya Owner yang bisa menghubungkan Google Business Profile" }, 403);
  }
  if (!profile.clinic_id) return json({ error: "Klinik tidak ditemukan untuk akun ini" }, 400);

  const state = crypto.randomUUID();
  const { error: stateErr } = await sb
    .from("google_business_oauth_states")
    .insert({ state, clinic_id: profile.clinic_id, created_by: callerData.user.id });
  if (stateErr) return json({ error: stateErr.message }, 500);

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", CLIENT_ID);
  url.searchParams.set("redirect_uri", REDIRECT_URI);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPE);
  url.searchParams.set("state", state);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  return json({ url: url.toString() });
}

async function callbackFlow(url: URL) {
  const oauthError = url.searchParams.get("error");
  if (oauthError) return redirectWithStatus("error", oauthError);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return redirectWithStatus("error", "Missing code or state");
  if (!CLIENT_ID || !CLIENT_SECRET) return redirectWithStatus("error", "OAuth client belum dikonfigurasi");

  const sb = admin();
  const { data: stateRow } = await sb
    .from("google_business_oauth_states")
    .select("clinic_id, created_by, created_at")
    .eq("state", state)
    .maybeSingle();
  if (!stateRow) return redirectWithStatus("error", "State tidak valid atau kedaluwarsa");
  await sb.from("google_business_oauth_states").delete().eq("state", state);
  if (Date.now() - new Date(stateRow.created_at).getTime() > 15 * 60 * 1000) {
    return redirectWithStatus("error", "State kedaluwarsa, silakan coba lagi");
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.refresh_token) {
    return redirectWithStatus("error", tokenData.error_description || tokenData.error || "Google tidak mengembalikan refresh token");
  }

  let email: string | null = null;
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  email = info?.email ?? null;

  const { error: upsertErr } = await sb.from("google_business_settings").upsert(
    {
      clinic_id: stateRow.clinic_id,
      refresh_token: tokenData.refresh_token,
      connected_email: email,
      connected_by: stateRow.created_by ?? null,
      connected_at: new Date().toISOString(),
      account_name: null, // dicari ulang saat sinkron pertama
      last_sync_status: null,
      last_sync_error: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "clinic_id" },
  );
  if (upsertErr) return redirectWithStatus("error", upsertErr.message);
  return redirectWithStatus("success");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.method === "GET") return await callbackFlow(new URL(req.url));
    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      if (body?.action === "start") return await startFlow(req);
      return json({ error: "action tidak dikenal" }, 400);
    }
    return json({ error: "Method not allowed" }, 405);
  } catch (e) {
    console.error("gbp-oauth:", (e as Error)?.message || e);
    return json({ error: "Terjadi kesalahan" }, 500);
  }
});
