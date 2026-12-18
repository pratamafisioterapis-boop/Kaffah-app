// Aksi admin untuk antrean publikasi Instagram: list, create, approve, reject, cancel, resubmit.
// Dipanggil dari dasbor dengan sesi pengguna (JWT). Hanya Owner/Admin klinik yang boleh.
// Penerbitan sendiri dilakukan fungsi ig-publish (terjadwal), bukan di sini.
// Deploy dengan verify_jwt = false; JWT diperiksa manual di bawah.

import { createClient } from "npm:@supabase/supabase-js@2";
import { validatePublishItem, nextStatus, IG_PUBLISH_TYPES, type IgQueueAction, type PublishItem } from "../_shared/ig_publish.ts";

const MANAGE_ROLES = ["owner", "admin", "clinic_admin", "super_admin"];
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ACTIONS: IgQueueAction[] = ["approve", "reject", "cancel", "resubmit"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Missing Authorization header" }, 401);
  const callerClient = createClient(URL_, SRV, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: callerData, error: callerErr } = await callerClient.auth.getUser(authHeader.slice(7));
  if (callerErr || !callerData?.user) return json({ error: "Invalid session" }, 401);

  const db = createClient(URL_, SRV, { auth: { persistSession: false } });
  const { data: profile } = await db.from("users").select("role, clinic_id").eq("id", callerData.user.id).single();
  if (!profile || !MANAGE_ROLES.includes(profile.role)) {
    return json({ error: "Forbidden: hanya Owner/Admin yang dapat mengelola publikasi Instagram" }, 403);
  }
  const clinicId = profile.clinic_id as string;
  const who = callerData.user.email || callerData.user.id;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Body JSON tidak valid" }, 400); }
  const action = String(body?.action || "");

  if (action === "list") {
    const { data, error } = await db.from("ig_publish_queue")
      .select("id, media_type, media_url, caption, status, scheduled_at, approved_by, approved_at, ig_media_id, last_error, published_at, created_at")
      .eq("clinic_id", clinicId).order("created_at", { ascending: false }).limit(50);
    if (error) return json({ error: error.message }, 500);
    return json({ items: data || [] });
  }

  if (action === "create") {
    const mediaType = String(body?.media_type || "");
    const mediaUrl = String(body?.media_url || "").trim();
    const caption = String(body?.caption || "");
    if (!IG_PUBLISH_TYPES.includes(mediaType as any)) return json({ error: "Jenis media harus FEED, REELS, atau STORIES" }, 400);
    if (!/^https:\/\//.test(mediaUrl)) return json({ error: "URL media harus https publik" }, 400);
    let scheduledAt: string | null = null;
    if (body?.scheduled_at) {
      const d = new Date(body.scheduled_at);
      if (isNaN(d.getTime())) return json({ error: "Waktu jadwal tidak valid" }, 400);
      scheduledAt = d.toISOString();
    }
    const probe: PublishItem = { id: "new", clinic_id: clinicId, media_type: mediaType as any, media_url: mediaUrl, caption, status: "approved" };
    const bad = validatePublishItem(probe);
    if (bad && !bad.startsWith("status ")) return json({ error: bad }, 400);
    const { data, error } = await db.from("ig_publish_queue").insert({
      clinic_id: clinicId, media_type: mediaType, media_url: mediaUrl, caption, status: "draft",
      scheduled_at: scheduledAt, created_by: who,
    }).select("id, status").single();
    if (error) return json({ error: error.message }, 500);
    return json({ item: data });
  }

  if (ACTIONS.includes(action as IgQueueAction) || action === "submit") {
    const id = String(body?.id || "");
    if (!id) return json({ error: "id wajib" }, 400);
    const { data: row } = await db.from("ig_publish_queue").select("*").eq("id", id).eq("clinic_id", clinicId).maybeSingle();
    if (!row) return json({ error: "Item tidak ditemukan" }, 404);
    const to = nextStatus(row.status, action as IgQueueAction);
    if (!to) return json({ error: `Aksi ${action} tidak berlaku untuk status ${row.status}` }, 409);

    if (to === "approved") {
      const bad = validatePublishItem({ ...row, status: "approved" });
      if (bad) return json({ error: bad }, 400);
    }
    const patch: Record<string, unknown> = { status: to, updated_at: new Date().toISOString(), last_error: null };
    if (to === "approved") { patch.approved_by = who; patch.approved_at = new Date().toISOString(); }
    // Syarat tambahan agar tidak menimpa baris yang sedang diterbitkan oleh penerbit.
    const { data: updated, error } = await db.from("ig_publish_queue").update(patch)
      .eq("id", id).eq("clinic_id", clinicId).eq("status", row.status).select("id, status").maybeSingle();
    if (error) return json({ error: error.message }, 500);
    if (!updated) return json({ error: "Status sudah berubah, muat ulang daftar" }, 409);
    return json({ item: updated });
  }

  return json({ error: "Aksi tidak dikenal" }, 400);
});
