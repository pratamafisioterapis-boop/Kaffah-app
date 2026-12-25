// Uji pengaman balasan agent WA (supabase/functions/_shared/wa_pengaman.ts dan ai_model.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-pengaman.ts
// Kasus mengikuti pola chat nyata 12-26 Des 2026, tanpa nama atau nomor pasien.
import assert from "node:assert/strict";
import { hanyaHaiku, MODEL_HAIKU } from "../supabase/functions/_shared/ai_model.ts";
import {
  balasanHomecareLama, barisChat, hariTanggalSalah, kutipanTakDikenal, masihBertanya, mintaJadwalBaru, needsResponse, pasienHomecareLama, periksaBalasan, perluDijawab, pesanPenutup, pilihRumah,
  tahanSerahTerima, tempatBelumJelas,
} from "../supabase/functions/_shared/wa_pengaman.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };
const chat = (...b: [string, string][]) => b.map(([s, x], i) => `[2026-12-2${Math.min(i, 5)} 09:0${i}] ${s === "P" ? "Pasien" : "Klinik"}: ${x}`).join("\n");

t("secret berisi Sonnet diabaikan, Haiku dipakai", () => {
  assert.equal(hanyaHaiku("claude-sonnet-5-5"), MODEL_HAIKU);
  assert.equal(hanyaHaiku(""), MODEL_HAIKU);
  assert.equal(hanyaHaiku(null), MODEL_HAIKU);
  assert.equal(hanyaHaiku("claude-haiku-4-5"), "claude-haiku-4-5");
});

t("penutup tidak dipaksa dijawab", () => {
  for (const x of ["okee min", "Baikk", "Siapp kak", "Sama2🙏", "okey kak baik kak", "Oke noted kak", "🙏", "Aamiin", "Ok,sama2"]) {
    assert.equal(pesanPenutup(x), true, x);
    assert.equal(perluDijawab(x, chat(["K", "Ada yang bisa kami bantu?"], ["P", x])), "tidak", x);
  }
  assert.equal(needsResponse("okee min paham"), false);
  assert.equal(needsResponse("iya bukan saya kak"), false);
});

t("pertanyaan tanpa tanda tanya dan jawaban atas pertanyaan klinik diperiksa ulang", () => {
  const tanyaNama = "Boleh dibantu nama lengkapnya kak?";
  assert.equal(perluDijawab("mlam mba, yg semalam saya itu diagnosanya apa aj yaa", chat(["K", "Semoga lekas pulih"], ["P", "x"])), "mungkin");
  assert.equal(perluDijawab("Apa bisa dipakai kak untuk anak", chat(["K", "Ini vouchernya"], ["P", "x"])), "mungkin");
  assert.equal(perluDijawab("Budi Santoso Wijaya", chat(["K", tanyaNama], ["P", "Budi Santoso Wijaya"])), "mungkin");
  assert.equal(perluDijawab("saya otw kak", chat(["K", tanyaNama], ["P", "x"])), "tidak");
  assert.equal(perluDijawab("jam 5 bisa kak", ""), "wajib");
});

t("serah-terima soal jadwal ditahan sekali", () => {
  const f = (msg: string, reason: string, extra = {}) => tahanSerahTerima({ reason, lastBody: msg, transcript: chat(["K", "Selamat pagi"], ["P", msg]), ...extra });
  assert.ok(f("hari ini buka kah kak", "Maksud pasien belum jelas"));
  assert.ok(f("Boleh di selasa depan", "tidak jelas apakah besok atau minggu depannya"));
  assert.ok(f("Apakah ada jadwal pagi dalam waktu dekat?", "Nomor belum terdaftar. Riwayat chat berisi layanan home care, kwitansi, resume medis"));
  assert.ok(f("Sebentar ya mba. Belum bisa saya pastikan", "placeholder"));
  assert.ok(f("Mbak mau info untuk fisio?", "Maksudnya belum jelas"));
});

t("penutup tidak perlu diserahkan", () => {
  for (const x of ["ok baik… nanti saya kabri kembali ya kak", "Baik kak"]) assert.ok(tahanSerahTerima({ reason: "Home care untuk pasien stroke, alamat belum ada", lastBody: x, transcript: chat(["K", "Boleh dikirim alamatnya kak"], ["P", x]) }), x);
});

