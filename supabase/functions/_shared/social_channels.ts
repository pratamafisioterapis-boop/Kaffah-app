// Aturan murni untuk kanal posting selain Instagram/Threads: Google Business Profile (localPosts) dan
// Facebook Page (feed/photos). Dipisah dari social-post-approval/index.ts agar bisa diuji tanpa server.
// Tidak ada pemanggilan jaringan di berkas ini.

export type SocialPlatform = "instagram" | "threads" | "gbp" | "facebook";

export const GBP_SUMMARY_MAX = 1500; // batas teks localPost Google Business Profile
export const GBP_LANGUAGE = "id";
export const GBP_DEFAULT_LOCATION = "locations/17908154809732714676"; // Kaffah (sama dengan gbp-reviews-sync)
export const FB_MESSAGE_MAX = 5000; // batas praktis teks posting Facebook Page
export const IG_CAPTION_MAX = 2200;
export const THREADS_PART_MAX = 500;

export function platformLabel(p: string): string {
  switch (p) {
    case "instagram": return "Instagram";
    case "threads": return "Threads";
    case "gbp": return "Google Business";
    case "facebook": return "Facebook Page";
    default: return p;
  }
}

export function platformHead(p: string): string {
  switch (p) {
    case "instagram": return "📣 DRAF INSTAGRAM";
    case "threads": return "🧵 DRAF THREADS";
    case "gbp": return "📍 DRAF GOOGLE BUSINESS";
    case "facebook": return "📘 DRAF FACEBOOK PAGE";
    default: return "📣 DRAF";
  }
}

/** Instagram, Google Business dan Facebook Page memakai satu teks (caption). Threads memakai utas. */
export function usesSingleCaption(p: string): boolean {
  return p !== "threads";
}

export function captionMax(p: string): number {
  if (p === "instagram") return IG_CAPTION_MAX;
  if (p === "gbp") return GBP_SUMMARY_MAX;
  if (p === "facebook") return FB_MESSAGE_MAX;
  return THREADS_PART_MAX;
}

/** Foto saja: video belum didukung untuk Threads, Google Business, dan Facebook Page di alur ini. */
export function acceptsVideo(p: string): boolean {
  return p === "instagram";
}

export type Built<T> = { ok: true; value: T } | { ok: false; error: string };

/** Body localPosts (Business Profile API v4). Teks wajib, foto opsional (URL https publik). */
export function gbpLocalPostBody(summary: string, imageUrl?: string | null): Built<Record<string, unknown>> {
  const text = String(summary ?? "").trim();
  if (!text) return { ok: false, error: "teks posting kosong" };
  if (text.length > GBP_SUMMARY_MAX) return { ok: false, error: `teks lebih dari ${GBP_SUMMARY_MAX} karakter` };
  const body: Record<string, unknown> = { languageCode: GBP_LANGUAGE, summary: text, topicType: "STANDARD" };
  if (imageUrl) {
    if (!/^https:\/\//i.test(imageUrl)) return { ok: false, error: "URL foto harus https publik" };
    body.media = [{ mediaFormat: "PHOTO", sourceUrl: imageUrl }];
  }
  return { ok: true, value: body };
}

/** Permintaan Graph API untuk Facebook Page: teks saja → /feed, dengan foto → /photos (caption). */
export function facebookPostRequest(
  message: string,
  imageUrl?: string | null,
): Built<{ path: "feed" | "photos"; params: Record<string, string> }> {
  const text = String(message ?? "").trim();
  if (!text) return { ok: false, error: "teks posting kosong" };
  if (text.length > FB_MESSAGE_MAX) return { ok: false, error: `teks lebih dari ${FB_MESSAGE_MAX} karakter` };
  if (imageUrl) {
    if (!/^https:\/\//i.test(imageUrl)) return { ok: false, error: "URL foto harus https publik" };
    return { ok: true, value: { path: "photos", params: { url: imageUrl, caption: text } } };
  }
  return { ok: true, value: { path: "feed", params: { message: text } } };
}
