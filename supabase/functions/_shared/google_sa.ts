// Token akses Google dari service account (JWT RS256 dengan Web Crypto, tanpa pustaka tambahan).
// Dipakai fungsi terjadwal yang membaca data Google (Search Console, Analytics). Kunci JSON service account
// disimpan sebagai secret Supabase dan tidak pernah ditulis ke repo atau log.

export type ServiceAccount = { client_email: string; private_key: string; token_uri?: string };

const enc = new TextEncoder();
const TOKEN_URI = "https://oauth2.googleapis.com/token";

function b64urlBytes(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export function b64urlJson(value: unknown): string {
  return b64urlBytes(enc.encode(JSON.stringify(value)));
}

export function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const b64 = pem.replace(/-----BEGIN [^-]+-----/g, "").replace(/-----END [^-]+-----/g, "").replace(/\s+/g, "");
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Membaca JSON service account. Melempar galat jelas bila isinya tidak lengkap. */
export function parseServiceAccount(raw: string | undefined | null): ServiceAccount {
  if (!raw) throw new Error("Secret GA_GSC_SERVICE_ACCOUNT_JSON belum diatur");
  let j: any;
  try { j = JSON.parse(raw); } catch { throw new Error("GA_GSC_SERVICE_ACCOUNT_JSON bukan JSON yang valid"); }
  if (!j?.client_email || !j?.private_key) throw new Error("JSON service account tidak memuat client_email atau private_key");
  return { client_email: String(j.client_email), private_key: String(j.private_key), token_uri: j.token_uri };
}

/** Menyusun dan menandatangani assertion JWT (tanpa mengirimnya). Dipisah agar bisa diuji. */
export async function signAssertion(sa: ServiceAccount, scopes: string[], nowSec: number): Promise<string> {
  const header = b64urlJson({ alg: "RS256", typ: "JWT" });
  const claims = b64urlJson({
    iss: sa.client_email,
    scope: scopes.join(" "),
    aud: sa.token_uri || TOKEN_URI,
    iat: nowSec,
    exp: nowSec + 3600,
  });
  const input = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(input));
  return `${input}.${b64urlBytes(new Uint8Array(sig))}`;
}

/** Menukar assertion dengan access token (berlaku 1 jam). */
export async function serviceAccountToken(sa: ServiceAccount, scopes: string[]): Promise<string> {
  const assertion = await signAssertion(sa, scopes, Math.floor(Date.now() / 1000));
  const res = await fetch(sa.token_uri || TOKEN_URI, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`Token service account gagal: ${data.error_description ?? data.error ?? res.status}`);
  }
  return String(data.access_token);
}
