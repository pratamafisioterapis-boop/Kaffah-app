// Zona waktu klinik untuk edge function (clinics.timezone: Asia/Jakarta, Asia/Makassar, Asia/Jayapura).
// Diatur owner di Pengaturan > Jam & Zona Waktu; bawaan database: Praxis WIB, klinik lain WITA.
// Zona selalu dilewatkan sebagai parameter (bukan state global) karena satu instance melayani banyak klinik.

export const DEFAULT_CLINIC_TZ = "Asia/Makassar"; // sama dengan bawaan kolom clinics.timezone

const cache = new Map<string, { tz: string; at: number }>();
const TTL_MS = 60_000;

// deno-lint-ignore no-explicit-any
export async function getClinicTz(admin: any, clinicId: string | null | undefined): Promise<string> {
  if (!clinicId) return DEFAULT_CLINIC_TZ;
  const hit = cache.get(clinicId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.tz;
  const { data } = await admin.from("clinics").select("timezone").eq("id", clinicId).maybeSingle();
  const tz = data?.timezone || DEFAULT_CLINIC_TZ;
  cache.set(clinicId, { tz, at: Date.now() });
  return tz;
}

/** 'yyyy-MM-dd' di zona klinik. */
export const ymdIn = (tz: string, d: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** Bagian tanggal/jam di zona klinik. dow: 0=Minggu … 6=Sabtu. */
export function partsIn(tz: string, d: Date = new Date()) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", weekday: "short",
  }).formatToParts(d);
  const get = (t: string) => p.find((x) => x.type === t)?.value;
  return {
    y: Number(get("year")), m: Number(get("month")), d: Number(get("day")),
    h: Number(get("hour")), mi: Number(get("minute")),
    dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday") as string),
  };
}

/** Label zona: WIB / WITA / WIT. */
export const tzLabel = (tz: string) =>
  tz === "Asia/Jakarta" ? "WIB" : tz === "Asia/Jayapura" ? "WIT" : "WITA";
