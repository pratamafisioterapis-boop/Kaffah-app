// Uji follow-up otomatis jadwal (supabase/functions/_shared/wa_followup.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-followup.ts
import assert from "node:assert/strict";
import { FOLLOWUP_TEXTS, isDeclineReply, firstFollowupAt, followupTemplateText, followupTextFor, greetingFor, hasScheduleList, isFollowupText, isScheduleOffer, nextFollowupAfter } from "../supabase/functions/_shared/wa_followup.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

t("pesan jadwal terdeteksi", () => {
  assert.equal(isScheduleOffer("Untuk jadwal konsultasi tersedia Senin 10.00 atau 14:30 kak"), true);
  assert.equal(isScheduleOffer("Slot Selasa masih kosong ya kak"), true);
  assert.equal(isScheduleOffer("Baik kak, terima kasih sudah menghubungi kami"), false);
  assert.equal(isScheduleOffer(""), false);
  assert.equal(isScheduleOffer(null), false);
});

t("balasan penutup dan teks follow-up tidak dianggap tawaran jadwal", () => {
  assert.equal(isScheduleOffer("Baik kak, tidak apa-apa. Kalau nanti sudah siap, kabari saja ya kak, kami bantu carikan jadwalnya. Semoga lekas membaik"), false);
  assert.equal(isScheduleOffer(followupTextFor(0)), false);
  assert.equal(isScheduleOffer(followupTextFor(0, "Pak Taufik")), false);
  assert.equal(isScheduleOffer("Berikut jadwal yang tersedia untuk hari Senin 21 Desember 2026: 10:30, 13:30"), true);
});

t("penolakan pasien terdeteksi, pertanyaan biasa dan reschedule tidak", () => {
  assert.equal(isDeclineReply("Baik kak, terima kasih banyak atas informasi dan bantuannya. Untuk saat ini sepertinya saya belum bisa melanjutkan konsultasi dan terapinya terlebih dahulu ya, kak."), true);
  assert.equal(isDeclineReply("maaf kak, saya ga jadi booking"), true);
  assert.equal(isDeclineReply("nggak jadi ya kak"), true);
  assert.equal(isDeclineReply("batal dulu kak"), true);
  assert.equal(isDeclineReply("nanti saja kak, saya kabari"), true);
  assert.equal(isDeclineReply("besok masih bisa kak? jam 14.00"), false);
  assert.equal(isDeclineReply("tidak bisa hari ini, besok saja ya"), false);
  assert.equal(isDeclineReply("iya kak, boleh"), false);
  assert.equal(isDeclineReply(""), false);
  assert.equal(isDeclineReply(null), false);
});

t("konfirmasi jadwal yang sudah dibuat bukan tawaran", () => {
  assert.equal(isScheduleOffer("Baik kak, sudah kami jadwalkan Selasa, 22 Desember jam 19.00 dengan Fisio Dila ya. Konfirmasi resminya dikirim dari WhatsApp klinik."), false);
  assert.equal(isScheduleOffer("Jadwal Ibu Ferrinda sudah tercatat Selasa 19.00"), false);
  assert.equal(isScheduleOffer("Untuk Selasa, 22 Desember jam 19.00 dengan Fisio Dila masih tersedia. Berkenan kami jadwalkan?"), true);
});

t("follow-up pertama 3 jam setelah jadwal", () => {
  const anchor = new Date("2026-12-20T02:00:00Z");
  assert.equal(firstFollowupAt(anchor).toISOString(), "2026-12-20T05:00:00.000Z");
});

t("follow-up kedua besok 12.00 WITA (04.00 UTC)", () => {
  // 20 Des 2026 pukul 10.00 WITA = 02.00 UTC
  assert.equal(nextFollowupAfter(new Date("2026-12-20T02:00:00Z")).toISOString(), "2026-12-21T04:00:00.000Z");
});

t("pergantian bulan dan tahun ditangani", () => {
  // 31 Des 2026 pukul 20.00 WITA = 12.00 UTC -> 1 Jan 2027 12.00 WITA
  assert.equal(nextFollowupAfter(new Date("2026-12-31T12:00:00Z")).toISOString(), "2027-01-01T04:00:00.000Z");
});

t("sapaan sesuai jam WITA", () => {
  assert.equal(greetingFor(new Date("2026-12-20T00:30:00Z")), "Selamat pagi"); // 08.30 WITA
  assert.equal(greetingFor(new Date("2026-12-20T04:00:00Z")), "Selamat siang"); // 12.00 WITA
  assert.equal(greetingFor(new Date("2026-12-20T08:00:00Z")), "Selamat sore"); // 16.00 WITA
  assert.equal(greetingFor(new Date("2026-12-20T12:00:00Z")), "Selamat malam"); // 20.00 WITA
});

