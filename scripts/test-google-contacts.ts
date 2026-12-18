// Uji nama kontak Google dan sinkron satu nomor (supabase/functions/_shared/google_contact_name.ts,
// google_contacts_sync.ts) dengan Google palsu. Nama di sini fiktif.
// Jalankan: node --experimental-strip-types scripts/test-google-contacts.ts
import assert from "node:assert/strict";
import { buildContactName, normalizePhone } from "../supabase/functions/_shared/google_contact_name.ts";
import { type Person, PeopleClient, syncPhone } from "../supabase/functions/_shared/google_contacts_sync.ts";

let n = 0;
const t = async (name: string, fn: () => void | Promise<void>) => {
  await fn();
  n++;
  console.log("ok -", name);
};

const P = (o: Record<string, string | null>) => ({ status: "aktif", phone_owner_relation: null, ...o });

// ---------- Nama kontak ----------
await t("nomor sendiri: Px. + sapaan + nama lengkap", () => {
  assert.equal(
    buildContactName([P({ medical_record_number: "RM1", full_name: "Sinta Ayu Lestari", nickname: "Ibu Sinta", phone: "0811", phone_owner_relation: "sendiri" })]),
    "Px. Ibu Sinta Ayu Lestari",
  );
});

await t("panggilan tanpa sapaan: tanpa sapaan", () => {
  assert.equal(
    buildContactName([P({ medical_record_number: "RM1", full_name: "Joko Purnomo", nickname: "Joko", phone: "0811", phone_owner_relation: "sendiri" })]),
    "Px. Joko Purnomo",
  );
});

await t("pemegang nomor pasien + keluarganya dalam kurung", () => {
  assert.equal(
    buildContactName([
      P({ medical_record_number: "RM1", full_name: "Budi Hartono", nickname: "Bapak Budi", phone: "0811", phone_owner_relation: "sendiri" }),
      P({ medical_record_number: "RM2", full_name: "Kirana Putri", nickname: "An. Kirana", phone: "0811", phone_owner_name: "Budi Hartono", phone_owner_relation: "orang_tua" }),
    ]),
    "Px. Bapak Budi Hartono (An. Kirana)",
  );
});

await t("pemilik nomor bukan pasien: sapaan pemilik + nama (Px. panggilan pasien)", () => {
  assert.equal(
    buildContactName([
      P({ medical_record_number: "RM1", full_name: "Darmawan Saleh", nickname: "Bapak Darmawan", phone: "0811", phone_owner_name: "Lia Kartika", phone_owner_title: "Ibu", phone_owner_relation: "anak" }),
      P({ medical_record_number: "RM2", full_name: "Rosnah", nickname: "Ibu Rosnah", phone: "0811", phone_owner_name: "Lia Kartika", phone_owner_title: "Ibu", phone_owner_relation: "anak" }),
    ]),
    "Ibu Lia Kartika (Px. Bapak Darmawan, Ibu Rosnah)",
  );
});

await t("pasien nonaktif tidak ikut, nomor tanpa pasien aktif kosong", () => {
  assert.equal(
    buildContactName([P({ medical_record_number: "RM1", full_name: "Hana", nickname: "Hana", phone: "0811", status: "nonaktif", phone_owner_relation: "sendiri" })]),
    "",
  );
});

await t("nomor: 0, +62, 62 jadi satu bentuk; nomor asing tetap", () => {
  assert.equal(normalizePhone("0812-3456-7890"), "6281234567890");
  assert.equal(normalizePhone("+62 812 3456 7890"), "6281234567890");
  assert.equal(normalizePhone("812 3456 7890"), "6281234567890");
  assert.equal(normalizePhone("+32 474848420"), "32474848420");
  assert.equal(normalizePhone("042"), "");
  assert.equal(normalizePhone("0000000000"), "");
});

// ---------- Google palsu ----------
type Call = { method: string; path: string; body?: any };
function fakeGoogle(contacts: Person[], groups = [{ resourceName: "contactGroups/px", name: "Pasien Kaffah Px", groupType: "USER_CONTACT_GROUP" }]) {
  const calls: Call[] = [];
  let next = 100;
  const f = async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/v1\//, "");
    const method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
    if (method === "GET" && path === "contactGroups") return ok({ contactGroups: groups });
    if (method === "POST" && path === "contactGroups") {
      const g = { resourceName: "contactGroups/new", name: body.contactGroup.name, groupType: "USER_CONTACT_GROUP" };
      groups.push(g);
      return ok(g);
    }
    if (method === "GET" && path === "people/me/connections") return ok({ connections: contacts });
    if (method === "POST" && path === "people:createContact") {
      const p = { resourceName: `people/c${next++}`, etag: "e0", ...body };
      contacts.push(p);
      return ok(p);
    }
    const upd = path.match(/^(people\/c\d+):updateContact$/);
    if (method === "PATCH" && upd) {
      const p = contacts.find((c) => c.resourceName === upd[1])!;
      p.names = [{ displayName: body.names[0].givenName, givenName: body.names[0].givenName }];
      return ok(p);
    }
    if (method === "POST" && /members:modify$/.test(path)) return ok({});
    const get = path.match(/^people\/c\d+$/);
    if (method === "GET" && get) {
      const p = contacts.find((c) => c.resourceName === path);
      return p ? ok(p) : new Response("{}", { status: 404 });
    }
    return new Response("not handled", { status: 500 });
  };
  return { calls, client: new PeopleClient("tok", f), contacts };
}
const contact = (rn: string, name: string, phone: string, group = true): Person => ({
  resourceName: rn,
  etag: "e1",
  names: [{ displayName: name }],
  phoneNumbers: [{ value: phone, canonicalForm: "+" + normalizePhone(phone) }],
  memberships: group ? [{ contactGroupMembership: { contactGroupResourceName: "contactGroups/px" } }] : [],
});
const KEY = "6281234567890";
const sinta = [P({ medical_record_number: "RM1", full_name: "Sinta Ayu", nickname: "Ibu Sinta", phone: "0812-3456-7890", phone_owner_relation: "sendiri" })];

