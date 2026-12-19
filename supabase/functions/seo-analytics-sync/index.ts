// Tarik data Search Console (klik, tayang, CTR, posisi, kata kunci) dan GA4 (sesi, pengguna aktif, tayang halaman)
// untuk kaffahphysio.id, lalu simpan ke seo_daily_metrics dan seo_query_snapshots. Dasbor owner membacanya.
//
// Pemicu: cron harian (pg_cron, header x-internal-secret = TELEGRAM_INTERNAL_SECRET dari Vault).
// Hanya membaca dari Google. Tidak ada yang dikirim atau diubah di Google.
//
// Secrets: GA_GSC_SERVICE_ACCOUNT_JSON (JSON service account di project Google Cloud "Invoice kaffah"),
//          GSC_SITE_URL (mis. sc-domain:kaffahphysio.id), GA4_PROPERTY_ID (angka saja),
//          TELEGRAM_INTERNAL_SECRET (sama dengan fungsi internal lain), SEO_CLINIC_ID (opsional, default Kaffah).
// Deploy dengan verify_jwt = false (memeriksa x-internal-secret sendiri).

import { createClient } from "npm:@supabase/supabase-js@2";
import { parseServiceAccount, serviceAccountToken } from "../_shared/google_sa.ts";
import {
  ga4DailyBody,
  GA4_SCOPE,
  GSC_SCOPE,
  gscDailyBody,
  gscQueryBody,
  mergeDaily,
  parseGa4Daily,
  parseGscDaily,
  parseGscQueries,
  window,
} from "../_shared/seo_analytics.ts";

const DEFAULT_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a"; // Kaffah
const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET") ?? "";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function postJson(url: string, token: string, body: unknown): Promise<any> {
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${String(j?.error?.message ?? JSON.stringify(j)).slice(0, 300)}`);
  return j;
}

export async function syncSeo(now = new Date()) {
  const siteUrl = Deno.env.get("GSC_SITE_URL") ?? "";
  const propertyId = (Deno.env.get("GA4_PROPERTY_ID") ?? "").replace(/^properties\//, "");
  if (!siteUrl) throw new Error("Secret GSC_SITE_URL belum diatur");
  if (!propertyId) throw new Error("Secret GA4_PROPERTY_ID belum diatur");

  const sa = parseServiceAccount(Deno.env.get("GA_GSC_SERVICE_ACCOUNT_JSON"));
  const token = await serviceAccountToken(sa, [GSC_SCOPE, GA4_SCOPE]);
  const errors: string[] = [];

  // Search Console: harian (jendela 28 hari, data berakhir 3 hari lalu) dan kata kunci teratas.
  const gscRange = window(now, 3);
  const gscUrl = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
  let gscDaily: any[] = [];
  let queries: any[] = [];
  try {
    gscDaily = parseGscDaily(await postJson(gscUrl, token, gscDailyBody(gscRange)));
  } catch (e) { errors.push(`GSC harian: ${(e as Error).message}`); }
  try {
    queries = parseGscQueries(await postJson(gscUrl, token, gscQueryBody(gscRange)));
  } catch (e) { errors.push(`GSC kata kunci: ${(e as Error).message}`); }

  // GA4: harian, jendela 28 hari sampai hari ini.
  const gaRange = window(now, 0);
  let gaDaily: any[] = [];
  try {
    gaDaily = parseGa4Daily(await postJson(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`, token, ga4DailyBody(gaRange)));
  } catch (e) { errors.push(`GA4: ${(e as Error).message}`); }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const clinicId = Deno.env.get("SEO_CLINIC_ID") || DEFAULT_CLINIC_ID;
  const merged = mergeDaily(gscDaily, gaDaily);
  if (merged.length) {
    const rows = merged.map((r) => ({ clinic_id: clinicId, ...r, synced_at: now.toISOString() }));
    const { error } = await db.from("seo_daily_metrics").upsert(rows, { onConflict: "clinic_id,metric_date" });
    if (error) throw new Error(`simpan harian gagal: ${error.message}`);
  }
  if (queries.length) {
    const snapshot = now.toISOString().slice(0, 10);
    await db.from("seo_query_snapshots").delete().eq("clinic_id", clinicId).eq("snapshot_date", snapshot);
    const rows = queries.map((q) => ({ clinic_id: clinicId, snapshot_date: snapshot, ...q }));
    const { error } = await db.from("seo_query_snapshots").insert(rows);
    if (error) throw new Error(`simpan kata kunci gagal: ${error.message}`);
  }
  return {
    ok: errors.length === 0,
    gsc_days: gscDaily.length,
    ga4_days: gaDaily.length,
    queries: queries.length,
    errors,
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!SECRET || !safeEqual(req.headers.get("x-internal-secret") ?? "", SECRET)) return json({ ok: false }, 401);
  try {
    const out = await syncSeo();
    return json(out, out.ok ? 200 : 207);
  } catch (e) {
    console.error("seo-analytics-sync gagal:", (e as Error).message);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
