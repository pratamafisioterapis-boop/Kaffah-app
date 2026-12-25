// Logika murni (tanpa I/O) untuk asisten AI WhatsApp: waktu WITA, jam buka, nomor,
// nama pasien baru, harga & promo. Dipisah agar bisa diuji tanpa database.
// Aturan harga/promo bersumber dari docs/AI_KNOWLEDGE_KAFFAH.md.

const WITA_OFFSET_MS = 8 * 3600 * 1000;

export type WitaParts = { date: string; time: string; dow: number; minutes: number };

/** Waktu dinding WITA (UTC+8) dari sebuah instan. dow: 0=Minggu … 6=Sabtu. */
export function witaParts(d: Date): WitaParts {
  const w = new Date(d.getTime() + WITA_OFFSET_MS);
  const iso = w.toISOString(); // sudah digeser, jadi bagian "UTC"-nya adalah jam WITA
  return {
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
    dow: w.getUTCDay(),
    minutes: w.getUTCHours() * 60 + w.getUTCMinutes(),
  };
}

/** Senin–Jumat 09.00–21.00, Sabtu–Minggu 09.00–17.00 (WITA). */
export function isWithinBusinessHours(d: Date): boolean {
  const { dow, minutes } = witaParts(d);
  const close = dow >= 1 && dow <= 5 ? 21 * 60 : 17 * 60;
  return minutes >= 9 * 60 && minutes < close;
}

// ---------------------------------------------------------------- jam aktif AI

/** Jam operasional per hari (0=Minggu … 6=Sabtu): [buka, tutup] "HH:MM" WITA. */
export type BusinessHours = Record<string, [string, string] | null>;

export const DEFAULT_BUSINESS_HOURS: BusinessHours = {
  "1": ["09:00", "21:00"], "2": ["09:00", "21:00"], "3": ["09:00", "21:00"],
  "4": ["09:00", "21:00"], "5": ["09:00", "21:00"],
  "6": ["09:00", "17:00"], "0": ["09:00", "17:00"],
};

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** Apakah klinik sedang buka (WITA) menurut jadwal; hari bernilai null = tutup seharian. */
export function isOpenAt(d: Date, hours?: BusinessHours | null): boolean {
  const h = hours && Object.keys(hours).length ? hours : DEFAULT_BUSINESS_HOURS;
  const { dow, minutes } = witaParts(d);
  const day = h[String(dow)];
  if (!day) return false;
  return minutes >= toMinutes(day[0]) && minutes < toMinutes(day[1]);
}

export type AiMode = "both" | "closed_only" | "silent_only";
export type Policy = {
  mode: AiMode;
  delay_seconds: number; // admin diam selama ini (jam buka)
  closed_delay_seconds: number; // jeda saat jam tutup (0 = langsung)
  business_hours?: BusinessHours | null;
};

/**
 * both: jam buka -> tunggu admin diam N detik; jam tutup -> balas setelah jeda tutup.
 * closed_only: hanya saat jam tutup. silent_only: kapan pun, tunggu admin diam N detik.
 */
export function dueDecision(
  now: Date,
  p: Policy,
): { act: boolean; delaySeconds: number; reason: string } {
  const open = isOpenAt(now, p.business_hours);
  if (p.mode === "silent_only") {
    return { act: true, delaySeconds: p.delay_seconds, reason: "admin_diam" };
  }
  if (!open) return { act: true, delaySeconds: p.closed_delay_seconds, reason: "jam_tutup" };
  if (p.mode === "both") return { act: true, delaySeconds: p.delay_seconds, reason: "admin_diam" };
  return { act: false, delaySeconds: 0, reason: "jam_buka_mode_hanya_tutup" };
}

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** Waktu dalam sehari untuk menyaring jadwal: pagi 05:00-11:59, siang 12:00-14:59, sore 15:00-17:59, malam 18:00 ke atas. */
export type TimeOfDay = "pagi" | "siang" | "sore" | "malam";
export const TIME_OF_DAY: TimeOfDay[] = ["pagi", "siang", "sore", "malam"];

