// Tes untuk balasan (komentar) Threads: parsing webhook, pemecahan teks, pengiriman balasan, dan signature.
// Jalankan: deno test --node-modules-dir=none --allow-env supabase/functions/_shared
import { assert, assertEquals, assertFalse } from "jsr:@std/assert@1";
import {
  isThreadsConv,
  normalizeThreadsUsername,
  parseThreadsWebhook,
  splitThreadsReply,
  threadsReply,
  threadsUsernameOf,
  validThreadsSignature,
  THREADS_MAX_CHARS,
  type ThreadsCreds,
} from "./threads.ts";

const creds: ThreadsCreds = { token: "t0k3n", uid: "111", username: "kaffah_physio" };

Deno.test("percakapan Threads dikenali dari awalan th:", () => {
  assert(isThreadsConv({ wa_id: "th:budi_01" }));
  assertFalse(isThreadsConv({ wa_id: "ig:17841400000" }));
  assertFalse(isThreadsConv({ wa_id: "628123456789" }));
  assertFalse(isThreadsConv(null));
  assertEquals(threadsUsernameOf({ wa_id: "th:budi_01" }), "budi_01");
});

Deno.test("username dinormalkan: tanpa @, huruf kecil", () => {
  assertEquals(normalizeThreadsUsername("@Budi_01 "), "budi_01");
  assertEquals(normalizeThreadsUsername(undefined), "");
});

Deno.test("parse: hanya field replies yang diambil, dengan id, username, teks, dan induk", () => {
  const payload = {
    object: "threads",
    entry: [{
      id: "111",
      time: 1,
      changes: [
        { field: "replies", value: { id: "r1", text: "Harga terapi berapa?", username: "@Budi", timestamp: "2026-12-19T10:00:00+0000", replied_to: { id: "p9" } } },
        { field: "mentions", value: { media_id: "m1", username: "x" } },
        { field: "replies", value: { id: "r2", text: "", username: "ani" } },
        { field: "replies", value: { text: "tanpa id", username: "ani" } },
        { field: "replies", value: { id: "r3", text: "tanpa username" } },
      ],
    }],
  };
  const out = parseThreadsWebhook(payload);
  assertEquals(out.length, 1);
  assertEquals(out[0].id, "r1");
  assertEquals(out[0].username, "budi");
  assertEquals(out[0].text, "Harga terapi berapa?");
  assertEquals(out[0].parentId, "p9");
  assertEquals(out[0].timestamp, "2026-12-19T10:00:00.000Z");
});

Deno.test("parse: payload bukan object threads diabaikan; timestamp rusak diganti waktu sekarang", () => {
  assertEquals(parseThreadsWebhook({ object: "instagram", entry: [] }), []);
  assertEquals(parseThreadsWebhook(null), []);
  const out = parseThreadsWebhook({
    object: "threads",
    entry: [{ changes: [{ field: "replies", value: { id: "r1", text: "halo", username: "a", timestamp: "bukan-tanggal" } }] }],
  });
  assertEquals(out.length, 1);
  assertEquals(out[0].parentId, null);
  assert(!Number.isNaN(Date.parse(out[0].timestamp)));
});

Deno.test("splitThreadsReply: pendek tetap satu potongan; panjang dipecah ≤ 500 dan isinya utuh", () => {
  assertEquals(splitThreadsReply("  "), []);
  assertEquals(splitThreadsReply("Halo kak"), ["Halo kak"]);
  const long = Array.from({ length: 200 }, (_, i) => `kata${i}`).join(" ");
  const parts = splitThreadsReply(long);
  assert(parts.length > 1);
  for (const p of parts) assert(p.length <= THREADS_MAX_CHARS, `potongan ${p.length} karakter`);
  assertEquals(parts.join(" "), long);
});

function fakeFetch(responses: Array<{ status: number; body: unknown }>, calls: Array<{ url: string; body: string }>): typeof fetch {
  let i = 0;
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: String(init?.body ?? "") });
    const r = responses[i++] ?? { status: 500, body: { error: { message: "tidak diduga" } } };
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
}

Deno.test("threadsReply: buat kontainer dengan reply_to_id lalu publikasikan", async () => {
  const calls: Array<{ url: string; body: string }> = [];
  const f = fakeFetch([{ status: 200, body: { id: "c1" } }, { status: 200, body: { id: "pub1" } }], calls);
  const r = await threadsReply(creds, "r1", "Terima kasih kak", f);
  assert(r.ok);
  assertEquals(r.messageIds, ["pub1"]);
  assertEquals(calls[0].url, "https://graph.threads.net/v1.0/111/threads");
  const sent = new URLSearchParams(calls[0].body);
  assertEquals(sent.get("reply_to_id"), "r1");
  assertEquals(sent.get("media_type"), "TEXT");
  assertEquals(sent.get("text"), "Terima kasih kak");
  assertEquals(calls[1].url, "https://graph.threads.net/v1.0/111/threads_publish");
  assertEquals(new URLSearchParams(calls[1].body).get("creation_id"), "c1");
});

Deno.test("threadsReply: potongan kedua membalas potongan pertama (utas berurutan)", async () => {
  const calls: Array<{ url: string; body: string }> = [];
  const long = Array.from({ length: 150 }, (_, i) => `kata${i}`).join(" ");
  const n = splitThreadsReply(long).length;
  assert(n >= 2, "teks uji harus terpecah");
  const responses = Array.from({ length: n }, (_, i) => [
    { status: 200, body: { id: `c${i + 1}` } },
    { status: 200, body: { id: `p${i + 1}` } },
  ]).flat();
  const f = fakeFetch(responses, calls);
  const r = await threadsReply(creds, "r1", long, f);
  assert(r.ok);
  assertEquals(r.messageIds, Array.from({ length: n }, (_, i) => `p${i + 1}`));
  assertEquals(new URLSearchParams(calls[2].body).get("reply_to_id"), "p1");
});

Deno.test("threadsReply: galat Graph API dikembalikan, tidak melempar", async () => {
  const calls: Array<{ url: string; body: string }> = [];
  const f = fakeFetch([{ status: 400, body: { error: { message: "Token kedaluwarsa" } } }], calls);
  const r = await threadsReply(creds, "r1", "halo", f);
  assertFalse(r.ok);
  assertEquals(r.error, "Token kedaluwarsa");
  assertEquals(r.messageIds, []);
});

Deno.test("threadsReply: teks kosong tidak memanggil API", async () => {
  const calls: Array<{ url: string; body: string }> = [];
  const r = await threadsReply(creds, "r1", "   ", fakeFetch([], calls));
  assertFalse(r.ok);
  assertEquals(calls.length, 0);
});

Deno.test("signature webhook Threads: HMAC-SHA256 dengan THREADS_APP_SECRET", async () => {
  Deno.env.set("THREADS_APP_SECRET", "rahasia-uji");
  const raw = JSON.stringify({ object: "threads", entry: [] });
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("rahasia-uji"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
  assert(await validThreadsSignature(raw, `sha256=${hex}`));
  assertFalse(await validThreadsSignature(raw + " ", `sha256=${hex}`));
  assertFalse(await validThreadsSignature(raw, null));
  Deno.env.delete("THREADS_APP_SECRET");
});
