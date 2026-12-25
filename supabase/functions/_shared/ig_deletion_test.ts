// Tes callback penghapusan data Instagram. Jalankan: deno test --node-modules-dir=none --allow-env supabase/functions/_shared
import { assert, assertEquals } from "jsr:@std/assert@1";
import { confirmationCode, deleteIgUserData, parseSignedRequest } from "./ig_deletion.ts";

const SECRET = "rahasia-uji";
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function sign(payload: object, secret = SECRET) {
  const p = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(p))));
  return `${s}.${p}`;
}

Deno.test("signed_request yang benar: user_id dikembalikan", async () => {
  const r = await parseSignedRequest(await sign({ algorithm: "HMAC-SHA256", user_id: "9001" }), SECRET);
  assertEquals(r?.user_id, "9001");
});

Deno.test("signed_request dengan kunci salah / payload diubah / format rusak: ditolak", async () => {
  const sr = await sign({ user_id: "9001" }, "kunci-lain");
  assertEquals(await parseSignedRequest(sr, SECRET), null);
  const benar = await sign({ user_id: "9001" });
  const [s, p] = benar.split(".");
  const palsu = b64url(new TextEncoder().encode(JSON.stringify({ user_id: "1" })));
  assertEquals(await parseSignedRequest(`${s}.${palsu}`, SECRET), null);
  assertEquals(await parseSignedRequest("tanpa-titik", SECRET), null);
  assertEquals(await parseSignedRequest("", SECRET), null);
  assertEquals(await parseSignedRequest(benar, ""), null);
  assert(p.length > 0);
});

Deno.test("signed_request tanpa user_id: ditolak", async () => {
  assertEquals(await parseSignedRequest(await sign({ algorithm: "HMAC-SHA256" }), SECRET), null);
});

Deno.test("kode konfirmasi unik dan hex", () => {
  const a = confirmationCode(); const b = confirmationCode();
  assert(/^[0-9a-f]{16}$/.test(a));
  assert(a !== b);
});

Deno.test("hapus data: hanya percakapan IG milik IGSID itu di klinik itu", async () => {
  const tables: Record<string, any[]> = {
    wa_inbox_conversations: [
      { id: "c1", clinic_id: "k", wa_id: "ig:9001" },
      { id: "c2", clinic_id: "k", wa_id: "ig:9002" },
      { id: "c3", clinic_id: "lain", wa_id: "ig:9001" },
      { id: "c4", clinic_id: "k", wa_id: "6281111111111" },
    ],
    wa_inbox_messages: [
      { id: "m1", conversation_id: "c1" }, { id: "m2", conversation_id: "c1" },
      { id: "m3", conversation_id: "c2" }, { id: "m4", conversation_id: "c3" },
    ],
  };
  const db: any = {
    from: (t: string): any => {
      const q: any = { _f: [] as Array<[string, any]>, _del: false };
      q.select = () => q;
      q.eq = (c: string, v: any) => { q._f.push([c, v]); return q; };
      const match = (r: any) => q._f.every(([c, v]: [string, any]) => r[c] === v);
      const rows = () => tables[t].filter(match);
      q.delete = () => { q._del = true; return q; };
      q.then = (res: any, rej: any) => {
        if (q._del) {
          tables[t] = tables[t].filter((r: any) => !match(r));
          return Promise.resolve({ error: null }).then(res, rej);
        }
        return Promise.resolve({ data: rows(), error: null }).then(res, rej);
      };
      return q;
    },
  };
  const n = await deleteIgUserData(db, "k", "9001");
  assertEquals(n, 1);
  assertEquals(tables.wa_inbox_conversations.map((r) => r.id), ["c2", "c3", "c4"]);
  assertEquals(tables.wa_inbox_messages.map((r) => r.id), ["m3", "m4"]);
});
