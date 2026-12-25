// Penerbit antrean Instagram (Feed, Reels, Story). Dipanggil terjadwal (pg_cron) dengan header
// x-publish-secret = IG_PUBLISH_SECRET. Hanya mengambil baris berstatus 'approved' yang sudah waktunya.
// Deploy dengan verify_jwt = false. Jangan dijadwalkan sebelum izin instagram_content_publish disetujui Meta.

import { createClient } from "npm:@supabase/supabase-js@2";
import { igClinicId, igToken } from "../_shared/instagram.ts";
import { publishOne, type PublishItem } from "../_shared/ig_publish.ts";

const BATCH = 3;

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("IG_PUBLISH_SECRET") || "";
  if (!secret || req.headers.get("x-publish-secret") !== secret) {
    return new Response("Forbidden", { status: 403 });
  }

  const db = admin();
  const clinicId = igClinicId();
  const nowIso = new Date().toISOString();
  const { data: due, error } = await db.from("ig_publish_queue")
    .select("id, clinic_id, media_type, media_url, caption, status")
    .eq("clinic_id", clinicId)
    .eq("status", "approved")
    .or(`scheduled_at.is.null,scheduled_at.lte.${nowIso}`)
    .order("scheduled_at", { ascending: true, nullsFirst: true })
    .limit(BATCH);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const token = await igToken(db, clinicId);
  const { data: acc } = await db.from("ig_accounts").select("ig_user_id").eq("clinic_id", clinicId).maybeSingle();
  if (!token || !acc?.ig_user_id) return Response.json({ error: "token atau akun Instagram belum diatur" }, { status: 500 });

  const results: unknown[] = [];
  for (const row of (due || []) as PublishItem[]) {
    // Klaim baris dulu agar pemanggilan berulang tidak menerbitkan dua kali.
    const { data: claimed } = await db.from("ig_publish_queue")
      .update({ status: "publishing", updated_at: nowIso })
      .eq("id", row.id).eq("status", "approved").select("id");
    if (!claimed?.length) continue;
    const r = await publishOne(db, token, acc.ig_user_id, row);
    results.push({ id: row.id, ...r });
  }
  return Response.json({ processed: results.length, results });
});
