// Uji kasus pasien tidak bisa hadir tanpa jadwal pengganti (supabase/functions/_shared/wa_cancel_pending.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-cancel-pending.ts
import assert from "node:assert/strict";
import { isCannotAttendNoAlternative } from "../supabase/functions/_shared/wa_cancel_pending.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

t("kasus Reyna (24 Des 2026 07.55): tidak bisa hadir, tanpa pengganti -> batalkan", () => {
  assert.equal(isCannotAttendNoAlternative("mba...sebelumnya mohon maaf, untuk physio reyna hari ini blm bisa krn sy masih ada kegiatan di ikn sampai bsk siang jd reyna gak ada yg ngantar"), true);
});

t("tidak ada yang mengantar, tanpa pengganti -> batalkan", () => {
  assert.equal(isCannotAttendNoAlternative("maaf kak, hari ini gak ada yg nganter"), true);
});

t("tidak bisa hadir tapi menyebut jam pengganti -> bukan kasus ini (reschedule biasa)", () => {
  assert.equal(isCannotAttendNoAlternative("maaf belum bisa hari ini, bisanya jam 4 sore"), false);
  assert.equal(isCannotAttendNoAlternative("gak bisa datang, pindah ke kamis 15.00 ya"), false);
});

t("kabar telat -> tidak pernah dianggap batal (diserahkan ke admin)", () => {
  assert.equal(isCannotAttendNoAlternative("maaf mbak telat hujan deras di km 15"), false);
  assert.equal(isCannotAttendNoAlternative("saya terlambat, tidak bisa cepat"), false);
});

t("tanya ketersediaan atau permintaan jadwal -> bukan batal", () => {
  assert.equal(isCannotAttendNoAlternative("bisa nggak jam 3 sore?"), false);
  assert.equal(isCannotAttendNoAlternative("kapan bisa dijadwalkan ulang?"), false);
});

t("'tidak bisa dihubungi' bukan tidak bisa hadir", () => {
  assert.equal(isCannotAttendNoAlternative("nomor saya tidak bisa dihubungi kak"), false);
});

t("pesan kosong -> false", () => {
  assert.equal(isCannotAttendNoAlternative(""), false);
});

console.log(`\n${n} uji lulus`);
