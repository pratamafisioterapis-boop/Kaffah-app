// Tes penanganan event webhook DM Instagram dengan database tiruan di memori.
// Jalankan: deno test --node-modules-dir=none --allow-env supabase/functions/_shared
import { assert, assertEquals } from "jsr:@std/assert@1";
import { handleEvent } from "./ig_events.ts";
import { igSendAndRecord } from "./instagram.ts";

type Row = Record<string, any>;

/** Database tiruan: cukup untuk rantai pemanggilan yang dipakai handleEvent/igSendAndRecord. */
function fakeDb() {
  const tables: Record<string, Row[]> = { wa_inbox_conversations: [], wa_inbox_messages: [], ig_accounts: [] };
  let seq = 0;
  const uniq = (t: string, row: Row) =>
    t === "wa_inbox_messages" && row.wa_message_id && tables[t].some((r) => r.wa_message_id === row.wa_message_id);
  function query(t: string) {
    let rows = () => tables[t];
    const filters: Array<(r: Row) => boolean> = [];
    let lim = Infinity;
    const run = () => rows().filter((r) => filters.every((f) => f(r))).slice(0, lim);
    const q: any = {
      select: () => q,
      eq: (c: string, v: any) => { filters.push((r) => r[c] === v); return q; },
      is: (c: string, v: any) => { filters.push((r) => (r[c] ?? null) === v); return q; },
      gte: (c: string, v: any) => { filters.push((r) => String(r[c]) >= String(v)); return q; },
      limit: (n: number) => { lim = n; return q; },
      maybeSingle: () => Promise.resolve({ data: run()[0] ?? null, error: null }),
      single: () => Promise.resolve({ data: run()[0] ?? null, error: null }),
      then: (res: any, rej: any) => Promise.resolve({ data: run(), error: null }).then(res, rej),
    };
    return q;
  }
  const db: any = {
    tables,
    from: (t: string) => ({
      select: () => query(t).select(),
      insert: (row: Row) => {
        if (uniq(t, row)) {
          const out: any = Promise.resolve({ data: null, error: { code: "23505", message: "duplikat" } });
          out.select = () => ({ single: () => Promise.resolve({ data: null, error: { code: "23505" } }) });
          return out;
        }
        const full = { id: `id-${++seq}`, created_at: new Date().toISOString(), ...row };
        tables[t].push(full);
        const out: any = Promise.resolve({ data: full, error: null });
        out.select = () => ({ single: () => Promise.resolve({ data: full, error: null }) });
        return out;
      },
      update: (patch: Row) => ({
        eq: (c: string, v: any) => {
          for (const r of tables[t]) if (r[c] === v) Object.assign(r, patch);
          return Promise.resolve({ error: null });
        },
      }),
      upsert: () => Promise.resolve({ error: null }),
    }),
    rpc: () => Promise.resolve({ error: null }),
  };
  return db;
}

const CLINIC = "klinik-1";
const AKUN = "1784";           // ID akun Instagram klinik
const PASIEN = "9001";         // IGSID pasien
const opts = (n: string[] = []) => ({ echoWaitMs: 0, notifyAi: (_c: string, m: string) => { n.push(m); return Promise.resolve(); } });
const pesanMasuk = (mid: string, text: string) => ({
  sender: { id: PASIEN }, recipient: { id: AKUN }, timestamp: Date.now(), message: { mid, text },
});
const echo = (mid: string, text: string) => ({
  sender: { id: AKUN }, recipient: { id: PASIEN }, timestamp: Date.now(), message: { mid, text, is_echo: true },
});

Deno.test("pesan pasien dicatat sekali, AI diberi tahu; kiriman ulang Meta tidak menggandakan", async () => {
  Deno.env.delete("IG_ACCESS_TOKEN");
  const db = fakeDb(); const notif: string[] = [];
  await handleEvent(db, CLINIC, AKUN, pesanMasuk("m1", "Malam"), opts(notif));
  await handleEvent(db, CLINIC, AKUN, pesanMasuk("m1", "Malam"), opts(notif));
  const masuk = db.tables.wa_inbox_messages.filter((r: Row) => r.direction === "in");
  assertEquals(masuk.length, 1);
  assertEquals(masuk[0].channel, "instagram");
  assertEquals(notif.length, 1);
  assertEquals(db.tables.wa_inbox_conversations[0].wa_id, `ig:${PASIEN}`);
});

