// Uji hubungan keluarga yang disebut di chat (supabase/functions/_shared/wa_hubungan.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-hubungan.ts
// Nama di sini fiktif; bentuk kasus mengikuti chat nyata.
import assert from "node:assert/strict";
import { cocokHubungan, hubunganDariChat, pengirimPasti, sebutanHubungan, type Calon } from "../supabase/functions/_shared/wa_hubungan.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };
const NOW = Date.parse("2026-12-26T12:00:00Z");
const p = (id: string, full_name: string, lahir: string | null, gender: string | null, x: Partial<Calon> = {}): Calon =>
  ({ id, full_name, nickname: null, birth_date: lahir, gender, asal: "nomor", phone_owner_relation: "sendiri", ...x });
const CICI = p("c", "Cici Amalia Hasan", "2001-05-01", "Perempuan");
const NENEK = p("n", "Rohana", "1939-01-01", "Perempuan");
const run = (bodies: string[], pts: Calon[], profil: string, x: { calon?: Calon[]; sudahAda?: Map<string, string> } = {}) =>
  hubunganDariChat({
    pesan: bodies.map((body, i) => ({ at: NOW - (bodies.length - i) * 60000, body })), namaProfil: profil,
    diNomor: pts, calon: x.calon || pts, sudahAda: x.sudahAda, now: NOW,
  });
const catat = (r: ReturnType<typeof run>) => r.flatMap((k) => k.catat ? [`${k.pengirim.id}>${k.hubungan}>${k.calon.id}`] : []);
const kata = (s: string) => sebutanHubungan(s).map((x) => x.hubungan).join();

