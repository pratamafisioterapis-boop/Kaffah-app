// Uji kartu kontak WhatsApp yang dibagikan pasien ("share kontak") untuk agent WA (supabase/functions/_shared/wa_contact.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-contact.ts
// Nama dan nomor di sini fiktif; bentuk payload mengikuti kiriman Bablast/Meta yang asli.
import assert from "node:assert/strict";
import { contactPhone, describeSharedContacts, localPhone, parseSharedContacts, sharedContactHint, sharedContactsFromTranscript } from "../supabase/functions/_shared/wa_contact.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };
const vcard = (name: string, tel: string, waid: string) =>
  Buffer.from(`BEGIN:VCARD\nVERSION:3.0\nN:;${name};;;\nFN:${name}\nitem1.TEL;waid=${waid}:${tel}\nitem1.X-ABLabel:Ponsel\nEND:VCARD`).toString("base64");

// Bentuk Bablast (metadata.message.contacts): name.formatted_name, phones[].phone + wa_id, vcard base64.
const BABLAST = [{
  name: { formatted_name: "Coach Rina", first_name: "Coach Rina" },
  phones: [{ phone: "+62 812-3456-7890", type: "CELL", wa_id: "6281234567890" }],
  vcard: vcard("Coach Rina", "+62 812-3456-7890", "6281234567890"),
}];

t("nomor ke format 62", () => {
  assert.equal(contactPhone("+62 812-3456-7890"), "6281234567890");
  assert.equal(contactPhone("0812 3456 7890"), "6281234567890");
  assert.equal(contactPhone("812-3456-7890"), "6281234567890");
  assert.equal(contactPhone("+65 9123 4567"), "6591234567");
  assert.equal(contactPhone("123"), "");
  assert.equal(localPhone("6281234567890"), "081234567890");
});

t("kartu Bablast terbaca: nama + nomor", () => {
  const c = parseSharedContacts(BABLAST);
  assert.deepEqual(c, [{ name: "Coach Rina", phones: ["6281234567890"] }]);
  assert.equal(describeSharedContacts(c), "👤 Kontak dibagikan: Coach Rina, 081234567890");
});

t("kartu hanya berisi vCard tetap terbaca", () => {
  const c = parseSharedContacts([{ name: "Pak Joko", vcard: vcard("Pak Joko", "0813-1111-2222", "6281311112222") }]);
  assert.deepEqual(c, [{ name: "Pak Joko", phones: ["6281311112222"] }]);
});

t("kartu tanpa nomor dan beberapa kartu", () => {
  const c = parseSharedContacts([{ name: { formatted_name: "Bu Tini" }, phones: [] }, { name: "Mas Dodi, Kantor", phones: [{ phone: "0857 0000 1111" }] }]);
  assert.equal(describeSharedContacts(c), "👤 Kontak dibagikan: Bu Tini (tanpa nomor)\n👤 Kontak dibagikan: Mas Dodi Kantor, 085700001111");
  assert.equal(describeSharedContacts([]), "👤 Kontak dibagikan");
});

t("bukan daftar: kosong", () => {
  assert.deepEqual(parseSharedContacts(null), []);
  assert.deepEqual(parseSharedContacts({}), []);
});

const TRANSCRIPT = [
  "[2026-12-17 09:51] Pasien: Atas nama Rina mba, pelatih basket kami",
  "[2026-12-17 09:52] Klinik: Baik kak, Jumat bisa jam 13.30 ya",
  "[2026-12-17 10:23] Pasien: 👤 Kontak dibagikan: Coach Rina, 081234567890",
].join("\n");

t("transkrip: kontak dari pasien terbaca balik", () => {
  assert.deepEqual(sharedContactsFromTranscript(TRANSCRIPT), [{ name: "Coach Rina", phones: ["6281234567890"] }]);
});

t("transkrip: kartu dari klinik diabaikan, duplikat digabung, baris lanjutan dihitung", () => {
  const tr = [
    "[2026-12-17 10:00] Klinik: 👤 Kontak dibagikan: Admin Kaffah, 081200000000",
    "[2026-12-17 10:01] Pasien: 👤 Kontak dibagikan: Pak Joko, 081311112222",
    "👤 Kontak dibagikan: Bu Tini (tanpa nomor)",
    "[2026-12-17 10:02] Pasien: 👤 Kontak dibagikan: Pak Joko, 081311112222",
  ].join("\n");
  assert.deepEqual(sharedContactsFromTranscript(tr), [
    { name: "Pak Joko", phones: ["6281311112222"] },
    { name: "Bu Tini", phones: [] },
  ]);
});

t("transkrip tanpa kartu: kosong", () => {
  assert.deepEqual(sharedContactsFromTranscript("[2026-12-17 10:00] Pasien: mau booking jumat"), []);
});

const SENDER = "6285200001111";
const rina = { name: "Coach Rina", phones: ["6281234567890"] };

t("petunjuk: nomor belum terdaftar -> booked_for_other + patient_phone", () => {
  const h = sharedContactHint([{ contact: rina, patients: [] }], SENDER);
  assert.match(h, /BELUM terdaftar/);
  assert.match(h, /booked_for_other=true dan patient_phone="081234567890"/);
  assert.match(h, /attach_contact_phone/);
  assert.match(h, /julukan/);
});

t("petunjuk: nomor sudah terdaftar -> patient_id", () => {
  const h = sharedContactHint([{ contact: rina, patients: [{ id: "pid-9", full_name: "Rina Kartika", nickname: "Kak Rina", age: 29 }] }], SENDER);
  assert.match(h, /SUDAH tercatat sebagai pasien terdaftar Rina Kartika \(Kak Rina\), 29 th, patient_id pid-9/);
});

t("petunjuk: nomor kartu sama dengan pengirim", () => {
  assert.match(sharedContactHint([{ contact: { name: "Saya", phones: [SENDER] }, patients: [] }], SENDER), /SAMA dengan nomor chat ini/);
});

t("petunjuk: kosong bila tidak ada kartu", () => {
  assert.equal(sharedContactHint([], SENDER), "");
});

console.log(`\n${n} tes lolos`);
