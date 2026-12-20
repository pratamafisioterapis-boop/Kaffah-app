// Fungsi murni untuk "terapis minta pesan diteruskan ke pasien" (agent WhatsApp Kaffah).
// Contoh: terapis mengirim beberapa link video + daftar latihan ke nomor klinik, lalu
// "Tolong forward ke wa mamahnya muhammad rafly". Tanpa akses database/jaringan supaya bisa diuji
// dengan node (scripts/test-wa-therapist-forward.ts).

/** Kata kerja permintaan meneruskan. Harus diikuti "ke ..." (tujuan). */
const STRONG_VERB = "(?:forward(?:kan|in)?|fwd|teruskan|terusin|diteruskan)";
const FORWARD_VERB = `(?:${STRONG_VERB}|sampaikan|sampein|kirim(?:kan|in)?|share(?:kan)?)`;
const STRONG_RE = new RegExp(`\\b${STRONG_VERB}\\b`, "i");
export const FORWARD_REQ_RE = new RegExp(`\\b${FORWARD_VERB}\\b[^\\n]{0,40}?\\bke\\s+(.+)$`, "i");

// Kata yang bukan bagian nama pasien: hubungan keluarga, sapaan, kata pengisi.
const STOPWORDS = new Set([
  "wa", "whatsapp", "nomor", "nomer", "no", "hp", "ke", "nya", "pasien", "pasienku", "pasien saya",
  "mamah", "mama", "mamak", "mami", "ibu", "ibunya", "bunda", "umi", "papa", "papah", "bapak", "bapaknya", "ayah", "abi",
  "orang", "tua", "ortu", "ortunya", "istri", "suami", "anak", "keluarga", "adik", "kakak", "kaka", "ka", "kak",
  "mba", "mbak", "mas", "pak", "bu", "dek", "adek", "an", "a.n", "atas", "nama", "yang", "yg", "si", "sdr", "sdri",
  "ya", "yah", "yaa", "yaaa", "min", "admin", "please", "pls", "plis", "makasih", "terima", "kasih", "thanks", "thx",
  "dong", "donk", "aja", "saja", "sekalian", "juga", "segera", "skrg", "sekarang", "tolong", "mohon", "untuk", "buat",
  "dari", "saya", "aku", "ini", "itu", "tsb", "tersebut", "semua", "semuanya", "pesan", "chat", "link", "video", "latihan",
]);

/** Ejaan nama dilonggarkan: rafly = rafli, muhammad = muhamad. */
export function foldName(s: string): string {
  return String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z\s]/g, " ")
    .replace(/y/g, "i").replace(/(.)\1+/g, "$1").replace(/\s+/g, " ").trim();
}

/** Ambil petunjuk nama pasien dari permintaan terapis, atau null bila ini bukan permintaan meneruskan. */
/**
 * `strong` = kata kerja jelas meneruskan (forward/teruskan). Hanya permintaan `strong` yang dijawab ke terapis
 * bila pasiennya tidak ketemu; "kirim ke ..." bisa saja obrolan biasa, jadi didiamkan bila tidak cocok.
 */