t("kasus nyata: nenek di nomor yang sama, disebut di pertanyaan soal portal", () => {
  assert.deepEqual(catat(run(["untuk yang pasien rohana nggak ada report nya kah kak?", "Ohh itu nomor bapak saya", "Saya coba masukin tanggal lahir nenek saya tapi nggak bisa"], [CICI, NENEK], "Cici Amalia Hasan")), ["c>nenek>n"]);
});
t("tanpa nama pun cukup bila umur dan jenis kelamin tepat satu yang cocok", () => {
  const r = run(["tanggal lahir nenek saya salah"], [CICI, NENEK], "Cici");
  assert.deepEqual(catat(r), ["c>nenek>n"]);
  assert.equal(r[0].catat && r[0].dasar, "umur");
});
t("sapaan ke staf bukan hubungan", () => {
  for (const s of ["Ibu saya mau tanya jadwal", "pagi bapak saya mau daftar", "siap kak saya kesana", "Ibu, saya telat", "kakak saya booking jam 3 ya", "Baik ibu saya tunggu", "terima kasih bapak saya sudah transfer"]) assert.equal(kata(s), "", s);
});
t("ingkaran, sebutan berantai, almarhum, dan pesan terusan tidak dihitung", () => {
  for (const s of ["Ini saya yg mau terapi kak, bukan mama saya", "bukan untuk nenek saya", "nenek saya bukan pasien", "Bu titik sepupu suami saya", "teman anak saya", "ini adik dari suami saya", "buat almarhum papa saya", "[23/11, 19.21] Nisa: suami saya sakit"]) assert.equal(kata(s), "", s);
});
t("bentuk kata milik", () => {
  assert.equal(kata("buat suamiku jam 3"), "suami");
  assert.equal(kata("paket bagi dua sama ibu saya"), "ibu");
  assert.equal(kata("sy mau terapi sama anak sy"), "anak");
  assert.equal(kata("yg pakai mertua saya"), "mertua");
  assert.equal(kata("ibu mertua saya"), "mertua");
  assert.equal(kata("bukan saya, tapi istri saya"), "istri");
});
t("pengirim: profil harus cocok tepat satu pasien", () => {
  assert.equal(pengirimPasti([CICI, NENEK], "Cici Amalia", NOW)?.id, "c");
  assert.equal(pengirimPasti([CICI, NENEK], "🌸🌸", NOW), null);
  assert.equal(pengirimPasti([CICI], "Budi", NOW), null);
  assert.equal(pengirimPasti([p("a", "Adit Pratama", "1980-01-01", "Laki-laki")], "Dewi Pratama", NOW), null);
  assert.equal(pengirimPasti([p("s", "Siti Khadijah", "1980-01-01", "Perempuan")], "Siti", NOW), null);
});
t("profil orang tua atau nomor milik anak-anak bukan pengirim", () => {
  const anak = p("k", "Raha Putri", "2018-01-01", "Perempuan");
  assert.equal(pengirimPasti([anak], "Mama Raha", NOW), null);
  assert.equal(pengirimPasti([anak], "Raha", NOW), null);
  assert.equal(pengirimPasti([p("r", "Raha Putri", "1998-01-01", "Perempuan")], "Bunda Raha", NOW), null);
});
t("pemilik nomor dari data pasien", () => {
  const ibu = p("i", "Tuti", "1958-01-01", "Perempuan", { phone_owner_name: "Hairil Anam", phone_owner_relation: "anak" });
  const anak = p("h", "Hairil Anam", "1978-01-01", "Laki-laki", { phone_owner_name: "Hairil Anam" });
  assert.deepEqual(catat(run(["Untuk ibu Tuti. Mama saya"], [ibu, anak], "~")), ["h>ibu>i"]);
  assert.equal(run(["Mama saya sakit"], [ibu], "Hairil")[0].catat, false); // pemilik nomor bukan pasien
});
t("dua orang sama-sama cocok = tidak dicatat, kecuali namanya disebut", () => {
  const a = p("1", "Bagas", "2015-01-01", "Laki-laki"), b = p("2", "Citra", "2018-01-01", "Perempuan"), m = p("m", "Wulan", "1985-01-01", "Perempuan");
  assert.deepEqual(catat(run(["anak saya jadi jam 3 ya"], [a, b, m], "Wulan")), []);
  assert.deepEqual(catat(run(["anak saya Citra jadi jam 3 ya"], [a, b, m], "Wulan")), ["m>anak>2"]);
  assert.deepEqual(catat(run(["anak saya Citra dan Bagas"], [a, b, m], "Wulan")), []);
});
t("menulis nama orang yang belum terdaftar = tidak dicatat", () => {
  const mertua = p("x", "Marni", "1960-01-01", "Perempuan"), m = p("m", "Wulan", "1985-01-01", "Perempuan");
  assert.deepEqual(catat(run(["mau daftar untuk mama saya", "an. Sulastri"], [mertua, m], "Wulan")), []);
  assert.deepEqual(catat(run(["mama saya kontrol besok"], [mertua, m], "Wulan")), ["m>ibu>x"]);
});
t("hubungan longgar harus disebut namanya", () => {
  const k = p("k", "Marni", "1980-01-01", "Perempuan"), m = p("m", "Wulan", "1985-01-01", "Perempuan");
  assert.deepEqual(catat(run(["sama kakak saya ya"], [k, m], "Wulan")), []);
  assert.deepEqual(catat(run(["sama kakak saya ya, Marni"], [k, m], "Wulan")), ["m>kakak>k"]);
});
t("nomor lain yang hanya terhubung lewat rujukan harus disebut namanya", () => {
  const i = p("i", "Marni", "1960-01-01", "Perempuan", { asal: "rujukan" }), m = p("m", "Wulan", "1985-01-01", "Perempuan");
  assert.deepEqual(catat(run(["mama saya kontrol besok"], [m], "Wulan", { calon: [m, i] })), []);
  assert.deepEqual(catat(run(["mama saya Marni kontrol besok"], [m], "Wulan", { calon: [m, i] })), ["m>ibu>i"]);
});
t("umur atau jenis kelamin tidak cocok, atau kosong", () => {
  const m = p("m", "Wulan", "1985-01-01", "Perempuan");
  assert.equal(cocokHubungan("suami", p("s", "Sari", "1984-01-01", "Perempuan"), m, NOW), "tidak");
  assert.equal(cocokHubungan("istri", p("s", "Sari", "1984-01-01", "Perempuan"), m, NOW), "tidak");
  assert.equal(cocokHubungan("ibu", p("s", "Sari", "1980-01-01", "Perempuan"), m, NOW), "tidak");
  assert.deepEqual(catat(run(["suami saya telat"], [p("b", "Bayu", null, "Laki-laki"), m], "Wulan")), []);
  assert.deepEqual(catat(run(["mama saya Sari"], [p("s", "Sari", "1984-01-01", "Perempuan"), m], "Wulan")), []);
});
t("yang sudah tercatat tidak diubah, dan ibu kedua tidak ditambahkan", () => {
  assert.deepEqual(catat(run(["tanggal lahir nenek saya"], [CICI, NENEK], "Cici", { sudahAda: new Map([["n", "ibu"]]) })), []);
  const m = p("m", "Wulan", "1985-01-01", "Perempuan"), a = p("a", "Marni", "1960-01-01", "Perempuan"), b = p("b", "Endah", "1958-01-01", "Perempuan");
  assert.deepEqual(catat(run(["mama saya Endah telat"], [m, a, b], "Wulan", { sudahAda: new Map([["a", "ibu"]]) })), []);
});
t("satu pasien disebut dua hubungan berbeda = tidak dicatat", () => {
  const m = p("m", "Wulan", "1985-01-01", "Perempuan"), a = p("a", "Marni", "1960-01-01", "Perempuan");
  assert.deepEqual(catat(run(["mama saya Marni", "mertua saya Marni"], [m, a], "Wulan")), []);
});
t("nama keluarga yang sama tidak menunjuk siapa pun", () => {
  const m = p("m", "Wulan Hasan", "1985-01-01", "Perempuan"), a = p("a", "Marni Hasan", "1983-01-01", "Perempuan");
  assert.deepEqual(catat(run(["kakak saya keluarga Hasan", "sama kakak saya"], [m, a], "Wulan")), []);
});
t("sebutan sebelum fitur tayang diabaikan", () => {
  const o = { pesan: [{ at: NOW - 1000, body: "tanggal lahir nenek saya" }], namaProfil: "Cici", diNomor: [CICI, NENEK], calon: [CICI, NENEK], now: NOW };
  assert.equal(hubunganDariChat({ ...o, sejak: NOW }).length, 0);
  assert.equal(hubunganDariChat({ ...o, sejak: NOW - 5000 }).length, 1);
});
console.log(`${n} uji lulus`);
