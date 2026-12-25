// Callback "Data Deletion Request URL" untuk aplikasi Meta (wajib untuk izin pesan Instagram).
// POST (form) signed_request dari Meta → verifikasi tanda tangan dengan IG_APP_SECRET → hapus percakapan
// Instagram milik pengguna itu → balas JSON { url, confirmation_code } sesuai format Meta.
// Deploy dengan verify_jwt = false (Meta tidak membawa JWT Supabase).

import { createClient } from "npm:@supabase/supabase-js@2";
import { igClinicId } from "../_shared/instagram.ts";
import { confirmationCode, deleteIgUserData, parseSignedRequest } from "../_shared/ig_deletion.ts";

const STATUS_URL = Deno.env.get("IG_DELETION_STATUS_URL") || "";

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const form = await req.formData().catch(() => null);
  const signed = String(form?.get("signed_request") || "");
  const payload = await parseSignedRequest(signed, Deno.env.get("IG_APP_SECRET") || Deno.env.get("META_APP_SECRET") || "");
  if (!payload) return new Response("Invalid signed_request", { status: 400 });

  const code = confirmationCode();
  try {
    const n = await deleteIgUserData(admin(), igClinicId(), payload.user_id);
    console.log(`[ig-data-deletion] kode=${code} percakapan_dihapus=${n}`);
  } catch (e) {
    // Tetap balas dengan kode agar Meta punya bukti; kegagalan dicatat untuk ditindaklanjuti manual.
    console.error(`[ig-data-deletion] gagal kode=${code}`, e);
  }
  const url = STATUS_URL ? `${STATUS_URL}${STATUS_URL.includes("?") ? "&" : "?"}code=${code}` : "";
  return new Response(JSON.stringify({ url, confirmation_code: code }), {
    status: 200, headers: { "Content-Type": "application/json; charset=utf-8" },
  });
});