Deno.test("lampiran dicatat tetapi tidak diserahkan ke AI", async () => {
  Deno.env.delete("IG_ACCESS_TOKEN");
  const db = fakeDb(); const notif: string[] = [];
  await handleEvent(db, CLINIC, AKUN, { sender: { id: PASIEN }, recipient: { id: AKUN }, timestamp: Date.now(), message: { mid: "m2", attachments: [{ type: "image" }] } }, opts(notif));
  assertEquals(db.tables.wa_inbox_messages.length, 1);
  assertEquals(notif.length, 0);
});

Deno.test("REGRESI echo ganda: balasan AI dengan ID berbeda penulisan di echo tidak dicatat lagi sebagai admin_device", async () => {
  Deno.env.delete("IG_ACCESS_TOKEN");
  const db = fakeDb();
  await handleEvent(db, CLINIC, AKUN, pesanMasuk("m1", "Malam"), opts());
  const conv = db.tables.wa_inbox_conversations[0];
  // Balasan AI tercatat dari kiriman aplikasi (origin null) dengan ID dari respons kirim.
  db.tables.wa_inbox_messages.push({
    id: "ai-1", clinic_id: CLINIC, conversation_id: conv.id, direction: "out", channel: "instagram", origin: null,
    body: "Malam kak. Ada yang bisa kami bantu?", wa_message_id: "bmV3X2lnX2RtX2l0ZAW06...", created_at: new Date().toISOString(),
  });
  // Echo dari Meta membawa ID yang sama dengan awalan lain.
  await handleEvent(db, CLINIC, AKUN, echo("aWdfZAG1faXRlbToxOklH...", "Malam kak. Ada yang bisa kami bantu?"), opts());
  const keluar = db.tables.wa_inbox_messages.filter((r: Row) => r.direction === "out");
  assertEquals(keluar.length, 1, "tidak boleh ada baris ganda");
  assert(!keluar.some((r: Row) => r.origin === "admin_device"));
});

Deno.test("balasan admin dari HP (isi lain) tetap dicatat sebagai admin_device", async () => {
  Deno.env.delete("IG_ACCESS_TOKEN");
  const db = fakeDb();
  await handleEvent(db, CLINIC, AKUN, pesanMasuk("m1", "Malam"), opts());
  await handleEvent(db, CLINIC, AKUN, echo("e1", "Halo kak, dengan admin klinik, ada yang bisa dibantu?"), opts());
  const keluar = db.tables.wa_inbox_messages.filter((r: Row) => r.direction === "out");
  assertEquals(keluar.length, 1);
  assertEquals(keluar[0].origin, "admin_device");
});

Deno.test("echo yang ID-nya sudah dikenal tidak dicatat ulang", async () => {
  Deno.env.delete("IG_ACCESS_TOKEN");
  const db = fakeDb();
  await handleEvent(db, CLINIC, AKUN, pesanMasuk("m1", "Malam"), opts());
  const conv = db.tables.wa_inbox_conversations[0];
  db.tables.wa_inbox_messages.push({ id: "x", conversation_id: conv.id, direction: "out", channel: "instagram", origin: null, body: "isi", wa_message_id: "SAMA" });
  await handleEvent(db, CLINIC, AKUN, echo("SAMA", "isi"), opts());
  assertEquals(db.tables.wa_inbox_messages.filter((r: Row) => r.direction === "out").length, 1);
});

Deno.test("pesan dari akun klinik sendiri dan event tanpa pesan diabaikan", async () => {
  Deno.env.delete("IG_ACCESS_TOKEN");
  const db = fakeDb();
  await handleEvent(db, CLINIC, AKUN, { sender: { id: AKUN }, recipient: { id: AKUN }, message: { mid: "z", text: "x" } }, opts());
  await handleEvent(db, CLINIC, AKUN, { sender: { id: PASIEN }, recipient: { id: AKUN }, read: { mid: "m" } }, opts());
  assertEquals(db.tables.wa_inbox_messages.length, 0);
});

Deno.test("igSendAndRecord tanpa token: dicatat gagal, tidak ada baris terkirim", async () => {
  Deno.env.delete("IG_ACCESS_TOKEN");
  const db = fakeDb();
  const r = await igSendAndRecord(db, CLINIC, { id: "c1", wa_id: `ig:${PASIEN}` }, { text: "halo" }, null);
  assertEquals(r.ok, false);
  assertEquals(db.tables.wa_inbox_messages.length, 1);
  assertEquals(db.tables.wa_inbox_messages[0].status, "failed");
});
