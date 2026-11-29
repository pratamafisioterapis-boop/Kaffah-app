import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
const CLIENT_SECRET = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");

const ALLOWED_ROLES = ["therapist", "physiotherapist", "owner", "admin", "clinic_admin", "super_admin"];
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

function sanitizeLabelForFilename(label: string) {
  return label.replace(/[\\/:*?"<>|]/g, "").trim();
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
      .select("role, clinic_id, full_name")
      .eq("id", callerData.user.id)
      .single();

    if (profileErr || !profile) {
      return new Response(JSON.stringify({ error: "Profil pengguna tidak ditemukan" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!ALLOWED_ROLES.includes(profile.role)) {
      return new Response(JSON.stringify({ error: "Forbidden: role Anda tidak diizinkan mengunggah ke Drive" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const url = new URL(req.url);
    const action = url.searchParams.get("action");

    const { data: driveSettings } = await adminClient
      .from("google_drive_settings")
      .select("folder_id, folder_name, refresh_token, connected_email")
      .eq("clinic_id", profile.clinic_id)
      .maybeSingle();

    if (req.method === "GET" || action === "info") {
      return new Response(
        JSON.stringify({
          connected: !!driveSettings?.refresh_token,
          connectedEmail: driveSettings?.connected_email || null,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (req.method === "DELETE" || action === "delete") {
      if (!MANAGE_ROLES.includes(profile.role)) {
        return new Response(JSON.stringify({ error: "Forbidden: hanya Owner/Admin yang dapat menghapus file terapis" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let uploadId = url.searchParams.get("id");
      if (!uploadId && req.method === "DELETE") {
        try {
          const body = await req.json();
          uploadId = body?.id || null;
        } catch (_e) {
          // no body, ignore
        }
      }

      if (!uploadId) {
        return new Response(JSON.stringify({ error: "id upload wajib diisi" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: uploadRow, error: uploadErr } = await adminClient
        .from("therapist_drive_uploads")
        .select("id, clinic_id, drive_file_id")
        .eq("id", uploadId)
        .maybeSingle();

      if (uploadErr || !uploadRow || uploadRow.clinic_id !== profile.clinic_id) {
        return new Response(JSON.stringify({ error: "File tidak ditemukan" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (driveSettings?.refresh_token && uploadRow.drive_file_id) {
        try {
          const accessToken = await getAccessTokenFromRefreshToken(driveSettings.refresh_token);
          await fetch(
            `https://www.googleapis.com/drive/v3/files/${uploadRow.drive_file_id}?supportsAllDrives=true`,
            { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } }
          );
        } catch (driveErr) {
          console.error("Gagal menghapus file di Drive (lanjut hapus record):", driveErr);
        }
      }

      const { error: deleteDbErr } = await adminClient
        .from("therapist_drive_uploads")
        .delete()
        .eq("id", uploadId);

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

    if (!driveSettings?.refresh_token) {
      return new Response(JSON.stringify({ error: "Owner belum menghubungkan akun Google Drive. Hubungi Owner untuk menghubungkan di menu Pengaturan." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!driveSettings?.folder_id) {
      return new Response(JSON.stringify({ error: "Folder Google Drive belum diatur oleh Owner. Hubungi Owner untuk mengatur folder tujuan di menu Pengaturan." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const label = ((formData.get("label") as string | null) || "").trim();

    if (!file) {
      return new Response(JSON.stringify({ error: "File wajib diisi" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!label) {
      return new Response(JSON.stringify({ error: "Keterangan wajib diisi" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const originalExt = (file.name.match(/\.[^./\\]+$/) || [""])[0];
    const sanitizedLabel = sanitizeLabelForFilename(label) || "Konten";
    const filename = `${sanitizedLabel}${originalExt}`;
    const mimeType = file.type || "application/octet-stream";

    const accessToken = await getAccessTokenFromRefreshToken(driveSettings.refresh_token);

    const boundary = "therapist_drive_upload_boundary";
    const metadata = {
      name: filename,
      parents: [driveSettings.folder_id],
      mimeType,
    };

    const preamble = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`;
    const epilogue = `\r\n--${boundary}--`;

    // Bangun body dari Blob berisi potongan [preamble, file, epilogue] alih-alih
    // memuat seluruh file ke ArrayBuffer lalu menyalinnya lagi ke buffer gabungan
    // (dua kali pemakaian memori file). Blob menyimpan referensi ke bagian-bagian
    // itu dan baru dibaca sebagai stream saat fetch benar-benar mengirimnya,
    // sehingga file besar tidak menyebabkan Edge Function kehabisan memori.
    const multipartBody = new Blob([preamble, file, epilogue]);

    const uploadRes = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );

    const uploadData = await uploadRes.json();
    if (uploadData.error) {
      throw new Error(uploadData.error.message || JSON.stringify(uploadData.error));
    }

    const fileId = uploadData.id;

    const getFileRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?fields=webViewLink&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const fileDetails = await getFileRes.json();

    await adminClient.from("therapist_drive_uploads").insert({
      clinic_id: profile.clinic_id,
      therapist_id: callerData.user.id,
      file_name: filename,
      label,
      drive_file_id: fileId,
      web_view_link: fileDetails.webViewLink || null,
      mime_type: mimeType,
    });

    return new Response(
      JSON.stringify({ success: true, fileId, webViewLink: fileDetails.webViewLink || null, fileName: filename }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("therapist-drive-upload error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
