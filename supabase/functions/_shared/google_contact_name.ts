// Nama kontak Google untuk nomor HP pasien Kaffah.
//
// Aturan (dari Pak Adi, 15 Des 2026, sama dengan impor kontak massal "Pasien Kaffah Px"):
// - Nomor milik pasien sendiri:            "Px. {sapaan} {nama lengkap}"
// - Pasien pemegang nomor + keluarganya:   "Px. {sapaan} {nama lengkap} ({panggilan pasien lain, ...})"
// - Pemilik nomor bukan pasien (cuma booking untuk keluarga):
//                                          "{sapaan pemilik} {nama pemilik} (Px. {panggilan pasien, ...})"
// - Sapaan diambil dari kata pertama nama panggilan (Bapak, Ibu, Ka, An., ...).
//   Kalau nama panggilan tidak diawali sapaan, nama ditulis tanpa sapaan.
// - Nomor Ibu Rita Sahara tidak disentuh: kontaknya tetap "mamak".
//
// File ini murni (tanpa Deno API) supaya bisa dites dengan Node.

export type ContactPatient = {
  id?: string;
  medical_record_number?: string | null;
  full_name?: string | null;
  nickname?: string | null;
  phone?: string | null;
  phone_owner_name?: string | null;
  phone_owner_relation?: string | null;
  phone_owner_title?: string | null;
  status?: string | null;
};

// Nomor yang kontaknya tidak boleh diubah sinkron (kontak pribadi Pak Adi).
export const PROTECTED_PHONES = new Set<string>(["6285750400107"]); // Ibu Rita Sahara: "mamak"

export const CONTACT_LABEL = "Pasien Kaffah Px";

const SAPAAN = new Set(
  [
    "bapak", "pak", "ibu", "bu", "mas", "mba", "mbak", "ka", "kak", "kakak",
    "an.", "an", "adik", "adek", "dek", "ms", "mr", "mrs", "dr.", "drg.", "dr", "drg",
    "om", "tante", "oma", "opa", "nenek", "kakek", "bang", "abang", "teh", "aa",
  ],
);

/** Nomor HP dalam bentuk angka internasional (62812...), atau "" kalau tidak bisa dipakai. */
export function normalizePhone(raw: string | null | undefined): string {
  const text = String(raw ?? "").trim();
  if (!text) return "";
  let digits = text.replace(/\D/g, "");
  if (!digits || /^0+$/.test(digits)) return "";
  if (text.startsWith("+") && !digits.startsWith("62")) {
    // Nomor luar negeri yang ditulis lengkap dengan kode negara.
    return digits.length >= 8 && digits.length <= 15 ? digits : "";
  }
  digits = digits.replace(/^0+/, "");
  if (digits.startsWith("62")) digits = "62" + digits.slice(2).replace(/^0+/, "");
  else if (digits.startsWith("8")) digits = "62" + digits;
  else return "";
  return /^628\d{8,12}$/.test(digits) ? digits : "";
}

export function cleanName(raw: string | null | undefined): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "").trim();
}

function firstWord(text: string): string {
  return text.split(" ")[0] ?? "";
}

// Gelar (dr., drg.) boleh jadi sapaan dari nama panggilan, tapi tidak menggantikan "Bapak"/"Ibu"
// di depan nama lengkap: "Ibu dr. Tien ..." tetap diberi "Ibu".
const GELAR = new Set(["dr.", "drg.", "dr", "drg"]);

function isSapaan(word: string): boolean {
  return SAPAAN.has(word.toLowerCase());
}

/** Sapaan dari nama panggilan ("Bapak Eko" -> "Bapak"), atau "" kalau tidak ada. */
export function sapaanOf(nickname: string | null | undefined): string {
  const nick = cleanName(nickname);
  if (!nick.includes(" ")) return "";
  const word = firstWord(nick);
  return isSapaan(word) ? word : "";
}

