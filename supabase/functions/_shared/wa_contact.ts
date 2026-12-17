// Kartu kontak WhatsApp (vCard) yang dibagikan pengirim, mis. pasien lama mendaftarkan orang baru dengan
// "share kontak" alih-alih mengetik nomornya. Fungsi murni (tanpa Deno API) supaya bisa dites dengan Node:
//   node --experimental-strip-types scripts/test-wa-contact.ts
//
// Alur: webhook mengubah kartu kontak menjadi teks inbox dengan format tetap (describeSharedContacts), lalu
// wa-ai-reply membaca kembali nama + nomor dari transkrip (sharedContactsFromTranscript).

export type SharedContact = { name: string; phones: string[] }; // phones: format 62…, hanya angka

/** Nomor ke format 62… (angka saja). Kosong bila tidak tampak seperti nomor HP. */
export function contactPhone(raw: unknown): string {
  const text = String(raw ?? "").trim();
  let d = text.replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("0")) d = "62" + d.replace(/^0+/, "");
  else if (d.startsWith("8")) d = "62" + d;
  // Nomor luar negeri yang ditulis dengan kode negara (+60…, +65…) dibiarkan apa adanya.
  return d.length >= 9 && d.length <= 15 ? d : "";
}

/** 62822… -> 0822…, untuk ditampilkan ke admin dan dibaca agent. Nomor luar negeri tetap 6x…. */
export function localPhone(p: string): string {
  return p.startsWith("62") ? `0${p.slice(2)}` : p;
}

function nameOf(c: any): string {
  const n = c?.name;
  const s = typeof n === "string"
    ? n
    : (n?.formatted_name || [n?.first_name, n?.middle_name, n?.last_name].filter(Boolean).join(" ") || c?.display_name || "");
  return String(s).replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

function phonesFromVcard(vcard: unknown): string[] {
  let text = String(vcard ?? "");
  if (!text) return [];
  if (!/BEGIN:VCARD/i.test(text)) {
    try {
      text = atob(text.replace(/\s+/g, ""));
    } catch {
      return [];
    }
  }
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!/^(item\d+\.)?TEL/i.test(line)) continue;
    const waid = line.match(/waid=(\d{8,15})/i)?.[1];
    const p = contactPhone(waid || line.split(":").slice(1).join(":"));
    if (p) out.push(p);
  }
  return out;
}

/**
 * Daftar kontak dari payload. Menerima bentuk Meta (contacts: [{ name: {formatted_name}, phones: [{phone, wa_id}] }])
 * maupun bentuk ringkas Bablast (contacts: [{ name: "…", phones: [...] }]). wa_id (nomor yang terdaftar di WhatsApp)
 * diutamakan; bila tidak ada, nomor yang tertulis; bila tidak ada juga, dari isi vCard.
 */
export function parseSharedContacts(list: unknown): SharedContact[] {
  if (!Array.isArray(list)) return [];
  const out: SharedContact[] = [];
  for (const c of list.slice(0, 5)) {
    const name = nameOf(c);
    const phones: string[] = [];
    for (const ph of Array.isArray(c?.phones) ? c.phones : []) {
      const p = contactPhone(ph?.wa_id) || contactPhone(ph?.phone);
      if (p && !phones.includes(p)) phones.push(p);
    }
    if (!phones.length && c?.phone) {
      const p = contactPhone(c.phone);
      if (p) phones.push(p);
    }
    if (!phones.length) for (const p of phonesFromVcard(c?.vcard)) if (!phones.includes(p)) phones.push(p);
    if (name || phones.length) out.push({ name, phones: phones.slice(0, 3) });
  }
  return out;
}

export const CONTACT_PREFIX = "👤 Kontak dibagikan";

/**
 * Teks inbox untuk kartu kontak. Satu baris per kontak, format tetap supaya terbaca admin DAN bisa dibaca ulang:
 *   👤 Kontak dibagikan: Coach Mila, 082256008090
 * Kartu tanpa nomor: "👤 Kontak dibagikan: Coach Mila (tanpa nomor)".
 */
export function describeSharedContacts(contacts: SharedContact[]): string {
  if (!contacts.length) return CONTACT_PREFIX;
  return contacts.map((c) => {
    const nm = (c.name || "Tanpa nama").replace(/,/g, " ").replace(/\s+/g, " ").trim();
    return `${CONTACT_PREFIX}: ${nm}${c.phones.length ? `, ${c.phones.map(localPhone).join(" / ")}` : " (tanpa nomor)"}`;
  }).join("\n");
}

