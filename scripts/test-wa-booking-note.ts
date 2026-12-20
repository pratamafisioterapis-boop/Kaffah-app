// Uji balasan konfirmasi singkat di chat Bablast setelah AI booking (supabase/functions/_shared/wa_ai_logic.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-booking-note.ts
import assert from "node:assert/strict";
import { bablastBookingNote } from "../supabase/functions/_shared/wa_ai_logic.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

t("satu booking: hari, tanggal, jam, Fisio + nomor resmi", () => {
  assert.equal(
    bablastBookingNote([{ date: "2026-12-22", time: "12:00", therapist: "Annisa Septiyani,S.Kes.,Ftr" }], "081233339435"),
    "Baik kak, sudah kami jadwalkan Selasa, 22 Desember jam 12.00 dengan Fisio Annisa ya. Konfirmasi resminya dikirim dari nomor WhatsApp Kaffah 0812-3333-9435.",
  );
});

t("pindah jadwal + nomor format 62", () => {
  const s = bablastBookingNote([{ date: "2027-01-02", time: "13:30", therapist: "Prasetyo Abiyyu" }], "6281233339435", true);
  assert.match(s, /sudah kami pindahkan jadwalnya ke Sabtu, 2 Januari jam 13\.30 dengan Fisio Prasetyo ya/);
  assert.match(s, /0812-3333-9435/);
});

t("dua booking, terapis tak dikenal, tanpa nomor", () => {
  const s = bablastBookingNote([
    { date: "2026-12-21", time: "09:00", therapist: "Budi Santoso" },
    { date: "2026-12-23", time: "15:00", therapist: null },
  ], "");
  assert.match(s, /Senin, 21 Desember jam 09\.00 dengan Budi Santoso; dan Rabu, 23 Desember jam 15\.00 ya/);
  assert.match(s, /nomor WhatsApp resmi Kaffah\.$/);
  assert.equal(bablastBookingNote([], "081233339435"), "");
});

t("sapaan pengirim dipakai, kosong = kak", () => {
  const it = [{ date: "2026-12-22", time: "19:00", therapist: "Dila Anggraini" }];
  assert.match(bablastBookingNote(it, "081233339435", false, "Pak"), /^Baik Pak, sudah kami jadwalkan/);
  assert.match(bablastBookingNote(it, "081233339435", false, ""), /^Baik kak, sudah kami jadwalkan/);
});

console.log(`\n${n} tes lolos`);
