// Uji aturan home care agent WA (supabase/functions/_shared/wa_homecare.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-homecare.ts
// Nama dan nomor di sini fiktif; kasus mengikuti chat nyata (22 Des 2026): admin bilang home care penuh
// pukul 11.57 WITA, lalu agent menjawab "Bisa kak, layanan home care tersedia" pukul 15.22 WITA.
import assert from "node:assert/strict";
import { HOMECARE_RE, HOMECARE_SAFE_REPLY, homecareClaimsAvailable, homecareFullOnDay, witaIsoDay } from "../supabase/functions/_shared/wa_homecare.ts";

const tr = (...lines: string[]) => lines.join("\n");
let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

const DAY = "2026-12-22";

const SELVINIA = tr(
  `[${DAY} 11:47] Pasien: Kalo sore pa bisa`,
  `[${DAY} 11:54] Klinik: sebentar kami cekkan jadwalnya terlebih dahulu ya kak`,
  `[${DAY} 11:57] Klinik: mohon maaf kak, untuk hari ini jadwal Homecare kami sudah full booking 🙏🏻`,
  `[${DAY} 11:59] Pasien: Ok boleh`,
  `[${DAY} 15:20] Pasien: Boleh`,
  `[${DAY} 15:20] Pasien: Tp apa bisa dirumah??`,
);

t("kasus Selvinia: pertanyaan 'bisa dirumah' terdeteksi sebagai home care", () => {
  assert.ok(HOMECARE_RE.test("Tp apa bisa dirumah??"));
  assert.ok(HOMECARE_RE.test("Bisa ke rmh kak?"));
  assert.ok(HOMECARE_RE.test("bisa di rumah ga kak"));
});

t("kasus Selvinia: admin sudah bilang home care penuh hari itu", () => {
  assert.equal(homecareFullOnDay(SELVINIA, DAY), true);
});

t("admin bilang penuh di hari lain tidak berlaku untuk hari ini", () => {
  const otherDay = tr(`[2026-12-21 11:57] Klinik: untuk hari ini jadwal Homecare kami sudah full booking`, `[2026-12-22 15:00] Pasien: bisa dirumah?`);
  assert.equal(homecareFullOnDay(otherDay, DAY), false);
});

t("pesan pasien yang menyebut penuh tidak dihitung (hanya baris klinik)", () => {
  const patientOnly = tr(`[${DAY} 11:57] Pasien: homecare full ya kak?`);
  assert.equal(homecareFullOnDay(patientOnly, DAY), false);
});

t("pesan klinik tentang klinik (bukan home care) tidak dihitung", () => {
  const clinicOnly = tr(`[${DAY} 15:27] Klinik: untuk hari ini di jam 17.00 jadwal yang tersedia di klinik kak`);
  assert.equal(homecareFullOnDay(clinicOnly, DAY), false);
});

t("balasan agent yang keliru (kasus Selvinia 15.22) terdeteksi sebagai menyatakan tersedia", () => {
  assert.equal(
    homecareClaimsAvailable("Bisa kak, layanan home care (fisioterapis datang ke rumah) tersedia ya Mba Selvinia 🙏. Boleh kami tahu dulu keluhan yang sedang dirasakan, dan alamat lengkap tempat kunjungan kak?"),
    true,
  );
  assert.equal(homecareClaimsAvailable("Home care ada jadwal besok jam 10 kak"), true);
  assert.equal(homecareClaimsAvailable("Untuk home care tersedia hari ini kak"), true);
});

t("balasan yang hanya meminta data tidak dianggap menyatakan tersedia", () => {
  assert.equal(homecareClaimsAvailable(HOMECARE_SAFE_REPLY), false);
  assert.equal(homecareClaimsAvailable("Boleh kami tahu keluhannya kak? Alamat lengkapnya bisa dikirim juga 🙏"), false);
  assert.equal(homecareClaimsAvailable("Baik kak, jadwal klinik jam 17.00 bisa ya"), false);
});

t("'di rumah sakit' dan 'kalau di klinik' tidak dianggap home care", () => {
  assert.equal(HOMECARE_RE.test("saya tadi dari rumah sakit"), false);
  assert.equal(HOMECARE_RE.test("di rumah sakit saya sedang kontrol"), false);
  assert.equal(HOMECARE_RE.test("Kalau di klinik jam berapa kak?"), false);
});

t("witaIsoDay memakai jam WITA (UTC+8)", () => {
  assert.equal(witaIsoDay(Date.UTC(2026, 11, 22, 16, 30)), "2026-12-23");
  assert.equal(witaIsoDay(Date.UTC(2026, 11, 22, 15, 30)), "2026-12-22");
});

console.log(`\n${n} uji lulus`);