const LINE_RE = /👤 Kontak dibagikan: ([^\n,]+?)(?:, ([0-9][0-9 /]+)| \(tanpa nomor\))?\s*$/;

/**
 * Kontak yang dibagikan PENGIRIM (baris "Pasien:") di transkrip, urut lama -> baru, tanpa duplikat nomor.
 * Kartu yang dikirim klinik tidak dihitung.
 */
export function sharedContactsFromTranscript(transcript: string): SharedContact[] {
  const out: SharedContact[] = [];
  const seen = new Set<string>();
  let inPatient = false;
  for (const line of String(transcript || "").split("\n")) {
    const head = line.match(/^\[[^\]]+\] (Pasien|Klinik)[^:]*: ?(.*)$/);
    let text = line;
    if (head) {
      inPatient = head[1] === "Pasien";
      text = head[2];
    }
    if (!inPatient) continue;
    const m = text.match(LINE_RE);
    if (!m) continue;
    const phones = (m[2] || "").split("/").map((s) => contactPhone(s)).filter(Boolean);
    const key = phones.join("|") || `nama:${m[1].trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: m[1].trim(), phones });
  }
  return out;
}

export type ContactMatch = { contact: SharedContact; patients: { id: string; full_name: string; nickname?: string | null; age?: number | null }[] };

/**
 * Petunjuk untuk agent: siapa kontak yang dibagikan, apakah nomornya sudah tercatat sebagai pasien, dan cara
 * memakainya saat booking. senderPhone = nomor chat ini (62…).
 */
export function sharedContactHint(matches: ContactMatch[], senderPhone: string): string {
  if (!matches.length) return "";
  const lines = matches.map(({ contact, patients }) => {
    const phone = contact.phones[0] ? localPhone(contact.phones[0]) : "";
    const label = `"${contact.name || "tanpa nama"}"${phone ? ` (${phone})` : " (kartu tanpa nomor)"}`;
    if (!phone) return `- ${label}: tidak ada nomor; tanyakan nomor WA pasien bila perlu.`;
    if (contact.phones[0] === senderPhone) return `- ${label}: nomornya SAMA dengan nomor chat ini; perlakukan seperti pengirim sendiri.`;
    if (patients.length === 1) {
      const p = patients[0];
      return `- ${label}: nomor ini SUDAH tercatat sebagai pasien terdaftar ${p.full_name}${p.nickname ? ` (${p.nickname})` : ""}${p.age != null ? `, ${p.age} th` : ""}, patient_id ${p.id}. Pakai patient_id ini untuk booking bila nama yang disebut pengirim atau nama kontak cocok dengan pasien itu; bila namanya jelas berbeda, tanyakan dulu siapa yang akan diterapi. Jangan membuka data pasien itu selain nama.`;
    }
    if (patients.length > 1) {
      return `- ${label}: nomor ini tercatat untuk beberapa pasien: ${patients.map((p) => `${p.full_name} (patient_id ${p.id})`).join(", ")}. Pakai patient_id pasien yang namanya disebut pengirim; bila belum jelas, tanyakan untuk siapa.`;
    }
    return `- ${label}: nomor ini BELUM terdaftar sebagai pasien. Bila kontak ini orang yang didaftarkan, booking sebagai pasien baru dengan booked_for_other=true dan patient_phone="${phone}".`;
  });
  return [
    "KONTAK DIBAGIKAN PENGIRIM (kartu kontak WhatsApp di chat ini):",
    ...lines,
    "Cara memakai: kartu kontak yang dikirim saat membicarakan pendaftaran/booking orang lain = data orang yang didaftarkan (pengirim adalah pemesan). " +
      "Nama di kartu adalah nama simpanan di HP pengirim (bisa berisi julukan/jabatan seperti Coach, Bu Guru, Dok): untuk guest_name pakai nama yang disebut pengirim di chat; bila hanya ada nama kartu yang bukan nama orang, tanyakan nama lengkapnya. " +
      "Nomor dari kartu tidak perlu ditanyakan ulang. Bila tidak jelas kartu itu untuk apa (dikirim tanpa konteks), tanyakan singkat, mis. \"Kontak Coach Mila ini mau didaftarkan terapi juga ya kak?\". Hubungan dengan pengirim tidak wajib ditanya. " +
      "Bila booking untuk orang itu SUDAH dibuat di chat ini sebelum kartu dikirim (jadwal tamu memakai nomor pengirim), panggil attach_contact_phone dengan appointment_id jadwal itu, jangan booking ulang.",
  ].join("\n");
}
