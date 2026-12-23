// Menyalin tab format "DESEMBER 2026" di spreadsheet utama menjadi tab bulan
// baru, lalu mengisi sel isiannya dari aplikasi Jasa fisioterapi.
// Memakai sambungan Google sendiri (jasa_google), bukan Google Drive klinik.
// Deploy dengan --no-verify-jwt: login dicek di sini, dan kembalian dari Google
// (GET) memang datang tanpa sesi.
//
// Batasan: hanya akun konversi_dokter_admins, tab bulan template ke belakang
// tidak pernah ditulis, dan tab yang ada hanya ditimpa kalau judul A1-nya cocok
// dan pengguna sudah setuju (timpa = true).

import { createClient } from "jsr:@supabase/supabase-js@2";
import { BULAN_TEMPLATE, judulA1, judulTab, susun, TEMPLATE } from "./susun.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const API = "https://sheets.googleapis.com/v4/spreadsheets";

class Pesan extends Error {
  constructor(public kode: string, pesan: string) { super(pesan); }
}

// Alamat callback yang sudah terdaftar di Google Cloud dipakai bersama:
// google-contacts-oauth-callback meneruskan state berawalan "jasa-" ke sini.
const REDIRECT_URI = `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-contacts-oauth-callback`;
const SCOPE_SHEETS = "https://www.googleapis.com/auth/spreadsheets";
const ASAL_BAWAAN = "https://clinara.id";
const ASAL_BOLEH = /^https:\/\/(www\.)?(clinara|kaffahphysio)\.id$/;

const tukarToken = async (isi: Record<string, string>) => {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("GOOGLE_OAUTH_CLIENT_ID") || "",
      client_secret: Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET") || "",
      ...isi,
    }),
  });
  return await res.json();
};

// deno-lint-ignore no-explicit-any
async function tokenGoogle(admin: any, userId: string) {
  const { data } = await admin.from("jasa_google").select("refresh_token").eq("user_id", userId).maybeSingle();
  if (!data) throw new Pesan("belum_tersambung", "Akun Google belum tersambung.");
  const t = await tukarToken({ refresh_token: data.refresh_token, grant_type: "refresh_token" });
  if (!t.access_token) throw new Pesan("belum_tersambung", "Sambungan Google sudah tidak berlaku, sambungkan ulang.");
  return t.access_token as string;
}

// Kembali dari halaman persetujuan Google. Dijaga state sekali pakai, 10 menit.
// deno-lint-ignore no-explicit-any
async function selesaiSambung(admin: any, url: URL) {
  const state = url.searchParams.get("state") || "";
  const { data: s } = await admin.from("jasa_google_state").delete().eq("state", state).select().maybeSingle();
  const pulang = (status: string) =>
    new Response(null, { status: 302, headers: { Location: `${s?.kembali || ASAL_BAWAAN}/konversi-dokter/jasa-bulanan?google=${status}` } });
  if (!s || Date.now() - new Date(s.created_at).getTime() > 10 * 60 * 1000) return pulang("kedaluwarsa");
  const code = url.searchParams.get("code");
  if (!code) return pulang("batal");
  const t = await tukarToken({ code, redirect_uri: REDIRECT_URI, grant_type: "authorization_code" });
  if (!t.refresh_token) return pulang("gagal");
  if (!String(t.scope || "").split(/\s+/).includes(SCOPE_SHEETS)) return pulang("izin");
  const info = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: `Bearer ${t.access_token}` } })
    .then((r) => r.json()).catch(() => null);
  const { error } = await admin.from("jasa_google").upsert({
    user_id: s.user_id, refresh_token: t.refresh_token, email: info?.email || null, connected_at: new Date().toISOString(),
  });
  return pulang(error ? "gagal" : "tersambung");
}

