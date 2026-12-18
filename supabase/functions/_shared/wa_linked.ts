/**
 * Pasien yang TERHUBUNG dengan pengirim chat lewat data rujukan (patients.referred_by_patient_id), walau nomornya
 * berbeda dan belum masuk grup keluarga. Contoh: Bu Endang chat "saya berdua sama kakak saya"; kakaknya (Lisa Rini)
 * sudah pasien lama dengan nomor sendiri dan tercatat sebagai rujukan Bu Endang. Tanpa petunjuk ini agent hanya melihat
 * pasien di nomor pengirim, lalu meminta nama lengkap kakaknya seolah pasien baru.
 *
 * Fungsi di sini murni (tanpa Deno/Supabase) supaya bisa diuji dengan Node.
 */
import { patientText, sameName } from "./wa_sender.ts";

export type LinkedPatient = {
  id: string;
  full_name: string;
  /** Nama panggilan PERSIS dari data pasien (mis. "Ibu Lisa"); dipakai apa adanya sebagai sapaan. */
  nickname?: string | null;
  gender?: string | null;
  age?: number | null;
  /**
   * dirujuk_pengirim = pasien ini dirujuk oleh pasien di nomor chat; merujuk_pengirim = pasien ini yang merujuk;
   * grup_teman = satu grup teman/kolega dengan pasien di nomor chat (via = nama grup).
   */
  link: "dirujuk_pengirim" | "merujuk_pengirim" | "grup_teman";
  /** Nama pasien di nomor chat yang terhubung (biasanya pengirim sendiri). */
  via?: string | null;
};

export type Mention = {
  /** Kata hubungan yang disebut pengirim, bentuk baku: kakak, adik, ibu, bapak, suami, istri, anak, nenek, kakek, keluarga, teman. */
  relation: string;
};

const MINE = "(?:ku\\b|\\s*(?:saya|sy|aku|gue|gw|nya)\\b)";
const WITH = "(?:sama|sm|dengan|dgn|bareng|brg|ajak|ama|plus|dan)";
const WORDS: { re: string; relation: string }[] = [
  { re: "kakak|kaka|kk", relation: "kakak" },
  { re: "adik|adek|adk|dik", relation: "adik" },
  { re: "ibu|mama|mamah|mami|bunda|emak|mak|umi", relation: "ibu" },
  { re: "bapak|bpk|papa|papah|ayah|abah|abi", relation: "bapak" },
  { re: "suami", relation: "suami" },
  { re: "istri|isteri", relation: "istri" },
  { re: "anak|putra|putri", relation: "anak" },
  { re: "nenek|oma", relation: "nenek" },
  { re: "kakek|opa", relation: "kakek" },
  { re: "mertua|ipar|sepupu|keponakan|ponakan|tante|om|paman|bibi|saudara|sodara|keluarga|ortu", relation: "keluarga" },
  { re: "teman|temen|kawan|sahabat|rekan|kolega|kolegaku", relation: "teman" },
];

/**
 * Pengirim menyebut orang lain lewat kata hubungan ("berdua sama kakak saya", "mau daftarin ibu saya", "sama adik").
 * Hanya baris pesan pasien yang dibaca. "kak" sendirian TIDAK dihitung karena itu sapaan ke admin ("siap kak").
 */
export function mentionedRelation(transcript: string): Mention | null {
  const t = patientText(transcript);
  if (!t) return null;
  // Sebutan TERAKHIR yang dipakai: "kakak saya" kemarin lalu "adik saya" hari ini = adik.
  let best: { at: number; relation: string } | null = null;
  for (const w of WORDS) {
    const res = [
      new RegExp(`\\b(?:${w.re})${MINE}`, "g"),
      new RegExp(`\\b${WITH}\\s+(?:${w.re})\\b`, "g"),
      new RegExp(`\\b(?:buat|untuk|utk|bwt|daftar(?:in|kan)?)\\s+(?:${w.re})\\b`, "g"),
    ];
    for (const re of res) {
      for (const m of t.matchAll(re)) {
        const at = (m.index ?? 0) + m[0].length;
        if (!best || at > best.at) best = { at, relation: w.relation };
      }
    }
  }
  return best ? { relation: best.relation } : null;
}

function genderOf(g: unknown): "L" | "P" | null {
  const s = String(g || "").toLowerCase();
  if (/^(laki|male|l$|pria)/.test(s)) return "L";
  if (/^(perempuan|female|p$|wanita)/.test(s)) return "P";
  return null;
}

/**
 * Apakah pasien terhubung bisa jadi orang yang disebut? Hanya menyaring yang jelas TIDAK mungkin (kakak yang lebih muda,
 * suami perempuan, anak yang lebih tua); data kosong dianggap mungkin.
 */
