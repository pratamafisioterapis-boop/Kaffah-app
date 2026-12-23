// Callback persetujuan Google untuk sinkron Google Kontak (khusus klinik Kaffah).
// Deploy dengan verify_jwt = false: dijaga oleh `state` sekali pakai dari google-contacts-oauth-start.
import { createClient } from "jsr:@supabase/supabase-js@2";

const KAFFAH_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a";
const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
const CLIENT_SECRET = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");
const REDIRECT_URI = `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-contacts-oauth-callback`;
const APP_SETTINGS_URL = "https://kaffahphysio.id/owner/settings";
const CONTACTS_SCOPE = "https://www.googleapis.com/auth/contacts";

function redirectWithStatus(status: string, message?: string) {
  const url = new URL(APP_SETTINGS_URL);
  url.searchParams.set("tab", "google_drive");
  url.searchParams.set("contacts_status", status);
  if (message) url.searchParams.set("contacts_message", message);
  return new Response(null, { status: 302, headers: { Location: url.toString() } });
}

Deno.serve(async (req: Request) => {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const oauthError = url.searchParams.get("error");

    // Alamat callback ini juga dipakai sambungan spreadsheet Jasa fisioterapi.
    if (state?.startsWith("jasa-")) {
      const tujuan = `${Deno.env.get("SUPABASE_URL")}/functions/v1/jasa-spreadsheet${url.search}`;
      return new Response(null, { status: 302, headers: { Location: tujuan } });
    }

    if (oauthError) return redirectWithStatus("error", oauthError === "access_denied" ? "Izin dibatalkan" : oauthError);
    if (!code || !state) return redirectWithStatus("error", "Missing code or state");
    if (!CLIENT_ID || !CLIENT_SECRET) return redirectWithStatus("error", "OAuth client belum dikonfigurasi");

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: stateRow } = await admin
      .from("google_contacts_oauth_states")
      .select("clinic_id, created_by, created_at")
      .eq("state", state)
      .maybeSingle();
    if (!stateRow) return redirectWithStatus("error", "State tidak valid atau kedaluwarsa");
    await admin.from("google_contacts_oauth_states").delete().eq("state", state);

    if (Date.now() - new Date(stateRow.created_at).getTime() > 10 * 60 * 1000) {
      return redirectWithStatus("error", "State kedaluwarsa, silakan coba lagi");
    }
    if (stateRow.clinic_id !== KAFFAH_CLINIC_ID) {
      return redirectWithStatus("error", "Sinkron Google Kontak hanya untuk klinik Kaffah Physiotherapy");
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
    if (tokenData.error) return redirectWithStatus("error", tokenData.error_description || tokenData.error);

    const granted = String(tokenData.scope || "").split(/\s+/);
    if (!granted.includes(CONTACTS_SCOPE)) {
      return redirectWithStatus("error", "Izin Kontak belum dicentang. Ulangi dan centang akses Google Kontak.");
    }
    if (!tokenData.refresh_token) {
      return redirectWithStatus(
        "error",
        "Google tidak mengirim refresh token. Cabut akses lama di myaccount.google.com/permissions lalu ulangi.",
      );
    }

    let connectedEmail: string | null = null;
    try {
      const r = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      connectedEmail = (await r.json()).email || null;
    } catch (_e) {
      // tidak wajib
    }

    const now = new Date().toISOString();
    const { error: upsertErr } = await admin.from("google_contacts_settings").upsert(
      {
        clinic_id: stateRow.clinic_id,
        refresh_token: tokenData.refresh_token,
        connected_email: connectedEmail,
        enabled: true,
        connected_by: stateRow.created_by,
        connected_at: now,
        updated_at: now,
      },
      { onConflict: "clinic_id" },
    );
    if (upsertErr) return redirectWithStatus("error", upsertErr.message);

    return redirectWithStatus("success");
  } catch (error) {
    console.error("google-contacts-oauth-callback error:", error);
    return redirectWithStatus("error", error instanceof Error ? error.message : "Unknown error");
  }
});
