// Uji jadwal tahan (supabase/functions/_shared/wa_slot_hold.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-slot-hold.ts
import assert from "node:assert/strict";
import { describeHold, holdChatMatches, holdExpiresAt, holdPhoneMatches, holdUntilReplyExpiry, isHoldUsable } from "../supabase/functions/_shared/wa_slot_hold.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

t("hold lepas 24 jam sejak dibuat bila jadwalnya masih jauh", () => {
  const created = new Date("2026-12-23T07:00:00Z");
  const start = new Date("2026-12-26T08:00:00Z");
  assert.equal(holdExpiresAt(created, start).toISOString(), "2026-12-24T07:00:00.000Z");
});

t("hold lepas saat jam jadwal lewat bila itu lebih dulu dari 24 jam", () => {
  const created = new Date("2026-12-23T07:00:00Z");
  const start = new Date("2026-12-23T10:00:00Z");
  assert.equal(holdExpiresAt(created, start).toISOString(), "2026-12-23T10:00:00.000Z");
});

t("hold aktif dan belum kedaluwarsa bisa dikonversi", () => {
  const now = new Date("2026-12-23T08:00:00Z");
  assert.equal(isHoldUsable({ status: "active", expires_at: "2026-12-24T07:00:00Z", hold_start: "2026-12-24T08:00:00Z" }, now), true);
});

t("hold yang sudah dilepas, dikonversi, kedaluwarsa, atau jadwalnya lewat tidak bisa dipakai", () => {
  const now = new Date("2026-12-23T08:00:00Z");
  assert.equal(isHoldUsable({ status: "released", expires_at: "2026-12-24T07:00:00Z", hold_start: "2026-12-24T08:00:00Z" }, now), false);
  assert.equal(isHoldUsable({ status: "converted", expires_at: "2026-12-24T07:00:00Z", hold_start: "2026-12-24T08:00:00Z" }, now), false);
  assert.equal(isHoldUsable({ status: "active", expires_at: "2026-12-23T07:00:00Z", hold_start: "2026-12-24T08:00:00Z" }, now), false);
  assert.equal(isHoldUsable({ status: "active", expires_at: "2026-12-24T07:00:00Z", hold_start: "2026-12-23T06:00:00Z" }, now), false);
});

t("nomor hold cocok dengan nomor chat walau format berbeda", () => {
  assert.equal(holdPhoneMatches("0812-3456-7890", "6281234567890"), true);
  assert.equal(holdPhoneMatches("+62 812 3456 7890", "081234567890"), true);
  assert.equal(holdPhoneMatches("0812-3456-7899", "6281234567890"), false);
  assert.equal(holdPhoneMatches(null, "6281234567890"), false);
  assert.equal(holdPhoneMatches("", "6281234567890"), false);
});

t("teks hold untuk prompt memuat jam, terapis, dan hold_id", () => {
  const txt = describeHold({ id: "h1", hold_start: "2026-12-24T07:00:00Z", duration_minutes: 60, patient_name: "Dhika", status: "active", expires_at: "x", therapist_name: "Annisa" } as any, () => "Kamis 24 Des 15:00 WITA");
  assert.equal(txt, "- Kamis 24 Des 15:00 WITA dengan Annisa (60 menit), hold_id=h1");
});

t("hold 'sampai pasien membalas' berlaku sampai jam jadwalnya, tidak 24 jam", () => {
  const start = new Date("2026-12-26T08:00:00Z");
  assert.equal(holdUntilReplyExpiry(start).toISOString(), "2026-12-26T08:00:00.000Z");
});

t("hold cocok lewat nomor utama atau nomor tambahan (keluarga)", () => {
  const h = { patient_phone: "0812-3456-7890", extra_phones: ["0857-1111-2222"] };
  assert.equal(holdChatMatches(h, "6281234567890"), true);
  assert.equal(holdChatMatches(h, "6285711112222"), true);
  assert.equal(holdChatMatches(h, "6289999999999"), false);
  assert.equal(holdChatMatches({ patient_phone: null, extra_phones: [] }, "6285711112222"), false);
});

console.log(`\n${n} uji lulus`);
