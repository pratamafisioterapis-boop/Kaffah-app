// Logika publikasi Instagram: Feed (gambar), Reels (video), dan Story (gambar atau video).
// Alur Graph API: 1) buat container media, 2) tunggu status FINISHED, 3) media_publish.
// Hanya baris antrean berstatus 'approved' yang boleh diterbitkan (lihat ig_publish_queue).

import { graphFor } from "./instagram.ts";

export type IgMediaType = "FEED" | "REELS" | "STORIES";
export const IG_PUBLISH_TYPES: IgMediaType[] = ["FEED", "REELS", "STORIES"];
export const IG_MAX_CAPTION = 2200;

export type PublishItem = {
  id: string;
  clinic_id: string;
  media_type: IgMediaType;
  media_url: string;
  caption: string | null;
  status: string;
};

// Mengembalikan pesan galat, atau null bila item boleh diterbitkan.
export function validatePublishItem(item: PublishItem): string | null {
  if (!IG_PUBLISH_TYPES.includes(item.media_type)) return `jenis media tidak dikenal: ${item.media_type}`;
  if (item.status !== "approved") return `status ${item.status} belum disetujui admin`;
  if (!/^https:\/\//.test(item.media_url || "")) return "URL media harus https publik";
  if (item.media_type !== "STORIES" && (item.caption || "").length > IG_MAX_CAPTION) {
    return `caption melebihi ${IG_MAX_CAPTION} karakter`;
  }
  return null;
}

// Feed hanya gambar di sini; Reels dan Story bisa gambar atau video.
// Story lewat API tidak memakai caption, jadi caption diabaikan.
export function containerParams(item: PublishItem): Record<string, string> {
  const isVideo = /\.(mp4|mov)(\?|$)/i.test(item.media_url);
  if (item.media_type === "FEED") {
    if (isVideo) throw new Error("Feed hanya menerima gambar; untuk video pakai REELS");
    return { image_url: item.media_url, caption: item.caption || "" };
  }
  if (item.media_type === "REELS") {
    if (!isVideo) throw new Error("Reels membutuhkan file video (.mp4 atau .mov)");
    return { media_type: "REELS", video_url: item.media_url, caption: item.caption || "" };
  }
  return isVideo
    ? { media_type: "STORIES", video_url: item.media_url }
    : { media_type: "STORIES", image_url: item.media_url };
}

// Status container dari Graph API: FINISHED = siap terbit; IN_PROGRESS = tunggu; lainnya = gagal.
export function pollDecision(statusCode: string | undefined | null): "done" | "wait" | "fail" {
  if (statusCode === "FINISHED") return "done";
  if (!statusCode || statusCode === "IN_PROGRESS") return "wait";
  return "fail"; // ERROR, EXPIRED, atau status lain yang tidak dikenal
}

export async function publishOne(
  admin: any,
  token: string,
  igUserId: string,
  item: PublishItem,
  opts: { maxPolls?: number; pollMs?: number } = {},
): Promise<{ ok: boolean; mediaId?: string; error?: string }> {
  const maxPolls = opts.maxPolls ?? 12;
  const pollMs = opts.pollMs ?? 10000;
  const base = `${graphFor(token)}`;

  const bad = validatePublishItem(item);
  if (bad) return await finish(admin, item.id, "failed", bad);

  let creationId: string;
  try {
    const params = new URLSearchParams({ ...containerParams(item), access_token: token });
    const res = await fetch(`${base}/${igUserId}/media`, { method: "POST", body: params });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.id) return await finish(admin, item.id, "failed", `buat container gagal: ${JSON.stringify(json.error || json)}`);
    creationId = String(json.id);
  } catch (e) {
    return await finish(admin, item.id, "failed", `buat container error: ${(e as Error).message}`);
  }
  await admin.from("ig_publish_queue").update({ creation_id: creationId, status: "publishing", attempts: 1, updated_at: new Date().toISOString() }).eq("id", item.id);

  for (let i = 0; i < maxPolls; i++) {
    const res = await fetch(`${base}/${creationId}?fields=status_code&access_token=${encodeURIComponent(token)}`);
    const json = await res.json().catch(() => ({}));
    const d = pollDecision(json.status_code);
    if (d === "done") break;
    if (d === "fail") return await finish(admin, item.id, "failed", `status container ${json.status_code}`);
    if (i === maxPolls - 1) return await finish(admin, item.id, "failed", "container belum selesai diproses; coba lagi nanti");
    await new Promise((r) => setTimeout(r, pollMs));
  }

  try {
    const params = new URLSearchParams({ creation_id: creationId, access_token: token });
    const res = await fetch(`${base}/${igUserId}/media_publish`, { method: "POST", body: params });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.id) return await finish(admin, item.id, "failed", `media_publish gagal: ${JSON.stringify(json.error || json)}`);
    await admin.from("ig_publish_queue").update({
      status: "published", ig_media_id: String(json.id), published_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString(),
    }).eq("id", item.id);
    return { ok: true, mediaId: String(json.id) };
  } catch (e) {
    return await finish(admin, item.id, "failed", `media_publish error: ${(e as Error).message}`);
  }
}

async function finish(admin: any, id: string, status: "failed", error: string) {
  await admin.from("ig_publish_queue").update({ status, last_error: error, updated_at: new Date().toISOString() }).eq("id", id);
  return { ok: false, error };
}

export type IgQueueAction = "submit" | "approve" | "reject" | "cancel" | "resubmit";

// Transisi status yang diizinkan. Tidak ada jalur langsung dari draft ke published:
// konten harus disetujui dulu, lalu diterbitkan oleh penerbit terjadwal.
const TRANSITIONS: Record<string, Partial<Record<IgQueueAction, string>>> = {
  draft: { approve: "approved", reject: "rejected" },
  approved: { cancel: "draft", reject: "rejected" },
  failed: { resubmit: "draft" },
};

export function nextStatus(current: string, action: IgQueueAction): string | null {
  return TRANSITIONS[current]?.[action] ?? null;
}
