// Uji pasien lama yang terhubung lewat data rujukan untuk agent WA (supabase/functions/_shared/wa_linked.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-linked.ts
// Nama di sini fiktif; bentuk kasus mengikuti chat nyata ("saya berdua sama kakak saya").
import assert from "node:assert/strict";
import { fitsRelation, linkedByName, linkedPatientHint, mentionedRelation, type LinkedPatient } from "../supabase/functions/_shared/wa_linked.ts";

const tr = (...lines: string[]) => lines.map((l, i) => `[2026-12-17 15:5${i}] ${l}`).join("\n");
let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

const KAKAK: LinkedPatient = { id: "k1", full_name: "Lina Sari ", nickname: "Ibu Lina", gender: "Perempuan", age: 58, link: "dirujuk_pengirim", via: "Ibu Erna" };
const ADIK: LinkedPatient = { id: "a1", full_name: "Dewi Lestari", nickname: "Mba Dewi", gender: "Perempuan", age: 40, link: "dirujuk_pengirim", via: "Ibu Erna" };
const PAKDE: LinkedPatient = { id: "b1", full_name: "Joko Susilo", nickname: "Bapak Joko", gender: "Laki-laki", age: 70, link: "merujuk_pengirim", via: "Ibu Erna" };

t("kasus nyata: 'saya berdua sama kakak saya' terbaca kakak", () => {
  const transcript = tr("Pasien: Klu selasa kak", "Pasien: Saya berdua sama kakak saya");
  assert.deepEqual(mentionedRelation(transcript), { relation: "kakak" });
});

t("sapaan 'kak' ke admin tidak dihitung", () => {
  assert.equal(mentionedRelation(tr("Pasien: Siap kak", "Pasien: makasih kak", "Pasien: jadwal mba nisa yg pagi")), null);
});

t("pesan klinik yang menyebut kakak tidak dihitung", () => {
  assert.equal(mentionedRelation(tr("Klinik: untuk kakak Ibu jam 13.00", "Pasien: oke")), null);
});

t("bentuk lain: ibu saya, sama adik, daftarin suami, mamaku", () => {
  assert.equal(mentionedRelation(tr("Pasien: mau daftar ibu saya"))?.relation, "ibu");
  assert.equal(mentionedRelation(tr("Pasien: bareng adik"))?.relation, "adik");
  assert.equal(mentionedRelation(tr("Pasien: daftarin suami"))?.relation, "suami");
  assert.equal(mentionedRelation(tr("Pasien: buat mamaku"))?.relation, "ibu");
});

t("kakak harus lebih tua, adik lebih muda", () => {
  assert.equal(fitsRelation("kakak", KAKAK, 53), true);
  assert.equal(fitsRelation("kakak", ADIK, 53), false);
  assert.equal(fitsRelation("adik", ADIK, 53), true);
  assert.equal(fitsRelation("suami", KAKAK, 53, "Perempuan"), false);
  assert.equal(fitsRelation("bapak", PAKDE, 40), true);
  assert.equal(fitsRelation("kakak", { ...KAKAK, age: null }, 53), true); // data umur kosong: mungkin
});

t("satu kakak cocok: konfirmasi dengan sapaan tercatat, tanpa minta nama lengkap", () => {
  const h = linkedPatientHint({ linked: [KAKAK, ADIK], transcript: tr("Pasien: Saya berdua sama kakak saya"), senderAge: 53, senderGender: "Perempuan" });
  assert.match(h, /TEPAT SATU pasien terhubung cocok: Lina Sari \(patient_id k1\)/);
  assert.match(h, /Untuk Ibu Lina ya, Bu\?/);
  assert.match(h, /Jangan minta nama lengkap/);
  assert.match(h, /PERSIS seperti tercatat/);
  assert.doesNotMatch(h, /Kak Lina/);
  // adik tidak cocok: ditandai, tidak disarankan
  const rows = JSON.parse(h.split("\n")[0].replace(/^[^[]*/, ""));
  assert.equal(rows.find((r: any) => r.patient_id === "a1"), undefined);
  assert.doesNotMatch(h, /Dewi/);
  assert.equal(rows.find((r: any) => r.patient_id === "k1").sapaan, "Ibu Lina");
});

t("beberapa cocok: tanya pilihan dengan sapaan", () => {
  const h = linkedPatientHint({ linked: [KAKAK, ADIK], transcript: tr("Pasien: sama keluarga saya"), senderAge: 53 });
  assert.match(h, /Ibu Lina atau Mba Dewi/);
});

t("tidak ada yang cocok: perlakukan seperti biasa", () => {
  const h = linkedPatientHint({ linked: [ADIK], transcript: tr("Pasien: berdua sama kakak saya"), senderAge: 53 });
  assert.match(h, /tidak ada pasien terhubung yang cocok/);
  assert.match(h, /"cocok_dengan_sebutan":false/);
});

t("tanpa sebutan keluarga: tidak ada petunjuk (nama pasien lain tidak dibocorkan)", () => {
  assert.equal(linkedPatientHint({ linked: [KAKAK], transcript: tr("Pasien: jadwal selasa ada kak?"), senderAge: 53 }), "");
  assert.equal(linkedPatientHint({ linked: [], transcript: tr("Pasien: sama kakak saya"), senderAge: 53 }), "");
});

t("nama pasien baru yang ternyata pasien terhubung", () => {
  assert.deepEqual(linkedByName("Lina Sari", [KAKAK, ADIK]).map((p) => p.id), ["k1"]);
  assert.deepEqual(linkedByName("lina sari", [KAKAK]).map((p) => p.id), ["k1"]);
  assert.deepEqual(linkedByName("Budi Hartono", [KAKAK, ADIK]), []);
});

t("teman/rekan/kolega: terbaca teman, anggota grup teman ikut dicek", () => {
  assert.equal(mentionedRelation(tr("Pasien: mau daftarin teman saya"))?.relation, "teman");
  assert.equal(mentionedRelation(tr("Pasien: sama rekan kerja saya"))?.relation, "teman");
  assert.equal(mentionedRelation(tr("Pasien: berdua sama kolega"))?.relation, "teman");
  const TEMAN: LinkedPatient = { id: "t1", full_name: "Rina Wati", nickname: "Ibu Rina", gender: "Perempuan", age: 45, link: "grup_teman", via: "Teman Erna" };
  const h = linkedPatientHint({ linked: [TEMAN], transcript: tr("Pasien: mau daftarin teman saya"), senderAge: 53 });
  assert.match(h, /TEPAT SATU pasien terhubung cocok: Rina Wati/);
  assert.match(h, /Untuk Ibu Rina ya/);
  assert.match(h, /satu grup teman\/kolega \(Teman Erna\)/);
  const h2 = linkedPatientHint({ linked: [TEMAN, ADIK], transcript: tr("Pasien: sama teman saya"), senderAge: 53 });
  assert.match(h2, /Ibu Rina atau Mba Dewi/);
});

t("beberapa sebutan: yang terakhir dipakai", () => {
  assert.equal(mentionedRelation(tr("Pasien: kemarin kakak saya sudah terapi", "Pasien: sekarang mau daftarin adik saya"))?.relation, "adik");
  assert.equal(mentionedRelation(tr("Pasien: buat ibu saya", "Pasien: sama suami juga"))?.relation, "suami");
});

console.log(`${n} uji lolos`);
