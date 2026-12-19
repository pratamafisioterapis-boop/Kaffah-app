import { assert, assertEquals } from "jsr:@std/assert@1";
import { buildCapiBody, hashPhoneForMeta, isSha256Hex, normalizePhoneForMeta, sha256Hex } from "./meta_capi.ts";

Deno.test("normalizePhoneForMeta: 08..., 8..., +62..., 0062... semua jadi 62...", () => {
  assertEquals(normalizePhoneForMeta("0812-3333-9435"), "6281233339435");
  assertEquals(normalizePhoneForMeta("812 3333 9435"), "6281233339435");
  assertEquals(normalizePhoneForMeta("+62 812 3333 9435"), "6281233339435");
  assertEquals(normalizePhoneForMeta("0062 812 3333 9435"), "6281233339435");
});

Deno.test("normalizePhoneForMeta menolak kosong dan panjang tidak wajar", () => {
  assertEquals(normalizePhoneForMeta(""), null);
  assertEquals(normalizePhoneForMeta(null), null);
  assertEquals(normalizePhoneForMeta("12345"), null);
  assertEquals(normalizePhoneForMeta("1".repeat(16)), null);
});

Deno.test("sha256Hex cocok dengan vektor uji standar", async () => {
  assertEquals(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

Deno.test("hashPhoneForMeta menghasilkan hash dari nomor ternormalisasi, bukan nomor mentah", async () => {
  const a = await hashPhoneForMeta("0812-3333-9435");
  const b = await hashPhoneForMeta("+6281233339435");
  assertEquals(a, b);
  assert(isSha256Hex(a));
  assert(!a!.includes("6281233339435"));
  assertEquals(await hashPhoneForMeta("x"), null);
});

Deno.test("isSha256Hex hanya menerima 64 karakter hex huruf kecil", () => {
  assert(isSha256Hex("a".repeat(64)));
  assertEquals(isSha256Hex("A".repeat(64)), false);
  assertEquals(isSha256Hex("a".repeat(63)), false);
});

Deno.test("buildCapiBody hanya memuat hash telepon, tanpa data identitas lain", () => {
  const hash = "b".repeat(64);
  const body = buildCapiBody({ event: "Schedule", eventId: "appt-1", eventTimeSec: 1767000000, phoneHash: hash }) as any;
  const ev = body.data[0];
  assertEquals(ev.event_name, "Schedule");
  assertEquals(ev.event_id, "appt-1");
  assertEquals(ev.action_source, "website");
  assertEquals(ev.user_data, { ph: [hash] });
  assertEquals(body.test_event_code, undefined);
  const raw = JSON.stringify(body);
  for (const k of ["em", "fn", "ln", "external_id", "db", "ge"]) assert(!ev.user_data[k], `field ${k} tidak boleh ada`);
  assert(!raw.includes("6281233339435"));
});

Deno.test("buildCapiBody menambahkan test_event_code hanya bila diberikan", () => {
  const body = buildCapiBody({ event: "Lead", eventId: "l-1", eventTimeSec: 1, phoneHash: "c".repeat(64) }, "TEST123") as any;
  assertEquals(body.test_event_code, "TEST123");
});
