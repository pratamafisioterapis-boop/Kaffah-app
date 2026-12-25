import { createClient } from "npm:@supabase/supabase-js@2";
import { create as createJWT, getNumericDate } from "https://deno.land/x/djwt@v2.9.1/mod.ts";

// Edge Function khusus upload foto KTP ke Google Drive.
// Menggunakan kredensial Google TERPISAH khusus modul Pemilih (bukan kredensial invoice lama).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PRIVATE_KEY_PEM = Deno.env.get("GOOGLE_PEMILIH_PRIVATE_KEY")?.replace(/\\n/g, "\n");
const CLIENT_EMAIL = Deno.env.get("GOOGLE_PEMILIH_CLIENT_EMAIL");
const FOLDER_ID = Deno.env.get("GOOGLE_FOLDER_ID_PEMILIH");
const SHARE_WITH_EMAIL = Deno.env.get("GOOGLE_SHARE_WITH_EMAIL"); // opsional

// PENTING: drive.file TIDAK cukup untuk folder yang di-share manual lewat menu Share di Drive UI.
// Scope itu hanya berlaku untuk file yang dibuat/dibuka sendiri oleh service account via API.
// Untuk folder yang di-share manual, wajib pakai scope penuh "drive".
const SCOPES = ["https://www.googleapis.com/auth/drive"];


// --- Guard: hanya anggota modul Pemilih (admin / relawan aktif / DPC aktif) ---
async function requirePemilihMember(req: Request): Promise<{ userId: string } | Response> {
  const authHeader = req.headers.get("Authorization") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const jsonErr = (error: string, status: number) =>
    new Response(JSON.stringify({ error }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  const caller = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userError } = await caller.auth.getUser();
  if (userError || !userData?.user) return jsonErr("Tidak terautentikasi", 401);
  const uid = userData.user.id;

  const admin = createClient(supabaseUrl, serviceKey);
  const [a, r, d] = await Promise.all([
    admin.from("pemilih_admins").select("user_id").eq("user_id", uid).maybeSingle(),
    admin.from("pemilih_relawan").select("user_id").eq("user_id", uid).eq("is_active", true).maybeSingle(),
    admin.from("pemilih_dpc").select("user_id").eq("user_id", uid).eq("is_active", true).maybeSingle(),
  ]);
  if (a.error || r.error || d.error) {
    console.error("cek keanggotaan pemilih gagal:", a.error || r.error || d.error);
    return jsonErr("Gagal memverifikasi keanggotaan", 500);
  }
  if (!a.data && !r.data && !d.data) return jsonErr("Akses ditolak: bukan anggota modul Pemilih", 403);
  return { userId: uid };
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

// Import PEM (PKCS8) menjadi CryptoKey yang bisa dipakai djwt untuk sign RS256.
async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const pemContents = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const binaryDer = Uint8Array.from(atob(pemContents), (c) => c.charCodeAt(0));
  return await crypto.subtle.importKey(
    "pkcs8",
    binaryDer.buffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

async function getAccessToken() {
  if (!PRIVATE_KEY_PEM || !CLIENT_EMAIL) {
    throw new Error("Kredensial Google Pemilih (GOOGLE_PEMILIH_PRIVATE_KEY / GOOGLE_PEMILIH_CLIENT_EMAIL) belum diset");
  }

  const cryptoKey = await importPrivateKey(PRIVATE_KEY_PEM);

  const iat = getNumericDate(0);
  const exp = getNumericDate(3600);
  const payload = {
    iss: CLIENT_EMAIL,
    sub: CLIENT_EMAIL,
    aud: "https://oauth2.googleapis.com/token",
    exp,
    iat,
    scope: SCOPES.join(" "),
  };

  const jwt = await createJWT({ alg: "RS256", typ: "JWT" }, payload, cryptoKey);

  const params = new URLSearchParams();
  params.append("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer");
  params.append("assertion", jwt);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error_description || data.error);
  return data.access_token;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const guard = await requirePemilihMember(req);
    if (guard instanceof Response) return guard;

    if (!FOLDER_ID) {
      throw new Error("GOOGLE_FOLDER_ID_PEMILIH belum diset di secrets Supabase");
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const filename = formData.get("filename") as string | null;

    if (!file || !filename) {
      throw new Error("File dan filename wajib diisi");
    }

    if (file.size > MAX_FILE_BYTES) {
      return new Response(JSON.stringify({ error: "Ukuran file terlalu besar (maks 10 MB)" }), {
        status: 413,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const mimeType = file.type || "image/jpeg";
    if (!mimeType.startsWith("image/")) {
      return new Response(JSON.stringify({ error: "Hanya file gambar yang diizinkan" }), {
        status: 415,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const accessToken = await getAccessToken();

    const boundary = "pemilih_ktp_boundary";
    const metadata = {
      name: filename,
      parents: [FOLDER_ID],
      mimeType,
    };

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

    const uploadRes = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: combinedBody,
    });

    const uploadData = await uploadRes.json();
    if (uploadData.error) throw new Error(JSON.stringify(uploadData.error));

    const fileId = uploadData.id;

    if (SHARE_WITH_EMAIL) {
      await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions?supportsAllDrives=true`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          role: "reader",
          type: "user",
          emailAddress: SHARE_WITH_EMAIL,
        }),
      });
    }

    const getFileRes = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=webViewLink&supportsAllDrives=true`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const fileDetails = await getFileRes.json();

    return new Response(
      JSON.stringify({ success: true, webViewLink: fileDetails.webViewLink, fileId }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("pemilih-upload-ktp-drive error:", error, error?.stack);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
