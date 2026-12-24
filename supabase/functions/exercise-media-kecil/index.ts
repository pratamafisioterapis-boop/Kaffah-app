// Pintu sempit untuk tools/kecilkan-media-latihan.mjs: memberi tautan baca berkas asli dan tautan unggah versi ringannya.
// Tidak bisa menghapus atau menimpa berkas asli. Kunci sementaranya dicocokkan dengan sidik di tabel media_kecil_kunci
// dan berhenti berlaku sendiri setelah waktunya lewat; tanpa kunci yang berlaku semua permintaan ditolak.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const VIDEO = "exercise-videos";
const IMAGE = "exercise-illustrations";
const TTL = 3600;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const allowed = async (db: SupabaseClient, given: string | null) => {
  if (!given || given.length < 32 || given.length > 128) return false;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(given)));
  const sidik = [...hash].map((x) => x.toString(16).padStart(2, "0")).join("");
  const { data, error } = await db.from("media_kecil_kunci").select("sidik").eq("sidik", sidik)
    .gt("berlaku_sampai", new Date().toISOString()).maybeSingle();
  return !error && !!data;
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await allowed(db, req.headers.get("x-media-token")))) return json({ error: "Ditolak" }, 401);

  try {
    const { aksi, jenis, path, small } = await req.json();

    // Semua berkas asli beserta versi ringannya (null = belum dibuat).
    if (aksi === "daftar") {
      const [v, s, i] = await Promise.all([
        db.from("exercise_video_assets").select("exercise_id, storage_path, small_path").order("exercise_id"),
        db.from("exercise_illustration_steps").select("storage_path, small_path"),
        db.from("exercise_illustrations").select("storage_path, small_path"),
      ]);
      const galat = v.error || s.error || i.error;
      if (galat) throw galat;
      return json({ video: v.data, gambar: [...s.data!, ...i.data!] });
    }

    if ((jenis !== "video" && jenis !== "gambar") || typeof path !== "string") return json({ error: "Permintaan tidak valid" }, 400);
    const video = jenis === "video";
    const bucket = db.storage.from(video ? VIDEO : IMAGE);
    const tables = video ? ["exercise_video_assets"] : ["exercise_illustration_steps", "exercise_illustrations"];
    // Hanya berkas yang memang terdaftar sebagai media latihan.
    const found = await Promise.all(tables.map((t) => db.from(t).select("exercise_id").eq("storage_path", path).limit(1)));
    const id = found.flatMap((f) => f.data ?? [])[0]?.exercise_id;
    if (!id) return json({ error: "Berkas tidak terdaftar" }, 404);

    if (aksi === "buka") {
      const target = `kecil/${id}-${crypto.randomUUID().slice(0, 8)}.${video ? "mp4" : "webp"}`;
      const [baca, tulis, sampul] = await Promise.all([
        bucket.createSignedUrl(path, TTL),
        bucket.createSignedUploadUrl(target),
        video ? bucket.createSignedUploadUrl(`posters/${id}.jpg`, { upsert: true }) : null,
      ]);
      const galat = baca.error || tulis.error || sampul?.error;
      if (galat) throw galat;
      return json({ baca: baca.data!.signedUrl, small: target, tulis: tulis.data!.signedUrl, sampul: sampul?.data?.signedUrl ?? null });
    }

    if (aksi === "selesai") {
      if (typeof small !== "string" || !small.startsWith(`kecil/${id}-`)) return json({ error: "Permintaan tidak valid" }, 400);
      const { data: ada } = await bucket.exists(small);
      if (!ada) return json({ error: "Versi ringan belum terunggah" }, 409);
      for (const t of tables) {
        const { error } = await db.from(t).update({ small_path: small }).eq("storage_path", path);
        if (error) throw error;
      }
      return json({ ok: true });
    }
    return json({ error: "Permintaan tidak valid" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Terjadi kesalahan" }, 500);
  }
});
