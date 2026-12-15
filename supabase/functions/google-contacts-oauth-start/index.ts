// Hubungkan akun Google Kontak klinik (khusus klinik Kaffah) untuk sinkron kontak pasien.
// Deploy dengan verify_jwt = true. Hanya owner/super_admin klinik Kaffah.
//
// Body JSON:
//   { action: "start" }       -> { url }  (alamat persetujuan Google)
//   { action: "status" }      -> { connected, email, enabled, connected_at, pending, failed, last_synced_at }
//   { action: "set_enabled", enabled } -> sinkron dijeda / dilanjutkan
//   { action: "disconnect" }  -> hapus token (kontak yang sudah ada di Google tidak dihapus)
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Sinkron kontak hanya untuk klinik Kaffah Physiotherapy (permintaan Pak Adi, 15 Des 2026).
const KAFFAH_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a";

const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
const REDIRECT_URI = `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-contacts-oauth-callback`;
const SCOPES = [
  "https://www.googleapis.com/auth/contacts",
  "https://www.googleapis.com/auth/userinfo.email",
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing Authorization header" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceRoleKey);
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    const { data: callerData, error: callerErr } = await admin.auth.getUser(jwt);
    if (callerErr || !callerData?.user) return json({ error: "Invalid session" }, 401);

    const { data: profile } = await admin
      .from("users")
      .select("role, clinic_id")
      .eq("id", callerData.user.id)
      .single();
    if (!profile || !["owner", "super_admin"].includes(profile.role)) {
      return json({ error: "Hanya Owner yang bisa mengatur Google Kontak" }, 403);
    }
    if (profile.clinic_id !== KAFFAH_CLINIC_ID) {
      return json({ error: "Sinkron Google Kontak hanya tersedia untuk klinik Kaffah Physiotherapy" }, 403);
    }
    const clinicId = profile.clinic_id as string;

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "status");

    if (action === "status") {
      const { data: s } = await admin
        .from("google_contacts_settings")
        .select("connected_email, enabled, connected_at")
        .eq("clinic_id", clinicId)
        .maybeSingle();
      const { count: pending } = await admin
        .from("google_contact_sync_queue")
        .select("id", { count: "exact", head: true })
        .eq("clinic_id", clinicId)
        .is("done_at", null)
        .lt("attempts", 5);
      const { count: failed } = await admin
        .from("google_contact_sync_queue")
        .select("id", { count: "exact", head: true })
        .eq("clinic_id", clinicId)
        .is("done_at", null)
        .gte("attempts", 5);
      const { data: last } = await admin
        .from("google_contact_links")
        .select("synced_at")
        .eq("clinic_id", clinicId)
        .order("synced_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return json({
        connected: !!s,
        email: s?.connected_email ?? null,
        enabled: s?.enabled ?? false,
        connected_at: s?.connected_at ?? null,
        pending: pending ?? 0,
        failed: failed ?? 0,
        last_synced_at: last?.synced_at ?? null,
      });
    }

    if (action === "set_enabled") {
      const { error } = await admin
        .from("google_contacts_settings")
        .update({ enabled: !!body?.enabled, updated_at: new Date().toISOString() })
        .eq("clinic_id", clinicId);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    if (action === "disconnect") {
      const { data: s } = await admin
        .from("google_contacts_settings")
        .select("refresh_token")
        .eq("clinic_id", clinicId)
        .maybeSingle();
      if (s?.refresh_token) {
        // Cabut izin di Google juga; kalau gagal, token tetap dihapus dari database.
        await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(s.refresh_token)}`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        }).catch(() => null);
      }
      const { error } = await admin.from("google_contacts_settings").delete().eq("clinic_id", clinicId);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    if (action === "start") {
      if (!CLIENT_ID) return json({ error: "GOOGLE_OAUTH_CLIENT_ID belum diset di secrets Supabase" }, 400);
      // Bersihkan state lama (lebih dari 1 jam).
      await admin
        .from("google_contacts_oauth_states")
        .delete()
        .lt("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
      const state = crypto.randomUUID();
      const { error: stateErr } = await admin
        .from("google_contacts_oauth_states")
        .insert({ state, clinic_id: clinicId, created_by: callerData.user.id });
      if (stateErr) return json({ error: stateErr.message }, 500);

      const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      authUrl.searchParams.set("client_id", CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", SCOPES.join(" "));
      authUrl.searchParams.set("access_type", "offline");
      authUrl.searchParams.set("prompt", "consent");
      authUrl.searchParams.set("include_granted_scopes", "false");
      authUrl.searchParams.set("state", state);
      return json({ url: authUrl.toString() });
    }

    return json({ error: `Aksi tidak dikenal: ${action}` }, 400);
  } catch (error) {
    console.error("google-contacts-oauth-start error:", error);
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});
