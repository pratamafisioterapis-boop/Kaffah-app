// Fungsi murni untuk relay pertanyaan pasien -> terapis -> pasien (agent WhatsApp Kaffah).
// Tanpa akses database/jaringan supaya bisa diuji dengan node (scripts/test-wa-relay.ts).

/** Jenis relay yang jawabannya diteruskan ke pasien (titipan tidak). */
export const ANSWERABLE_KINDS = ["keluhan_pasca", "pertanyaan_klinis"] as const;

/**
 * Pertanyaan pasien tentang kondisi/terapinya SENDIRI yang perlu dijawab terapis (diagnosa, hasil, larangan, latihan,
 * obat, perkembangan). Hanya dipakai untuk memilih model penuh (bukan model murah) dan memberi petunjuk ke agent;
 * keputusan akhir tetap di agent.
 */
export const CLINICAL_Q_RE = new RegExp(
  [
    "diagnos",
    "sakit apa",
    "penyakit(nya)? (saya|aku|apa)",
    "(kondisi|cedera|masalah)(nya)? (saya|aku)",
    "hasil (periksa|pemeriksaan|asesmen|assesment|assessment|evaluasi|terapi|rontgen|mri|ct|usg)",
    "(saya|aku) (kenapa|kena apa)",
    "boleh(kah)? (saya |aku )?(olahraga|lari|jogging|senam|renang|berenang|gym|fitness|angkat|main|futsal|badminton|naik|kerja|pijat|urut|dipijat|diurut)",
    "kompres (es|panas|hangat|dingin)",
    "(latihan|gerakan) (di rumah|apa|yang|untuk)",
    "\\bobat\\b|salep|koyo|suplemen",
    "perlu (operasi|ke dokter|rontgen|mri)",
    // Sisa sesi/kuota paket (berapa kali/sesi lagi) BUKAN pertanyaan klinis: agent menjawab dari data paket (permintaan Adi, 15 Des).
    "(sampai|berapa) lama lagi",
    // Perkiraan kesembuhan (mis. "berapa kali lagi sampai sembuh") tetap ke terapis.
    "(sampai|biar|supaya|agar|baru) (sembuh|pulih|normal)",
    "(sudah|udah) (membaik|ada perkembangan|sembuh)",
    "pantang(an)?|tidak boleh (apa|ngapain)|ga boleh (apa|ngapain)|gak boleh (apa|ngapain)",
  ].join("|"),
  "i",
);

export function isClinicalQuestion(text: string): boolean {
  return CLINICAL_Q_RE.test(String(text || ""));
}

export const relayCode = (refNo: number | string | null | undefined): string =>
  refNo === null || refNo === undefined || refNo === "" ? "" : `#${refNo}`;

/** Kode pertanyaan yang ditulis terapis di jawabannya: "#12", "# 12", "kode 12", "kode #12". */
export function extractRelayCode(text: string): number | null {
  const m = String(text || "").match(/(?:^|[^\w#])(?:kode\s*#?\s*|#\s*)(\d{1,7})\b/i);
  return m ? Number(m[1]) : null;
}

/** Buang kode di awal/akhir jawaban terapis ("#12 ...", "... kode 12") sebelum dirapikan untuk pasien. */
export function stripRelayCode(text: string): string {
  return String(text || "")
    .replace(/^\s*(?:kode\s*)?#\s*\d{1,7}\s*[:.\-,]?\s*/i, "")
    .replace(/^\s*kode\s*\d{1,7}\s*[:.\-,]?\s*/i, "")
    .replace(/\s*[\(\[]?\s*(?:kode\s*)?#\s*\d{1,7}\s*[\)\]]?\s*$/i, "")
    .trim();
}

export type OpenRelay = {
  id: string;
  kind: string;
  ref_no?: number | null;
  template_wamid?: string | null;
  patient_name?: string | null;
  created_at?: string | null;
};

export type RelayPick<T> =
  | { kind: "target"; target: T; via: "kutipan" | "kode" | "satu-satunya" }
  | { kind: "ambiguous"; candidates: T[] }
  | { kind: "none" };

/**
 * Pilih pertanyaan/keluhan yang dijawab terapis. Urutan: pesan template yang dikutip (Balas) > kode di jawaban >
 * satu-satunya yang terbuka. Lebih dari satu tanpa petunjuk = ambiguous (jangan menebak pasien).
 * `open` hanya berisi relay terbuka milik terapis ini.
 */
export function pickRelayForReply<T extends OpenRelay>(
  open: T[],
  reply: { replyToWamid?: string | null; text: string },
): RelayPick<T> {
  const answerable = open.filter((r) => (ANSWERABLE_KINDS as readonly string[]).includes(r.kind));
  if (!answerable.length) return { kind: "none" };
  const quoted = String(reply.replyToWamid || "").trim();
  if (quoted) {
    const hit = answerable.find((r) => r.template_wamid && r.template_wamid === quoted);
    if (hit) return { kind: "target", target: hit, via: "kutipan" };
  }
  const code = extractRelayCode(reply.text);
  if (code !== null) {
    const hit = answerable.find((r) => Number(r.ref_no) === code);
    if (hit) return { kind: "target", target: hit, via: "kode" };
  }
  if (answerable.length === 1) return { kind: "target", target: answerable[0], via: "satu-satunya" };
  return { kind: "ambiguous", candidates: answerable };
}

/** Pesan ke terapis bila jawabannya tidak bisa dipastikan untuk pasien yang mana. */
export function ambiguousPrompt(candidates: OpenRelay[]): string {
  const list = candidates
    .map((r) => `${relayCode(r.ref_no) || "-"} ${r.patient_name || "pasien"}`)
    .join(", ");
  return `Terima kasih. Ada ${candidates.length} pertanyaan pasien yang sedang menunggu jawaban (${list}). ` +
    `Supaya tidak tertukar, mohon kirim ulang jawabannya dengan menekan Balas pada pesan pertanyaan yang dimaksud, ` +
    `atau tulis kodenya di awal jawaban, misalnya "${relayCode(candidates[0]?.ref_no) || "#1"} jawabannya ...".`;
}

/** Topik singkat untuk template (variabel {{topik}}). */
export function relayTopic(raw: unknown): string {
  const t = String(raw ?? "").normalize("NFKC").replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
  return t.slice(0, 40) || "Pertanyaan klinis";
}
