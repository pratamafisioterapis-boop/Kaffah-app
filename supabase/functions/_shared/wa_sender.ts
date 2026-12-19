/**
 * Siapa yang sedang chat (pengirim) vs pasien yang dibicarakan/didaftarkan.
 *
 * Satu nomor WhatsApp sering dipakai sekeluarga: Bu Ani chat dari HP-nya untuk mendaftarkan suaminya (Pak Adi), dan
 * nomor itu bisa saja tercatat sebagai nomor Pak Adi di data pasien. Yang mengetik di WhatsApp tetap pemilik HP, jadi
 * sapaan balasan harus untuk pengirim, sedangkan pasien disebut sebagai orang ketiga ("jadwal Bapak Adi").
 *
 * Fungsi di sini murni (tanpa Deno/Supabase) supaya bisa diuji dengan Node.
 */

export type SenderPatient = {
  id?: string;
  full_name?: string | null;
  nickname?: string | null;
  gender?: string | null;
  /** Pemilik nomor HP bila bukan pasien sendiri (data pasien "Pemilik nomor: keluarga"). Kosong = belum dipastikan,
   *  kecuali phone_owner_relation = "sendiri" (admin memastikan nomor ini milik pasien sendiri). */
  phone_owner_name?: string | null;
  phone_owner_relation?: string | null;
  phone_owner_title?: string | null;
  /** Usia (tahun) atau tanggal lahir, untuk mengenali pasien anak-anak. */
  age?: number | null;
  birth_date?: string | null;
};

/** Pasien anak (di bawah 13 tahun): nomor WhatsApp-nya hampir pasti milik orang tua/keluarga, jadi ia bukan pengirim
 *  chat walau data lama menandai nomor itu "sendiri" tanpa dipastikan admin. */
export function isChildPatient(p: SenderPatient, now: number = Date.now()): boolean {
  let age = typeof p.age === "number" ? p.age : null;
  if (age === null && p.birth_date) {
    const t = Date.parse(String(p.birth_date).slice(0, 10));
    if (!Number.isNaN(t)) age = Math.floor((now - t) / 31557600000);
  }
  return age !== null && age >= 0 && age < 13;
}

const RELATION_LABEL: Record<string, string> = {
  anak: "anak", menantu: "menantu", suami: "suami", istri: "istri", orang_tua: "orang tua", mertua: "mertua", saudara: "saudara",
  cucu: "cucu", lainnya: "keluarga",
};

/** Admin memastikan nomor ini milik pasien sendiri (data pasien "Pemilik Nomor HP: Pasien sendiri"). Nama pemilik
 *  yang diisi dengan nama pasien itu sendiri ("Khoiril Anwar" pada data Khoiril Anwar) juga berarti nomornya sendiri,
 *  sehingga ia disapa dengan nama panggilannya ("Bapak Khoiril"), bukan sapaan pemilik nomor. */
export function isOwnNumber(p: SenderPatient): boolean {
  const rel = String(p.phone_owner_relation || "").trim().toLowerCase();
  if (rel !== "sendiri" && rel !== "") return false;
  const owner = String(p.phone_owner_name || "").trim();
  if (!owner) return rel === "sendiri";
  return sameName(owner, `${p.full_name || ""} ${p.nickname || ""}`);
}

/** Nomor ini tercatat milik keluarga (bukan pasien sendiri) di data pasien? Hanya bila semua pasien yang ditandai
 *  menyebut pemilik yang sama dan tiap pasien lain di nomor ini adalah pemilik itu sendiri. */
export function phoneOwnerOf(pts: SenderPatient[]): { name: string; relation: string; title: string; patients: SenderPatient[]; ownerPatient?: SenderPatient } | null {
  const marked = pts.filter((p) => String(p.phone_owner_name || "").trim() && !isOwnNumber(p));
  if (!marked.length) return null;
  const name = String(marked[0].phone_owner_name).trim();
  if (!marked.every((p) => sameName(String(p.phone_owner_name), name))) return null;
  const unmarked = pts.filter((p) => !marked.includes(p));
  const ownerPatient = unmarked.find((p) => sameName(name, `${p.full_name || ""} ${p.nickname || ""}`));
  if (unmarked.some((p) => p !== ownerPatient)) return null;
  const title = String(marked[0].phone_owner_title || "").trim() || "Kak";
  const relation = RELATION_LABEL[String(marked[0].phone_owner_relation || "")] || "keluarga";
  return { name, relation, title, patients: marked, ownerPatient };
}

function ownerCallName(o: { name: string; title: string }): string {
  // Lewati sapaan dan gelar/nama depan umum ("Muhammad Rafi" -> "Rafi", "dr. Devi" -> "Devi").
  const words = o.name.replace(/[.,]/g, " ").split(/\s+/).filter(Boolean);
  const first = words.find((w) => !/^(ibu|bu|bapak|pak|kak|ka|mas|mba|mbak|dr|drg|hj|h|ir|muhammad|mohammad|muhamad|moh|muh|mhd|m)$/i.test(w)) || words[0] || o.name;
  return `${o.title} ${first[0].toUpperCase()}${first.slice(1)}`;
}

/** Buang sapaan dan tanda baca dari nama yang ditulis pasien ("Ibu Vita Lewu" -> "vita lewu"). */
export function cleanPatientName(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !["ibu", "bu", "pak", "bapak", "kak", "ka", "kaka", "mba", "mbak", "mas", "bang", "sdr", "sdri", "tn", "ny", "nyonya", "tuan", "an"].includes(w))
    .join(" ")
    .trim();
}