export function timeOfDayOf(hhmm: string): TimeOfDay {
  const h = parseInt(hhmm.slice(0, 2), 10);
  if (h < 12) return "pagi";
  if (h < 15) return "siang";
  if (h < 18) return "sore";
  return "malam";
}

/** Nama pendek terapis Kaffah ("Prasetyo") dari nama lengkap bergelar; null bila tidak dikenali. */
function shortTherapistName(full: string): string | null {
  const n = (full || "").toLowerCase();
  if (n.includes("nurfadilah") || /\bdila\b/.test(n)) return "Dila";
  if (n.includes("prasetyo") || n.includes("abiyyu")) return "Prasetyo";
  if (n.includes("annisa")) return "Annisa";
  if (n.includes("alma")) return "Alma";
  if (/\badi\b/.test(n)) return "Adi";
  return null;
}

/** Nama terapis di daftar jadwal: "Fisio Prasetyo"; terapis klinik lain = namanya tanpa gelar. */
function scheduleTherapistName(full: string): string {
  const short = shortTherapistName(full);
  return short ? `Fisio ${short}` : String(full || "").split(",")[0].trim();
}

type ScheduleBlock = { name: string; times: string[]; rank?: number };

/** Terapis dengan jam kosong paling awal dulu; bila sama, ikuti urutan terapis di aplikasi (rank). */
function sortedBlocks(blocks: ScheduleBlock[]): ScheduleBlock[] {
  return blocks
    .map((b) => ({ ...b, times: [...b.times].sort() }))
    .filter((b) => b.times.length)
    .sort((a, b) => a.times[0].localeCompare(b.times[0]) || (a.rank ?? 0) - (b.rank ?? 0));
}

/** ["09:00", "10:30"] -> "09.00  |  10.30" */
const timesLine = (times: string[]) => times.map((t) => t.replace(":", ".")).join("  |  ");

/**
 * Daftar jadwal kosong SATU hari untuk balasan WhatsApp (pilihan owner 25 Des 2026):
 * nama pendek terapis tebal, jamnya satu baris dipisah "|", satu baris kosong antar terapis.
 * Hanya daftarnya: kalimat pembuka (termasuk hari/tanggal), penutup, dan sapaan ditulis AI sesuai isi chat.
 * Tombol salin jadwal di aplikasi memakai format sendiri (src/lib/scheduleTemplateService.js).
 */
export function formatScheduleList(blocks: ScheduleBlock[]): string {
  return sortedBlocks(blocks)
    .map((b) => `*${scheduleTherapistName(b.name)}*\n${timesLine(b.times)}`)
    .join("\n\n");
}

/**
 * Daftar jadwal kosong BEBERAPA hari (satu pesan): tanggal di atas tiap kelompok, urut kronologis.
 * Tanggal huruf besar supaya beda dari nama terapis. Satu terapis di semua hari -> namanya tidak diulang (disebut AI di pembuka).
 * Satu hari saja -> sama dengan formatScheduleList.
 */
export function formatMultiDayScheduleList(days: { date: string; blocks: ScheduleBlock[] }[]): string {
  const ds = days
    .map((d) => ({ date: d.date, blocks: sortedBlocks(d.blocks) }))
    .filter((d) => d.blocks.length)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (ds.length === 1) return formatScheduleList(ds[0].blocks);
  const solo = new Set(ds.flatMap((d) => d.blocks.map((b) => b.name))).size === 1;
  return ds
    .map((d) => {
      const [y, m, dd] = d.date.split("-").map(Number);
      const dow = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
      const title = `*${`${HARI[dow]}, ${dd} ${BULAN[m - 1]}`.toUpperCase()}*`;
      return solo ? `${title}\n${timesLine(d.blocks[0].times)}` : `${title}\n\n${formatScheduleList(d.blocks)}`;
    })
    .join("\n\n");
}

/**
 * Model kadang menulis panggilan alat sebagai TEKS ("<invoke name=...>") alih-alih memanggil alatnya. Teks itu tidak
 * boleh sampai ke pasien dan bukan balasan; agen diminta mengulang (kasus uji 25 Des 2026: pasien tidak dibalas).
 */
export function isToolCallText(text: string | null | undefined): boolean {
  return /<\/?(?:[a-z]+:)?(?:invoke|function_calls|tool_use)\b/i.test(String(text || ""));
}

