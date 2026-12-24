// Tautan putar video latihan untuk pasien (portal Clinara), tanpa login.
// Pasien mengirim token sesi + kode latihan. Fungsi portal_media_paths (hanya service role)
// memastikan sesi valid, klinik mengaktifkan fitur, latihan ada di program pasien, dan videonya
// ada. Baru setelah itu dibuat tautan bertanda tangan 1 jam ke bucket privat exercise-videos.
// Mode daftar (exercise_ids) mengembalikan tautan video + gambar sampul semua latihan dalam satu
// panggilan, supaya halaman Latihan tidak memanggil fungsi ini sekali per kartu.
// Foto ilustrasi (latihan tanpa video) dikembalikan sebagai items[kode].image dari bucket exercise-illustrations.
// Sampul disimpan di posters/<kode>.jpg (dibuat saat Super Admin mengunggah video).
// Yang dikirim versi ringannya (small_path) bila sudah dibuat, selain itu berkas asli.
// Skema: supabase/manual/9_portal_pasien_clinara.sql, supabase/migrations/20261224170000_exercise_media_kecil.sql
import { createClient } from "jsr:@supabase/supabase-js@2";

const BUCKET = "exercise-videos";
const ILLUSTRATION_BUCKET = "exercise-illustrations";
const TTL = 3600;
const MAX_IDS = 50;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const validId = (id: unknown): id is string => typeof id === "string" && id.length > 0 && id.length <= 32;
const posterPath = (exerciseId: string) => `posters/${exerciseId}.jpg`;
// Video klinik (clinic/<klinik>/<kode>-<waktu>.mp4) punya sampul sendiri di samping berkasnya (.poster.jpg).
const posterFor = (videoPath: string, exerciseId: string) =>
  videoPath.startsWith("clinic/") ? videoPath.replace(/\.[^./]+$/, ".poster.jpg") : posterPath(exerciseId);

type MediaRow = {
  exercise_id: string; video_path: string | null; original_path: string | null; image_path: string | null;
  steps: { step_number: number; path: string }[];
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { session, exercise_id, exercise_ids, patient_id } = await req.json();
    // Mode staf (terapis di dashboard): patient_id + JWT pengguna; wewenang dicek oleh fungsi therapist_* di database.
    const staffMode = typeof patient_id === "string" && patient_id.length > 0 && patient_id.length <= 64;
    // Token sesi sekitar 32 karakter dan kode latihan pendek (mis. AK01); tolak masukan yang tidak wajar.
    if (!staffMode && (typeof session !== "string" || !session || session.length > 128)) {
      return json({ error: "Permintaan tidak valid" }, 400);
    }
    if (staffMode && !Array.isArray(exercise_ids)) return json({ error: "Permintaan tidak valid" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const storage = admin.storage.from(BUCKET);

    if (Array.isArray(exercise_ids)) {
      const ids = [...new Set(exercise_ids)].slice(0, MAX_IDS);
      if (!ids.every(validId)) return json({ error: "Permintaan tidak valid" }, 400);

      // Tiap latihan bisa punya video (+ sampul) dan/atau foto ilustrasi, semuanya dicek terhadap program pasien di database.
      // Mode pasien: portal_media_paths lewat service role + token sesi. Mode staf: therapist_media_paths atas nama pengguna.
      const { data: rows, error: pathError } = staffMode
        ? await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
          { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } })
          .rpc("therapist_media_paths", { p_patient_id: patient_id, p_exercise_ids: ids })
        : await admin.rpc("portal_media_paths", { p_session: session, p_exercise_ids: ids });
      // Sesi berakhir atau tidak berwenang = tidak ada media; gangguan lain dilaporkan supaya aplikasi mencoba lagi.
      if (pathError && ["28000", "P0002", "42501"].includes(pathError.code)) return json({ items: {} });
      if (pathError) throw pathError;
      const media = (rows ?? []) as MediaRow[];

      // Semua tautan dibuat dalam satu putaran: satu panggilan per bucket.
      const signAll = async (bucket: string, paths: string[]) => {
        const unique = [...new Set(paths)];
        if (!unique.length) return new Map<string, string>();
        const { data } = await admin.storage.from(bucket).createSignedUrls(unique, TTL);
        return new Map((data ?? []).flatMap((d, i) => (d.signedUrl && !d.error ? [[unique[i], d.signedUrl] as [string, string]] : [])));
      };
      const withVideo = media.filter((m) => m.video_path);
      const [videoUrls, imageUrls] = await Promise.all([
        signAll(BUCKET, withVideo.flatMap((m) => [m.video_path!, posterFor(m.original_path!, m.exercise_id)])),
        signAll(ILLUSTRATION_BUCKET, media.flatMap((m) => [...(m.image_path ? [m.image_path] : []), ...m.steps.map((s) => s.path)])),
      ]);
      const items = Object.fromEntries(media.map((m) => [m.exercise_id, {
        url: (m.video_path && videoUrls.get(m.video_path)) || null,
        poster: (m.original_path && videoUrls.get(posterFor(m.original_path, m.exercise_id))) || null,
        image: (m.image_path && imageUrls.get(m.image_path)) || null,
        images: m.steps.flatMap((s) => (imageUrls.has(s.path) ? [{ step_number: s.step_number, url: imageUrls.get(s.path)! }] : [])),
      }]));
      return json({ items });
    }

    if (!validId(exercise_id)) return json({ error: "Permintaan tidak lengkap" }, 400);

    const { data: rows, error } = await admin.rpc("portal_media_paths", { p_session: session, p_exercise_ids: [exercise_id] });
    const path = (rows as MediaRow[] | null)?.[0]?.video_path;
    if (error || !path) return json({ error: "Video tidak tersedia" }, 404);

    const { data, error: signError } = await storage.createSignedUrl(path, TTL);
    if (signError || !data?.signedUrl) return json({ error: "Video tidak tersedia" }, 404);

    return json({ url: data.signedUrl });
  } catch (_e) {
    return json({ error: "Terjadi kesalahan" }, 500);
  }
});
