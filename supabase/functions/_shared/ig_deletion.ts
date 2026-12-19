// Callback penghapusan data pengguna untuk Meta ("Data Deletion Request URL").
// Meta mengirim signed_request (sig.payload, base64url) yang ditandatangani HMAC-SHA256 dengan
// kunci rahasia aplikasi. Kita verifikasi, lalu menghapus percakapan Instagram milik IGSID itu.

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64urlToBytes(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Verifikasi signed_request. Mengembalikan payload (mis. { user_id }) bila tanda tangan cocok. */
export async function parseSignedRequest(
  signedRequest: string,
  appSecret: string,
): Promise<{ user_id: string; algorithm?: string; [k: string]: unknown } | null> {
  const parts = String(signedRequest || "").split(".");
  if (parts.length !== 2 || !appSecret) return null;
  const [sigPart, payloadPart] = parts;
  let sig: Uint8Array, payloadBytes: Uint8Array;
  try {
    sig = b64urlToBytes(sigPart);
    payloadBytes = b64urlToBytes(payloadPart);
  } catch {
    return null;
  }
  const key = await crypto.subtle.importKey("raw", enc.encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(payloadPart)));
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const payload = JSON.parse(dec.decode(payloadBytes));
    if (!payload || typeof payload.user_id !== "string" || !payload.user_id) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Kode konfirmasi acak untuk ditampilkan/dicatat sebagai bukti permintaan. */
export function confirmationCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/**
 * Hapus data percakapan Instagram milik satu IGSID di satu klinik: pesan dulu, lalu percakapannya.
 * Mengembalikan jumlah percakapan yang dihapus. Tidak menyentuh data WhatsApp.
 */
export async function deleteIgUserData(db: any, clinicId: string, igsid: string): Promise<number> {
  const waId = `ig:${igsid}`;
  const { data: convs, error: e1 } = await db.from("wa_inbox_conversations")
    .select("id").eq("clinic_id", clinicId).eq("wa_id", waId);
  if (e1) throw new Error(e1.message);
  const ids = (convs || []).map((c: any) => c.id);
  for (const id of ids) {
    const { error: e2 } = await db.from("wa_inbox_messages").delete().eq("conversation_id", id);
    if (e2) throw new Error(e2.message);
    const { error: e3 } = await db.from("wa_inbox_conversations").delete().eq("id", id);
    if (e3) throw new Error(e3.message);
  }
  return ids.length;
}
