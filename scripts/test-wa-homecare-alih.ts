// Uji arah pesan pasien yang permintaan home care-nya masih berjalan (supabase/functions/_shared/wa_homecare_alih.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-homecare-alih.ts
// Nama dan alamat di sini fiktif; kasus mengikuti chat nyata 21 sampai 26 Des 2026.
import assert from "node:assert/strict";
import { arahPesan, kembaliHomecare, masihBerlaku, pasienPilihKlinik, petunjukKlinik, petunjukTanyaHomecare, sebutBiayaHomecareBaru, sistemBacaan, soalBacaan, tahapAsal, tanpaKutipan, tempatTerakhir, type Bacaan } from "../supabase/functions/_shared/wa_homecare_alih.ts";
import { pesanBelumDibalas } from "../supabase/functions/_shared/wa_pengaman.ts";

let n = 0;
const t = (nama: string, f: () => void) => { f(); n++; console.log("ok -", nama); };
const H = "2026-12-26";
const chat = (...b: [string, "P" | "K", string][]) => b.map(([jam, s, x]) => `[${jam.length > 5 ? jam : `${H} ${jam}`}] ${s === "P" ? "Pasien" : "Klinik"}: ${x}`).join("\n");
const arah = (tr: string, baca: Bacaan | null) => arahPesan(tr, pesanBelumDibalas(tr), baca);

const SETUJU = "Untuk kondisi pasien yang kakak sampaikan, kami bisa melayani home care ke alamat tersebut ya kak 😊\n\nBiayanya Rp300.000 per sesi, sudah termasuk pemeriksaan fisik, konsultasi, terapi, dan biaya perjalanan ke lokasi.\n\nKakak berkenan dijadwalkan di hari dan jam berapa? Agar bisa kami cek ketersediaan jadwal terapisnya 🙏";
const SETUJU_LAMA = "Baik kak, untuk home care-nya bisa kami bantu lagi ya 😊 Kakak berkenan dijadwalkan di hari dan jam berapa? Agar bisa kami cocokkan dengan jadwal terapisnya 🙏";
const awal: [string, "P" | "K", string][] = [["19:31", "P", "Saya ingin reservasi layanan fisioterapi homecare."], ["19:39", "P", "Jalan melati rt 1 no 2"], ["19:42", "K", SETUJU]];
const PINDAH = chat(...awal, ["19:45", "P", "Ok klo kita yg datang ke klinik nya min"], ["19:45", "P", "Ada daftar buayanya"], ["19:45", "P", "Biayanya"]);
const HARGA_KLINIK = "Bisa kak, kalau datang ke klinik biayanya Rp200.000 per sesi, sudah termasuk konsultasi, pemeriksaan, dan terapinya 😊\n\nKakak mau dijadwalkan di hari apa?";

