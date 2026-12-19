// Meta Conversions API untuk dataset Kaffah physio. Murni kecuali sendCapiEvent.
//
// Privasi (data minimum):
// - Hanya nomor telepon ter-hash SHA-256 (field user_data.ph) yang dikirim. Nama, email, dan tanggal lahir tidak.
// - Nomor dinormalisasi dulu sesuai aturan Meta: hanya angka, kode negara 62 di depan.
// - Pemanggil yang sudah punya hash (mis. dari SQL) boleh mengirim hash langsung; nomor mentah tidak perlu keluar.
// - Event dikenali dengan event_id tetap (mis. "appt-<uuid>") agar pengiriman ulang tidak dobel (lihat tabel meta_capi_events).

export const CAPI_EVENTS = ["Lead", "Schedule"] as const;
export type CapiEvent = (typeof CAPI_EVENTS)[number];
export const CAPI_GRAPH = "https://graph.facebook.com/v25.0";
export const CAPI_SOURCE_URL = "https://kaffahphysio.id";

/** Nomor Indonesia/internasional ke bentuk Meta: hanya digit, dengan kode negara. Null bila tidak valid. */
export function normalizePhoneForMeta(raw: string | null | undefined): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d; // 812-xxxx tanpa 0 di depan
  if (d.length < 8 || d.length > 15) return null;
  return d;
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Hash nomor untuk user_data.ph. Null bila nomor tidak bisa dinormalisasi. */
export async function hashPhoneForMeta(raw: string | null | undefined): Promise<string | null> {
  const n = normalizePhoneForMeta(raw);
  return n ? await sha256Hex(n) : null;
}

export function isSha256Hex(s: unknown): s is string {
  return typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
}

export type CapiInput = {
  event: CapiEvent;
  eventId: string;
  eventTimeSec: number;
  phoneHash: string;
};

/** Body untuk POST /{dataset}/events. Tanpa nama, email, atau data lain. */
export function buildCapiBody(i: CapiInput, testEventCode?: string | null) {
  const body: Record<string, unknown> = {
    data: [{
      event_name: i.event,
      event_time: i.eventTimeSec,
      event_id: i.eventId,
      action_source: "website",
      event_source_url: CAPI_SOURCE_URL,
      user_data: { ph: [i.phoneHash] },
    }],
  };
  if (testEventCode) body.test_event_code = testEventCode;
  return body;
}

/** Kirim satu event. Membaca dataset dan token dari secret; mengembalikan status tanpa membocorkan token. */
export async function sendCapiEvent(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; error?: string }> {
  const dataset = Deno.env.get("META_CAPI_DATASET_ID") ?? "";
  const token = Deno.env.get("META_CAPI_ACCESS_TOKEN") ?? "";
  if (!dataset || !token) return { ok: false, status: 0, error: "META_CAPI_DATASET_ID / META_CAPI_ACCESS_TOKEN belum diatur" };
  const res = await fetch(`${CAPI_GRAPH}/${dataset}/events?access_token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, error: String(j?.error?.message ?? `HTTP ${res.status}`).slice(0, 200) };
  return { ok: true, status: res.status };
}
