// Uji pemilihan terapis penerima titipan/keluhan/pertanyaan klinis (supabase/functions/_shared/wa_relay_therapist.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-relay-therapist.ts
// ID fiktif. Kasus mengikuti chat nyata (23 Des 2026): Bu Yayuk, jadwal 14.30 dipegang Alma, terapi terakhir 19 Des
// bersama Annisa. Titipan sempat terkirim ke Annisa.
import assert from "node:assert/strict";
import { relayTherapistChoice } from "../supabase/functions/_shared/wa_relay_therapist.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

const ALMA = "alma";
const ANNISA = "annisa";
const DILA = "dila";

t("kasus Bu Yayuk: titipan ambil terapis jadwal hari itu, bukan terapis sesi terakhir", () => {
  const got = relayTherapistChoice("titipan", { scheduled: ALMA, agent: ANNISA, lastVisit: ANNISA, linked: new Set([ALMA, ANNISA]) });
  assert.equal(got, ALMA);
});

t("keluhan pasca terapi juga memakai jadwal hari itu", () => {
  assert.equal(relayTherapistChoice("keluhan_pasca", { scheduled: ALMA, lastVisit: ANNISA, linked: new Set([ANNISA]) }), ALMA);
});

t("tanpa jadwal aktif: pilihan agent bila terhubung dengan pasien", () => {
  assert.equal(relayTherapistChoice("titipan", { scheduled: null, agent: DILA, lastVisit: ANNISA, linked: new Set([DILA, ANNISA]) }), DILA);
});

t("tanpa jadwal dan pilihan agent tidak terhubung: terapis terakhir", () => {
  assert.equal(relayTherapistChoice("titipan", { scheduled: null, agent: "orang-lain", lastVisit: ANNISA, linked: new Set([ANNISA]) }), ANNISA);
});

t("tanpa apa pun: kosong (lalu agent diminta handoff)", () => {
  assert.equal(relayTherapistChoice("titipan", { linked: new Set() }), "");
});

t("pertanyaan klinis tetap memakai terapis kunjungan terakhir", () => {
  assert.equal(relayTherapistChoice("pertanyaan_klinis", { scheduled: ALMA, agent: DILA, lastVisit: ANNISA, linked: new Set([ALMA, DILA, ANNISA]) }), ANNISA);
});

t("pertanyaan klinis tanpa kunjungan terakhir: pilihan agent bila terhubung", () => {
  assert.equal(relayTherapistChoice("pertanyaan_klinis", { agent: DILA, lastVisit: null, linked: new Set([DILA]) }), DILA);
});

console.log(`\n${n} uji lulus`);
