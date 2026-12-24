// Uji logika "full booked" per hari dan per terapis (supabase/functions/_shared/wa_full_booked.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-full-booked.ts
import assert from "node:assert/strict";
import { dayFullStatus, unavailableReason } from "../supabase/functions/_shared/wa_full_booked.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };
const rows = (tid: string, statuses: string[]) => statuses.map((status) => ({ therapist_id: tid, status }));
const P = { id: "prasetyo", name: "Prasetyo", gender: "male" };
const A = { id: "adi", name: "Adi", gender: "male" };
const D = { id: "dila", name: "Dila", gender: "female" };
const none = new Set<string>();

t("unavailableReason: libur, penuh, libur sebagian, terkunci, ada slot aktif", () => {
  assert.equal(unavailableReason([]), "libur");
  assert.equal(unavailableReason(rows("x", ["cuti", "cuti"])), "libur");
  assert.equal(unavailableReason(rows("x", ["terisi", "terisi"])), "penuh");
  assert.equal(unavailableReason(rows("x", ["cuti", "terisi"])), "libur_sebagian");
  assert.equal(unavailableReason(rows("x", ["terkunci"])), "terkunci");
  assert.equal(unavailableReason(rows("x", ["terisi", "aktif"])), null);
});

t("kasus 24 Des: Prasetyo penuh (5 terisi), Adi izin seharian -> hari ini full booked untuk laki-laki", () => {
  const raw = [...rows(P.id, ["terisi", "terisi", "terisi", "terisi", "terisi"]), ...rows(A.id, ["cuti", "cuti"])];
  const r = dayFullStatus({ raw, openIds: none, mepetIds: none, therapists: [P, A] });
  assert.equal(r.full, true);
  assert.deepEqual(r.terapis, ["Prasetyo"]);
});

t("satu terapis masih punya slot kosong -> bukan full booked", () => {
  const raw = [...rows(P.id, ["terisi"]), ...rows(D.id, ["aktif"])];
  const r = dayFullStatus({ raw, openIds: new Set([D.id]), mepetIds: none, therapists: [P, D] });
  assert.equal(r.full, false);
});

t("semua terapis libur/izin (tidak ada yang praktik) -> bukan full booked", () => {
  const raw = [...rows(P.id, ["cuti"]), ...rows(A.id, [])];
  const r = dayFullStatus({ raw, openIds: none, mepetIds: none, therapists: [P, A] });
  assert.equal(r.full, false);
});

t("slot tersisa hanya yang terlalu mepet -> bukan penuh (alasan mepet)", () => {
  const raw = [...rows(P.id, ["terisi", "aktif"])];
  const r = dayFullStatus({ raw, openIds: none, mepetIds: new Set([P.id]), therapists: [P] });
  assert.equal(r.full, false);
  assert.equal(r.reasons[0].reason, "mepet");
});

t("slot aktif yang jamnya sudah lewat -> bukan penuh (alasan lewat), tidak dihitung full booked", () => {
  const raw = [...rows(P.id, ["terisi", "aktif"])];
  const r = dayFullStatus({ raw, openIds: none, mepetIds: none, therapists: [P] });
  assert.equal(r.full, false);
  assert.equal(r.reasons[0].reason, "lewat");
});

t("satu penuh, satu terkunci -> bukan full booked (terkunci belum bisa dibooking)", () => {
  const raw = [...rows(P.id, ["terisi"]), ...rows(A.id, ["terkunci"])];
  const r = dayFullStatus({ raw, openIds: none, mepetIds: none, therapists: [P, A] });
  assert.equal(r.full, false);
});

t("per gender: laki-laki penuh, perempuan masih ada slot -> laki-laki full, perempuan tidak", () => {
  const raw = [...rows(P.id, ["terisi"]), ...rows(D.id, ["aktif"])];
  const male = dayFullStatus({ raw, openIds: none, mepetIds: none, therapists: [P] });
  const female = dayFullStatus({ raw, openIds: new Set([D.id]), mepetIds: none, therapists: [D] });
  assert.equal(male.full, true);
  assert.equal(female.full, false);
});

t("terapis izin tidak menggagalkan penuh (satu penuh + satu izin)", () => {
  const raw = [...rows(P.id, ["terisi", "terisi"]), ...rows(A.id, ["cuti"])];
  const r = dayFullStatus({ raw, openIds: none, mepetIds: none, therapists: [P, A] });
  assert.equal(r.full, true);
});

console.log(`\n${n} uji lulus`);
