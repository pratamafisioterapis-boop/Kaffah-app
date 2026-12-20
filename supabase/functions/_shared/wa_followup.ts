// Follow-up otomatis AI untuk pasien yang sudah diberi jadwal tetapi belum membalas.
// Logika murni (tanpa I/O) agar bisa diuji tanpa database. Dipakai oleh followupScan di wa-ai-reply.
//
// Aturan (disepakati 20 Des 2026):
// - Pemicu: pesan TERAKHIR klinik di percakapan berisi jadwal/slot, dan pasien belum membalas.
// - Follow-up 1: 3 jam setelah pesan jadwal itu, hanya saat jam buka klinik.
// - Follow-up 2: besok sekitar pukul 12.00 WITA, hanya bila masih belum dibalas. Setelah itu berhenti.
// - Pasien membalas (atau klinik mengirim pesan lain) = follow-up berhenti.
// - Teks dikirim sebagai pesan bebas, jadi hanya bila masih dalam jendela 24 jam sejak pesan pasien terakhir.

import { witaParts } from "./wa_ai_logic.ts";

export const FOLLOWUP_DELAY_MS = 3 * 3600e3;

/** Teks follow-up berurutan: indeks = jumlah follow-up yang sudah terkirim. */
export const FOLLOWUP_TEXTS: readonly string[] = [
  "Halo kak, kami mau menanyakan apakah jadwal konsultasi yang kami kirim tadi sudah cocok? Kalau kakak mau, kami bisa bantu pilihkan waktu yang pas, atau kalau ada pertanyaan soal prosedur terapinya, silakan tanya saja ya kak.",
  "Halo kak, kalau masih ada yang ingin ditanyakan soal keluhannya, kami siap bantu kapan saja ya.",
];

/**
 * Satu-satunya teks template Meta (di luar 24 jam), dipakai untuk langkah mana pun.
 * Isinya HARUS sama persis dengan template yang disetujui Meta (nama di secret WA_FOLLOWUP_TEMPLATE_NAME).
 */
export const FOLLOWUP_TEMPLATE_TEXT =
  "Halo kak, kami mau menanyakan apakah jadwal konsultasi yang kami kirim sudah cocok? Kalau kakak masih ingin booking atau ada yang ingin ditanyakan soal keluhannya, kami siap bantu kapan saja ya.";

// Pesan jadwal: menyebut "jadwal", "slot", "tersedia", atau jam seperti 10.00 / 14:30.
const SCHEDULE_RE = /jadwal|slot|tersedia|\b\d{1,2}[.:]\d{2}\b/i;

/** Apakah isi pesan klinik ini berupa tawaran jadwal? */
export function isScheduleOffer(body: string | null | undefined): boolean {
  const s = String(body || "").trim();
  return s.length > 0 && SCHEDULE_RE.test(s);
}

/** Apakah isi pesan ini salah satu teks follow-up otomatis (dipakai untuk mengenali pesan kita sendiri). */
export function isFollowupText(body: string | null | undefined): boolean {
  const s = String(body || "");
  return FOLLOWUP_TEXTS.includes(s) || s === FOLLOWUP_TEMPLATE_TEXT;
}

/** Teks yang dikirim untuk langkah berikutnya (0 = belum ada yang terkirim), atau null bila sudah habis. */
export function followupTextFor(sentCount: number): string | null {
  return FOLLOWUP_TEXTS[sentCount] ?? null;
}

/** Waktu follow-up berikutnya setelah follow-up terkirim pada `sentAt`: besok pukul 12.00 WITA. */
export function nextFollowupAfter(sentAt: Date): Date {
  const { date } = witaParts(sentAt); // tanggal WITA hari ini, format YYYY-MM-DD
  const [y, m, d] = date.split("-").map(Number);
  // 12.00 WITA = 04.00 UTC. Date.UTC menangani pergantian bulan/tahun.
  return new Date(Date.UTC(y, m - 1, d + 1, 4, 0, 0));
}

/** Waktu follow-up pertama: 3 jam setelah pesan jadwal dikirim. */
export function firstFollowupAt(anchorAt: Date): Date {
  return new Date(anchorAt.getTime() + FOLLOWUP_DELAY_MS);
}