/** 62812… → varian penulisan yang mungkin tersimpan di tabel pasien. */
export function phoneVariants(waId: string): string[] {
  const d = (waId || "").replace(/\D/g, "");
  const local = d.startsWith("62") ? d.slice(2) : d.replace(/^0/, "");
  if (local.length < 7) return [];
  return [...new Set([`62${local}`, `0${local}`, local, `+62${local}`])];
}

/** Sapaan yang dikenali di depan nama (huruf kecil) -> bentuk baku di guest name. */
const TITLE_MAP: Record<string, string> = {
  ka: "Ka", kak: "Ka", kakak: "Ka", ibu: "Ibu", bu: "Ibu", bapak: "Bapak", pak: "Bapak",
  mas: "Mas", mbak: "Mbak", mba: "Mbak", mb: "Mbak", om: "Om", tante: "Tante",
};

/** Bentuk baku sapaan untuk balasan AI ("Pak", "Bu", "Kak", ...), dari kata pertama nama. */
const SAPAAN_BAKU: Record<string, string> = {
  pak: "Pak", bapak: "Pak", bu: "Bu", ibu: "Bu", ka: "Kak", kak: "Kak", kakak: "Kak",
  mas: "Mas", mbak: "Mbak", mba: "Mbak", mb: "Mbak", om: "Om", tante: "Tante",
};

/**
 * Sapaan dari nama jadwal yang tercatat: "Pak Taufik Sutrisno" -> "Pak", "bu sulastri" -> "Bu", "Ka Adi" -> "Kak".
 * Kosong bila nama tanpa sapaan (mis. "Taufik Sutrisno", "An. Rizky"). Dipakai agar sapaan di satu chat konsisten
 * dengan yang tercantum di jadwal/konfirmasi klinik, tidak jatuh ke "Kak" begitu saja.
 */
export function sapaanDariNama(name: string): string {
  const first = (name || "").trim().split(/\s+/)[0]?.replace(/\.$/, "").toLowerCase() ?? "";
  return SAPAAN_BAKU[first] || "";
}

/**
 * Nama pasien baru di guest name. Sapaan yang disebut pasien ("bu sulastri", "Pak Budi", "mas Rendra") DIPERTAHANKAN
 * (dibakukan: bu -> Ibu, pak -> Bapak, kak -> Ka); awalan "Ka " hanya ditambahkan bila nama tanpa sapaan.
 */
export function withKaPrefix(name: string): string {
  let n = (name || "").replace(/\s+/g, " ").trim();
  if (!n) return "";
  // Pasien sering mengetik huruf kecil semua ("bu sulastri"): kapitalkan awal tiap kata hanya bila semuanya huruf kecil.
  if (n === n.toLowerCase()) n = n.replace(/(^|\s)(\p{L})/gu, (_x, sp, ch) => sp + ch.toUpperCase());
  const m = n.match(/^(\p{L}+)\.?\s+(.+)$/u);
  const title = m ? TITLE_MAP[m[1].toLowerCase()] : undefined;
  if (m && title) {
    const rest = m[2].replace(/^(?:ka|kak|ibu|bu|bapak|pak|mas|mbak|mba)\s+/i, "").trim() || m[2];
    return `${title} ${rest}`;
  }
  return `Ka ${n}`;
}

/**
 * Nama terapis di balasan AI selalu "Fisio Adi / Fisio Annisa / Fisio Dila / Fisio Alma / Fisio Prasetyo" (konsisten, bukan "ka Nisa",
 * "mas Adi", "Ns Dila", dst.). Hanya menyentuh sebutan terapis di kalimat balasan: (a) "Fisio/Ns/Ners/Nurse/Terapis/
 * Fisioterapis/Ftr" + nama, (b) "dengan/sama/oleh/bersama/jadwal/terapis" + (sapaan)? + nama. Sapaan pasien ("Baik Ka Adi")
 * tidak disentuh karena bisa jadi nama pasien. Format daftar jadwal ("*Adi Pratama,S.Fis.,Ftr*") tidak ikut berubah.
 */
