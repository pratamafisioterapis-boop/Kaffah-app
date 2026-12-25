import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

// Same OAuth mechanism as therapist-drive-upload: files live in the clinic
// Owner's personal Google Drive (via refresh token), not a service account.
const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
const CLIENT_SECRET = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");

const MANAGE_ROLES = ["owner", "admin", "clinic_admin", "super_admin"];

async function getAccessTokenFromRefreshToken(refreshToken: string) {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new Error("Kredensial OAuth (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET) belum diset di secrets Supabase");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (data.error) {
    throw new Error(`Gagal refresh token Google: ${data.error_description || data.error}`);
  }
  return data.access_token as string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerClient = createClient(supabaseUrl, serviceRoleKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const jwt = authHeader.replace("Bearer ", "");
    const { data: callerData, error: callerErr } = await callerClient.auth.getUser(jwt);
    if (callerErr || !callerData?.user) {
      return new Response(JSON.stringify({ error: "Invalid session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: profile, error: profileErr } = await adminClient
      .from("users")
      .select("role, clinic_id")
      .eq("id", callerData.user.id)
      .single();

    if (profileErr || !profile || !MANAGE_ROLES.includes(profile.role)) {
      return new Response(JSON.stringify({ error: "Forbidden: hanya Owner/Admin yang dapat mengelola Media" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: driveSettings } = await adminClient
      .from("google_drive_settings")
      .select("folder_id, refresh_token")
      .eq("clinic_id", profile.clinic_id)
      .maybeSingle();

    const url = new URL(req.url);
    const action = url.searchParams.get("action");

    // DELETE /?action=delete&id=<media_asset_id> -> hapus file di Drive + record DB.
    if (req.method === "DELETE" || action === "delete") {
      let assetId = url.searchParams.get("id");
      if (!assetId && req.method === "DELETE") {
        try {
          const body = await req.json();
          assetId = body?.id || null;
        } catch (_e) {
          // no body
        }
      }

      if (!assetId) {
        return new Response(JSON.stringify({ error: "id media wajib diisi" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: assetRow, error: assetErr } = await adminClient
        .from("media_assets")
        .select("id, clinic_id, file_path, storage_provider")
        .eq("id", assetId)
        .maybeSingle();

      if (assetErr || !assetRow || assetRow.clinic_id !== profile.clinic_id) {
        return new Response(JSON.stringify({ error: "Media tidak ditemukan" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (assetRow.storage_provider === "google_drive" && driveSettings?.refresh_token && assetRow.file_path) {
        try {
          const accessToken = await getAccessTokenFromRefreshToken(driveSettings.refresh_token);
          await fetch(
            `https://www.googleapis.com/drive/v3/files/${assetRow.file_path}?supportsAllDrives=true`,
            { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } }
          );
        } catch (driveErr) {
          console.error("Gagal menghapus file Media di Drive (lanjut hapus record):", driveErr);
        }
      }

      const { error: deleteDbErr } = await adminClient.from("media_assets").delete().eq("id", assetId);
      if (deleteDbErr) {
        return new Response(JSON.stringify({ error: deleteDbErr.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Upload path
    if (!driveSettings?.refresh_token) {
      return new Response(JSON.stringify({ error: "Google Drive belum terhubung. Hubungkan akun Google Drive di tab Google Drive terlebih dahulu." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!driveSettings?.folder_id) {
      return new Response(JSON.stringify({ error: "Folder Google Drive belum diatur. Atur folder tujuan di tab Google Drive terlebih dahulu." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const category = (formData.get("category") as string | null) || "umum";

    if (!file) {
      return new Response(JSON.stringify({ error: "File wajib diisi" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const filename = `Media - ${category} - ${file.name}`;
    const mimeType = file.type || "application/octet-stream";

    const accessToken = await getAccessTokenFromRefreshToken(driveSettings.refresh_token);

    const boundary = "clinic_media_drive_upload_boundary";
    const metadata = { name: filename, parents: [driveSettings.folder_id], mimeType };

    let bodyStr = `--${boundary}\r\n`;
    bodyStr += `Content-Type: application/json; charset=UTF-8\r\n\r\n`;
    bodyStr += `${JSON.stringify(metadata)}\r\n`;
    bodyStr += `--${boundary}\r\n`;
    bodyStr += `Content-Type: ${mimeType}\r\n\r\n`;

    const fileBuffer = await file.arrayBuffer();
    const prePart = new TextEncoder().encode(bodyStr);
    const filePart = new Uint8Array(fileBuffer);
    const postPart = new TextEncoder().encode(`\r\n--${boundary}--`);

    const combinedBody = new Uint8Array(prePart.length + filePart.length + postPart.length);
    combinedBody.set(prePart);
    combinedBody.set(filePart, prePart.length);
    combinedBody.set(postPart, prePart.length + filePart.length);

    const uploadRes = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body: combinedBody,
      }
    );

    const uploadData = await uploadRes.json();
    if (uploadData.error) {
      throw new Error(uploadData.error.message || JSON.stringify(uploadData.error));
    }
    const fileId = uploadData.id;

    // Media assets (logo/header/footer/promo) are rendered as <img> tags across
    // the app, so the file must be publicly viewable — unlike therapist content
    // uploads which stay private to the Owner's Drive account.
    await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions?supportsAllDrives=true`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ role: "reader", type: "anyone" }),
    });

    const directViewUrl = `https://drive.google.com/uc?export=view&id=${fileId}`;

    const { data: assetData, error: dbError } = await adminClient
      .from("media_assets")
      .insert([{
        name: file.name,
        category,
        file_path: fileId,
        file_url: directViewUrl,
        file_size: file.size,
        mime_type: mimeType,
        uploaded_by: callerData.user.id,
        clinic_id: profile.clinic_id,
        storage_provider: "google_drive",
      }])
      .select()
      .single();

    if (dbError) {
      return new Response(JSON.stringify({ error: dbError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, data: assetData }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("clinic-media-drive-upload error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
