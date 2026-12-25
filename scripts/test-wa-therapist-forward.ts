// Uji "terapis minta pesan diteruskan ke pasien" (supabase/functions/_shared/wa_therapist_forward.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-therapist-forward.ts
// Nama di sini fiktif.
import assert from "node:assert/strict";
import { forwardHeader, matchForwardPatients, parseForwardRequest, pickForwardContent, therapistCallName } from "../supabase/functions/_shared/wa_therapist_forward.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

t("permintaan meneruskan dikenali", () => {
  const r = parseForwardRequest("Tolong forward ke wa mamahnya muhammad rafly");
  assert.ok(r);
  assert.deepEqual(r!.tokens, ["muhamad", "rafli"]);
  assert.equal(r!.strong, true);
  assert.deepEqual(parseForwardRequest("teruskan ke ibu Budi ya min")!.tokens, ["budi"]);
  assert.deepEqual(parseForwardRequest("fwd ke ortunya Kirana dong")!.tokens, ["kirana"]);
  assert.equal(parseForwardRequest("tolong kirim ke mama Sinta")!.strong, false);
});

t("bukan permintaan meneruskan", () => {
  assert.equal(parseForwardRequest("Bentar aku forward"), null);
  assert.equal(parseForwardRequest("Kurang pintar AI nya"), null);
  assert.equal(parseForwardRequest("tolong sampaikan ke pasien ya"), null);
  assert.equal(parseForwardRequest("kirim ke admin aja"), null);
  assert.equal(parseForwardRequest("https://youtu.be/abc"), null);
});

const pts = [
  { id: "1", full_name: "Muhammad Rafly Ananda", nickname: "Ka Muhammad", phone: "6281200009551" },
  { id: "2", full_name: "Rafli Al Azhar", nickname: "Ka Rafli", phone: "6281200001577" },
  { id: "3", full_name: "Sinta Dewi", nickname: null, phone: "6281200000003" },
];

t("pasien dicocokkan dengan ejaan longgar", () => {
  assert.deepEqual(matchForwardPatients(pts, ["muhamad", "rafli"]).map((p) => p.id), ["1"]);
  assert.deepEqual(matchForwardPatients(pts, ["rafli"]).map((p) => p.id), ["1", "2"]); // ambigu: tanya terapis
  assert.deepEqual(matchForwardPatients(pts, ["sin"]).map((p) => p.id), ["3"]);
  assert.deepEqual(matchForwardPatients(pts, ["joko"]), []);
});

const at = (hhmmss: string) => `2026-12-20T${hhmmss}+08:00`;
const msgs = [
  { id: "o1", direction: "out", msg_type: "template", body: "Halo Annisa, ada titipan pesan", created_at: at("14:57:00") },
  { id: "a", direction: "in", msg_type: "text", body: "https://youtu.be/one", created_at: at("19:05:02") },
  { id: "b", direction: "in", msg_type: "text", body: "https://youtu.be/two", created_at: at("19:05:02"), wa_message_id: "wamid.B" },
  { id: "c", direction: "in", msg_type: "text", body: "https://youtu.be/three", created_at: at("19:05:03") },
  { id: "d", direction: "in", msg_type: "text", body: "Berikut beberapa latihan ringan untuk bahu:\n1. Pendulum", created_at: at("19:05:08") },
  { id: "r", direction: "in", msg_type: "text", body: "Tolong forward ke wa mamahnya muhammad rafly", created_at: at("19:05:30") },
];

t("isi = pesan terapis sebelum permintaan, berhenti di pesan klinik", () => {
  const { items } = pickForwardContent(msgs, { id: "r", created_at: at("19:05:30") });
  assert.deepEqual(items.map((m) => m.id), ["a", "b", "c", "d"]);
});

t("permintaan yang mengutip satu pesan hanya meneruskan pesan itu", () => {
  const { items } = pickForwardContent(msgs, { id: "r", created_at: at("19:05:30"), reply_to_wa_message_id: "wamid.B" });
  assert.deepEqual(items.map((m) => m.id), ["b"]);
});

t("jeda panjang, stiker, basa-basi, media", () => {
  const m2 = [
    { id: "x", direction: "in", msg_type: "text", body: "pesan lama", created_at: at("17:00:00") },
    { id: "y", direction: "in", msg_type: "image", body: "foto", created_at: at("19:00:00") },
    { id: "s", direction: "in", msg_type: "sticker", body: "Stiker", created_at: at("19:01:00") },
    { id: "k", direction: "in", msg_type: "text", body: "oke", created_at: at("19:01:30") },
    { id: "z", direction: "in", msg_type: "text", body: "latihan 3x sehari", created_at: at("19:02:00") },
    { id: "r", direction: "in", msg_type: "text", body: "teruskan ke ibu Sinta", created_at: at("19:03:00") },
  ];
  const { items, skippedMedia } = pickForwardContent(m2, { id: "r", created_at: at("19:03:00") });
  assert.deepEqual(items.map((m) => m.id), ["z"]);
  assert.equal(skippedMedia, 1);
});

t("berhenti di permintaan meneruskan sebelumnya", () => {
  const m3 = [
    { id: "p", direction: "in", msg_type: "text", body: "isi untuk Budi", created_at: at("19:00:00") },
    { id: "q", direction: "in", msg_type: "text", body: "forward ke ibu budi", created_at: at("19:00:10") },
    { id: "w", direction: "in", msg_type: "text", body: "isi untuk Sinta", created_at: at("19:01:00") },
    { id: "r", direction: "in", msg_type: "text", body: "forward ke ibu sinta", created_at: at("19:01:10") },
  ];
  assert.deepEqual(pickForwardContent(m3, { id: "r", created_at: at("19:01:10") }).items.map((m) => m.id), ["w"]);
});

t("nama terapis & pembuka", () => {
  assert.equal(therapistCallName("Annisa Septiyani,S.Kes.,Ftr"), "Fisio Annisa");
  assert.equal(forwardHeader("Annisa Septiyani,S.Kes.,Ftr", "Muhammad Rafly Ananda"), "Halo, berikut pesan dari Fisio Annisa untuk Muhammad Rafly Ananda 🙏");
});

console.log(`\n${n} uji lulus`);