export function parseForwardRequest(text: string): { nameHint: string; tokens: string[]; strong: boolean } | null {
  const line = String(text || "").split(/\n/).find((l) => FORWARD_REQ_RE.test(l));
  if (!line) return null;
  const m = line.match(FORWARD_REQ_RE);
  if (!m) return null;
  const words = m[1].toLowerCase()
    .replace(/(mamah|mama|mamak|ibu|bapak|papa|papah|ayah|ortu|bunda|anak|istri|suami|kakak|adik)nya\b/g, "$1")
    .replace(/[^\p{L}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const kept = words.filter((w) => !STOPWORDS.has(w) && w.length >= 3);
  const tokens = kept.map(foldName).filter((w) => w.length >= 3);
  if (!tokens.length) return null;
  return { nameHint: kept.join(" "), tokens, strong: STRONG_RE.test(line) };
}

export type ForwardCandidate = { id: string; full_name: string | null; nickname?: string | null; phone?: string | null };

/**
 * Pasien (dari daftar pasien terapis ini) yang namanya memuat SEMUA token petunjuk.
 * Token cocok bila sama atau awalan kata nama (min. 3 huruf), setelah ejaan dilonggarkan.
 */
export function matchForwardPatients<T extends ForwardCandidate>(candidates: T[], tokens: string[]): T[] {
  const seen = new Set<string>();
  return candidates.filter((p) => {
    if (seen.has(p.id)) return false;
    const words = foldName(`${p.full_name || ""} ${p.nickname || ""}`).split(" ").filter(Boolean);
    const ok = tokens.every((t) => words.some((w) => w === t || (t.length >= 3 && w.startsWith(t))));
    if (ok) seen.add(p.id);
    return ok;
  });
}

export type ForwardMsg = {
  id: string;
  direction: string;
  msg_type: string | null;
  body: string | null;
  created_at: string;
  wa_message_id?: string | null;
};

const SKIP_TYPES = new Set(["reaction", "sticker"]);
/** Basa-basi yang bukan isi untuk pasien. */
const CHITCHAT_RE = /^(ok(e|ey)?|siap|sip|ya|iya|makasih|terima kasih|thanks|thx|wkwk\w*|haha\w*|hehe\w*)[\s!.🙏]*$/i;

/**
 * Isi yang diteruskan: pesan terapis tepat sebelum permintaan, mundur sampai bertemu pesan keluar klinik,
 * jeda > 15 menit, umur > 90 menit dari permintaan, atau permintaan meneruskan sebelumnya. Bila permintaan
 * mengutip (Balas) satu pesan terapis, hanya pesan itu. Paling banyak `max` pesan, urut lama -> baru.
 */
export function pickForwardContent(
  msgs: ForwardMsg[],
  request: { id: string; created_at: string; reply_to_wa_message_id?: string | null },
  max = 8,
): { items: ForwardMsg[]; skippedMedia: number } {
  const sorted = [...msgs].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const isContent = (m: ForwardMsg) => m.direction === "in" && !SKIP_TYPES.has(String(m.msg_type || "")) && String(m.body || "").trim() !== "";
  if (request.reply_to_wa_message_id) {
    const quoted = sorted.find((m) => m.wa_message_id && m.wa_message_id === request.reply_to_wa_message_id);
    if (quoted && isContent(quoted)) {
      const media = quoted.msg_type && quoted.msg_type !== "text" ? 1 : 0;
      return { items: media ? [] : [quoted], skippedMedia: media };
    }
  }
  const reqAt = Date.parse(request.created_at);
  const idx = sorted.findIndex((m) => m.id === request.id);
  const before = idx >= 0 ? sorted.slice(0, idx) : sorted.filter((m) => Date.parse(m.created_at) <= reqAt && m.id !== request.id);
  const picked: ForwardMsg[] = [];
  let skippedMedia = 0;
  let prevAt = reqAt;
  for (let i = before.length - 1; i >= 0; i--) {
    const m = before[i];
    const at = Date.parse(m.created_at);
    if (m.direction !== "in") break;
    if (prevAt - at > 15 * 60e3 || reqAt - at > 90 * 60e3) break;
    if (parseForwardRequest(String(m.body || ""))) break;
    prevAt = at;
    if (!isContent(m)) continue;
    if (m.msg_type && m.msg_type !== "text") { skippedMedia++; continue; }
    if (CHITCHAT_RE.test(String(m.body || "").trim())) continue;
    picked.unshift(m);
    if (picked.length >= max) break;
  }
  return { items: picked, skippedMedia };
}

/** "Annisa Septiyani,S.Kes.,Ftr" -> "Fisio Annisa". */
export function therapistCallName(name: string | null | undefined): string {
  const first = String(name || "").split(/[,]/)[0].trim().split(/\s+/)[0] || "";
  return first ? `Fisio ${first}` : "terapis Anda";
}

/** Kalimat pembuka ke pasien sebelum isi dari terapis. */
export function forwardHeader(therapistName: string | null | undefined, patientName: string | null | undefined): string {
  const who = therapistCallName(therapistName);
  const pn = String(patientName || "").trim();
  return `Halo, berikut pesan dari ${who}${pn ? ` untuk ${pn}` : ""} 🙏`;
}

/** 4 digit terakhir nomor (untuk konfirmasi ke terapis tanpa membuka nomor lengkap). */
export const phoneTail = (p: string | null | undefined) => {
  const d = String(p || "").replace(/\D/g, "");
  return d ? `…${d.slice(-4)}` : "-";
};