const THERAPIST_ALIAS: Record<string, string> = {
  adi: "Adi", annisa: "Annisa", nisa: "Annisa", dila: "Dila", alma: "Alma", prasetyo: "Prasetyo", pras: "Prasetyo", abiyyu: "Prasetyo",
};
const NOT_SURNAME = String.raw`(?!\s*(?:Pratama|Septiyani|Ramadhanty|Ramadhanti|Abiyyu|D\s?N)\b)`;
const ALIAS_RE = String.raw`(adi|annisa|nisa|dila|alma|prasetyo|pras|abiyyu)\b${NOT_SURNAME}`;
export function normalizeTherapistNames(text: string): string {
  if (!text) return text;
  const fix = (a: string) => `Fisio ${THERAPIST_ALIAS[a.toLowerCase()]}`;
  return text
    .replace(new RegExp(String.raw`\b(?:fisioterapis|fisio|ners|nurse|terapis|ns|ftr)\.?\s+${ALIAS_RE}`, "gi"), (_m, a) => fix(a))
    .replace(
      new RegExp(String.raw`\b(dengan|sama|oleh|bersama|jadwal|terapis|atau|dan)\s+(?:(?:ka|kak|mba|mbak|mas|bu|ibu|pak|bapak)\s+)?${ALIAS_RE}`, "gi"),
      (_m, prep, a) => `${prep} ${fix(a)}`,
    );
}

/** Tanggal "YYYY-MM-DD" + jam "HH:MM[:SS]" WITA → ISO dengan offset +08:00. */
export function witaTimestamp(date: string, time: string): string {
  const t = time.length === 5 ? `${time}:00` : time;
  return `${date}T${t}+08:00`;
}

export type Slot = {
  therapist_id: string;
  slot_start: string;
  slot_end?: string;
  duration_minutes?: number;
  status: string;
};

/** Hanya slot berstatus 'aktif' yang belum lewat (beri jeda agar sempat datang). */
export function openFutureSlots(
  slots: Slot[],
  date: string,
  now: Date,
  bufferMinutes = 30,
): Slot[] {
  const n = witaParts(now);
  return slots.filter((s) => {
    if (s.status !== "aktif") return false;
    if (date > n.date) return true;
    if (date < n.date) return false;
    const [h, m] = s.slot_start.split(":").map(Number);
    return h * 60 + m >= n.minutes + bufferMinutes;
  });
}

// ---------------------------------------------------------------- harga & promo

export type PriceInput = {
  kind: "regular" | "recovery";
  package_sessions?: 0 | 3 | 6 | 12;
  patient_age?: number | null;
  complaint_count?: number;
  promo?: "none" | "berdua" | "referral";
};

export type PriceQuote = {
  price: number;
  breakdown: string[];
  notes: string[];
  needs_admin: boolean;
};

const PACKAGE_PRICE: Record<number, number> = { 3: 530_000, 6: 1_000_000, 12: 1_900_000 };
const EXTRA_COMPLAINT = 25_000;
const PROMO_DISCOUNT = 20_000;

export const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID");