t("template memakai sapaan, bukan 'Halo', dan dikenali di inbox", () => {
  const txt = followupTemplateText("Selamat siang");
  assert.ok(txt.startsWith("Selamat siang kak,"));
  assert.equal(isFollowupText(txt), true);
  assert.equal(isFollowupText(followupTemplateText("Selamat malam")), true);
});

t("teks langkah 1 dan 2, lalu habis", () => {
  assert.ok(followupTextFor(0)?.startsWith("Halo kak"));
  assert.ok(followupTextFor(1));
  assert.equal(followupTextFor(2), null);
  assert.equal(isFollowupText(followupTextFor(0)), true);
  assert.equal(isFollowupText("Halo kak, jadwal Anda sudah kami booking"), false);
});

t("pasien lama: sapaan dari nickname, langkah 1 tanpa pertanyaan prosedur", () => {
  const lama = followupTextFor(0, "Pak Taufik")!;
  assert.ok(lama.startsWith("Halo Pak Taufik, "));
  assert.equal(lama.includes("prosedur"), false);
  assert.equal(isFollowupText(lama), true); // dikenali sebagai pesan kita (berhenti bila pasien membalas)
  const dua = followupTextFor(1, "Bu Sari")!;
  assert.ok(dua.startsWith("Halo Bu Sari, "));
  assert.equal(isFollowupText(dua), true);
  assert.equal(followupTextFor(2, "Bu Sari"), null);
  assert.equal(followupTextFor(0, null)!.includes("prosedur"), true); // pasien baru tetap teks umum
  assert.equal(followupTextFor(1, null), FOLLOWUP_TEXTS[1]);
});

t("kasus 23 Des 2026: pesan keterlambatan dengan jam tidak dianggap tawaran jadwal", () => {
  assert.equal(isScheduleOffer("Baik Ibu Leni, terima kasih atas konfirmasinya 🙏 Nanti kami sampaikan ke Fisio Prasetyo bahwa Ibu Hafsah sedang di jalan dan sedikit terlambat dari jadwal jam 12.00."), false);
  assert.equal(isScheduleOffer("Mohon maaf kak, kami tutup jam 17.00 hari ini"), false);
});

t("janji kabar nanti tanpa jam tidak dianggap tawaran (kasus Pak Erwin, 23 Des 2026)", () => {
  assert.equal(isScheduleOffer("Baik Pak Erwin, kami tunggu kabarnya ya kalau sudah ada waktu yang pas. Nanti kami infokan juga bila ada jadwal kosong dengan terapis perempuan 🙏"), false);
});

t("tawaran daftar jam tetap terdeteksi", () => {
  assert.equal(isScheduleOffer("Berikut jadwal yang tersedia untuk hari Kamis, 24 Desember 2026 (pagi):\n\n*Prasetyo*\n🕒 10:30"), true);
  assert.equal(isScheduleOffer("Untuk besok (Rabu, 23 Desember), yang masih kosong:\n- Fisio Prasetyo: jam 10.30 dan 12.00\n- Fisio Alma: jam 13.00"), true);
  assert.equal(isScheduleOffer("Jam 12.00 bisa kak?"), true);
});

t("daftar jadwal format baru (per terapis, jam sebaris) dikenali sebagai tawaran", () => {
  const satu = "Untuk besok, Sabtu 26 Desember, pilihannya ini Bu Rina:\n\n*Fisio Prasetyo*\n09.00  |  10.30\n\n*Fisio Adi*\n15.00";
  assert.equal(hasScheduleList(satu), true);
  assert.equal(isScheduleOffer(satu), true);
  assert.equal(isScheduleOffer("Yang pagi ada ini Pak:\n\n*Fisio Prasetyo*\n09.00"), true);
  assert.equal(isScheduleOffer("31 Desember kami tutup jam 19.00, pilihannya:\n\n*Fisio Alma*\n15.00  |  16.00"), true);
  assert.equal(hasScheduleList("*Prasetyo*\n🕒 10:30"), true);
  assert.equal(hasScheduleList("Jam 12.00 bisa kak?"), false);
  assert.equal(hasScheduleList("*Kaffah Physiotherapy*\nBuka 09.00-21.00"), false);
});

console.log(`\n${n} uji lulus`);
