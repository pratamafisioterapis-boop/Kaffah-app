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
 * Pasien LAMA (sudah pernah terapi): sapaan diambil dari nickname di database (sudah berawalan Pak/Bu/Kak/Mas/Mbak),
 * dan langkah 1 tidak menanyakan prosedur terapi lagi.
 */
export function followupTextReturning(sapaan: string, step: number): string | null {
  if (step === 0) return `Halo ${sapaan}, kami mau menanyakan apakah jadwal terapi yang kami kirim tadi sudah cocok? Kalau berkenan, kami bisa bantu pilihkan waktu yang pas ya.`;
  if (step === 1) return `Halo ${sapaan}, kalau masih ada yang ingin ditanyakan soal keluhannya, kami siap bantu kapan saja ya.`;
  return null;
}

/** Dipakai untuk mengenali teks follow-up pasien lama (langkah 1 dan 2) di inbox. */
const FOLLOWUP_RETURNING_RE = [
  /^Halo .+, kami mau menanyakan apakah jadwal terapi yang kami kirim tadi sudah cocok\? Kalau berkenan, kami bisa bantu pilihkan waktu yang pas ya\.$/,
  /^Halo .+, kalau masih ada yang ingin ditanyakan soal keluhannya, kami siap bantu kapan saja ya\.$/,
];

export const FOLLOWUP_TEMPLATE_NAME = "follow_up_jadwal";

const FOLLOWUP_TEMPLATE_TAIL =
  " kak, kami mau menanyakan apakah jadwal konsultasi yang kami kirim sudah cocok? Kalau kakak masih ingin booking atau ada yang ingin ditanyakan soal keluhannya, kami siap bantu kapan saja ya.";

/** Sapaan waktu (WITA): pagi < 11.00, siang < 15.00, sore < 18.00, selainnya malam. */
export function greetingFor(d: Date): string {
  const { minutes } = witaParts(d);
  if (minutes < 11 * 60) return "Selamat pagi";
  if (minutes < 15 * 60) return "Selamat siang";
  if (minutes < 18 * 60) return "Selamat sore";
  return "Selamat malam";
}

/** Teks lengkap template untuk sapaan tertentu (dipakai untuk mencatat pesan di inbox). */
export function followupTemplateText(salam: string): string {
  return `${salam}${FOLLOWUP_TEMPLATE_TAIL}`;
}

// Tawaran jadwal: memuat jam seperti 10.00 / 14:30, atau kata "tersedia", "slot", "kosong".
// Kata "jadwal" saja TIDAK cukup: balasan penutup ("kabari saja, kami bantu carikan jadwalnya") dan
// teks follow-up sendiri juga memuatnya, lalu terdaftar sebagai jadwal baru (kasus 21 Des 2026).
const SCHEDULE_RE = /\b\d{1,2}[.:]\d{2}\b|tersedia|slot|kosong/i;

// Konfirmasi jadwal yang SUDAH dibuat ("sudah kami jadwalkan ... 19.00"): bukan tawaran, tidak memicu follow-up.
const CONFIRM_RE = /\b(sudah|telah)\s+(kami\s+)?(jadwalkan|dijadwalkan|dibooking|booking|direservasi|reservasi|tercatat)\b|\btercatat\b/i;

// Kalimat yang memuat jam tetapi BUKAN tawaran slot: kabar pasien terlambat, jam tutup/operasional (kasus 23 Des 2026:
// "sedikit terlambat dari jadwal jam 12.00" dikira tawaran jadwal dan memicu follow-up ke pasien yang sudah hadir).
const NOT_OFFER_RE = /terlambat|telat|sedang\s+di\s+jalan|\btutup\b|jam\s+(buka|tutup|operasional|kerja)/i;
// Tawaran yang jelas tanpa daftar jam: "slot", "tersedia", "masih kosong", "masih ada/bisa".
// "ada jadwal kosong dengan terapis perempuan" (janji kabar nanti) TIDAK termasuk.
const OFFER_STRONG_RE = /\bslot\b|\btersedia\b|\bmasih\s+kosong\b|\byang\s+masih\s+kosong\b|\bmasih\s+(ada|bisa)\b/i;
// Satu jam saja baru tawaran bila ditanyakan: "Jam 12.00 bisa kak?", "cocok jam 12?", "pilih yang mana".
const OFFER_ASK_RE = /\bbisa\s+(kak|ka|bu|pak|ibu|bapak|mba|mas|ya)?\s*\?|\bberkenan\b|\bcocok\b|\bpilih\w*|\bmau\s+(yang|jam)\b/i;

