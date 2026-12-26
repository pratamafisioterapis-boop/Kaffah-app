/**
 * Hubungan keluarga yang disebut pengirim di chat WhatsApp ("tanggal lahir nenek saya") untuk dicatat ke grup keluarga.
 * Berlaku juga tanpa booking, saat staf yang membalas, dan untuk pasien yang memakai nomor yang sama.
 *
 * Anggota grup keluarga boleh melihat jadwal satu sama lain lewat agent, jadi aturannya ketat: harus pasti siapa
 * pengirimnya, dan harus TEPAT SATU pasien yang cocok. Ragu = tidak dicatat (staf mengisi di menu Keluarga Pasien).
 *
 * Fungsi di sini murni (tanpa Deno/Supabase) supaya bisa diuji dengan Node.
 */
import { cleanPatientName, isChildPatient, nameTokenClose, phoneOwnerOf, type SenderPatient } from "./wa_sender.ts";

export type Hubungan =
  | "ibu" | "bapak" | "anak" | "suami" | "istri" | "nenek" | "kakek" | "cucu" | "kakak" | "adik"
  | "mertua" | "ipar" | "sepupu" | "tante" | "om" | "keponakan";

export type Calon = SenderPatient & {
  id: string;
  /** nomor = nomor HP sama dengan nomor chat; grup = sudah satu grup keluarga; rujukan = hanya terhubung lewat rujukan (nomor lain). */
  asal: "nomor" | "grup" | "rujukan";
};

export type PesanMasuk = { at: string | number; body: string };

const KATA: [string, Hubungan][] = [
  ["ibu|mama|mamah|mami|bunda|emak|umi|ummi", "ibu"],
  ["bapak|bpk|papa|papah|ayah|abah|abi", "bapak"],
  ["anak|putra|putri", "anak"],
  ["suami", "suami"],
  ["istri|isteri", "istri"],
  ["nenek|oma", "nenek"],
  ["kakek|opa", "kakek"],
  ["cucu", "cucu"],
  ["kakak|kaka", "kakak"],
  ["adik|adek|adk", "adik"],
  ["mertua", "mertua"],
  ["ipar", "ipar"],
  ["sepupu", "sepupu"],
  ["tante|bibi", "tante"],
  ["om|paman", "om"],
  ["keponakan|ponakan", "keponakan"],
];
const SEMUA_KATA = KATA.map(([k]) => k).join("|");

/** "Ibu saya mau tanya" / "Bapak, saya ..." bisa sapaan ke staf. Kata ini baru dihitung bila didahului kata penghubung. */
const BISA_SAPAAN = /^(?:ibu|bunda|umi|ummi|bapak|bpk|kakak|kaka|om|tante)\b/;
const PENGHUBUNG = new RegExp(
  "\\b(?:untuk|utk|buat|bwt|sama|sm|dengan|dgn|dan|serta|nama|lahir|kata|kalau|klo|kalo|kl|karena|krn|karna|soalnya|bahwa|" +
  "tanya|tanyakan|tanyain|kondisi|keadaan|keluhan|kunjungan|terapi|paket|hasil|tulang|nomor|no|nomer|hp|antar|anter|jemput|" +
  "bawa|bw|ajak|temani|daftarkan|daftarin|daftar|bookingkan|pasien|milik|punya|mengenai|tentang|sekalian|sklian|rencananya)\\s+$",
);

export type Sebutan = { hubungan: Hubungan; teks: string };

