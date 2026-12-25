// Pemanggilan Threads API (graph.threads.net) untuk threads-engagement: kredensial, keyword search,
// balasan, dan cek kuota. Logika kredensial sama dengan threadsCreds di social-post-approval.
// Membutuhkan izin threads_keyword_search (pencarian) dan threads_manage_replies (balasan).

export const THREADS_GRAPH = "https://graph.threads.net/v1.0";

// Klinik pemilik akun Threads. Sama dengan klinik Instagram (IG_CLINIC_ID, bawaan Kaffah).
const DEFAULT_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a";
export function clinicId(): string {
  return Deno.env.get("IG_CLINIC_ID") || DEFAULT_CLINIC_ID;
}

// deno-lint-ignore no-explicit-any
type Row = any;

export type ThreadsCreds = { token: string; uid: string };

/** Token dan id akun Threads klinik. Token dari tabel threads_accounts, atau cadangan secret. */
export async function threadsCreds(sb: Row, clinicId: string): Promise<ThreadsCreds | null> {
  const { data } = await sb.from("threads_accounts").select("*").eq("clinic_id", clinicId).maybeSingle();
  let token = String(data?.access_token ?? "") || (Deno.env.get("THREADS_ACCESS_TOKEN") ?? "");
  const uid = String(data?.threads_user_id ?? "") || (Deno.env.get("THREADS_USER_ID") ?? "me");
  if (!token) return null;
  if (!data?.access_token) {
    await sb.from("threads_accounts").upsert({
      clinic_id: clinicId, access_token: token, threads_user_id: uid === "me" ? null : uid,
      token_refreshed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }, { onConflict: "clinic_id" });
    return { token, uid };
  }
  // Token panjang berlaku 60 hari; perbarui bila sudah lebih dari 30 hari.
  if (!data.token_refreshed_at || Date.now() - new Date(data.token_refreshed_at).getTime() > 30 * 86400000) {
    try {
      const r = await fetch(`https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(token)}`);
      const j = await r.json();
      if (j?.access_token) {
        token = j.access_token;
        await sb.from("threads_accounts").update({ access_token: token, token_refreshed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("clinic_id", clinicId);
      }
    } catch (e) {
      console.error("refresh token Threads gagal:", (e as Error).message);
    }
  }
  return { token, uid };
}

export type SearchResult =
  | { ok: true; posts: Row[] }
  | { ok: false; error: string; code: number | null };

/** Cari utas publik terbaru yang memuat kata kunci. Hanya unggahan berteks yang dipakai. */
export async function keywordSearch(token: string, q: string, sinceUnix: number): Promise<SearchResult> {
  const params = new URLSearchParams({
    q,
    search_type: "RECENT",
    since: String(sinceUnix),
    limit: "25",
    fields: "id,text,username,timestamp,permalink",
    access_token: token,
  });
  const res = await fetch(`${THREADS_GRAPH}/keyword_search?${params}`);
  const j = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: String(j?.error?.message ?? `HTTP ${res.status}`).slice(0, 300), code: j?.error?.code ?? null };
  return { ok: true, posts: Array.isArray(j?.data) ? j.data : [] };
}

/** Buat balasan teks lalu terbitkan. Mengembalikan id balasan yang tayang. */
export async function publishReply(creds: ThreadsCreds, replyToId: string, text: string): Promise<string> {
  const c = await fetch(`${THREADS_GRAPH}/${creds.uid}/threads`, {
    method: "POST",
    body: new URLSearchParams({ media_type: "TEXT", text, reply_to_id: replyToId, access_token: creds.token }),
  });
  const cj = await c.json().catch(() => ({}));
  if (!c.ok || !cj.id) throw new Error(`buat balasan: ${JSON.stringify(cj?.error?.message ?? cj).slice(0, 300)}`);
  await new Promise((r) => setTimeout(r, 2000));
  const p = await fetch(`${THREADS_GRAPH}/${creds.uid}/threads_publish`, {
    method: "POST",
    body: new URLSearchParams({ creation_id: String(cj.id), access_token: creds.token }),
  });
  const pj = await p.json().catch(() => ({}));
  if (!p.ok || !pj.id) throw new Error(`terbitkan balasan: ${JSON.stringify(pj?.error?.message ?? pj).slice(0, 300)}`);
  return String(pj.id);
}

/** Unggahan terbaru milik akun klinik (id, text, permalink, timestamp). Dipakai untuk mencari komen. */
export async function ownRecentThreads(creds: ThreadsCreds, limit = 10): Promise<{ ok: true; posts: Row[] } | { ok: false; error: string }> {
  const params = new URLSearchParams({ fields: "id,text,permalink,timestamp", limit: String(limit), access_token: creds.token });
  const r = await fetch(`${THREADS_GRAPH}/${creds.uid}/threads?${params}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: String(j?.error?.message ?? `HTTP ${r.status}`).slice(0, 300) };
  return { ok: true, posts: Array.isArray(j?.data) ? j.data : [] };
}

/** Balasan (komen) pada satu unggahan. */
export async function threadReplies(creds: ThreadsCreds, mediaId: string): Promise<{ ok: true; replies: Row[] } | { ok: false; error: string }> {
  const params = new URLSearchParams({ fields: "id,text,username,timestamp,permalink", access_token: creds.token });
  const r = await fetch(`${THREADS_GRAPH}/${mediaId}/replies?${params}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: String(j?.error?.message ?? `HTTP ${r.status}`).slice(0, 300) };
  return { ok: true, replies: Array.isArray(j?.data) ? j.data : [] };
}

/** Cek token: mengembalikan username bila berhasil. */
export async function tokenCheck(creds: ThreadsCreds): Promise<{ ok: true; username: string | null } | { ok: false; error: string }> {
  const r = await fetch(`${THREADS_GRAPH}/${creds.uid}?fields=id,username&access_token=${encodeURIComponent(creds.token)}`);
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, username: j.username ?? null } : { ok: false, error: String(j?.error?.message ?? `HTTP ${r.status}`) };
}

/** Kuota publikasi Threads (threads_publishing_limit). Mentah, untuk ditampilkan ke owner. */
export async function publishingLimit(creds: ThreadsCreds): Promise<Row | null> {
  const r = await fetch(`${THREADS_GRAPH}/${creds.uid}/threads_publishing_limit?fields=quota_usage,config&access_token=${encodeURIComponent(creds.token)}`);
  const j = await r.json().catch(() => ({}));
  return r.ok ? (j?.data?.[0] ?? null) : null;
}