t("kasus bagian admin langsung diserahkan", () => {
  const f = (msg: string, reason: string, extra = {}) => tahanSerahTerima({ reason, lastBody: msg, transcript: chat(["K", "Selamat pagi"], ["P", msg]), ...extra });
  assert.equal(f("Boleh minta kwitansinya", "minta kwitansi"), null);
  assert.equal(f("potongan ya min?", "maksud belum jelas, soal reward referral"), null);
  assert.equal(f("jam 14.30 bisa?", "slot kurang dari 30 menit lagi"), null);
  assert.equal(f("dada saya sakit sekali", "darurat, nyeri dada", { priority: "high" }), null);
  assert.equal(f("Mau kak. Yg jam 15 yaa", "Nomor ini 2 pasien, tidak menyebut nama", { identitasDiam: true }), null);
  assert.equal(f("Hometerapi ada kak", "menanyakan home care"), null);
  assert.equal(f("mama saya sdh selesai kah kak", "tanya status sesi, belum jelas pasien"), null);
});

t("home care lama lalu tanya jadwal: ditanya tempatnya, atau dicekkan bila pasien lama", () => {
  const tanya = "Apakah ada jadwal pagi dalam waktu dekat?";
  const lama = chat(["K", "untuk homecarenya bisa di hari minggu pagi jam 09.00 pak"], ["P", "Baik"], ["K", "Permisi pak, terapi bapak sudah selesai yaa"], ["P", tanya]);
  assert.equal(tempatBelumJelas(lama, tanya), true);
  assert.equal(pasienHomecareLama(lama, tanya), true);
  const b = balasanHomecareLama(lama, tanya);
  assert.match(b, /^Baik pak, kami bantu cekkan dulu jadwal paginya ke terapisnya/);
  assert.doesNotMatch(b, /tersedia|\d/);
  const baru = chat(["P", "bisa datang ke rumah kak?"], ["K", "Boleh tahu keluhannya?"], ["P", tanya]);
  assert.equal(tempatBelumJelas(baru, tanya), true);
  assert.equal(pasienHomecareLama(baru, tanya), false);
  assert.equal(tempatBelumJelas(chat(["P", "bisa homecare?"], ["P", "kalau di klinik gimana"], ["K", "bisa"], ["P", tanya]), tanya), false);
  assert.equal(tempatBelumJelas(chat(["K", "halo"], ["P", tanya]), tanya), false);
  const q = chat(["K", "Mau terapi di klinik atau di rumah, Pak?"], ["P", "rumah aja"]);
  assert.equal(pilihRumah(q, "rumah aja"), true);
  assert.equal(pilihRumah(q, "di klinik aja"), false);
  assert.equal(pilihRumah(chat(["K", "Sore masih ada kak"], ["P", "Dirmh saja"]), "Dirmh saja"), true);
});

const cek = (reply: string, o: Partial<Parameters<typeof periksaBalasan>[0]> = {}) =>
  periksaBalasan({ reply, transcript: chat(["P", "halo"]), lastBody: "halo", sumber: "", pengetahuan: "Tarif Rp200.000, paket 530rb", aksi: [], ...o })?.jenis ?? null;

t("klaim tanpa alat ditahan", () => {
  assert.equal(cek("Baik kak, sudah kami jadwalkan ya"), "klaim_tanpa_aksi");
  assert.equal(cek("Baik kak, sudah kami jadwalkan ya", { aksi: ["create_booking"] }), null);
  assert.equal(cek("baik kak, jadwalnya sudah kami batalkan ya"), "klaim_tanpa_aksi");
  const tb = 'JADWAL TERBOOKING & PAKET untuk nomor ini: {"appointments":[{"start":"2026-12-23T17:00:00"}]}';
  assert.equal(cek("Jadwalnya sudah kami pindahkan ke jam 17.00 ya kak", { sumber: tb }), null);
  assert.equal(cek("Jadwalnya sudah kami pindahkan ke jam 19.00 ya kak", { sumber: tb }), "klaim_tanpa_aksi");
  assert.equal(cek("baik kak, jadwalnya sudah kami batalkan ya", { aksi: ["cancel_booking"] }), null);
  assert.equal(cek("Kalau kakak sudah booking, datang 10 menit sebelumnya ya"), null);
});