export function quotePrice(i: PriceInput): PriceQuote {
  const breakdown: string[] = [];
  const notes: string[] = [];
  let needsAdmin = false;
  const sessions = i.package_sessions || 0;
  const complaints = Math.max(1, i.complaint_count || 1);
  const multi = complaints > 1;
  const isChild = i.patient_age != null && i.patient_age <= 17;
  const promo = i.promo || "none";

  // Paket: tidak ada diskon/promo apa pun; tidak ada paket recovery maupun paket anak.
  if (sessions) {
    if (i.kind === "recovery") {
      return {
        price: 0,
        breakdown,
        notes: ["Tidak ada paket Recovery; hanya per sesi Rp220.000."],
        needs_admin: true,
      };
    }
    if (isChild) {
      return {
        price: 0,
        breakdown,
        notes: ["Pasien anak hanya harga satuan Rp150.000 per sesi, tidak ada paket anak."],
        needs_admin: true,
      };
    }
    const base = PACKAGE_PRICE[sessions];
    if (!base) {
      return { price: 0, breakdown, notes: ["Paket yang tersedia hanya 3, 6, atau 12 sesi."], needs_admin: true };
    }
    let total = base;
    breakdown.push(`Paket ${sessions} sesi: ${rupiah(base)}`);
    if (multi) {
      const extra = EXTRA_COMPLAINT * sessions;
      total += extra;
      breakdown.push(`Keluhan lebih dari satu: ${rupiah(EXTRA_COMPLAINT)} x ${sessions} sesi = ${rupiah(extra)}`);
    }
    if (promo !== "none") notes.push("Paket tidak mendapat diskon atau promo apa pun.");
    return { price: total, breakdown, notes, needs_admin: false };
  }

  // Per sesi
  let price: number;
  if (i.kind === "recovery") {
    price = multi ? 250_000 : 220_000;
    breakdown.push(multi ? "Recovery + keluhan lain: Rp250.000" : "Recovery: Rp220.000");
  } else if (isChild) {
    price = 150_000;
    breakdown.push("Tarif pasien anak (sampai 17 tahun): Rp150.000");
    if (multi) {
      needsAdmin = true;
      notes.push("Anak dengan lebih dari satu keluhan: belum ada aturan harga, konfirmasi ke admin.");
    }
  } else {
    price = multi ? 200_000 + EXTRA_COMPLAINT : 200_000;
    breakdown.push(multi ? "Regular + keluhan tambahan: Rp225.000" : "Regular: Rp200.000");
  }

  // Promo: tidak digabung; tarif anak sudah terhitung promo, jadi tidak ditambah promo lain.
  if (promo !== "none") {
    if (isChild && i.kind !== "recovery") {
      notes.push("Tarif anak Rp150.000 sudah terhitung promo, tidak ditambah promo lain.");
    } else {
      price -= PROMO_DISCOUNT;
      breakdown.push(
        `Promo ${promo === "berdua" ? "datang berdua" : "referral"}: -${rupiah(PROMO_DISCOUNT)} per pasien`,
      );
      notes.push("Potongan diterapkan admin saat pembayaran; tidak bisa digabung promo lain.");
    }
  }
  return { price, breakdown, notes, needs_admin: needsAdmin };
}

/**
 * Balasan konfirmasi singkat di chat Bablast (nomor Kimmy) setelah AI membooking/memindah jadwal. Template konfirmasi
 * resmi hanya terkirim lewat Watzap (nomor lain), jadi tanpa ini pasien di chat Bablast tidak mendapat jawaban apa pun.
 * items: jadwal yang dibuat/dipindah (waktu WITA "YYYY-MM-DD" + "HH:MM", nama terapis lengkap dari aplikasi).
 */
export function bablastBookingNote(
  items: { date: string; time: string; therapist: string | null }[],
  officialNumber: string,
  rescheduled = false,
  /** Sapaan untuk pengirim chat ("Pak", "Bu", "Kak", ...); kosong = "kak" netral. */
  sapaan = "",
): string {
  if (!items.length) return "";
  const one = (it: { date: string; time: string; therapist: string | null }) => {
    const [y, m, d] = it.date.split("-").map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const short = it.therapist ? shortTherapistName(it.therapist) : null;
    const who = short ? ` dengan Fisio ${short}` : it.therapist ? ` dengan ${it.therapist.trim()}` : "";
    return `${HARI[dow]}, ${d} ${BULAN[m - 1]} jam ${it.time.replace(":", ".")}${who}`;
  };
  const list = items.map(one);
  const what = list.length === 1 ? list[0] : list.slice(0, -1).join("; ") + "; dan " + list[list.length - 1];
  const num = String(officialNumber || "").replace(/\D/g, "").replace(/^62/, "0");
  const pretty = num.length >= 10 ? `${num.slice(0, 4)}-${num.slice(4, 8)}-${num.slice(8)}` : num;
  return `Baik ${sapaan.trim() || "kak"}, sudah kami ${rescheduled ? "pindahkan jadwalnya ke" : "jadwalkan"} ${what} ya.` +
    (pretty ? ` Konfirmasi resminya dikirim dari nomor WhatsApp Kaffah ${pretty}.` : " Konfirmasi resminya dikirim dari nomor WhatsApp resmi Kaffah.");
}