async function google(url: string, token: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 403 || res.status === 404) throw new Pesan("tanpa_akses", "Akun Google yang tersambung tidak bisa mengubah spreadsheet ini.");
    throw new Error(data.error?.message || `Google menjawab ${res.status}`);
  }
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (req.method === "GET") return await selesaiSambung(admin, new URL(req.url));

    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: { user } } = await admin.auth.getUser(jwt);
    if (!user) return json({ error: "Sesi habis, masuk ulang." }, 401);
    const { data: izin } = await admin.from("konversi_dokter_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (!izin) return json({ error: "Akun ini tidak punya akses." }, 403);

    const body = await req.json();

    if (body.aksi === "akun") {
      const { data } = await admin.from("jasa_google").select("email").eq("user_id", user.id).maybeSingle();
      return json({ tersambung: !!data, email: data?.email || null });
    }
    if (body.aksi === "sambung") {
      const clientId = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
      if (!clientId) throw new Error("Kunci Google belum dipasang di server.");
      await admin.from("jasa_google_state").delete().lt("created_at", new Date(Date.now() - 3600_000).toISOString());
      const state = `jasa-${crypto.randomUUID()}`;
      const { error } = await admin.from("jasa_google_state").insert({
        state, user_id: user.id, kembali: ASAL_BOLEH.test(body.asal || "") ? body.asal : ASAL_BAWAAN,
      });
      if (error) throw error;
      const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      Object.entries({
        client_id: clientId, redirect_uri: REDIRECT_URI, response_type: "code", state,
        scope: `${SCOPE_SHEETS} https://www.googleapis.com/auth/userinfo.email`,
        access_type: "offline", prompt: "select_account consent", include_granted_scopes: "false",
      }).forEach(([k, v]) => u.searchParams.set(k, v));
      return json({ url: u.toString() });
    }
    if (body.aksi === "putus") {
      const { data } = await admin.from("jasa_google").delete().eq("user_id", user.id).select("refresh_token").maybeSingle();
      if (data) {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(data.refresh_token)}`, {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        }).catch(() => null);
      }
      return json({ tersambung: false });
    }
    const token = await tokenGoogle(admin, user.id);

    const { bulan, spreadsheetId, timpa } = body;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan || "")) throw new Pesan("isian", "Bulan tidak terbaca.");
    if (!/^[\w-]{20,}$/.test(spreadsheetId || "")) throw new Pesan("isian", "Link spreadsheet tidak terbaca.");
    if (bulan <= BULAN_TEMPLATE) throw new Pesan("isian", `Tab ${TEMPLATE} dan sebelumnya tidak diubah dari aplikasi. Mulai dari bulan sesudahnya.`);
    // Disusun dulu, supaya isian yang salah tidak meninggalkan tab setengah jadi.
    const { mentah, rumus } = susun(body);

    const nama = judulTab(bulan);
    const url = `${API}/${spreadsheetId}`;
    const info = await google(`${url}?fields=sheets.properties(sheetId,title,index)`, token);
    // deno-lint-ignore no-explicit-any
    const lembar = info.sheets.map((s: any) => s.properties);
    // deno-lint-ignore no-explicit-any
    const ada = lembar.find((s: any) => s.title.trim().toUpperCase() === nama);
    const nilai = async (sel: string, tab: string) =>
      (await google(`${url}/values/${encodeURIComponent(`'${tab}'!${sel}`)}?valueRenderOption=UNFORMATTED_VALUE`, token)).values?.[0]?.[0];

    let tab = nama;
    let sheetId: number;
    if (ada) {
      if ((await nilai("A1", ada.title)) !== judulA1(bulan)) {
        throw new Pesan("beda_format", `Tab ${ada.title} sudah ada tapi formatnya bukan dari aplikasi, jadi tidak saya sentuh.`);
      }
      if (!timpa) return json({ perluSetuju: true, tab: ada.title });
      tab = ada.title;
      sheetId = ada.sheetId;
    } else {
      // deno-lint-ignore no-explicit-any
      const asal = lembar.find((s: any) => s.title === TEMPLATE);
      if (!asal || (await nilai("A1", TEMPLATE)) !== judulA1(BULAN_TEMPLATE)) {
        throw new Pesan("template", `Tab ${TEMPLATE} yang jadi contoh format tidak ditemukan.`);
      }
      const r = await google(`${url}:batchUpdate`, token, {
        method: "POST",
        body: JSON.stringify({ requests: [{ duplicateSheet: { sourceSheetId: asal.sheetId, insertSheetIndex: lembar.length, newSheetName: nama } }] }),
      });
      sheetId = r.replies[0].duplicateSheet.properties.sheetId;
    }

    const isi = (valueInputOption: string, daftar: [string, unknown[][]][]) =>
      google(`${url}/values:batchUpdate`, token, {
        method: "POST",
        body: JSON.stringify({ valueInputOption, data: daftar.map(([sel, values]) => ({ range: `'${tab}'!${sel}`, values })) }),
      });
    try {
      await isi("RAW", mentah);
      await isi("USER_ENTERED", rumus.map(([sel, f]) => [sel, [[f]]]));
    } catch (e) {
      // Tab yang baru dibuat dan gagal diisi masih memuat angka Desember; buang lagi.
      if (!ada) await google(`${url}:batchUpdate`, token, { method: "POST", body: JSON.stringify({ requests: [{ deleteSheet: { sheetId } }] }) }).catch(() => null);
      throw e;
    }

    const [totalTf, selisih] = await Promise.all([nilai("C75", tab), nilai("C110", tab)]);
    return json({ tab, baru: !ada, totalTf, selisih, url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${sheetId}` });
  } catch (e) {
    const pesan = (e as Error).message || "Gagal menghubungi Google.";
    console.error("[jasa-spreadsheet]", pesan);
    return json({ error: pesan, kode: e instanceof Pesan ? e.kode : "gagal" }, 200);
  }
});
