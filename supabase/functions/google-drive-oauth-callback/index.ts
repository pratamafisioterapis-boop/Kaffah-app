import { createClient } from "jsr:@supabase/supabase-js@2";

const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
const CLIENT_SECRET = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");
const REDIRECT_URI = `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-drive-oauth-callback`;
const APP_SETTINGS_URL = "https://kaffahphysio.id/owner/settings";

function redirectWithStatus(status: string, message?: string) {
  const url = new URL(APP_SETTINGS_URL);
  url.searchParams.set("tab", "google_drive");
  url.searchParams.set("drive_status", status);
  if (message) url.searchParams.set("drive_message", message);
  return new Response(null, { status: 302, headers: { Location: url.toString() } });
}

Deno.serve(async (req: Request) => {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const oauthError = url.searchParams.get("error");

    if (oauthError) {
      return redirectWithStatus("error", oauthError);
    }

    if (!code || !state) {
      return redirectWithStatus("error", "Missing code or state");
    }

    if (!CLIENT_ID || !CLIENT_SECRET) {
      return redirectWithStatus("error", "OAuth client belum dikonfigurasi");
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: stateRow, error: stateErr } = await adminClient
      .from("google_drive_oauth_states")
      .select("clinic_id, created_at")
      .eq("state", state)
      .maybeSingle();

    if (stateErr || !stateRow) {
      return redirectWithStatus("error", "State tidak valid atau kedaluwarsa");
    }

    await adminClient.from("google_drive_oauth_states").delete().eq("state", state);

    const ageMs = Date.now() - new Date(stateRow.created_at).getTime();
    if (ageMs > 10 * 60 * 1000) {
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

    if (tokenData.error) {
      return redirectWithStatus("error", tokenData.error_description || tokenData.error);
    }

    if (!tokenData.refresh_token) {
      return redirectWithStatus(
        "error",
        "Google tidak mengirim refresh token. Coba lagi dan pastikan mencabut akses lama di myaccount.google.com/permissions sebelum mengulang."
      );
    }

    let connectedEmail: string | null = null;
    try {
      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const userInfo = await userInfoRes.json();
      connectedEmail = userInfo.email || null;
    } catch (_e) {
      // non-fatal
    }

    const { error: upsertErr } = await adminClient
      .from("google_drive_settings")
      .upsert(
        {
          clinic_id: stateRow.clinic_id,
          refresh_token: tokenData.refresh_token,
          connected_email: connectedEmail,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "clinic_id" }
      );

    if (upsertErr) {
      return redirectWithStatus("error", upsertErr.message);
    }

    return redirectWithStatus("success");
  } catch (error) {
    console.error("google-drive-oauth-callback error:", error);
    return redirectWithStatus("error", error instanceof Error ? error.message : "Unknown error");
  }
});
