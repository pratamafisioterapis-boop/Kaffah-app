// Pasien yang mengabari dirinya terlambat ke jadwal (permintaan owner, 23 Des 2026).
// Agent tidak membalas; chat diserahkan diam ke admin. Tanpa import Deno.
//
// Kasus: Ibu Yayuk, 23 Des 2026 13.56 WITA, "Maaf mbak telat hujan deras di km 15 mbak",
// lalu agent membalas "Baik Bu, nanti kami sampaikan ke fisio yang menangani ya...".

/** Kata kabar keterlambatan dari pasien. Hanya kata yang jelas: "telat", "terlambat", "kesiangan", "ketinggalan". */
const LATE_RE = /\b(telat|terlambat|kesiangan|ketinggalan|molor)\b/i;

/** Pertanyaan tentang jadwal lain (mis. "boleh telat sampai jam 5?") tetap diurus admin juga, jadi tidak dibedakan. */
export function isLateNotice(body: string): boolean {
  const t = String(body || "").trim();
  return t.length > 0 && LATE_RE.test(t);
}