export function fitsRelation(relation: string, p: LinkedPatient, senderAge: number | null, senderGender: string | null = null): boolean {
  const age = typeof p.age === "number" ? p.age : null;
  const g = genderOf(p.gender);
  const diff = age !== null && senderAge !== null ? age - senderAge : null;
  switch (relation) {
    case "kakak": return diff === null || diff >= 0;
    case "adik": return diff === null || diff <= 0;
    case "ibu": return (g === null || g === "P") && (diff === null || diff >= 12);
    case "bapak": return (g === null || g === "L") && (diff === null || diff >= 12);
    case "nenek": return (g === null || g === "P") && (diff === null || diff >= 25);
    case "kakek": return (g === null || g === "L") && (diff === null || diff >= 25);
    case "anak": return diff === null || diff <= -12;
    case "suami": return (g === null || g === "L") && (genderOf(senderGender) !== "L");
    case "istri": return (g === null || g === "P") && (genderOf(senderGender) !== "P");
    default: return true; // keluarga/teman: siapa pun bisa
  }
}

/** Sapaan pasien terhubung: nama panggilan tersimpan apa adanya; bila kosong, kata pertama nama lengkap. */
export function linkedCallName(p: LinkedPatient): string {
  const nick = String(p.nickname || "").trim();
  return nick || String(p.full_name || "").trim().split(/\s+/)[0] || "";
}

/**
 * Petunjuk untuk agent. Kosong bila pengirim tidak menyebut orang lain atau tidak ada pasien terhubung, supaya nama
 * pasien lain tidak pernah disebut tanpa diminta.
 */
export function linkedPatientHint(opts: {
  linked: LinkedPatient[];
  transcript: string;
  senderAge?: number | null;
  senderGender?: string | null;
}): string {
  const { linked, transcript } = opts;
  if (!linked.length) return "";
  const m = mentionedRelation(transcript);
  if (!m) return "";
  const fits = linked.filter((p) => fitsRelation(m.relation, p, opts.senderAge ?? null, opts.senderGender ?? null));
  // Yang cocok saja yang ditunjukkan, supaya nama pasien lain tidak ikut disebut. Bila tidak ada yang cocok, semua
  // ditunjukkan hanya untuk mencocokkan nama yang nanti disebut pengirim.
  const rows = (fits.length ? fits : linked).map((p) => ({
    patient_id: p.id,
    full_name: String(p.full_name || "").trim(),
    sapaan: linkedCallName(p),
    age: p.age ?? null,
    gender: p.gender ?? null,
    hubungan_data: p.link === "dirujuk_pengirim" ? `dirujuk oleh ${p.via || "pengirim"}`
      : p.link === "merujuk_pengirim" ? `merujuk ${p.via || "pengirim"}`
      : `satu grup teman/kolega${p.via ? ` (${p.via})` : ""}`,
    cocok_dengan_sebutan: fits.includes(p),
  }));
  const rel = m.relation;
  let how: string;
  if (fits.length === 1) {
    const s = linkedCallName(fits[0]);
    how = `Pengirim menyebut "${rel}" dan TEPAT SATU pasien terhubung cocok: ${String(fits[0].full_name).trim()} (patient_id ${fits[0].id}). ` +
      `Jangan minta nama lengkap atau keluhannya seperti pasien baru. Konfirmasi singkat dengan sapaannya, mis. "Untuk ${s} ya, Bu?" ` +
      `(sesuaikan Bu/Pak/Kak dengan sapaan pengirim). Setelah pengirim membenarkan, atau bila pengirim sudah menyebut nama yang cocok, ` +
      `booking dengan patient_id itu (pengirim = pemesan). Bila pengirim bilang bukan, baru minta nama lengkap dan keluhan.`;
  } else if (fits.length > 1) {
    how = `Pengirim menyebut "${rel}" dan beberapa pasien terhubung cocok: tanyakan sekali dengan menyebut sapaan mereka ` +
      `(${fits.map(linkedCallName).join(" atau ")}), jangan minta nama lengkap. Pakai patient_id yang dipilih pengirim.`;
  } else {
    how = `Pengirim menyebut "${rel}" tetapi tidak ada pasien terhubung yang cocok (umur/jenis kelamin). Perlakukan seperti biasa ` +
      `(minta nama lengkap dan keluhan), KECUALI nama yang lalu disebut pengirim cocok dengan pasien di daftar ini: pakai patient_id-nya.`;
  }
  return [
    `PASIEN LAMA TERHUBUNG DENGAN PENGIRIM lewat data rujukan atau grup teman/kolega (nomor HP-nya sendiri, bukan nomor chat ini): ${JSON.stringify(rows)}`,
    how,
    `Sapaan pasien terhubung = field "sapaan" PERSIS seperti tercatat (mis. "${rows[0].sapaan}"). JANGAN membentuk sapaan dari kata hubungan ` +
      `("Kak ..." karena dia kakak pengirim) dan jangan mengganti nama panggilannya. Hubungan di data hanya rujukan, jadi kata "${rel}" berasal dari pengirim. ` +
      `Jangan membuka data pasien terhubung selain nama/sapaan (jadwal, paket, nomor HP, riwayat). Jangan menyebut pasien terhubung yang tidak cocok.`,
  ].join("\n");
}

/** guest_name yang ternyata pasien terhubung (agent hendak membuat pasien baru padahal sudah terdaftar). */
export function linkedByName(name: string, linked: LinkedPatient[]): LinkedPatient[] {
  const n = String(name || "").trim();
  if (!n) return [];
  return linked.filter((p) => sameName(n, String(p.full_name || "")));
}
