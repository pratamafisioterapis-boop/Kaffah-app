// Uji agent WA mengenali sesi yang sudah lewat (supabase/functions/_shared/wa_sesi.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-sesi.ts
import assert from "node:assert/strict";
import { buangSesiLewat, keteranganSesi, LABEL_DOKUMEN, menanggapiLaporan, sesiDari, sesiLewatDisebut, teksKwitansi, teksLaporan, type Sesi } from "../supabase/functions/_shared/wa_sesi.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };
const W = (hm: string, tgl = 26) => new Date(`2026-12-${tgl}T${hm}:00+08:00`); // 26 Des 2026 = Sabtu
const iso = (hm: string, tgl = 26) => W(hm, tgl).toISOString();
const S = (jam: string, kini: string, mulai?: string, akhir?: string, tgl = 26, dur = 90): Sesi =>
  sesiDari({ appointment_date: iso(jam, tgl), duration_minutes: dur, mulaiNyata: mulai && iso(mulai), akhirNyata: akhir && iso(akhir) }, W(kini));
const cek = (reply: string, sesi: Sesi[], kini: string, x: Record<string, string> = {}) => sesiLewatDisebut({ reply, sesi, kini: W(kini), ...x });

t("keadaan sesi dari jam dan rekap", () => {
  assert.equal(S("15:00", "14:30").keadaan, "akan_datang");
  assert.equal(S("15:00", "15:10").keadaan, "berlangsung");
  assert.equal(S("15:00", "15:10").hadir, false);
  assert.equal(S("15:00", "15:40", "14:59").hadir, true);
  assert.equal(S("15:00", "16:26", "14:59", "16:24").keadaan, "selesai", "selesai lebih cepat dari durasi");
  assert.equal(S("15:00", "16:20", "14:59", "16:24").keadaan, "berlangsung", "akhir yang belum terjadi tidak dihitung (uji ulang)");
  assert.equal(S("13:30", "15:10", "14:01").keadaan, "berlangsung", "mulai terlambat");
  assert.equal(S("15:00", "16:31", "14:59").keadaan, "selesai", "lupa menekan selesai");
  assert.equal(S("15:00", "16:31").keadaan, "lewat", "tidak ada catatan datang");
  assert.equal(S("15:00", "17:00", undefined, undefined, 27).keadaan, "akan_datang");
  assert.match(keteranganSesi(S("15:00", "17:00", "14:59", "16:24")), /SUDAH SELESAI pukul 16\.24/);
});

const selesai = [S("15:00", "17:00", "14:59", "16:24")];
const ASLI = "Sama sama Ka Budi. Sampai ketemu nanti jam 15.00 ya 🙏";

t("kasus asli 26 Des dan 23 Des tertangkap", () => {
  assert.ok(cek(ASLI, selesai, "17:00"));
  assert.ok(cek("Sama sama kak, semoga lekas enakan ya. Kami tunggu kedatangannya jam 15.00 nanti 🙏", selesai, "17:00"));
  assert.ok(cek("Sama sama Ka Budi 🙏 Sampai ketemu di sesi nanti ya.", selesai, "17:00"));
  assert.ok(cek("Baik kak, jadwal hari ini jam 3 sore sudah tercatat ya", selesai, "17:00"));
  assert.ok(cek("Sama sama, sampai ketemu jam 3 ya", selesai, "17:00"));
  assert.ok(cek("Terima kasih atas konfirmasinya ya Ka Budi 🙏", selesai, "17:00"));
});

t("balasan wajar setelah sesi tidak ditahan", () => {
  for (const r of [
    "Sama sama Ka Budi, semoga lekas membaik ya 🙏", "Sesi Ka Budi tadi jam 15.00 dengan Fisio Dila ya",
    "Sama sama kak. Sampai ketemu di sesi berikutnya ya", "Sama sama, sampai ketemu lagi ya kak",
    "Hari ini masih ada jam 19.00 kak, berkenan kami jadwalkan?", "Paketnya sisa 3 sesi ya kak", "Baik kak, kami tunggu kabarnya ya",
  ]) assert.equal(cek(r, selesai, "17:00"), null, r);
});

t("sebelum sesi tetap boleh, termasuk menyebut jamnya", () => {
  assert.equal(cek(ASLI, [S("15:00", "12:00")], "12:00"), null);
  assert.equal(cek("Terima kasih atas konfirmasinya ya 🙏 Kami tunggu kedatangannya nanti jam 15.00.", [S("15:00", "08:00")], "08:00"), null);
});

