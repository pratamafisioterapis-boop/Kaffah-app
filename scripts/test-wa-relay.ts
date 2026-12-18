// Uji pencocokan jawaban terapis -> pertanyaan pasien (supabase/functions/_shared/wa_relay.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-relay.ts
// Nama di sini fiktif.
import assert from "node:assert/strict";
import { ambiguousPrompt, extractRelayCode, isClinicalQuestion, pickRelayForReply, relayTopic, stripRelayCode } from "../supabase/functions/_shared/wa_relay.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

const A = { id: "a", kind: "pertanyaan_klinis", ref_no: 12, template_wamid: "wamid.A", patient_name: "Selvia" };
const B = { id: "b", kind: "keluhan_pasca", ref_no: 15, template_wamid: "wamid.B", patient_name: "Rudi" };
const T = { id: "t", kind: "titipan", ref_no: 16, template_wamid: "wamid.T", patient_name: "Sari" };

t("pertanyaan klinis terdeteksi", () => {
  assert.ok(isClinicalQuestion("mlam mba, yg semalam saya itudiagnosanya apa aj yaa"));
  assert.ok(isClinicalQuestion("boleh saya olahraga lari besok kak?"));
  assert.ok(isClinicalQuestion("lututnya dikompres es atau hangat ya?"));
  assert.ok(isClinicalQuestion("hasil pemeriksaan kemarin gimana kak"));
  assert.ok(!isClinicalQuestion("besok jam 4 sore masih kosong kak?"));
  assert.ok(!isClinicalQuestion("berapa tarif per sesi kak"));
  assert.ok(!isClinicalQuestion("sisa sesi saya berapa kak?"));
  assert.ok(!isClinicalQuestion("saya berapa kali lagi ya kak terapinya"));
  assert.ok(!isClinicalQuestion("paket saya tinggal berapa sesi lagi?"));
  assert.ok(isClinicalQuestion("kira2 berapa lama lagi sembuhnya kak"));
  assert.ok(isClinicalQuestion("berapa kali lagi sampai sembuh kak?"));
  assert.ok(isClinicalQuestion("perlu berapa sesi lagi biar pulih"));
  assert.ok(!isClinicalQuestion("alamat kliniknya dimana"));
});

t("kode dibaca dari jawaban", () => {
  assert.equal(extractRelayCode("#12 PFPS ya, lutut jangan jongkok dulu"), 12);
  assert.equal(extractRelayCode("kode 15: kompres es 15 menit"), 15);
  assert.equal(extractRelayCode("Jawaban untuk kode #7 ..."), 7);
  assert.equal(extractRelayCode("kompres es 15 menit 3x sehari"), null);
  assert.equal(extractRelayCode("hubungi 0812"), null);
});

t("kode dibuang sebelum dirapikan", () => {
  assert.equal(stripRelayCode("#12 PFPS ya"), "PFPS ya");
  assert.equal(stripRelayCode("kode 12: PFPS ya"), "PFPS ya");
  assert.equal(stripRelayCode("PFPS ya (#12)"), "PFPS ya");
  assert.equal(stripRelayCode("kompres 15 menit"), "kompres 15 menit");
});

t("satu pertanyaan terbuka: langsung cocok", () => {
  const r = pickRelayForReply([A, T], { text: "Patellofemoral pain syndrome" });
  assert.equal(r.kind, "target");
  assert.equal(r.kind === "target" && r.target.id, "a");
});

t("kutipan template menang", () => {
  const r = pickRelayForReply([A, B], { text: "kompres es", replyToWamid: "wamid.B" });
  assert.equal(r.kind === "target" && r.target.id, "b");
  assert.equal(r.kind === "target" && r.via, "kutipan");
});

t("kode di jawaban dipakai bila tidak mengutip", () => {
  const r = pickRelayForReply([A, B], { text: "#12 PFPS" });
  assert.equal(r.kind === "target" && r.target.id, "a");
});

t("dua terbuka tanpa petunjuk: jangan menebak", () => {
  const r = pickRelayForReply([A, B], { text: "PFPS ya" });
  assert.equal(r.kind, "ambiguous");
  const msg = ambiguousPrompt(r.kind === "ambiguous" ? r.candidates : []);
  assert.match(msg, /#12 Selvia/);
  assert.match(msg, /#15 Rudi/);
});

t("kutipan ke pesan lain + kode salah: tetap ambiguous", () => {
  const r = pickRelayForReply([A, B], { text: "#99 oke", replyToWamid: "wamid.X" });
  assert.equal(r.kind, "ambiguous");
});

t("hanya titipan: tidak ada yang diteruskan", () => {
  assert.equal(pickRelayForReply([T], { text: "siap" }).kind, "none");
});

t("topik dirapikan", () => {
  assert.equal(relayTopic("Diagnosa\nlutut"), "Diagnosa lutut");
  assert.equal(relayTopic(""), "Pertanyaan klinis");
});

console.log(`\n${n} uji lulus`);
