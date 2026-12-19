import { assert, assertEquals, assertThrows } from "jsr:@std/assert@1";
import { b64urlJson, parseServiceAccount, pemToDer, signAssertion } from "./google_sa.ts";

async function makeKeyPem() {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  let bin = "";
  for (const b of der) bin += String.fromCharCode(b);
  const b64 = btoa(bin).match(/.{1,64}/g)!.join("\n");
  return { publicKey: pair.publicKey, pem: `-----BEGIN PRIVATE KEY-----\n${b64}\n-----END PRIVATE KEY-----\n` };
}

const b64urlDecode = (s: string) => {
  const p = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  return new Uint8Array([...atob(p)].map((c) => c.charCodeAt(0)));
};

Deno.test("parseServiceAccount menerima JSON lengkap dan menolak yang tidak lengkap", () => {
  const sa = parseServiceAccount(JSON.stringify({ client_email: "seo@x.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nAA\n-----END PRIVATE KEY-----\n" }));
  assertEquals(sa.client_email, "seo@x.iam.gserviceaccount.com");
  assertThrows(() => parseServiceAccount(undefined), Error, "belum diatur");
  assertThrows(() => parseServiceAccount("bukan json"), Error, "bukan JSON");
  assertThrows(() => parseServiceAccount(JSON.stringify({ client_email: "a@b" })), Error, "tidak memuat");
});

Deno.test("pemToDer mengubah PEM menjadi byte DER", () => {
  const der = pemToDer("-----BEGIN PRIVATE KEY-----\nAQID\n-----END PRIVATE KEY-----");
  assertEquals([...der], [1, 2, 3]);
});

Deno.test("signAssertion: klaim benar dan tanda tangan bisa diverifikasi dengan kunci publik", async () => {
  const { publicKey, pem } = await makeKeyPem();
  const now = 1767000000;
  const jwt = await signAssertion({ client_email: "seo@proj.iam.gserviceaccount.com", private_key: pem }, [
    "https://www.googleapis.com/auth/webmasters.readonly",
    "https://www.googleapis.com/auth/analytics.readonly",
  ], now);
  const [h, c, s] = jwt.split(".");
  assertEquals(JSON.parse(new TextDecoder().decode(b64urlDecode(h))), { alg: "RS256", typ: "JWT" });
  const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(c)));
  assertEquals(claims.iss, "seo@proj.iam.gserviceaccount.com");
  assertEquals(claims.scope, "https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly");
  assertEquals(claims.aud, "https://oauth2.googleapis.com/token");
  assertEquals(claims.iat, now);
  assertEquals(claims.exp, now + 3600);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, b64urlDecode(s), new TextEncoder().encode(`${h}.${c}`));
  assert(ok, "tanda tangan RS256 harus valid");
});

Deno.test("b64urlJson tidak memuat '+', '/', atau '='", () => {
  const out = b64urlJson({ a: "??>>~~" });
  assert(!/[+/=]/.test(out));
});