t("selama sesi", () => {
  assert.ok(cek(ASLI, [S("15:00", "15:40", "14:59")], "15:40"), "pasien sudah di klinik");
  const telat = [S("15:00", "15:10")];
  assert.equal(cek("Baik kak, hati-hati di jalan. Kami tunggu kedatangannya ya 🙏", telat, "15:10", { lastBody: "otw kak" }), null);
  assert.equal(cek("Baik kak, jadwal jam 15.00 tetap kami catat, kami tunggu kedatangannya", telat, "15:10", { lastBody: "kena macet" }), null);
  assert.ok(cek("Sampai ketemu nanti jam 15.00 ya", telat, "15:10"));
});

t("sesi lewat, masih ada jadwal lain", () => {
  const dua = [...selesai, S("19:00", "17:00")];
  assert.equal(cek("Sama sama kak, sampai ketemu nanti jam 19.00 ya", dua, "17:00"), null);
  assert.ok(cek(ASLI, dua, "17:00"), "jam yang salah tetap tertangkap");
  const besok = [...selesai, S("15:00", "17:00", undefined, undefined, 28)];
  assert.equal(cek("Sama sama Ka Budi, sampai ketemu Senin jam 15.00 ya 🙏", besok, "17:00"), null, "jam sama, hari lain");
  assert.equal(cek("Sama sama kak, sampai ketemu ya", besok, "17:00"), null);
});

t("jam hari lain tidak pernah ditahan", () => {
  for (const r of [
    "Baik kak, besok jam 15.00 kami tunggu kedatangannya", "Untuk Minggu 27 Desember masih kosong jam 15.00. Berkenan kami jadwalkan di situ?",
    "Sudah kami pindahkan ke Selasa jam 15.00 ya, sampai ketemu", "Jadwal tanggal 2 Januari jam 15.00 sudah tercatat",
    "Sabtu depan jam 15.00 sudah tercatat ya kak",
  ]) assert.equal(cek(r, selesai, "17:00"), null, r);
  assert.ok(cek("Jadwal Sabtu, 26 Desember jam 15.00 sudah tercatat ya", selesai, "17:00"));
});

t("tidak hadir: jadwal pengganti dan yang masih di jalan tetap jalan", () => {
  const lewat = [S("13:30", "15:10")];
  assert.equal(cek("Baik kak, jadwal jam 13.30 tadi sudah lewat. Mau kami carikan jam lain hari ini?", lewat, "15:10"), null);
  assert.equal(cek("Baik kak, kami tunggu kedatangannya ya", lewat, "15:10", { lastBody: "sudah dekat kak" }), null);
  assert.ok(cek("Baik kak, kami tunggu kedatangannya ya", lewat, "15:10", { lastBody: "baik kak" }));
});

const tr = (...b: string[]) => b.join("\n");
t("PDF laporan di riwayat jadi bukti terapi selesai, kwitansi tidak", () => {
  const lap = tr("[2026-12-26 20:40] " + LABEL_DOKUMEN + ": " + teksLaporan, "[2026-12-27 06:10] Pasien: makasih kak");
  const kwi = tr("[2026-12-26 20:40] " + LABEL_DOKUMEN + ": " + teksKwitansi, "[2026-12-27 06:10] Pasien: makasih kak");
  assert.equal(menanggapiLaporan(lap), true);
  assert.equal(menanggapiLaporan(kwi), false);
  assert.equal(menanggapiLaporan(lap + "\n[2026-12-27 06:12] Klinik: ada yang bisa dibantu?"), false);
  const r = "Sama sama kak, sampai ketemu nanti ya";
  assert.ok(sesiLewatDisebut({ reply: r, sesi: [], kini: W("06:12", 27), transcript: lap }));
  assert.equal(sesiLewatDisebut({ reply: r, sesi: [], kini: W("06:12", 27), transcript: kwi }), null);
  assert.equal(sesiLewatDisebut({ reply: r, sesi: [], kini: W("06:12", 27) }), null, "tanpa bukti apa pun");
});

t("jaring terakhir: bagian yang keliru dibuang, pasien tetap dibalas", () => {
  const b = (reply: string) => buangSesiLewat({ reply, sesi: selesai, kini: W("17:00") });
  assert.equal(b(ASLI), "Sama sama Ka Budi.");
  assert.equal(b("Sama sama Ka Contoh 🙏 Sampai ketemu di sesi nanti ya."), "Sama sama Ka Contoh 🙏");
  assert.equal(b("Sama sama kak, sampai ketemu nanti jam 15.00 ya"), "Sama sama kak");
  assert.equal(b("Kami tunggu kedatangannya jam 15.00 ya"), "");
  assert.equal(b("Sama sama kak, semoga lekas membaik"), "Sama sama kak, semoga lekas membaik");
});

console.log(`\n${n} uji lulus`);
