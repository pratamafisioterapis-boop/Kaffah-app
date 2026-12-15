// Sinkron kontak pasien ke Google Kontak klinik (khusus klinik Kaffah).
// Deploy dengan verify_jwt = false; autentikasi di kode:
//   - trigger/cron database: header x-cron-token (tabel wa_ai_cron_secret) atau bearer service role
//       body {}                      -> proses antrean google_contact_sync_queue
//   - owner/super_admin klinik Kaffah (JWT), untuk uji satu pasien:
//       body { action: "preview", patient_id }  -> nama yang akan dipakai, tanpa menulis ke Google
//       body { action: "sync_patient", patient_id } -> sinkron nomor pasien itu sekarang
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { type ContactPatient, normalizePhone } from "../_shared/google_contact_name.ts";
import {
  GoogleApiError,
  PeopleClient,
  refreshAccessToken,
  type SyncOutcome,
  syncPhone,
} from "../_shared/google_contacts_sync.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const KAFFAH_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a";
const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID") || "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET") || "";
const TIME_BUDGET_MS = 110_000;
const BATCH = 20;
const WRITE_GAP_MS = 1500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-token",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type Settings = { clinic_id: string; refresh_token: string; enabled: boolean };

async function clientFor(admin: SupabaseClient, clinicId: string): Promise<PeopleClient | null> {
  const { data: s } = await admin
    .from("google_contacts_settings")
    .select("clinic_id, refresh_token, enabled")
    .eq("clinic_id", clinicId)
    .maybeSingle<Settings>();
  if (!s || !s.enabled) return null;
  const token = await refreshAccessToken(s.refresh_token, CLIENT_ID, CLIENT_SECRET);
  return new PeopleClient(token);
}

async function patientsOn(admin: SupabaseClient, clinicId: string, phoneKey: string): Promise<ContactPatient[]> {
  const { data, error } = await admin.rpc("google_contact_patients", { p_clinic_id: clinicId, p_phone_key: phoneKey });
  if (error) throw new Error(`Data pasien gagal dibaca: ${error.message}`);
  return (data || []) as ContactPatient[];
}

async function linkFor(admin: SupabaseClient, clinicId: string, phoneKey: string): Promise<string | null> {
  const { data } = await admin
    .from("google_contact_links")
    .select("resource_name")
    .eq("clinic_id", clinicId)
    .eq("phone", phoneKey)
    .maybeSingle();
  return data?.resource_name ?? null;
}

async function saveLink(admin: SupabaseClient, clinicId: string, o: SyncOutcome) {
  const row: Record<string, unknown> = {
    clinic_id: clinicId,
    phone: o.phone,
    last_result: o.result,
    synced_at: new Date().toISOString(),
  };
  if (o.resource_name) row.resource_name = o.resource_name;
  if (o.contact_name && (o.result === "created" || o.result === "updated" || o.result === "unchanged")) {
    row.contact_name = o.contact_name;
  }
  await admin.from("google_contact_links").upsert(row, { onConflict: "clinic_id,phone" });
}

async function syncOne(admin: SupabaseClient, client: PeopleClient, clinicId: string, phoneKey: string, dryRun = false) {
  const patients = await patientsOn(admin, clinicId, phoneKey);
  const link = await linkFor(admin, clinicId, phoneKey);
  const o = await syncPhone(client, phoneKey, patients, link, dryRun);
  if (!dryRun) await saveLink(admin, clinicId, o);
  return o;
}

