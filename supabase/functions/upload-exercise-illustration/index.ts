import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const token = authHeader.slice(7);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) {
      return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const { data: profile, error: profileError } = await admin
      .from("users").select("role,is_active").eq("id", authData.user.id).maybeSingle();
    if (profileError || !profile || profile.is_active === false || !["owner", "admin", "super_admin"].includes(profile.role)) {
      return new Response(JSON.stringify({ error: "Only active clinic admins can upload exercise illustrations" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const body = await req.json();
    const exerciseId = String(body.exercise_id ?? "");
    const mimeType = String(body.content_type ?? "");
    const base64 = String(body.image_base64 ?? "");
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!/^[A-Za-z0-9_-]{2,32}$/.test(exerciseId) || !allowed.includes(mimeType) || !base64) {
      return new Response(JSON.stringify({ error: "Invalid exercise_id, content_type, or image_base64" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const { data: exercise, error: exerciseError } = await admin.from("plan_exercises").select("id").eq("id", exerciseId).maybeSingle();
    if (exerciseError || !exercise) {
      return new Response(JSON.stringify({ error: "Exercise not found" }), { status: 404, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const raw = base64.replace(/^data:image\/(png|jpeg|webp);base64,/, "");
    const binary = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
    if (binary.byteLength < 1 || binary.byteLength > 5 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: "Image must be between 1 byte and 5 MB" }), { status: 413, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const ext = mimeType === "image/jpeg" ? "jpg" : mimeType.split("/")[1];
    const storagePath = `${exerciseId}/steps.${ext}`;
    const { error: uploadError } = await admin.storage.from("exercise-illustrations").upload(storagePath, binary, {
      contentType: mimeType, upsert: true, cacheControl: "3600"
    });
    if (uploadError) throw uploadError;

    const { error: rowError } = await admin.from("exercise_illustrations").upsert({
      exercise_id: exerciseId,
      storage_path: storagePath,
      size_bytes: binary.byteLength,
      uploaded_by: authData.user.id,
      uploader_name: profile.role,
      updated_at: new Date().toISOString()
    }, { onConflict: "exercise_id" });
    if (rowError) throw rowError;

    return new Response(JSON.stringify({ ok: true, exercise_id: exerciseId, bucket: "exercise-illustrations", storage_path: storagePath, size_bytes: binary.byteLength }), {
      status: 200, headers: { ...cors, "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Upload failed" }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" }
    });
  }
});
