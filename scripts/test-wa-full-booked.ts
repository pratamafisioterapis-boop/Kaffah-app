// Uji logika "full booked" per hari dan per terapis (supabase/functions/_shared/wa_full_booked.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-full-booked.ts
import assert from "node:assert/strict";
import { dayFullStatus, offLabelsForDate, unavailableReason } from "../supabase/functions/_shared/wa_full_booked.ts";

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

const off = (tid: string, date: string, leave_type: string, reason: string, start_time: string | null = null) =>
  ({ therapist_id: tid, start_date: date, end_date: date, leave_type, reason, start_time });
const reasonOf = (list: any[], raw: any[] = [], date = "2026-12-26") =>
  dayFullStatus({ raw, openIds: none, mepetIds: none, therapists: [D], offLabels: offLabelsForDate(list, date) }).reasons[0].reason;

t("cuti disebut cuti, dengan atau tanpa baris slot", () => {
  assert.equal(reasonOf([off(D.id, "2026-12-26", "annual", "Cuti - Cuti")]), "cuti");
  assert.equal(reasonOf([off(D.id, "2026-12-26", "annual", "Cuti")], rows(D.id, ["cuti", "cuti"])), "cuti");
});

t("libur mingguan, tanggal merah, dan tukar jadwal Minggu disebut libur", () => {
  assert.equal(reasonOf([off(D.id, "2026-12-26", "weekly_off", "Libur - Acara keluarga")]), "libur");
  assert.equal(reasonOf([off(D.id, "2026-12-26", "other", "Libur Nasional - Hari Raya Natal")]), "libur");
  assert.equal(reasonOf([off(D.id, "2026-12-26", "other", "Tukar jadwal Minggu")]), "libur");
});

t("izin, sakit, event, atau tanpa catatan tidak pernah diberi alasan", () => {
  for (const [type, reason] of [["personal", "Izin Pribadi"], ["sick", "Sakit"], ["other", "Event - lomba"], ["other", "Lainnya"], ["training", "Training"]]) {
    assert.equal(reasonOf([off(D.id, "2026-12-26", type, reason)], rows(D.id, ["cuti"])), "tidak_praktik");
  }
  assert.equal(reasonOf([]), "tidak_praktik");
});

t("cuti hanya berlaku di tanggalnya, bukan yang sebagian jam, dan mengalahkan libur", () => {
  assert.equal(reasonOf([off(D.id, "2026-12-27", "annual", "Cuti")]), "tidak_praktik");
  assert.equal(reasonOf([off(D.id, "2026-12-26", "weekly_off", "Libur", "09:00:00")]), "tidak_praktik");
  const both = [off(D.id, "2026-12-26", "annual", "Cuti"), off(D.id, "2026-12-26", "weekly_off", "Libur")];
  assert.equal(reasonOf(both), "cuti");
  assert.equal(reasonOf(both.reverse()), "cuti");
  assert.equal(reasonOf([{ ...off(D.id, "2026-12-24", "annual", "Cuti"), end_date: "2026-12-28" }]), "cuti");
});

t("terapis cuti tidak dihitung penuh: yang lain penuh -> full booked, cuti sendirian -> bukan", () => {
  const offLabels = offLabelsForDate([off(D.id, "2026-12-26", "annual", "Cuti")], "2026-12-26");
  const base = { openIds: none, mepetIds: none, offLabels };
  const r = dayFullStatus({ ...base, raw: rows(P.id, ["terisi"]), therapists: [P, D] });
  assert.equal(r.full, true);
  assert.deepEqual(r.terapis, ["Prasetyo"]);
  assert.deepEqual(r.reasons.map((x) => x.reason), ["penuh", "cuti"]);
  // Masih ada satu janji lama di hari cuti: tetap cuti, bukan penuh.
  const left = dayFullStatus({ ...base, raw: rows(D.id, ["cuti", "terisi"]), therapists: [D] });
  assert.equal(left.full, false);
  assert.equal(left.reasons[0].reason, "cuti");
});

console.log(`\n${n} uji lulus`);