async function processQueue(admin: SupabaseClient) {
  const started = Date.now();
  const clients = new Map<string, PeopleClient | null>();
  const tally: Record<string, number> = {};
  let stop = false;
  while (!stop && Date.now() - started < TIME_BUDGET_MS) {
    const { data: jobs, error } = await admin.rpc("claim_google_contact_jobs", { p_limit: BATCH });
    if (error) throw new Error(`Antrean gagal diambil: ${error.message}`);
    if (!jobs?.length) break;
    for (const job of jobs as { id: number; clinic_id: string; phone_key: string; attempts: number }[]) {
      if (stop || Date.now() - started > TIME_BUDGET_MS) {
        // Belum sempat: lepas lagi tanpa menghitung sebagai percobaan gagal.
        const { error: e1 } = await admin.from("google_contact_sync_queue")
          .update({ claimed_at: null, attempts: Math.max(0, job.attempts - 1) })
          .eq("id", job.id);
        // Sudah ada antrean baru untuk nomor ini: yang ini ditutup, yang baru akan memprosesnya.
        if (e1) await admin.from("google_contact_sync_queue").update({ done_at: new Date().toISOString() }).eq("id", job.id);
        continue;
      }
      try {
        if (!clients.has(job.clinic_id)) {
          clients.set(job.clinic_id, job.clinic_id === KAFFAH_CLINIC_ID ? await clientFor(admin, job.clinic_id) : null);
        }
        const client = clients.get(job.clinic_id);
        if (!client) {
          await admin.from("google_contact_sync_queue")
            .update({ done_at: new Date().toISOString(), last_error: "Google Kontak belum terhubung / dijeda" })
            .eq("id", job.id);
          tally.not_connected = (tally.not_connected || 0) + 1;
          continue;
        }
        const o = await syncOne(admin, client, job.clinic_id, job.phone_key);
        await admin.from("google_contact_sync_queue")
          .update({ done_at: new Date().toISOString(), last_error: null })
          .eq("id", job.id);
        tally[o.result] = (tally[o.result] || 0) + 1;
        // Batas tulis Google Kontak per menit: beri jeda setelah tiap tulis.
        if (o.result === "created" || o.result === "updated") await sleep(WRITE_GAP_MS);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("[google-contacts-sync] gagal", job.phone_key.slice(0, 5) + "…", msg);
        // Lepas lagi supaya dicoba cron berikutnya (maks 5 kali). Kalau sudah ada antrean baru
        // untuk nomor yang sama, baris ini ditutup saja (yang baru akan memprosesnya).
        const { error: relErr } = await admin.from("google_contact_sync_queue")
          .update({ claimed_at: null, last_error: msg.slice(0, 500) })
          .eq("id", job.id);
        if (relErr) {
          await admin.from("google_contact_sync_queue")
            .update({ done_at: new Date().toISOString(), last_error: msg.slice(0, 500) })
            .eq("id", job.id);
        }
        tally.error = (tally.error || 0) + 1;
        // Token dicabut atau kena batas Google: berhenti, sisanya diambil cron berikutnya.
        if (msg.includes("hubungkan ulang") || (e instanceof GoogleApiError && e.status === 429)) {
          stop = true; // pekerjaan sisa di batch ini dilepas lagi di awal loop
        }
      }
    }
  }
  console.log("[google-contacts-sync] selesai", JSON.stringify(tally));
  return tally;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const body = await req.json().catch(() => ({}));

  try {
    // Jalur trigger/cron.
    const cronToken = req.headers.get("x-cron-token") || "";
    let isSystem = !!bearer && bearer === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!isSystem && cronToken) {
      const { data: sec } = await admin.from("wa_ai_cron_secret").select("token").limit(1).maybeSingle();
      isSystem = !!sec?.token && cronToken === sec.token;
      if (!isSystem) return json({ error: "Forbidden" }, 403);
    }
    if (isSystem && !body?.action) {
      const w = processQueue(admin);
      if (typeof EdgeRuntime !== "undefined") {
        EdgeRuntime.waitUntil(w.catch((e) => console.error("[google-contacts-sync] antrean gagal", e)));
        return json({ accepted: true }, 202);
      }
      return json({ done: await w });
    }

    // Jalur owner: uji satu pasien.
    if (!isSystem) {
      if (!bearer) return json({ error: "Missing Authorization header" }, 401);
      const { data: u, error: uErr } = await admin.auth.getUser(bearer);
      if (uErr || !u?.user) return json({ error: "Invalid session" }, 401);
      const { data: profile } = await admin.from("users").select("role, clinic_id").eq("id", u.user.id).single();
      if (!profile || !["owner", "super_admin"].includes(profile.role) || profile.clinic_id !== KAFFAH_CLINIC_ID) {
        return json({ error: "Forbidden" }, 403);
      }
    }

    const action = String(body?.action || "");
    if (action !== "preview" && action !== "sync_patient") return json({ error: "Aksi tidak dikenal" }, 400);
    const patientId = String(body?.patient_id || "");
    if (!patientId) return json({ error: "patient_id wajib" }, 400);

    const { data: pt } = await admin
      .from("patients")
      .select("id, clinic_id, phone")
      .eq("id", patientId)
      .maybeSingle();
    if (!pt || pt.clinic_id !== KAFFAH_CLINIC_ID) return json({ error: "Pasien Kaffah tidak ditemukan" }, 404);
    const phoneKey = normalizePhone(pt.phone);
    if (!phoneKey) return json({ error: "Nomor HP pasien tidak valid" }, 400);

    const client = await clientFor(admin, KAFFAH_CLINIC_ID);
    if (!client) return json({ error: "Google Kontak belum terhubung atau sedang dijeda" }, 400);
    const o = await syncOne(admin, client, KAFFAH_CLINIC_ID, phoneKey, action === "preview");
    return json({ outcome: o });
  } catch (e) {
    console.error("[google-contacts-sync] error", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