/** Pesan klinik memuat daftar jadwal kosong: baris berisi jam saja di bawah judul tebal ("*Fisio Adi*\n10.30  |  15.00"),
 *  atau format lama dengan 🕒 (masih ada di chat yang berjalan). */
export function hasScheduleList(body: string | null | undefined): boolean {
  return /🕒|^\s*\*[^*\n]+\*\s*\n\s*\d{1,2}[.:]\d{2}(?:\s*\|\s*\d{1,2}[.:]\d{2})*\s*$/mu.test(String(body || ""));
}

/** Apakah isi pesan klinik ini berupa tawaran jadwal (bukan konfirmasi jadwal yang sudah dibuat)?
 *  Tawaran = daftar dua jam atau lebih, atau kata slot/tersedia/masih kosong, atau satu jam yang ditanyakan. */
export function isScheduleOffer(body: string | null | undefined): boolean {
  const s = String(body || "").trim();
  if (!s || !SCHEDULE_RE.test(s) || CONFIRM_RE.test(s)) return false;
  // Daftar jadwal tetap tawaran walau pembukanya menyebut jam tutup ("31 Desember kami tutup jam 19.00, yang kosong ...").
  if (hasScheduleList(s)) return true;
  if (NOT_OFFER_RE.test(s)) return false;
  const times = s.match(/\b\d{1,2}[.:]\d{2}\b/g)?.length ?? 0;
  if (OFFER_STRONG_RE.test(s)) return true;
  if (times >= 2) return true;
  return times === 1 && OFFER_ASK_RE.test(s);
}

// Pasien menyatakan tidak jadi / menunda / batal ("ga jadi", "belum bisa melanjutkan", "nanti saja", "batal").
// Pertanyaan biasa ("besok masih bisa?") dan reschedule ("tidak bisa hari ini, besok saja") TIDAK termasuk.
const DECLINE_RE = /\b(tidak|tdk|nggak|ngga|gak|ga|enggak|belum)\s+(jadi|usah|perlu|dulu|bisa\s+(melanjutkan|lanjut|dilanjutkan))\b|\bbelum\s+bisa\b|\b(batal|dibatalkan|membatalkan|cancel|menunda|ditunda|nanti\s+(saja|aja|dulu))\b/i;

/** Apakah pesan pasien ini penolakan / penundaan (follow-up tidak boleh dilanjutkan). */
export function isDeclineReply(body: string | null | undefined): boolean {
  const s = String(body || "").trim();
  return s.length > 0 && DECLINE_RE.test(s);
}

/** Apakah isi pesan ini salah satu teks follow-up otomatis (dipakai untuk mengenali pesan kita sendiri). */
export function isFollowupText(body: string | null | undefined): boolean {
  const s = String(body || "");
  if (FOLLOWUP_TEXTS.includes(s) || FOLLOWUP_RETURNING_RE.some((re) => re.test(s))) return true;
  return /^Selamat (pagi|siang|sore|malam)/.test(s) && s.endsWith(FOLLOWUP_TEMPLATE_TAIL);
}

/**
 * Teks yang dikirim untuk langkah berikutnya (0 = belum ada yang terkirim), atau null bila sudah habis.
 * `sapaan` = nickname pasien lama dari database; null = pasien baru (teks umum "Halo kak").
 */
export function followupTextFor(sentCount: number, sapaan: string | null = null): string | null {
  if (sapaan) return followupTextReturning(sapaan, sentCount);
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