await t("pasien baru: kontak dibuat dengan label Pasien Kaffah Px", async () => {
  const g = fakeGoogle([]);
  const o = await syncPhone(g.client, KEY, sinta, null);
  assert.equal(o.result, "created");
  const create = g.calls.find((c) => c.path === "people:createContact")!;
  assert.equal(create.body.names[0].givenName, "Px. Ibu Sinta Ayu");
  assert.equal(create.body.phoneNumbers[0].value, "+6281234567890");
  assert.equal(create.body.memberships[0].contactGroupMembership.contactGroupResourceName, "contactGroups/px");
});

await t("kontak Px lama dengan nama beda: diganti, bukan dibuat baru", async () => {
  const g = fakeGoogle([contact("people/c1", "Px. Sinta", "0812 3456 7890")]);
  const o = await syncPhone(g.client, KEY, sinta, null);
  assert.equal(o.result, "updated");
  assert.equal(o.previous_name, "Px. Sinta");
  assert.ok(!g.calls.some((c) => c.path === "people:createContact"));
  assert.equal(g.contacts[0].names![0].displayName, "Px. Ibu Sinta Ayu");
});

await t("nama sudah sama: tidak ditulis", async () => {
  const g = fakeGoogle([contact("people/c1", "Px. Ibu Sinta Ayu", "+6281234567890")]);
  const o = await syncPhone(g.client, KEY, sinta, "people/c1");
  assert.equal(o.result, "unchanged");
  assert.ok(!g.calls.some((c) => c.method !== "GET"));
});

await t("nomor tersimpan sebagai kontak pribadi (tanpa Px.): dibiarkan, tidak dobel", async () => {
  const g = fakeGoogle([contact("people/c1", "Sinta tetangga", "081234567890", false)]);
  const o = await syncPhone(g.client, KEY, sinta, null);
  assert.equal(o.result, "skipped_personal_contact");
  assert.ok(!g.calls.some((c) => c.method !== "GET"));
});

await t("kontak tersambung yang sudah diganti manual: dibiarkan", async () => {
  const g = fakeGoogle([contact("people/c1", "Sinta senam", "081234567890")]);
  const o = await syncPhone(g.client, KEY, sinta, "people/c1");
  assert.equal(o.result, "skipped_personal_contact");
  assert.ok(!g.calls.some((c) => c.method !== "GET"));
});

await t("nomor yang dilindungi tidak disentuh sama sekali", async () => {
  const g = fakeGoogle([]);
  const o = await syncPhone(g.client, "6285750400107", [P({ full_name: "X", nickname: "X", phone: "085750400107", phone_owner_relation: "sendiri" })], null);
  assert.equal(o.result, "skipped_protected");
  assert.equal(g.calls.length, 0);
});

await t("semua pasien di nomor nonaktif: kontak tidak dihapus", async () => {
  const g = fakeGoogle([contact("people/c1", "Px. Ibu Sinta Ayu", "081234567890")]);
  const o = await syncPhone(g.client, KEY, [{ ...sinta[0], status: "nonaktif" }], "people/c1");
  assert.equal(o.result, "skipped_no_active_patient");
  assert.equal(g.calls.length, 0);
});

await t("uji coba (preview) tidak menulis apa pun", async () => {
  const g = fakeGoogle([contact("people/c1", "Px. Sinta", "081234567890")]);
  const o = await syncPhone(g.client, KEY, sinta, null, true);
  assert.equal(o.result, "updated");
  assert.ok(!g.calls.some((c) => c.method !== "GET"));
  assert.equal(g.contacts[0].names![0].displayName, "Px. Sinta");
});

await t("label belum ada: dibuat sekali", async () => {
  const g = fakeGoogle([], []);
  await syncPhone(g.client, KEY, sinta, null);
  assert.equal(g.calls.filter((c) => c.method === "POST" && c.path === "contactGroups").length, 1);
});

console.log(`\n${n} uji lulus`);