/** "Px." + sapaan + nama lengkap, tanpa menggandakan sapaan yang sudah ada di nama lengkap. */
function withSapaan(sapaan: string, name: string): string {
  const first = firstWord(name).toLowerCase();
  if (!sapaan || (SAPAAN.has(first) && !GELAR.has(first))) return name;
  return `${sapaan} ${name}`;
}

/** Nama panggilan untuk daftar dalam kurung; kalau kosong pakai kata pertama nama lengkap. */
export function nickLabel(p: ContactPatient): string {
  const nick = cleanName(p.nickname);
  if (nick) return nick;
  return firstWord(cleanName(p.full_name));
}

/**
 * Panggilan pasien untuk daftar dalam kurung. Kalau dua pasien punya panggilan sama
 * ("Ibu Siti", "Ibu Siti"), keduanya ditulis sapaan + nama lengkap supaya bisa dibedakan.
 */
function listLabels(patients: ContactPatient[]): string {
  const labels = patients.map(nickLabel);
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l.toLowerCase(), (counts.get(l.toLowerCase()) ?? 0) + 1);
  return patients
    .map((p, i) =>
      (counts.get(labels[i].toLowerCase()) ?? 0) > 1
        ? withSapaan(sapaanOf(p.nickname), cleanName(p.full_name))
        : labels[i]
    )
    .filter(Boolean)
    .join(", ");
}

function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  return cleanName(a).toLowerCase() === cleanName(b).toLowerCase();
}

/** Nomor dianggap milik pasien itu sendiri. */
export function isOwnNumber(p: ContactPatient): boolean {
  const relation = String(p.phone_owner_relation ?? "").trim().toLowerCase();
  if (relation === "sendiri") return true;
  const owner = cleanName(p.phone_owner_name);
  return !owner || sameName(owner, p.full_name);
}

function byRecordNumber(a: ContactPatient, b: ContactPatient): number {
  return String(a.medical_record_number ?? "").localeCompare(String(b.medical_record_number ?? ""));
}

/**
 * Nama kontak untuk satu nomor HP, dari semua pasien aktif yang memakai nomor itu.
 * Mengembalikan "" kalau tidak ada pasien aktif (kontak tidak perlu dibuat).
 */
export function buildContactName(patientsOnPhone: ContactPatient[]): string {
  const seen = new Set<string>();
  const patients = patientsOnPhone
    .filter((p) => (p.status ?? "aktif") === "aktif" && cleanName(p.full_name))
    .sort(byRecordNumber)
    .filter((p) => {
      // Pasien yang sama tercatat dua kali (RM ganda) cukup sekali.
      const key = cleanName(p.full_name).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (patients.length === 0) return "";

  const holder = patients.find(isOwnNumber);
  if (holder) {
    const holderFirst = firstWord(cleanName(holder.full_name)).toLowerCase();
    const others = patients.filter((p) =>
      p !== holder &&
      // Pasien yang sama dengan ejaan nama berbeda (RM ganda, sama-sama pemilik nomor) tidak diulang.
      !(isOwnNumber(p) && firstWord(cleanName(p.full_name)).toLowerCase() === holderFirst)
    );
    const main = `Px. ${withSapaan(sapaanOf(holder.nickname), cleanName(holder.full_name))}`;
    return others.length ? `${main} (${listLabels(others)})` : main;
  }

  // Pemilik nomor bukan pasien: pakai nama pemilik yang paling sering dicatat.
  const counts = new Map<string, { name: string; title: string; n: number }>();
  for (const p of patients) {
    const name = cleanName(p.phone_owner_name);
    const key = name.toLowerCase();
    const entry = counts.get(key) ?? { name, title: cleanName(p.phone_owner_title), n: 0 };
    entry.n += 1;
    if (!entry.title) entry.title = cleanName(p.phone_owner_title);
    counts.set(key, entry);
  }
  const owner = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  return `${withSapaan(owner.title, owner.name)} (Px. ${listLabels(patients)})`;
}