t("tiga pesan beruntun dibaca bersama, bukan hanya 'Biayanya'", () => {
  assert.equal(pesanBelumDibalas(PINDAH), "Ok klo kita yg datang ke klinik nya min\nAda daftar buayanya\nBiayanya");
  assert.equal(arah(PINDAH, { tempat: "klinik", jelas: false, isi: "tanya" }), "klinik");
});
t("pindah ke klinik tetap dikenali walau bacaan model gagal atau keliru", () => {
  assert.equal(arah(PINDAH, null), "klinik");
  assert.equal(arah(PINDAH, { tempat: "rumah", jelas: false, isi: "tanya" }), "klinik");
});
t("sesudah dijawab harga klinik (juga oleh admin), hari atau jam saja berarti jadwal klinik", () => {
  for (const x of ["Besok sore", "Senin jam 4", "jam 10 pagi bisa?", "Besok kak"]) {
    const tr = `${PINDAH}\n${chat(["19:49", "K", HARGA_KLINIK], ["19:55", "P", x])}`;
    assert.equal(arah(tr, { tempat: "klinik", jelas: true, isi: "jadwal" }), "klinik", x);
    assert.equal(arah(tr, { tempat: "rumah", jelas: true, isi: "jadwal" }), "klinik", `${x} (model keliru)`);
    assert.equal(arah(tr, null), "klinik", `${x} (model gagal)`);
  }
});
t("sesudah pindah, pasien memilih home care lagi", () => {
  const tr = `${PINDAH}\n${chat(["19:49", "K", HARGA_KLINIK], ["19:55", "P", "Yang home care aja kak, besok jam 4"])}`;
  assert.equal(arah(tr, { tempat: "rumah", jelas: true, tanggal: "2026-12-27", jam: "16:00", isi: "jadwal" }), "jadwal");
  assert.equal(kembaliHomecare(tr, pesanBelumDibalas(tr), { tempat: "rumah" }), true);
  const rumah = `${PINDAH}\n${chat(["19:49", "K", HARGA_KLINIK], ["19:55", "P", "Dirumah aja deh kak"])}`;
  assert.equal(kembaliHomecare(rumah, pesanBelumDibalas(rumah), null), true);
  const tanya = `${PINDAH}\n${chat(["19:49", "K", HARGA_KLINIK], ["19:55", "P", "Besok jam 4 ya kak"])}`;
  assert.equal(kembaliHomecare(tanya, pesanBelumDibalas(tanya), { tempat: "rumah" }), false);
  const banding = `${PINDAH}\n${chat(["19:49", "K", HARGA_KLINIK], ["19:55", "P", "Kalau home care tadi 300 ya, jadi ke klinik aja"])}`;
  assert.equal(kembaliHomecare(banding, pesanBelumDibalas(banding), { tempat: "klinik" }), false);
});
t("hari/jam home care biasa tetap ke Telegram", () => {
  for (const x of ["Besok sore kak", "Senin jam 4", "Hari selasa jam 9 pagi ya"]) {
    assert.equal(arah(chat(...awal, ["19:45", "P", x]), { tempat: "rumah", jelas: true, isi: "jadwal" }), "jadwal", x);
    // Salah baca model tidak boleh membuat jadwal home care dibooking di klinik.
    assert.equal(arah(chat(...awal, ["19:45", "P", x]), { tempat: "klinik", jelas: true, isi: "jadwal" }), "jadwal", `${x} (model keliru)`);
  }
  assert.equal(arah(chat(["16:48", "P", "mau terapi homecare hari senin"], ["16:54", "K", SETUJU_LAMA], ["17:10", "P", "Senin"], ["17:10", "P", "jam 9 bisa?"]), { tempat: "rumah", jelas: true, isi: "jadwal" }), "jadwal");
});
t("tidak bisa ke klinik bukan pindah ke klinik", () => {
  for (const x of ["Pasiennya belum bisa ke klinik kak, besok jam 4 ya", "Susah kalau ke klinik kak, besok jam 4", "Ibu saya ga bisa datang ke klinik, Senin pagi saja"]) {
    const tr = chat(...awal, ["19:45", "P", x]);
    assert.equal(pasienPilihKlinik(tr), false, x);
    assert.equal(arah(tr, { tempat: "klinik", jelas: true, isi: "jadwal" }), "jadwal", x);
  }
});
t("batal home care lalu ke klinik", () => {
  const tr = chat(...awal, ["19:45", "P", "Ga jadi home care kak, ke klinik aja"]);
  assert.equal(arah(tr, { tempat: "klinik", jelas: false, isi: "tanya" }), "klinik");
});
t("pertanyaan lain dijawab agent, penutup tetap diam", () => {
  assert.equal(arah(chat(...awal, ["19:45", "P", "Bisa bayar transfer kak?"]), { tempat: "", jelas: false, isi: "tanya" }), "jawab");
  assert.equal(arah(chat(...awal, ["19:45", "P", "Boleh share metode terapi dan price list?"]), { tempat: "", jelas: false, isi: "tanya" }), "jawab");
  assert.equal(arah(chat(...awal, ["19:45", "P", "Oke kak nanti saya kabari"]), { tempat: "", jelas: false, isi: "lain" }), "diam");
  assert.equal(arah(chat(...awal, ["19:45", "P", "Terapisnya sampai jam berapa kak"]), { tempat: "rumah", jelas: false, isi: "jadwal" }), "diam");
  assert.equal(arah(chat(...awal, ["19:45", "P", "hmm"]), null), "diam");
});
t("admin hanya menawarkan jadwal klinik dan pasien setuju", () => {
  const tr = chat(["15:28", "P", "Ga bisa ke rmh kak? pinggang aku sakit"], ["15:32", "K", "mohon maaf kak, hari ini jadwal Homecare kami sudah full booking, hanya tersisa jadwal kosong di klinik kami saja kak"], ["15:32", "P", "Ok. Jam 5 yaa."]);
  assert.equal(arah(tr, { tempat: "klinik", jelas: true, jam: "17:00", isi: "jadwal" }), "klinik");
  assert.equal(arah(tr, { tempat: "rumah", jelas: true, jam: "17:00", isi: "jadwal" }), "jadwal");
});
t("dua urusan sekaligus: pasien klinik berbeda dengan pasien home care", () => {
  const tr = chat(["14:46", "K", "Boleh kami minta alamat lengkap tempat kunjungannya kak?"], ["14:48", "P", "utk terapi di kaffah apa ada terapis wanitanya ya kak"], ["14:48", "P", "utk nyeri pergelangan tangan"], ["14:48", "P", "kl yg homecare td berbeda pasien"]);
  assert.equal(arah(tr, { tempat: "klinik", jelas: false, isi: "tanya" }), "klinik");
});
t("'ke tempat terapi' dan 'kami yang datang' juga berarti ke klinik; klinik gigi tidak", () => {
  assert.equal(pasienPilihKlinik(chat(...awal, ["19:45", "P", "Kl ke tmpt terapi bisa kak?"])), true);
  assert.equal(pasienPilihKlinik(chat(...awal, ["19:45", "P", "kalau kami yang datang berapa kak"])), true);
  assert.equal(pasienPilihKlinik(chat(...awal, ["19:45", "P", "besok jam 4 ya, paginya saya ke klinik gigi"])), false);
  assert.equal(pasienPilihKlinik(chat(...awal, ["19:45", "P", "terapis yang datang laki-laki kak?"])), false);
});
t("menjawab pertanyaan 'di klinik atau di rumah?'", () => {
  const q: [string, "P" | "K", string] = ["10:00", "K", "Untuk jadwal paginya, mau terapi di klinik atau di rumah seperti sebelumnya, Pak?"];
  assert.equal(tempatTerakhir(chat(q, ["10:05", "P", "klinik kak"])).tempat, "klinik");
  assert.equal(tempatTerakhir(chat(q, ["10:05", "P", "rumah kak"])).tempat, "rumah");
});
t("kutipan pesan klinik bukan maksud pasien", () => {
  const x = '(membalas pesan: "Untuk home care (terapi di rumah) biayanya Rp300.000 ya kak") kalau ke klinik berapa?';
  assert.equal(tanpaKutipan(x), "kalau ke klinik berapa?");
  assert.equal(tanpaKutipan("(membalas sebuah pesan klinik sebelumnya) Ok. Jam 5"), "Ok. Jam 5");
  assert.equal(pasienPilihKlinik(chat(...awal, ["19:45", "P", x])), true);
  assert.equal(pasienPilihKlinik(chat(["10:00", "P", '(membalas pesan: "silakan datang ke klinik kak") baik kak'])), false);
});
t("obrolan klinik yang sudah lewat beberapa hari tidak ikut menentukan", () => {
  assert.equal(pasienPilihKlinik(chat(["2026-12-10 09:00", "P", "saya mau ke klinik kak"], ["19:45", "P", "besok lanjut terapi ya"])), false);
});
t("home care yang dibahas klinik sesudahnya membatalkan topik klinik", () => {
  assert.equal(pasienPilihKlinik(chat(["10:00", "P", "kalau ke klinik bisa?"], ["11:00", "K", SETUJU], ["11:05", "P", "besok jam 4"])), false);
});
t("tahap asal dan masa berlaku permintaan", () => {
  const kini = Date.parse("2026-12-26T12:00:00Z");
  const r = (stage: string, updated_at: string, error: string | null = null) => ({ stage, updated_at, error });
  assert.equal(tahapAsal(r("cancelled", "", "pindah_klinik:schedule_requested")), "schedule_requested");
  assert.equal(tahapAsal(r("cancelled", "")), null);
  assert.equal(tahapAsal(r("approved", "", "pindah_klinik:approved")), null);
  assert.equal(masihBerlaku(r("waiting_approval", "2026-12-23T11:00:00Z"), kini), true);
  assert.equal(masihBerlaku(r("waiting_approval", "2026-12-11T11:00:00Z"), kini), false);
  assert.equal(masihBerlaku(r("schedule_requested", "2026-12-23T11:00:00Z"), kini), true);
  assert.equal(masihBerlaku(r("schedule_requested", "2026-12-01T11:00:00Z"), kini), false);
  assert.equal(masihBerlaku(r("cancelled", "2026-12-18T11:00:00Z", "pindah_klinik:approved"), kini), false);
});
t("arahan agent: tidak menjanjikan home care dan tidak menyebut biayanya sebelum disetujui", () => {
  assert.match(petunjukKlinik("a\nb"), /"a \/ b"/);
  assert.match(petunjukTanyaHomecare("waiting_approval", "x"), /BELUM disetujui/);
  assert.doesNotMatch(petunjukTanyaHomecare("schedule_requested", "x"), /BELUM disetujui/);
  assert.equal(sebutBiayaHomecareBaru("Untuk home care Rp300.000 kak", chat(["16:54", "K", SETUJU_LAMA])), true);
  assert.equal(sebutBiayaHomecareBaru("Untuk home care Rp300.000 kak", chat(["19:42", "K", SETUJU])), false);
  assert.equal(sebutBiayaHomecareBaru("Di klinik Rp200.000 kak", chat(["16:54", "K", SETUJU_LAMA])), false);
});
t("soal untuk pembaca memuat semua pesan yang belum dibalas dan tahapnya", () => {
  const s = soalBacaan(PINDAH, pesanBelumDibalas(PINDAH));
  assert.match(s, /PESAN BELUM DIBALAS:\nOk klo kita[\s\S]*Biayanya$/);
  assert.match(sistemBacaan("schedule_requested", H), /Hari ini 2026-12-26[\s\S]*menanyakan hari serta jam/);
});
console.log(`\n${n} uji lulus`);
