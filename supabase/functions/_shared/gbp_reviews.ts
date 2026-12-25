// Aturan murni untuk sinkron ulasan Google Business Profile (tanpa I/O, mudah diuji).
// Dipakai oleh gbp-reviews-sync. Draf balasan: bahasa Indonesia, tanpa tanda seru, tidak generik,
// dan tidak mengulang pembuka kalimat yang baru saja dipakai.

export const STAR_MAP: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

export function starToNumber(v: unknown): number | null {
  if (typeof v === "number" && v >= 1 && v <= 5) return Math.round(v);
  const n = STAR_MAP[String(v ?? "").toUpperCase()];
  return n ?? null;
}

/** Ganti tanda seru dengan titik dan rapikan spasi. Balasan tidak boleh memakai "!". */
export function sanitizeReply(text: string): string {
  return String(text ?? "")
    .replace(/[!！¡]+/g, ".")
    .replace(/\.{2,}/g, ".")
    .replace(/\s+\./g, ".")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function words(text: string): string[] {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** Tiga kata pertama, dipakai untuk mendeteksi pembuka yang berulang. */
export function openingKey(text: string): string {
  return words(text).slice(0, 3).join(" ");
}

export function normalizeForCompare(text: string): string {
  return words(text).join(" ");
}

export const DRAFT_MIN_CHARS = 120;
export const DRAFT_MIN_CHARS_SHORT = 60;
export const DRAFT_MAX_CHARS = 700;

/** Ulasan tanpa teks atau sangat pendek cukup dibalas singkat. */
export function minCharsFor(comment: string | null | undefined): number {
  return String(comment ?? "").trim().length < 40 ? DRAFT_MIN_CHARS_SHORT : DRAFT_MIN_CHARS;
}

/**
 * Periksa draf setelah sanitizeReply. `recent` berisi draf terakhir yang sudah dibuat klinik.
 * Mengembalikan alasan penolakan (kosong bila lolos). `minChars` dari minCharsFor(komentar).
 */
export function validateDraft(
  text: string,
  recent: string[],
  minChars: number = DRAFT_MIN_CHARS,
): { ok: true } | { ok: false; reason: string } {
  if (text.includes("!")) return { ok: false, reason: "masih ada tanda seru" };
  if (!endsCleanly(text)) return { ok: false, reason: "kalimat belum selesai" };
  if (text.length < minChars) return { ok: false, reason: "terlalu pendek" };
  if (text.length > DRAFT_MAX_CHARS) return { ok: false, reason: "terlalu panjang" };
  if (/https?:\/\/|www\./i.test(text)) return { ok: false, reason: "memuat tautan" };
  const norm = normalizeForCompare(text);
  if (recent.some((r) => normalizeForCompare(r) === norm)) return { ok: false, reason: "sama dengan balasan sebelumnya" };
  const key = openingKey(text);
  if (key && recent.slice(0, 15).some((r) => openingKey(r) === key)) {
    return { ok: false, reason: `pembuka "${key}" sudah sering dipakai` };
  }
  return { ok: true };
}

/** Draf harus berakhir dengan tanda baca. Draf yang berhenti di tengah kalimat dianggap terpotong. */
export function endsCleanly(text: string | null | undefined): boolean {
  return /[.?]$/.test(String(text ?? "").trim());
}

/** Pembuka yang sebaiknya dihindari, diambil dari draf terbaru (maks 15). */
export function avoidOpenings(recent: string[]): string[] {
  const seen = new Set<string>();
  for (const r of recent.slice(0, 15)) {
    const k = openingKey(r);
    if (k) seen.add(k);
  }
  return [...seen];
}

export function buildSystemPrompt(clinicName: string): string {
  return [
    `Kamu menulis balasan atas ulasan Google untuk ${clinicName}, klinik fisioterapi.`,
    "Aturan wajib:",
    "- Bahasa Indonesia yang hangat, sopan, dan natural. Sebut klinik dengan kata \"kami\".",
    "- Dilarang memakai tanda seru (!) sama sekali. Gunakan titik atau koma.",
    "- 2 sampai 4 kalimat, sekitar 150 sampai 450 karakter. Tanpa poin-poin, tanpa emoji, tanpa tautan.",
    "- Bila ulasan tanpa teks atau hanya beberapa kata, cukup 1 sampai 2 kalimat yang hangat dan singkat.",
    "- Tulis seolah manusia yang membalas sendiri: jangan memakai kalimat template yang sama dari ulasan lain.",
    "- Tanggapi hal spesifik dari isi ulasan bila ada (misalnya tentang terapis, suasana, atau hasil latihan).",
    "- Jangan menyebut diagnosis, data medis, jadwal, atau nama pasien lain. Jangan memastikan bahwa penulis adalah pasien.",
    "- Jangan menyebut nama penulis ulasan dengan cara apa pun, karena nama di Google bisa tidak sesuai dengan nama aslinya. Bila perlu sapaan, pakai \"Kak\" saja, atau tanpa sapaan.",
    "- Untuk ulasan 1 atau 2 bintang: minta maaf dengan tulus tanpa membela diri, lalu ajak menghubungi klinik langsung lewat WhatsApp atau telepon agar bisa ditindaklanjuti.",
    "- Untuk ulasan 3 bintang: ucapkan terima kasih, akui hal yang kurang, dan sampaikan komitmen perbaikan secara umum.",
    "- Untuk ulasan 4 atau 5 bintang: ucapkan terima kasih dengan variasi kata, dan ajak kembali bila perlu.",
    "Keluarkan hanya teks balasannya, tanpa judul, tanpa tanda kutip pembuka atau penutup.",
  ].join("\n");
}

/** Nama depan penulis (3 huruf atau lebih), dipakai untuk mendeteksi nama yang ikut tertulis di draf. */
export function reviewerFirstName(reviewerName: string | null | undefined): string {
  const first = String(reviewerName ?? "").trim().split(/\s+/)[0] ?? "";
  return first.length >= 3 ? first : "";
}

/** True bila draf memuat nama penulis (nama asli dari Google tidak boleh muncul di balasan). */
export function mentionsReviewerName(text: string, reviewerName: string | null | undefined): boolean {
  const first = reviewerFirstName(reviewerName);
  if (!first) return false;
  const esc = first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}])${esc}([^\\p{L}]|$)`, "iu").test(text);
}

export function buildUserPrompt(input: {
  reviewerName: string | null;
  anonymous: boolean;
  stars: number;
  comment: string | null;
  avoid: string[];
}): string {
  const lines = [
    `Bintang: ${input.stars} dari 5`,
    `Isi ulasan: ${input.comment?.trim() ? input.comment.trim() : "(tanpa teks, hanya bintang)"}`,
  ];
  if (input.avoid.length) {
    lines.push(`Hindari memulai balasan dengan kata-kata ini (sudah terlalu sering dipakai): ${input.avoid.map((a) => `"${a}"`).join(", ")}.`);
  }
  return lines.join("\n");
}

/** Teks pesan persetujuan untuk Telegram (tanpa parse_mode agar tidak perlu escape). */
export function approvalMessage(r: {
  reviewer: string;
  stars: number;
  when: string;
  comment: string | null;
  draft: string;
}): string {
  const head = r.stars <= 2 ? "⚠️ ULASAN RENDAH" : "⭐ ULASAN BARU";
  const comment = r.comment?.trim() ? r.comment.trim() : "(tanpa teks)";
  const clipped = comment.length > 600 ? `${comment.slice(0, 600)}…` : comment;
  return [
    `${head} Google · ${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)} (${r.stars}/5)`,
    `Dari: ${r.reviewer} · ${r.when}`,
    "",
    `Ulasan:\n${clipped}`,
    "",
    `Draf balasan:\n${r.draft}`,
    "",
    "Setujui untuk menayangkan balasan ini di Google, atau buat ulang / lewati.",
  ].join("\n");
}