export function nameTokenClose(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  // beda satu huruf (Rizal/Rizall, Rani/Ranny tidak masuk: min 5 huruf)
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

/** Ejaan nama disamakan: ejaan lama (Abdoel -> abdul, Djoko -> joko, Tjahjo -> cahjo), y/i (Setyo/Setio),
 *  huruf ganda (Mutiarra). Hanya untuk mencocokkan nama profil WhatsApp ke pasien. */
export function normNameToken(w: string): string {
  return String(w || "")
    .toLowerCase()
    .replace(/oe/g, "u")
    .replace(/dj/g, "j")
    .replace(/tj/g, "c")
    .replace(/sj/g, "sy")
    .replace(/ch/g, "kh")
    .replace(/y/g, "i")
    .replace(/(.)\1+/g, "$1");
}

/** Kata nama profil menunjuk kata nama pasien: sama/mirip, beda ejaan, atau potongan nama (min 4 huruf,
 *  "Setio" untuk Prasetyo, "Abdul" untuk Muhammad Abdul). */
export function profileTokenMatch(a: string, b: string): boolean {
  if (nameTokenClose(a, b)) return true;
  const na = normNameToken(a), nb = normNameToken(b);
  if (nameTokenClose(na, nb)) return true;
  const [short, long] = na.length <= nb.length ? [na, nb] : [nb, na];
  return short.length >= 4 && (long.startsWith(short) || long.endsWith(short));
}

/** Cocokkan nama profil WhatsApp ke pasien pada satu nomor. Hanya "cocok" bila TEPAT SATU pasien yang namanya (lengkap
 *  atau panggilan) mendekati salah satu kata nama profil; nol atau lebih dari satu = tidak cocok. */
export function matchProfileToPatients(profileName: string, pts: any[]): { status: "match" | "none"; patient?: any } {
  const prof = cleanPatientName(profileName).split(" ").filter((w) => w.length >= 3);
  if (!prof.length) return { status: "none" };
  const hits = pts.filter((p: any) => {
    const toks = cleanPatientName(`${p.full_name || ""} ${p.nickname || ""}`).split(" ").filter((w) => w.length >= 3);
    return prof.some((a) => toks.some((b) => profileTokenMatch(a, b)));
  });
  return hits.length === 1 ? { status: "match", patient: hits[0] } : { status: "none" };
}

/** Dua nama menunjuk orang yang sama (salah satu kata nama, min 3 huruf, mendekati). */
export function sameName(a: string, b: string): boolean {
  const ta = cleanPatientName(a).split(" ").filter((w) => w.length >= 3);
  const tb = cleanPatientName(b).split(" ").filter((w) => w.length >= 3);
  return ta.some((x) => tb.some((y) => nameTokenClose(x, y)));
}

function genderOf(p: SenderPatient | undefined): "L" | "P" | null {
  const g = String(p?.gender || "").toLowerCase();
  if (/^(laki|male|l$|pria)/.test(g)) return "L";
  if (/^(perempuan|female|p$|wanita)/.test(g)) return "P";
  return null;
}

/** Isi pesan dari pasien saja (baris "Pasien:"), digabung, huruf kecil. Pesan klinik diabaikan. */
export function patientText(transcript: string): string {
  return String(transcript || "")
    .split(/\n(?=\[\d{4}-\d{2}-\d{2} )/)
    .filter((e) => /^\[[^\]]*\] Pasien:/.test(e))
    .map((e) => e.replace(/^\[[^\]]*\] Pasien:\s*/, "").replace(/\(membalas pesan: "[^"]*"\)\s*/, ""))
    .join("\n")
    .toLowerCase();
}

export type ForOther = {
  relation: string;
  /** Sapaan pengirim yang tersirat dari hubungannya: "suami saya" -> pengirim istri -> "Ibu". */
  senderTitle: "Ibu" | "Bapak" | null;
  /** Jenis kelamin pasien yang didaftarkan bila tersirat (suami -> L, istri -> P). */
  targetGender: "L" | "P" | null;
};

const MY = "(?:ku\\b|\\s+(?:saya|sy|aku|gue|gw)\\b)";
const ME = "saya|sy|aku|gue|gw|ini";
const RELATIONS: { re: RegExp; relation: string; senderTitle: ForOther["senderTitle"]; targetGender: ForOther["targetGender"] }[] = [
  // Pengirim memperkenalkan diri sebagai suami/istri pasien ("saya suami dari Rina", "ini istrinya pak Adi"):
  // pengirimnya suami -> "Bapak", pasiennya istri (dan sebaliknya). Dicek sebelum "suami saya".
  { re: new RegExp(`\\b(?:${ME})\\s+suami(?:nya)?\\b|\\bsuami(?:nya)?\\s+dari\\b`), relation: "istri", senderTitle: "Bapak", targetGender: "P" },
  { re: new RegExp(`\\b(?:${ME})\\s+istri(?:nya)?\\b|\\bistri(?:nya)?\\s+dari\\b`), relation: "suami", senderTitle: "Ibu", targetGender: "L" },
  { re: /\bsuami(?:ku|nya|\s+(?:saya|sy|aku))?\b/, relation: "suami", senderTitle: "Ibu", targetGender: "L" },
  { re: /\bistri(?:ku|nya|\s+(?:saya|sy|aku))?\b/, relation: "istri", senderTitle: "Bapak", targetGender: "P" },
  { re: new RegExp(`\\b(?:ibu|mama|mamah|mami|bunda|emak|mak)${MY}`), relation: "ibu", senderTitle: null, targetGender: "P" },
  { re: new RegExp(`\\b(?:bapak|bpk|papa|papah|ayah|abah|bapa)${MY}`), relation: "bapak", senderTitle: null, targetGender: "L" },
  { re: new RegExp(`\\b(?:anak|putra|putri|adik|adek|adikku|kakak|nenek|kakek|mertua|tante|om|paman|bibi|keponakan|ponakan|sepupu|cucu|teman|temen|kawan|saudara|ortu|orang tua)${MY}`), relation: "keluarga", senderTitle: null, targetGender: null },
  { re: /\b(?:buat|untuk|utk|bwt)\s+(?:mama|mamah|mami|ibu|bunda|papa|papah|ayah|bapak|anak|adik|nenek|kakek|mertua|suami|istri|ortu|orang tua)\b/, relation: "keluarga", senderTitle: null, targetGender: null },
];

/**
 * Nomor HP Indonesia yang DITULIS pengirim di pesannya ("yang pake nomor 082155510518", "0812-5381-5821"),
 * dinormalkan ke 62xxxxxxxxxx. Kasus Evelyn: chat dari nomor lain, menyebut nomor terdaftarnya.
 */
export function phonesInText(text: string): string[] {
  const out: string[] = [];
  for (const m of String(text || "").matchAll(/(?:\+?62|\b0)\s?8[\d\s.\-]{7,15}\d/g)) {
    let d = m[0].replace(/\D/g, "");
    if (d.startsWith("0")) d = `62${d.slice(1)}`;
    if (/^628\d{8,11}$/.test(d) && !out.includes(d)) out.push(d);
  }
  return out;
}

const NAME_STOP = new Set(["saya", "aku", "sy", "mau", "ingin", "mo", "kak", "ka", "kaka", "mba", "mbak", "mas", "bu", "ibu", "pak", "bapak",
  "yang", "yg", "ya", "iya", "dong", "nih", "ini", "itu", "juga", "sama", "dan", "atau", "untuk", "buat", "utk", "jadwal", "sesi", "terapi",
  "hari", "besok", "nanti", "tadi", "pagi", "siang", "sore", "malam", "mohon", "maaf", "tolong", "bisa", "boleh", "apakah", "tanya",
  "menanyakan", "reschedule", "pindah", "ganti", "batal", "nomor", "no", "pake", "pakai", "dengan", "dgn", "di", "ke", "dari", "sudah", "udah",
  "pasien", "nama", "namanya", "atas", "an", "lengkap", "kemarin", "minggu", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu", "depan"]);

/**
 * Nama pasien yang disebut pengirim saat menanyakan/mengubah jadwal ("ini evelyn", "atas nama alviannus/evelyn",
 * "jadwal pak darsono"). Hanya kata sesudah penanda (ini/saya/atas nama/an/untuk/buat/pasien/nama/jadwal + sapaan);
 * kata umum dibuang. Hasil: beberapa nama kandidat (huruf kecil), paling banyak 3 kata per nama.
 */
export function namesInText(text: string): string[] {
  const t = String(text || "").toLowerCase().replace(/[^a-z\s/]/g, " ");
  const out: string[] = [];
  const re = /\b(?:ini|saya|sy|aku|atas\s+nama|an|untuk|buat|utk|pasien|nama(?:nya)?|jadwal(?:nya)?)\s+(?:(?:ibu|bu|bapak|pak|kak|ka|mba|mbak|mas)\s+)?([a-z]+(?:\s*\/\s*[a-z]+)*(?:\s+[a-z]+){0,2})/g;
  for (const m of t.matchAll(re)) {
    for (const part of m[1].split("/")) {
      const words: string[] = [];
      for (const w of part.trim().split(/\s+/)) {
        if (!w || NAME_STOP.has(w) || w.length < 3) break;
        words.push(w);
      }
      const name = words.join(" ");
      if (name && !out.includes(name)) out.push(name);
    }
  }
  return out;
}

/** Pesan pengirim dalam percakapan yang sedang berjalan saja (beberapa pesan terakhir), bukan riwayat lama. */
export function recentSenderText(transcript: string, count = 4): string {
  const entries = String(transcript || "").split(/\n(?=\[\d{4}-\d{2}-\d{2} )/).filter((e) => /^\[[^\]]*\] Pasien:/.test(e));
  return entries.slice(-count).join("\n");
}

/** Pengirim menulis nama pasien dengan "atas nama"/"a.n." (mis. "An yayuk suharyati"): jadwal untuk orang yang disebut. */
export function namesSomeoneByAtasNama(text: string): boolean {
  return /(?:^|[\s,.;:!?])(?:atas\s+nama|a\.\s?n\.?|an)\s+[a-z]{3,}/i.test(String(text || ""));
}

/** Pengirim mendaftarkan/membicarakan orang lain ("suamiku yg mau terapi", "buat mama saya")? */
export function detectForOther(transcript: string): ForOther | null {
  const t = patientText(transcript);
  if (!t) return null;
  // Urutan RELATIONS = prioritas: suami/istri memberi petunjuk sapaan pengirim, jadi dicek lebih dulu.
  for (const r of RELATIONS) if (r.re.test(t)) return { relation: r.relation, senderTitle: r.senderTitle, targetGender: r.targetGender };
  return null;
}

const CALL_WORD = /^(bunda|mama|mamah|mami|papa|papah|ayah|abah|umi|abi|ibu|bu|bapak|pak|kak|ka|mas|mba|mbak|dek|adek|oma|opa|nenek|kakek|admin|official|shop|store|olshop)$/;

/** Kata pertama nama profil WhatsApp bila tampak seperti nama orang ("sayu hani" -> "Sayu"); selain itu kosong. */
export function profileFirstName(contactName: string): string {
  const raw = String(contactName || "").trim();
  if (!raw || /[0-9@_#~()|]/.test(raw) || !/^[A-Za-z][A-Za-z.'\s-]*$/.test(raw)) return "";
  const first = raw.split(/\s+/)[0].replace(/[.'-]/g, "");
  if (first.length < 3 || first.length > 12 || CALL_WORD.test(first.toLowerCase())) return "";
  return first[0].toUpperCase() + first.slice(1).toLowerCase();
}

/** Sapaan untuk pasien terdaftar: nickname (sering sudah bersapaan, "Ibu Sukmawati"), atau kata pertama nama lengkap. */
export function patientCallNameOf(p: SenderPatient): string {
  const nick = String(p.nickname || "").trim();
  return nick || String(p.full_name || "").trim().split(/\s+/)[0] || "";
}

export type SenderGuess = {
  /** patient = pengirim adalah pasien terdaftar ini; other = orang lain yang belum terdaftar; unknown = tidak bisa dipastikan. */
  kind: "patient" | "other" | "unknown";
  patient?: SenderPatient;
  /** Sapaan untuk pengirim; kosong = pakai sapaan netral dari riwayat (kak/bu/pak). */
  sapaan: string;
  why: string;
  /** Dasar tebakan. profile = nama profil cocok tepat satu pasien; relation = dari hubungan yang disebut di chat
   *  ("suamiku") dan/atau jenis kelamin pasien; owner = data pasien menandai pemilik nomor (paling kuat); self = data
   *  pasien menandai nomor ini milik pasien sendiri; single = satu-satunya pasien di nomor (bukti lemah); none = tidak pasti. */
  basis: "owner" | "self" | "profile" | "relation" | "single" | "none";
  /** Boleh dipakai untuk balasan baku (tanpa model). Profil cocok pada nomor yang dipakai banyak pasien = petunjuk saja. */
  confident: boolean;
  /** Data yang dipakai menebak, supaya bisa ditebak ulang dengan aboutName (mis. nama pada template pengingat). */
  input?: { patients: SenderPatient[]; contactName?: string | null; transcript?: string; inactive?: SenderPatient[] };
};

/**
 * Tebak siapa pengirim chat.
 * - patients: pasien terdaftar pada nomor ini (nomor HP pasien = nomor chat).
 * - aboutName: orang yang sedang dibicarakan pesan terakhir (mis. nama pada template pengingat "Selamat Pagi Ka Faisal").
 * Urutan bukti: nama profil WhatsApp cocok tepat satu pasien > satu-satunya pasien di nomor (kecuali chat jelas
 * mendaftarkan orang lain dan pasien itu justru orang yang didaftarkan) > tidak pasti (sapaan netral).
 */
export function guessSender(opts: {
  patients: SenderPatient[];
  contactName?: string | null;
  transcript?: string;
  aboutName?: string;
  /** Pasien NONAKTIF (mis. meninggal) yang nomornya sama: namanya tidak pernah dipakai sebagai sapaan. */
  inactive?: SenderPatient[];
}): SenderGuess {
  const g = guessSenderInner(opts);
  g.input = { patients: opts.patients || [], contactName: opts.contactName, transcript: opts.transcript, inactive: opts.inactive || [] };
  return g;
}

function guessSenderInner(opts: {
  patients: SenderPatient[];
  contactName?: string | null;
  transcript?: string;
  aboutName?: string;
  /** Pasien NONAKTIF (mis. meninggal) yang nomornya sama: namanya tidak pernah dipakai sebagai sapaan. */
  inactive?: SenderPatient[];
}): SenderGuess {
  const pts = opts.patients || [];
  const inactive = opts.inactive || [];
  const contact = String(opts.contactName || "");
  const aboutName = String(opts.aboutName || "").trim();
  const forOther = detectForOther(opts.transcript || "");

  // Data pasien menandai pemilik nomor (mis. nomor Ibu Ani milik anaknya, Dewi): yang chat dianggap pemilik nomor.
  const owner = phoneOwnerOf(pts);
  if (owner) {
    const names = owner.patients.map((p) => p.full_name).filter(Boolean).join(", ");
    return {
      kind: owner.ownerPatient ? "patient" : "other",
      patient: owner.ownerPatient,
      sapaan: owner.ownerPatient ? patientCallNameOf(owner.ownerPatient) : ownerCallName(owner),
      why: `menurut data pasien, nomor ini milik ${owner.name} (${owner.relation} dari ${names})`,
      basis: "owner",
      confident: true,
    };
  }

  // Data pasien menandai nomor ini milik pasien sendiri: yang chat pasien itu, walau nama profil WhatsApp-nya lain.
  // Dilewati bila chat jelas mendaftarkan "suami/istri" yang jenis kelaminnya sama dengan pasien ini (HP dipinjam).
  const self = pts.filter(isOwnNumber);
  if (self.length && self.every((p) => sameName(`${p.full_name || ""}`, `${self[0].full_name || ""} ${self[0].nickname || ""}`))) {
    const p = self[0];
    const spouse = forOther?.relation === "suami" || forOther?.relation === "istri";
    const borrowed = spouse && forOther?.targetGender && genderOf(p) === forOther.targetGender;
    if (!borrowed) {
      return { kind: "patient", patient: p, sapaan: patientCallNameOf(p), why: `menurut data pasien, nomor ini nomor ${p.full_name} sendiri`, basis: "self", confident: true };
    }
  }

  // Semua pasien di nomor ini anak-anak dan nomornya tidak ditandai milik keluarga: yang chat orang tua/keluarganya.
  // Sapa dengan nama profil WhatsApp bila tampak nama orang (bukan nama anaknya), dan jangan tanya siapa yang chat.
  if (pts.length && pts.every((p) => isChildPatient(p))) {
    const first = profileFirstName(contact);
    const firstOk = first && !pts.some((p) => sameName(first, `${p.full_name || ""} ${p.nickname || ""}`)) &&
      !inactive.some((p) => sameName(first, `${p.full_name || ""} ${p.nickname || ""}`)) && !(aboutName && sameName(first, aboutName));
    const kids = pts.map((p) => p.full_name).filter(Boolean).join(", ");
    return {
      kind: "other",
      sapaan: firstOk ? `${forOther?.senderTitle || "Kak"} ${first[0].toUpperCase()}${first.slice(1)}` : (forOther?.senderTitle || ""),
      why: `pasien di nomor ini masih anak-anak (${kids}), jadi yang chat orang tua atau keluarganya`,
      basis: "relation",
      confident: true,
    };
  }

  const neutral = (why: string, kind: SenderGuess["kind"] = "unknown", basis: SenderGuess["basis"] = "none"): SenderGuess => {
    // Nama profil dipakai hanya bila tampak nama orang, bukan nama pasien lain di nomor ini, dan bukan orang yang
    // sedang dibicarakan; sapaannya hanya bila tersirat dari hubungan ("suamiku" -> Ibu).
    const first = profileFirstName(contact);
    const firstOk = first && !pts.some((p) => sameName(first, `${p.full_name || ""} ${p.nickname || ""}`)) &&
      !inactive.some((p) => sameName(first, `${p.full_name || ""} ${p.nickname || ""}`)) && !(aboutName && sameName(first, aboutName));
    const title = forOther?.senderTitle || "";
    const sapaan = title && firstOk ? `${title} ${first}` : title;
    return { kind, sapaan, why, basis: title || kind === "other" ? "relation" : basis, confident: !!title || kind === "other" };
  };

  const m = matchProfileToPatients(contact, pts);
  if (m.status === "match") {
    const p = m.patient as SenderPatient;
    // Nama profil = nama pasien yang justru sedang didaftarkan sebagai "suami/istri/ibu..." -> profil itu milik pasien,
    // bukan orang yang mengetik. Contoh: profil "Adi" di HP yang dipakai istrinya, chat "daftar suami saya".
    const isTarget = forOther && (
      (forOther.targetGender && genderOf(p) === forOther.targetGender && (!aboutName || sameName(aboutName, `${p.full_name} ${p.nickname || ""}`)))
    );
    if (!isTarget) return { kind: "patient", patient: p, sapaan: patientCallNameOf(p), why: "nama profil WhatsApp cocok dengan pasien ini", basis: "profile", confident: pts.length === 1 };
  }

  if (pts.length === 1) {
    const p = pts[0];
    const pName = `${p.full_name || ""} ${p.nickname || ""}`;
    if (!forOther) {
      // Nama profil WhatsApp berupa nama orang yang berbeda dari pasien: belum jelas siapa yang chat (bisa keluarga).
      // Sapa "Kak" tanpa nama dan tanyakan sekali siapa yang chat (lihat senderHint). Profil kosong/simbol = tidak ada
      // bukti lain, anggap pasien sendiri seperti sebelumnya.
      if (m.status === "none" && profileFirstName(contact)) {
        const profileInactive = inactive.some((x) => sameName(profileFirstName(contact), `${x.full_name || ""} ${x.nickname || ""}`));
        const why = profileInactive
          ? `nama profil WhatsApp berbeda dengan pasien terdaftar ${p.full_name}`
          : `nama profil WhatsApp "${contact}" berbeda dengan pasien terdaftar ${p.full_name}`;
        return { kind: "unknown", patient: p, sapaan: "", why, basis: "none", confident: false };
      }
      // Template/pesan klinik terakhir menyebut orang lain (tamu yang didaftarkan dari nomor ini): pengirim tetap pemilik nomor.
      return { kind: "patient", patient: p, sapaan: patientCallNameOf(p), why: "satu-satunya pasien terdaftar di nomor ini", basis: "single", confident: true };
    }
    // Chat mendaftarkan orang lain. Pasien terdaftar = orang yang didaftarkan (bukan pengirim) bila namanya sama dengan
    // yang dibicarakan, atau jenis kelaminnya cocok dengan hubungan (suami -> laki-laki).
    const aboutIsP = aboutName ? sameName(aboutName, pName) : false;
    const g = genderOf(p);
    if (aboutIsP || (!aboutName && forOther.targetGender && g === forOther.targetGender)) {
      return neutral(`pasien terdaftar di nomor ini (${p.full_name}) tampaknya orang yang didaftarkan (${forOther.relation}), bukan pengirim`, "other");
    }
    if (aboutName && !aboutIsP) {
      return { kind: "patient", patient: p, sapaan: patientCallNameOf(p), why: "pemilik nomor mendaftarkan orang lain", basis: "relation", confident: true };
    }
    if (forOther.targetGender && g && g !== forOther.targetGender) {
      return { kind: "patient", patient: p, sapaan: patientCallNameOf(p), why: "pemilik nomor mendaftarkan orang lain", basis: "relation", confident: true };
    }
    return neutral("chat mendaftarkan orang lain dan belum jelas siapa pengirimnya");
  }

  if (!pts.length) return neutral(forOther ? "nomor belum terdaftar; pengirim mendaftarkan orang lain" : "nomor belum terdaftar", forOther ? "other" : "unknown");
  return neutral("beberapa pasien memakai nomor ini dan nama profil tidak menunjuk satu pun");
}

/** Nama orang yang disapa template pengingat terakhir ("Selamat Pagi Ka Faisal" -> {title:"Ka", name:"Faisal"}). */
export function templateGreeting(entry: string): { full: string; title: string; name: string } | null {
  const g = String(entry || "").match(/Selamat\s+\p{L}+\s+((Ibu|Bapak|Bu|Pak|Kak|Ka|Mas|Mbak|Mba)(?:\s+(\p{Lu}[\p{L}]+))?)/u);
  if (!g) return null;
  return { full: g[1], title: g[2], name: g[3] || "" };
}

/**
 * Balasan "Hadir" atas template pengingat. Template menyapa PASIEN; yang menekan tombol bisa pemilik HP yang
 * mendaftarkannya. Bila pengirim jelas orang lain, sapa pengirim dan sebut pasiennya.
 */
export function hadirReply(templateEntry: string, sender: SenderGuess): string | null {
  const g = templateGreeting(templateEntry);
  if (!g) return null;
  const patientIsSender = sender.kind === "patient" && sender.patient && g.name &&
    sameName(g.name, `${sender.patient.full_name || ""} ${sender.patient.nickname || ""}`);
  if (!g.name || patientIsSender) return `Terima kasih atas konfirmasinya ya ${g.full} 🙏`;
  if (!sender.confident || (sender.kind === "unknown" && !sender.sapaan)) return `Terima kasih atas konfirmasinya ya ${g.full} 🙏`;
  const to = sender.sapaan || "kak";
  return `Terima kasih atas konfirmasinya untuk jadwal ${g.full} ya ${to} 🙏`;
}

/** Petunjuk untuk model: siapa pengirim, siapa pasien. Kosong bila tidak ada yang perlu ditegaskan. */
/**
 * Kalimat untuk memastikan siapa yang chat bila pengirim belum jelas. Menyebut pasien di nomor itu dengan sapaannya,
 * tanpa menanyakan hubungan secara langsung (keluarga biasanya menyebutkannya sendiri).
 */
export function askWhoQuestion(patients: SenderPatient[]): string {
  // Sapaan yang sama untuk dua pasien (mis. dua "Ibu Ani") tidak membedakan mereka: pakai nama lengkap.
  const raw = patients.map((p) => patientCallNameOf(p)).filter(Boolean);
  const calls = [...new Set(patients.map((p) => {
    const c = patientCallNameOf(p);
    return c && raw.filter((x) => x === c).length > 1 && p.full_name ? p.full_name : c;
  }).filter(Boolean))];
  // Tanyakan siapa YANG SEDANG CHAT, bukan "apakah benar ini dengan Ibu X?" yang bisa dijawab sebagai pertanyaan
  // soal pasiennya ("iya Ibu Farida") padahal yang chat anaknya.
  const tail = "Ini untuk pendataan nomor HP di sistem kami.";
  if (calls.length === 0) return `Mohon maaf Kak, boleh tahu ini dengan siapa ya? ${tail}`;
  const who = calls.length === 1 ? `${calls[0]} langsung, atau keluarganya` : `${calls.join(", ")}, atau keluarganya`;
  return `Mohon maaf Kak, boleh tahu yang sedang chat ini ${who}? Kalau keluarga, boleh sebut nama Kakak? ${tail}`;
}

export function senderHint(sender: SenderGuess, patients: SenderPatient[], transcript: string, opts: { senderIsLatest?: boolean } = {}): string {
  const forOther = detectForOther(transcript);
  // Pengirim (pemilik nomor, pasien terdaftar) yang terakhir terapi dari nomor ini: jadwal dianggap untuknya.
  const lastSaid = recentSenderText(transcript);
  const defaultSelf = !!(opts.senderIsLatest && sender.patient && !detectForOther(lastSaid) && !namesSomeoneByAtasNama(patientText(lastSaid)));
  const lines: string[] = [];
  if (sender.basis === "owner") {
    const owner = phoneOwnerOf(patients);
    const fam = owner?.patients || [];
    const famCalls = fam.map((p) => patientCallNameOf(p)).filter(Boolean);
    const ownerName = owner?.name || "pemilik nomor";
    // Hanya satu pasien keluarga dan pemilik bukan pasien: pasien yang dibicarakan pasti orang itu. Selain itu jangan
    // memberi contoh nama pasien tertentu, karena agent bisa menganggap contoh itu sebagai pasien yang dibooking.
    const onlyOne = fam.length === 1 && !sender.patient;
    const who = sender.patient
      ? `Nomor ini milik ${ownerName} sendiri (pasien terdaftar), dan juga dipakai untuk mendaftarkan keluarganya (${famCalls.join(", ")}). Yang chat adalah ${ownerName}.`
      : `Nomor ini BUKAN nomor pasien sendiri, jadi yang chat adalah ${ownerName}.`;
    const target = defaultSelf
      ? ` ${sender.sapaan} sendiri yang terakhir terapi dari nomor ini: anggap jadwal yang ditanyakan untuk ${sender.sapaan} sendiri, JANGAN menanyakan "untuk sendiri atau keluarga" dan JANGAN menyebut nama keluarganya, kecuali pengirim sendiri menyebut orang lain atau hubungan keluarga di pesannya.`
      : onlyOne
      ? ` Sebut pasien sebagai orang ketiga (mis. "untuk ${famCalls[0]}", "jadwal ${famCalls[0]}").`
      : ` Sebut pasien yang dibicarakan sebagai orang ketiga dengan sapaannya. Bila chat belum menyebut jadwalnya untuk siapa (${sender.patient ? `${sender.sapaan} sendiri, ` : ""}${famCalls.join(", ")}), tanyakan dulu untuk siapa sebelum menawarkan atau membuat jadwal; JANGAN menebak pasiennya dan JANGAN menyebut nama pasien yang tidak dibicarakan di chat.`;
    lines.push(`PENGIRIM CHAT: ${sender.why}. ${who}` +
      ` Sapa pengirim dengan "${sender.sapaan}"${sender.patient ? ` (bukan "kak")` : ""}, JANGAN dengan nama pasien lain.${target}` +
      (sender.patient ? ` "Untuk saya" berarti ${sender.patient.full_name}.`
        : ` Pemilik nomor bukan pasien terdaftar; bila ia minta jadwal "untuk saya", itu pasien baru (booking tamu atas namanya).`) +
      ` Bila isi chat jelas menunjukkan yang mengetik orang lain (mis. pasien sendiri menyebut dirinya), ikuti isi chat.`);
    return lines.join("\n");
  }
  if (sender.basis === "self" && sender.patient) {
    const p = sender.patient;
    lines.push(`PENGIRIM CHAT: ${sender.why}, jadi yang chat adalah ${p.full_name}. Sapa dengan "${sender.sapaan}". JANGAN menanyakan siapa yang chat walau nama profil WhatsApp-nya berbeda.` +
      (forOther ? ` Ia sedang mendaftarkan/membicarakan ${forOther.relation === "keluarga" ? "anggota keluarga lain" : `${forOther.relation}nya`}: sebut orang itu sebagai orang ketiga.` : "") +
      ` Bila isi chat jelas menunjukkan yang mengetik orang lain, ikuti isi chat.`);
    return lines.join("\n");
  }
  if (sender.kind === "patient" && sender.patient) {
    if (!forOther) return "";
    lines.push(`PENGIRIM CHAT kemungkinan ${sender.patient.full_name} (${sender.why}). Ia sedang mendaftarkan/membicarakan ${forOther.relation === "keluarga" ? "anggota keluarga lain" : `${forOther.relation}nya`}. Sapa pengirim dengan "${sender.sapaan}"; sebut pasien yang didaftarkan sebagai orang ketiga (mis. "jadwal Bapak Faisal"), JANGAN menyapa pengirim dengan nama pasien itu.`);
  } else if (sender.kind === "unknown" && !sender.sapaan) {
    const names = patients.map((p) => p.full_name).filter(Boolean).join(", ");
    const ask = askWhoQuestion(patients);
    lines.push(`PENGIRIM CHAT BELUM JELAS${names ? ` (nomor ini tercatat untuk ${names})` : ""}: ${sender.why}.` +
      ` Sapa pengirim "Kak" saja, TANPA nama, dan JANGAN menyapanya dengan nama pasien. Di awal percakapan, SEKALI saja, pastikan siapa yang sedang chat dengan kalimat ini (boleh sesuaikan sedikit agar menyambung): "${ask}"` +
      ` JANGAN menanyakan hubungannya dengan pasien secara langsung (mis. "apa hubungannya?"); biasanya keluarga menyebutkannya sendiri.` +
      ` Tetap jawab pertanyaannya di pesan yang sama. Bila riwayat sudah memuat pertanyaan itu atau pengirim sudah menyebut dirinya ("saya sendiri", "saya anaknya"), JANGAN bertanya lagi dan pakai jawabannya.`);
  } else {
    const names = patients.map((p) => p.full_name).filter(Boolean).join(", ");
    lines.push(`PENGIRIM CHAT ${sender.kind === "other" ? "BUKAN" : "belum tentu"} pasien terdaftar di nomor ini${names ? ` (${names})` : ""}: ${sender.why}.` +
      ` Sapa pengirim dengan "${sender.sapaan || "kak (atau sapaan yang dipakai klinik di riwayat)"}", JANGAN dengan nama pasien. Pasien yang dibooking disebut sebagai orang ketiga (mis. "jadwal Bapak Adi", "untuk suaminya").`);
  }
  return lines.join("\n");
}

/**
 * Pasien nonaktif (mis. sudah meninggal) yang nomornya sama dengan nomor chat. Agen tidak boleh menyebut namanya,
 * menyapa pengirim dengan nama itu, atau membuat/mengubah jadwal untuknya. Kosong bila tidak ada.
 */
export function inactiveHint(inactive: SenderPatient[]): string {
  const names = [...new Set(inactive.flatMap((p) => [p.full_name, p.nickname]).map((x) => String(x || "").trim()).filter(Boolean))];
  if (!names.length) return "";
  return `PASIEN NONAKTIF DI NOMOR INI (data pasiennya sudah dinonaktifkan klinik, bisa karena sudah meninggal): ${names.map((n) => `"${n}"`).join(", ")}.` +
    ` JANGAN pernah menyebut nama itu, JANGAN menyapa pengirim dengan nama itu (walau muncul di riwayat chat atau nama profil WhatsApp), dan JANGAN membuat, memindah, atau menawarkan jadwal untuknya.` +
    ` Bila pengirim belum jelas siapa, sapa "Kak" saja tanpa nama. JANGAN menanyakan hubungan pengirim dengan pasien itu.` +
    ` Bila pengirim menanyakan atau membicarakan pasien itu (mis. mengabarkan beliau sudah meninggal, atau menanyakan datanya), JANGAN membalas sendiri: panggil handoff_to_admin supaya admin yang membalas.`;
}

/**
 * Satu nomor punya beberapa pasien, tetapi pengirim belum pernah menyebut jadwalnya untuk siapa (kasus Mas Sakti:
 * agent menyebut "Bapak Mukhtar", lalu terus mengulang nama itu dari balasannya sendiri karena pengirim tidak membantah).
 * Hanya pesan PENGIRIM yang dihitung; nama di pesan klinik bukan konfirmasi.
 * patients: pasien di nomor ini; last_visit = tanggal terapi terakhir (YYYY-MM-DD) bila ada; is_sender = pasien ini
 * pengirimnya sendiri (pemilik nomor yang juga pasien).
 */
export type HintPatient = { full_name?: string | null; nickname?: string | null; last_visit?: string | null; is_sender?: boolean; sapaan?: string | null };
export function unnamedPatientHint(patients: HintPatient[], transcript: string): string {
  if (patients.length < 2) return "";
  const said = patientText(transcript);
  if (!said.trim()) return "";
  if (/\b(untuk|buat|utk)\s+(saya|sy|aku)\b|\b(saya|sy|aku)\s+sendiri\b/.test(said)) return "";
  const named = patients.some((p) =>
    cleanPatientName(`${p.full_name || ""} ${p.nickname || ""}`).split(" ").filter((w) => w.length >= 3)
      .some((w) => new RegExp(`\\b${w}\\b`).test(said))
  );
  if (named) return "";
  const byVisit = patients.filter((p) => p.last_visit).sort((a, b) => String(b.last_visit).localeCompare(String(a.last_visit)));
  const recent = byVisit[0];
  // Dua pasien terakhir terapi di tanggal yang sama: belum pasti siapa, jadi tidak dianggap pengirim.
  const uniqueLatest = !!recent && byVisit[1]?.last_visit !== recent.last_visit;
  const label = (p: HintPatient) => String(p.nickname || p.full_name || "").trim();
  // Kasus Mas Rifqi: yang terakhir terapi dari nomor ini adalah pengirimnya sendiri (pemilik nomor). Jadwal dianggap
  // untuk dia; tidak perlu ditanya "sendiri atau keluarga" berulang kali. Hanya bila pesan TERBARU pengirim menyebut
  // orang lain/hubungan keluarga ("buat anak saya"), baru ditanyakan untuk siapa.
  const lastSaid = recentSenderText(transcript);
  if (uniqueLatest && recent.is_sender && !detectForOther(lastSaid) && !namesSomeoneByAtasNama(patientText(lastSaid))) {
    const call = recent.sapaan || label(recent);
    const others = patients.filter((p) => p !== recent).map(label).filter(Boolean);
    return `PASIEN DEFAULT: yang terakhir terapi dari nomor ini adalah pengirim sendiri (${label(recent)}, ${recent.last_visit}), pemilik nomor yang sedang chat.` +
      ` Anggap jadwal yang ditanyakan/diminta untuk ${call} sendiri: tawarkan dan buat jadwal untuknya tanpa bertanya.` +
      ` JANGAN menanyakan "untuk sendiri atau keluarga", JANGAN menanyakan untuk siapa, dan JANGAN menyebut nama pasien lain${others.length ? ` (${others.join(", ")})` : ""} kecuali pengirim sendiri menyebut orang lain atau hubungan keluarga di pesannya.` +
      ` Nama pasien lain yang pernah ditulis klinik/AI di riwayat bukan alasan untuk bertanya lagi.` +
      ` Anggapan ini TIDAK mengunci: bila pengirim menulis nama orang lain (mis. "atas nama X", "an X") atau menyebut nama/terapis lain sesudah jadwal untuknya dibuat, ikuti pesan pengirim. Jangan ubah jadwal yang sudah dibuat atas tebakan sendiri; bila belum jelas jadwal itu dipindah ke nama itu atau ditambah jadwal baru, tanyakan SEKALI atau serahkan ke admin.`;
  }
  const suggest = recent
    ? recent.is_sender
      ? ` Sebut dulu pasien yang terakhir terapi (${label(recent)}, ${recent.last_visit}), mis. "untuk ${recent.sapaan || label(recent)} sendiri seperti biasa, atau untuk keluarga?"`
      : ` Sebut dulu pasien yang terakhir terapi (${label(recent)}, ${recent.last_visit}), mis. "untuk ${label(recent)} seperti biasa?"`
    : "";
  return `PASIEN BELUM DISEBUT PENGIRIM: nomor ini punya ${patients.length} pasien (${patients.map(label).join(", ")}) dan pengirim BELUM menyebut jadwalnya untuk siapa.` +
    ` Nama pasien yang hanya muncul di pesan klinik sebelumnya (balasan klinik/AI di riwayat) BELUM pasti, walau pengirim tidak membantah: JANGAN mengulang nama itu dan JANGAN membuat atau memindah jadwal dulu.` +
    ` Tanyakan singkat jadwalnya untuk siapa, sambil tetap menjawab pertanyaan jam/terapis.${suggest}`;
}

/**
 * Pesan klinik yang diteruskan pasien (pengingat terapi pagi, konfirmasi booking, konfirmasi perubahan jadwal).
 * Pasien kadang chat dari nomor lain (mis. nomor terdaftar milik anaknya) lalu meneruskan pengingat ke admin.
 * Dari teks itu sistem bisa tahu pasiennya: nama sapaan + jam (+ tanggal bila disebut).
 * msgDate: tanggal pesan diteruskan (YYYY-MM-DD, WITA). dates = tanggal kandidat jadwal (terdekat dulu).
 */
export type ForwardedReminder = { name: string; time: string; dates: string[] };
const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4,
  mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, agu: 8, agt: 8, aug: 8, agustus: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oct: 10, oktober: 10, october: 10, nov: 11, november: 11,
  des: 12, dec: 12, desember: 12, december: 12,
};
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export function parseForwardedReminder(body: string, msgDate: string): ForwardedReminder | null {
  const text = String(body || "").normalize("NFKC").replace(/\s+/g, " ");
  if (!/kaffah/i.test(text)) return null;
  if (!/ingin mengingatkan bahwa sesi|terima kasih sudah melakukan booking|permintaan perubahan jadwal/i.test(text)) return null;
  const nm = text.match(/\bJadwal\s+([^.,!?]+?)\s+(?:sudah\s+)?(?:tercatat|berubah|dipindah)/) ||
    text.match(/Selamat\s+(?:pagi|siang|sore|malam)\s+([^.,!?]+?)(?=\s+Kami\b|[,.!?]|$)/i);
  const tm = text.match(/(?:di)?pukul\s+(\d{1,2})[:.](\d{2})/i);
  if (!nm || !tm) return null;
  const name = nm[1].trim().slice(0, 60);
  if (cleanPatientName(name).length < 3) return null;
  const time = `${tm[1].padStart(2, "0")}:${tm[2]}`;
  const dm = text.match(/(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})/);
  let dates: string[];
  if (dm && MONTHS[dm[2].toLowerCase()]) {
    dates = [`${dm[3]}-${String(MONTHS[dm[2].toLowerCase()]).padStart(2, "0")}-${dm[1].padStart(2, "0")}`];
  } else if (/hari ini/i.test(text)) dates = [msgDate];
  else if (/\bbesok\b/i.test(text)) dates = [addDays(msgDate, 1)];
  else dates = [msgDate, addDays(msgDate, 1), addDays(msgDate, 2)];
  return { name, time, dates };
}