const bersih = (s: string) => String(s || "").toLowerCase().replace(/[’‘`]/g, "'").replace(/[ \t]+/g, " ");

/** Hubungan yang disebut dengan kata milik ("nenek saya", "suamiku"). Sapaan, ingkaran, dan sebutan berantai tidak dihitung. */
export function sebutanHubungan(body: string): Sebutan[] {
  const t = bersih(body);
  // Pesan terusan ("[23/11, 19.21] Nisa: ...") berisi ucapan orang lain.
  if (!t || /\[\d{1,2}[/.]\d{1,2}[^\]]*\]/.test(t)) return [];
  const out: Sebutan[] = [];
  for (const [kata, hubungan] of KATA) {
    for (const m of t.matchAll(new RegExp(`\\b(?:${kata})(ku\\b| ?(?:saya|sy|aku|gue|gw)\\b)`, "g"))) {
      const at = m.index ?? 0;
      const kalimat = t.slice(0, at).split(/[.!?,;:\n()]/).pop() || "";
      const sesudah = t.slice(at + m[0].length);
      if (/\b(?:bukan|bkn|bukannya|almarhum|almarhumah|alm|almh)\b/.test(kalimat)) continue;
      if (/^\s*(?:(?:yang|yg|itu|ini)\s+)?(?:bukan|bkn|sudah meninggal|sdh meninggal)\b/.test(sesudah)) continue;
      // "teman ibu saya", "sepupu suami saya", "anak kakak saya": orangnya bukan yang disebut terakhir.
      // "ibu mertua saya" dan "kakak ipar saya" tetap satu orang.
      const majemuk = (hubungan === "mertua" && /\b(?:ibu|mama|mamah|bapak|papa|ayah)\s+$/.test(kalimat)) ||
        (hubungan === "ipar" && /\b(?:kakak|kaka|adik|adek)\s+$/.test(kalimat));
      if (!majemuk && new RegExp(`\\b(?:${SEMUA_KATA}|teman|temen|tmn|kawan|saudara|sodara|tetangga|bos|rekan|keluarga)(?:nya)?\\s+(?:dari\\s+)?$`).test(kalimat)) continue;
      if (BISA_SAPAAN.test(m[0])) {
        if (!PENGHUBUNG.test(kalimat)) continue;
        if (/^\s*(?:izin|ijin|mohon|minta|(?:mau|ingin)\s+(?:tanya|bertanya|info|konfirmasi|booking|daftar))/.test(sesudah)) continue;
      }
      out.push({ hubungan, teks: m[0].trim() });
    }
  }
  return out;
}

const TANPA_ARTI = new Set([
  "muhammad", "mohammad", "muhamad", "mohamad", "ahmad", "achmad", "abdul", "siti", "nur", "sri", "andi", "putri", "putra", "haji", "hajjah",
  "ibu", "bapak", "nenek", "kakek", "anak", "suami", "istri", "mama", "papa", "ayah", "bunda", "kakak", "adik", "tante",
]);
const kataNama = (s: string) => cleanPatientName(s).split(" ").filter((w) => w.length >= 3);
const namaPasien = (p: SenderPatient) => [...new Set(kataNama(`${p.full_name || ""} ${p.nickname || ""}`))];
const sama = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && nameTokenClose(a, b));

/** Nama profil "Mama Raha", "Ummu Ayyubi", "Papa Daffa" = orang tua dari nama itu, bukan orangnya. */
const PROFIL_ORTU = /\b(?:mama|mamah|mami|bunda|ibunya|umi|ummi|ummu|umminya|papa|papah|ayah|abah|abi|abu|bapaknya|ayahnya|istri|suami|anak)\b/i;

/**
 * Pasien yang PASTI sedang mengetik, atau null. Hanya dua bukti yang diterima: data pasien mencatat pemilik nomor yang
 * juga pasien, atau nama profil WhatsApp cocok dengan tepat satu pasien di nomor itu. Tanda "Pasien sendiri" saja tidak
 * cukup karena itu isian bawaan formulir.
 */
export function pengirimPasti(diNomor: SenderPatient[], namaProfil: string | null | undefined, now: number = Date.now()): SenderPatient | null {
  const owner = phoneOwnerOf(diNomor);
  if (owner) return owner.ownerPatient && !isChildPatient(owner.ownerPatient, now) ? owner.ownerPatient : null;
  if (diNomor.some((p) => String(p.phone_owner_name || "").trim() && !["", "sendiri"].includes(String(p.phone_owner_relation || "")))) return null;
  const profil = String(namaProfil || "");
  if (PROFIL_ORTU.test(profil)) return null;
  const pt = kataNama(profil);
  if (!pt.length) return null;
  const hits = diNomor.filter((p) => {
    const nt = namaPasien(p);
    const kena = pt.filter((a) => nt.some((b) => sama(a, b)));
    if (!kena.some((a) => !TANPA_ARTI.has(a))) return false;
    // "Dewi Pratama" di nomor Adi Pratama: ada kata yang tidak cocok di kedua sisi, bisa jadi istrinya.
    const full = kataNama(String(p.full_name || ""));
    return kena.length === pt.length || full.every((b) => pt.some((a) => sama(a, b)));
  });
  return hits.length === 1 && !isChildPatient(hits[0], now) ? hits[0] : null;
}

function umur(p: SenderPatient, now: number): number | null {
  if (p.birth_date) {
    const t = Date.parse(String(p.birth_date).slice(0, 10));
    if (!Number.isNaN(t)) return Math.floor((now - t) / 31557600000);
  }
  return typeof p.age === "number" ? p.age : null;
}
function jk(p: SenderPatient): "L" | "P" | null {
  const s = String(p.gender || "").toLowerCase();
  return /^(laki|male|l$|pria)/.test(s) ? "L" : /^(perempuan|female|p$|wanita)/.test(s) ? "P" : null;
}

/** Selisih umur (calon dikurangi pengirim) dan jenis kelamin calon yang masuk akal untuk tiap hubungan. */
const SYARAT: Record<Hubungan, { min: number; max: number; jk?: "L" | "P" }> = {
  ibu: { min: 15, max: 50, jk: "P" },
  bapak: { min: 15, max: 60, jk: "L" },
  anak: { min: -55, max: -15 },
  suami: { min: -20, max: 30, jk: "L" },
  istri: { min: -30, max: 20, jk: "P" },
  nenek: { min: 35, max: 85, jk: "P" },
  kakek: { min: 35, max: 90, jk: "L" },
  cucu: { min: -90, max: -35 },
  kakak: { min: 0, max: 28 },
  adik: { min: -28, max: 0 },
  mertua: { min: 10, max: 60 },
  ipar: { min: -35, max: 35 },
  sepupu: { min: -40, max: 40 },
  tante: { min: 0, max: 50, jk: "P" },
  om: { min: 0, max: 50, jk: "L" },
  keponakan: { min: -50, max: 0 },
};

/** "cocok" = umur dan jenis kelamin lengkap dan sesuai; "mungkin" = ada data kosong; "tidak" = jelas bukan. */
export function cocokHubungan(h: Hubungan, calon: SenderPatient, pengirim: SenderPatient, now: number = Date.now()): "cocok" | "mungkin" | "tidak" {
  const s = SYARAT[h];
  const g = jk(calon), gp = jk(pengirim);
  if (s.jk && g && g !== s.jk) return "tidak";
  if ((h === "suami" && gp === "L") || (h === "istri" && gp === "P")) return "tidak";
  const a = umur(calon, now), b = umur(pengirim, now);
  if (a !== null && b !== null && (a - b < s.min || a - b > s.max)) return "tidak";
  if ((h === "suami" || h === "istri") && ((a !== null && a < 18) || (b !== null && b < 18))) return "tidak";
  if (a === null || b === null || (s.jk && !g) || ((h === "suami" || h === "istri") && !gp)) return "mungkin";
  return "cocok";
}

/** Nama orang yang ditulis jelas sebagai nama ("an. Ronny Chairul", "namanya Siti", "Nama: Fatimah"). */
function namaTertulis(body: string): string[] {
  const out: string[] = [];
  for (const m of bersih(body).matchAll(/(?:\batas nama|\ba\.\s?n\.?|\ban\.?|\bnama(?:nya| lengkap(?:nya)?| pasien(?:nya)?)?)\s*:?\s+(?!(?:saya|siapa|apa|yang|yg|ya|anak|ibu|bapak|suami|istri|nenek|kakek|mama|papa)\b)([a-z][a-z' ]{2,40})/g)) out.push(m[1]);
  return out;
}

const HARUS_BERNAMA = new Set<Hubungan>(["kakak", "adik", "mertua", "ipar", "sepupu", "tante", "om", "keponakan"]);
const TUNGGAL = new Set<Hubungan>(["ibu", "bapak", "suami", "istri"]);

export type Keputusan =
  | { catat: true; pengirim: Calon | SenderPatient; calon: Calon; hubungan: Hubungan; dasar: "nama" | "umur" }
  | { catat: false; alasan: string; hubungan?: Hubungan };

/**
 * Putuskan hubungan mana yang boleh dicatat dari pesan-pesan masuk satu percakapan.
 * pesan = pesan pasien (bukan staf) terbaru, urutan bebas. Nama dicari di pesan yang sama dan pesan dalam satu hari.
 * sudahAda = hubungan yang sudah tercatat antara pengirim dan calon ("ibu", "suami", ...; "lain" bila jenis lain).
 */
export function hubunganDariChat(o: {
  pesan: PesanMasuk[];
  namaProfil?: string | null;
  diNomor: SenderPatient[];
  calon: Calon[];
  sudahAda?: Map<string, string>;
  /** Sebutan sebelum waktu ini diabaikan (chat dari sebelum fitur ini tayang). */
  sejak?: number;
  now?: number;
}): Keputusan[] {
  const now = o.now ?? Date.now();
  const pesan = o.pesan.map((p) => ({ body: String(p.body || ""), t: typeof p.at === "number" ? p.at : Date.parse(p.at) }))
    .sort((a, b) => a.t - b.t);
  const sebut = pesan.filter((p) => p.t >= (o.sejak ?? 0)).flatMap((p) => sebutanHubungan(p.body).map((s) => ({ ...s, p })));
  if (!sebut.length) return [];
  const pengirim = pengirimPasti(o.diNomor, o.namaProfil, now);
  if (!pengirim) return [{ catat: false, alasan: "pengirim_tidak_pasti" }];
  const pool = o.calon.filter((c) => c.id !== pengirim.id);
  if (!pool.length) return [{ catat: false, alasan: "tidak_ada_calon" }];
  const kataPengirim = namaPasien(pengirim);
  // Kata nama yang hanya dimiliki satu calon: nama keluarga yang sama ("Ibrahim") tidak menunjuk siapa pun.
  const khas = new Map(pool.map((c) => [c.id, namaPasien(c).filter((w) => !TANPA_ARTI.has(w) && !kataPengirim.some((x) => sama(x, w)) &&
    !pool.some((d) => d.id !== c.id && namaPasien(d).some((x) => sama(x, w))))]));
  const disebutDi = (body: string) => {
    const ks = kataNama(body);
    return pool.filter((c) => khas.get(c.id)!.some((w) => ks.some((k) => sama(k, w))));
  };
  const hasil: Keputusan[] = [];
  for (const s of sebut) {
    const tolak = (alasan: string) => hasil.push({ catat: false, alasan, hubungan: s.hubungan });
    const dekat = pesan.filter((p) => Math.abs(p.t - s.p.t) <= 86400000);
    const cocok = (c: Calon) => cocokHubungan(s.hubungan, c, pengirim, now);
    const mungkin = pool.filter((c) => cocok(c) !== "tidak");
    const diPesan = disebutDi(s.p.body);
    let pilih: Calon | null = null;
    let dasar: "nama" | "umur" = "nama";
    if (diPesan.length > 1) { tolak("beberapa_nama"); continue; }
    if (diPesan.length === 1) {
      pilih = diPesan[0];
      if (!mungkin.includes(pilih)) { tolak("umur_atau_jenis_kelamin_tidak_cocok"); continue; }
    } else {
      const sehari = disebutDi(dekat.map((p) => p.body).join("\n")).filter((c) => mungkin.includes(c));
      if (sehari.length === 1) pilih = sehari[0];
      else if (sehari.length > 1) { tolak("beberapa_nama"); continue; }
      else {
        const dekatSaja = mungkin.filter((c) => c.asal !== "rujukan");
        if (!mungkin.length) { tolak("tidak_ada_yang_cocok"); continue; }
        if (mungkin.length > 1) { tolak("beberapa_cocok"); continue; }
        // Nomor lain yang hanya terhubung lewat rujukan, dan hubungan yang longgar, harus disebut namanya.
        if (!dekatSaja.length || HARUS_BERNAMA.has(s.hubungan)) { tolak("nama_tidak_disebut"); continue; }
        if (cocok(mungkin[0]) !== "cocok") { tolak("umur_atau_jenis_kelamin_kosong"); continue; }
        pilih = mungkin[0];
        dasar = "umur";
      }
    }
    // Pengirim menulis nama orang lain ("an. Siti") di hari yang sama: yang dimaksud bisa orang yang belum terdaftar.
    if (dasar === "umur") {
      const kenal = [...namaPasien(pilih), ...kataPengirim];
      const asing = dekat.some((p) => namaTertulis(p.body).some((n) => !kataNama(n).some((w) => kenal.some((k) => sama(k, w)))));
      if (asing) { tolak("menyebut_nama_lain"); continue; }
    }
    const ada = o.sudahAda?.get(pilih.id);
    if (ada) { tolak("sudah_tercatat"); continue; }
    if (TUNGGAL.has(s.hubungan) && [...(o.sudahAda || new Map())].some(([id, h]) => id !== pilih!.id && h === s.hubungan)) { tolak("sudah_ada_orang_lain"); continue; }
    hasil.push({ catat: true, pengirim, calon: pilih, hubungan: s.hubungan, dasar });
  }
  // Satu pasien disebut dengan dua hubungan berbeda = tidak pasti. Sebutan yang sama cukup sekali.
  const perCalon = new Map<string, Set<Hubungan>>();
  for (const h of hasil) if (h.catat) perCalon.set(h.calon.id, (perCalon.get(h.calon.id) || new Set()).add(h.hubungan));
  const sudah = new Set<string>();
  return hasil.flatMap((h): Keputusan[] => {
    if (!h.catat) return [h];
    if (perCalon.get(h.calon.id)!.size > 1) return [{ catat: false, alasan: "hubungan_berbeda", hubungan: h.hubungan }];
    if (sudah.has(h.calon.id)) return [];
    sudah.add(h.calon.id);
    return [h];
  });
}