t("jam dan harga harus ada di data", () => {
  assert.equal(cek("Masih kosong jam 15.30 kak", { sumber: '"times":["10:30"]' }), "jam_tidak_ada_di_data");
  assert.equal(cek("Masih kosong jam 10.30 kak", { sumber: '"times":["10:30"]' }), null);
  assert.equal(cek("Tarifnya Rp250.000 kak"), "harga_tidak_ada_di_data");
  assert.equal(cek("Tarifnya Rp200.000, paket 3 sesi Rp530.000 kak"), null);
});

t("nama tidak ditanya ulang, janji tidak menggantung", () => {
  const tr = chat(["K", "Boleh dibantu nama lengkapnya kak?"], ["P", "Budi Santoso"]);
  assert.equal(cek("Boleh dibantu nama lengkapnya kak?", { transcript: tr }), "nama_ditanya_ulang");
  assert.equal(cek("Boleh dibantu nama lengkapnya kak?"), null);
  assert.equal(cek("Baik kak, kami cek dulu ya"), "janji_tanpa_tindak_lanjut");
  assert.equal(cek("Baik kak, kami sampaikan ke admin ya"), "janji_tanpa_tindak_lanjut");
  assert.equal(cek("Baik kak, kami tanyakan dulu ke Fisio ya", { aksi: ["notify_therapist"] }), null);
});

t("hari harus cocok dengan tanggalnya", () => {
  const kini = new Date("2026-12-24T12:35:00Z");
  assert.equal(hariTanggalSalah("Untuk besok, Kamis 25 Desember, kami libur", kini)?.benar, "Jumat, 25 Desember");
  assert.equal(hariTanggalSalah("Jumat, 25 Desember 2026 dan Jumat, 1 Januari 2027, buka Sabtu 2 Januari", kini), null);
  assert.equal(hariTanggalSalah("Sabtu 26 Des jam 10.00", kini), null);
  assert.equal(cek("Untuk besok, Kamis 25 Desember, kami libur kak", { kini }), "hari_tanggal_salah");
});

t("bertanya belum berarti setuju", () => {
  const f = (x: string) => masihBertanya(chat(["K", "Untuk hari ini yang kosong jam 14.30 dan 19.00"], ["P", x]), x);
  assert.equal(f("Jam 19.00 mbak bisanya aku, bisakah?"), true);
  assert.equal(f("jam 10 masih ada kak?"), true);
  assert.equal(f("besok pagi ada yang kosong?"), true);
  for (const x of ["boleh kak jam 10", "jam 19.00 aja ya kak", "ok jam 15 kak", "Budi Santoso", "tolong jadwalkan jam 9 bisa?", "saya ambil yang jam 10, bisa?"]) assert.equal(f(x), false, x);
});

t("balasan atas pesan yang tidak terlihat tidak ditebak", () => {
  const x = "Apa bisa dipakai kak untuk anak";
  const k = chat(["P", `(membalas sebuah pesan klinik sebelumnya) ${x}`]);
  assert.equal(kutipanTakDikenal(k, x), true);
  assert.equal(tahanSerahTerima({ reason: "maksud belum jelas", lastBody: x, transcript: k }), null);
  assert.equal(kutipanTakDikenal(chat(["K", "Ada promo"], ["P", x]), x), false);
});

t("home care lama: hanya permintaan jadwal baru", () => {
  for (const x of ["Apakah ada jadwal pagi dalam waktu dekat?", "kapan bisa lanjut terapi kak", "besok bisa kak?", "mau terapi lagi", "Sabtu pagi pak", "Pagi kak, besok jam 9"]) assert.equal(mintaJadwalBaru(x), true, x);
  for (const x of ["besok jadi jam berapa kak", "jadwalnya bisa diundur?", "terima kasih", "saya tidak bisa besok", "Selamat pagi kak", "baik, sampai besok terima kasih"]) assert.equal(mintaJadwalBaru(x), false, x);
});

t("transkrip berbaris dibaca utuh", () => {
  assert.deepEqual(barisChat("[2026-12-26 09:00] Klinik (template otomatis): a\nb\n[2026-12-26 09:01] Pasien: c").map((x) => [x.siapa, x.teks]), [["klinik", "a\nb"], ["pasien", "c"]]);
});
console.log(`${n} uji lulus`);
