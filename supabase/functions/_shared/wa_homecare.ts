// Aturan home care untuk agent WA (dipakai wa-ai-reply dan scripts/test-wa-homecare.ts).
// Tanpa import Deno: harus tetap bisa dijalankan dengan node --experimental-strip-types.
//
// Prinsip (permintaan owner, 22 Des 2026): agent TIDAK boleh menjawab apakah home care bisa/tersedia
// dan TIDAK boleh menjanjikan slot home care. Agent hanya menanyakan keluhan dan alamat lengkap,
// lalu menyerahkan ke admin untuk mengecek jadwal. Bila admin sudah menyatakan home care penuh
// pada hari itu, agent tidak boleh mengatakan tersedia.

/** Penanda percakapan home care. "dirumah"/"rmh" ikut karena pasien sering menulis begitu (kasus Selvinia 22 Des 2026),
 *  begitu juga "k rumah", "krmh", "kermh" (26 Des 2026). */
export const HOMECARE_RE = /home?\s?(care|service|visit)|(datang|dateng|dtg|dtng|kunjung\w*|visit|panggil\w*|ke)\s*(ke?\s*)?rumah(?!\s*sakit)|\bk(e|r)?\s?(rumah|rmh|rmah|rumh)(?!\s*sakit)(?!\w*\s*sakit)|\bdi\s?rumah(?!\s*sakit)|\b(ke|di)\s?rmh\b|(terapi|fisio\w*|pijat|visit)\s+di?\s?(rumah|rmh)(?!\s*sakit)|terapis\s+(yang\s+)?(datang|ke)/i;

/** Admin menyatakan home care penuh / habis / tidak bisa hari itu. */
const HOMECARE_WORD_RE = /home\s?care|homecare|home\s?visit/i;
const FULL_RE = /\b(full|penuh|habis|terisi)\b|sudah\s+(booking|terisi|dibooking)|tidak\s+(ada|tersedia)\s+(jadwal|slot|kosong)|(tidak|belum)\s+(bisa|tersedia)/i;

/** Balasan agent yang menyatakan home care bisa/tersedia/ada jadwal. */
const CLAIM_AVAILABLE_RE = /(home\s?care|homecare|layanan|datang\s+ke\s+rumah|fisioterapis\s+datang)[^.!?\n]{0,60}\b(bisa|tersedia|ada\s+(jadwal|slot)|available)\b|\b(bisa|tersedia|ada\s+(jadwal|slot))\b[^.!?\n]{0,30}(home\s?care|homecare|datang\s+ke\s+rumah)/i;

/** Balasan pengganti bila model tetap menjawab ketersediaan. Hanya meminta keluhan dan alamat. */
export const HOMECARE_SAFE_REPLY = "Baik kak, untuk home care nanti kami cek jadwalnya dulu ya. Boleh kami tahu keluhan yang sedang dirasakan, dan alamat lengkap tempat kunjungan kak? 🙏";

/** Baris transkrip: "[YYYY-MM-DD HH:MM] Klinik: isi". Hanya baris klinik pada tanggal `isoDay` (WITA). */
function sameDayClinicLines(transcript: string, isoDay: string): string[] {
  const out: string[] = [];
  for (const l of transcript.split("\n")) {
    const m = l.match(/^\[(\d{4}-\d{2}-\d{2})[ T][^\]]*\]\s*Klinik[^:]*:\s*([\s\S]*)$/);
    if (m && m[1] === isoDay) out.push(m[2]);
  }
  return out;
}

/**
 * True bila admin/klinik sudah menyatakan home care penuh pada hari `isoDay` (YYYY-MM-DD, WITA).
 * Sengaja lengket untuk sisa hari: sekali admin bilang penuh, agent tidak menyebut tersedia lagi
 * walau ada balasan agent lama yang keliru di riwayat.
 */
export function homecareFullOnDay(transcript: string, isoDay: string): boolean {
  return sameDayClinicLines(transcript, isoDay).some((body) => HOMECARE_WORD_RE.test(body) && FULL_RE.test(body));
}

/** True bila teks balasan agent menyatakan home care bisa/tersedia. */
export function homecareClaimsAvailable(reply: string): boolean {
  return CLAIM_AVAILABLE_RE.test(String(reply || ""));
}

/** Hari ini menurut jam dinding WITA (UTC+8), format YYYY-MM-DD. */
export function witaIsoDay(nowMs: number = Date.now()): string {
  return new Date(nowMs + 8 * 3600_000).toISOString().slice(0, 10);
}
