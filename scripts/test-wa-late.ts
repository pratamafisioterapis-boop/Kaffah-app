// Uji deteksi pasien yang mengabari terlambat (supabase/functions/_shared/wa_late.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-late.ts
// Kasus mengikuti chat nyata (23 Des 2026): "Maaf mbak telat hujan deras di km 15 mbak".
import assert from "node:assert/strict";
import { isLateNotice } from "../supabase/functions/_shared/wa_late.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

t("kasus Ibu Yayuk: kabar telat karena hujan terdeteksi", () => {
  assert.equal(isLateNotice("Maaf mbak telat hujan deras di km 15 mbak"), true);
});

t("kata lain untuk terlambat/kesiangan/ketinggalan terdeteksi", () => {
  assert.equal(isLateNotice("saya terlambat 10 menit ya kak"), true);
  assert.equal(isLateNotice("kayaknya kesiangan kak"), true);
  assert.equal(isLateNotice("maaf kak agak molor"), true);
});

t("jawaban biasa pasien tidak dianggap terlambat", () => {
  assert.equal(isLateNotice("Ok kak"), false);
  assert.equal(isLateNotice("Baik kak, terima kasih"), false);
  assert.equal(isLateNotice("mau reschedule jam 5 ya"), false);
  assert.equal(isLateNotice("Iya, saya hadir jam 4"), false);
});

t("kosong atau bukan teks tidak terdeteksi", () => {
  assert.equal(isLateNotice(""), false);
  assert.equal(isLateNotice("   "), false);
});

console.log(`\n${n} uji lulus`);
