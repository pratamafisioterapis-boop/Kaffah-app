// Uji sapaan pengirim vs pasien untuk agent WhatsApp (supabase/functions/_shared/wa_sender.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-sender.ts
// Nama di sini fiktif.
import assert from "node:assert/strict";
import { askWhoQuestion, detectForOther, guessSender, hadirReply, inactiveHint, isChildPatient, isOwnNumber, matchProfileToPatients, namesInText, parseForwardedReminder, phonesInText, phoneOwnerOf, senderHint, unnamedPatientHint } from "../supabase/functions/_shared/wa_sender.ts";

const tr = (...lines: string[]) => lines.map((l, i) => `[2026-12-15 10:0${i}] ${l}`).join("\n");
const PAK_ADI = { id: "p1", full_name: "Adi Santoso", nickname: "Pak Adi", gender: "Laki-laki" };
const BU_SUKMA = { id: "p2", full_name: "Sukma Dewi", nickname: "Ibu Sukma", gender: "Perempuan" };
const RINA = { id: "p3", full_name: "Rina Marlina", nickname: "Mba Rina", gender: "Perempuan" };
const EKA = { id: "p4", full_name: "Eka Wulandari", nickname: "Ibu Eka", gender: "Perempuan" };
let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

// 1. Kasus Adi: nomor tercatat atas nama Pak Adi, yang chat istrinya (profil "Ani"), mendaftarkan suaminya.
t("istri chat dari nomor suami: bukan Pak Adi", () => {
  const transcript = tr("Pasien: halo kak, mau daftar terapi buat suami saya besok", "Klinik: baik kak, keluhannya apa?", "Pasien: pinggang kak");
  const g = guessSender({ patients: [PAK_ADI], contactName: "Ani", transcript });
  assert.equal(g.kind, "other");
  assert.equal(g.sapaan, "Ibu Ani");
  assert.match(senderHint(g, [PAK_ADI], transcript), /BUKAN pasien terdaftar/);
  const tpl = "[2026-12-16 07:00] Klinik (template otomatis): Selamat Pagi Bapak Adi, mengingatkan jadwal ... konfirmasi dengan memilih";
  const g2 = guessSender({ patients: [PAK_ADI], contactName: "Ani", transcript, aboutName: "Adi" });
  assert.equal(hadirReply(tpl, g2), "Terima kasih atas konfirmasinya untuk jadwal Bapak Adi ya Ibu Ani 🙏");
});

// 2. Profil WhatsApp bernama pasien (HP suami dipakai istri): profil tidak dianggap pengirim bila chat "suami saya".
t("profil = nama suami, chat 'suami saya': tetap istri", () => {
  const transcript = tr("Pasien: mau booking utk suami sy jam 4 sore");
  const g = guessSender({ patients: [PAK_ADI], contactName: "Adi Santoso", transcript });
  assert.equal(g.kind, "other");
  assert.equal(g.sapaan, "Ibu");
});

// 3. Pemilik nomor (pasien terdaftar perempuan) mendaftarkan suami yang tamu: sapa pemilik, sebut suaminya.
t("pemilik nomor daftar suami (tamu): sapa pemilik", () => {
  const transcript = tr("Pasien: Dan buat suamiku am fisio adi dgn jam yg sama", "Pasien: A/n faisal");
  const g = guessSender({ patients: [BU_SUKMA], contactName: "Sukma", transcript });
  assert.equal(g.kind, "patient");
  assert.equal(g.sapaan, "Ibu Sukma");
  const tpl = "[2026-12-11 07:00] Klinik (template otomatis): Selamat Pagi Ka Faisal, jadwal Anda ... konfirmasi dengan memilih";
  const g2 = guessSender({ patients: [BU_SUKMA], contactName: "Sukma", transcript, aboutName: "Faisal" });
  assert.equal(hadirReply(tpl, g2), "Terima kasih atas konfirmasinya untuk jadwal Ka Faisal ya Ibu Sukma 🙏");
});

// 4. Nomor belum terdaftar, istri mendaftarkan suami (profil "rina wati"): Hadir dibalas ke istri.
t("nomor baru, istri daftar suami: Hadir ke istri", () => {
  const transcript = tr("Pasien: ntar kak aku tanya suamiku dulu", "Pasien: soalnya suamiku yg mau terapi", "Pasien: budi hartono");
  const g = guessSender({ patients: [], contactName: "rina wati", transcript, aboutName: "Budi" });
  assert.equal(g.sapaan, "Ibu Rina");
  const tpl = "[2026-12-07 07:00] Klinik (template otomatis): Selamat Pagi Ka Budi, ... konfirmasi dengan memilih";
  assert.equal(hadirReply(tpl, g), "Terima kasih atas konfirmasinya untuk jadwal Ka Budi ya Ibu Rina 🙏");
});

// 5. Pasien sendiri yang chat (tanpa menyebut orang lain): tetap nickname seperti sebelumnya.
t("pasien sendiri: nickname", () => {
  const transcript = tr("Pasien: kak besok jam 10 masih ada?");
  const g = guessSender({ patients: [RINA], contactName: "Rina", transcript });
  assert.equal(g.kind, "patient");
  assert.equal(g.sapaan, "Mba Rina");
  assert.equal(senderHint(g, [RINA], transcript), "");
  const tpl = "[2026-12-07 07:00] Klinik (template otomatis): Selamat Pagi Mba Rina, ... konfirmasi dengan memilih";
  const g2 = guessSender({ patients: [RINA], contactName: "Rina", transcript, aboutName: "Rina" });
  assert.equal(hadirReply(tpl, g2), "Terima kasih atas konfirmasinya ya Mba Rina 🙏");
});

// 6. Profil tidak jelas ("카카", emoji) + satu pasien, tanpa sebut orang lain: pemilik nomor (perilaku lama).
t("profil aneh, satu pasien: pemilik nomor", () => {
  const g = guessSender({ patients: [RINA], contactName: "카카", transcript: tr("Pasien: halo kak") });
  assert.equal(g.sapaan, "Mba Rina");
});

// 7. Nomor dipakai dua pasien, profil tidak cocok, tanpa petunjuk: tidak menebak (balasan Hadir tetap seperti template).
t("dua pasien, tidak jelas: tidak menebak", () => {
  const g = guessSender({ patients: [RINA, EKA], contactName: "Bunda Fasya", transcript: tr("Pasien: Hadir") });
  assert.equal(g.kind, "unknown");
  assert.equal(g.confident, false);
  const tpl = "[2026-12-07 07:00] Klinik (template otomatis): Selamat Pagi Ibu Eka, ... konfirmasi dengan memilih";
  assert.equal(hadirReply(tpl, g), "Terima kasih atas konfirmasinya ya Ibu Eka 🙏");
});

// 8. Anak mendaftarkan ibu (nomor anak = pasien terdaftar perempuan, ibu tamu): sapa anak.
t("anak (terdaftar) daftar ibunya", () => {
  const transcript = tr("Pasien: kak mau daftar buat mama saya, lutut sakit");
  const g = guessSender({ patients: [RINA], contactName: "Rina M", transcript, aboutName: "Eka" });
  assert.equal(g.kind, "patient");
  assert.equal(g.sapaan, "Mba Rina");
});

// 9. Kata "bu"/"ibu" sebagai sapaan ke admin bukan berarti mendaftarkan orang lain.
t("sapaan ke admin bukan hubungan", () => {
  assert.equal(detectForOther(tr("Pasien: baik bu, terima kasih", "Klinik: sama sama bu")), null);
  assert.equal(detectForOther(tr("Klinik: untuk suaminya ya bu?")), null); // hanya pesan pasien yang dibaca
  assert.equal(detectForOther(tr("Pasien: buat suamiku kak"))?.senderTitle, "Ibu");
  assert.equal(detectForOther(tr("Pasien: istri saya yang mau terapi"))?.senderTitle, "Bapak");
  // Pengirim memperkenalkan diri sebagai suami/istri pasien: sapaannya kebalikan dari "suami saya".
  assert.deepEqual(detectForOther(tr("Pasien: saya suami dari Rina, mau atur jadwal")), { relation: "istri", senderTitle: "Bapak", targetGender: "P" });
  assert.deepEqual(detectForOther(tr("Pasien: ini istrinya pak Adi kak")), { relation: "suami", senderTitle: "Ibu", targetGender: "L" });
  assert.equal(detectForOther(tr("Pasien: saya istri dari Adi"))?.senderTitle, "Ibu");
  assert.equal(detectForOther(tr("Pasien: suami saya mau terapi"))?.senderTitle, "Ibu");
});

// 10. Suami chat dari nomor istri yang terdaftar: sapa "Bapak", bukan nama istri.
t("suami chat dari nomor istri", () => {
  const transcript = tr("Pasien: mau jadwalkan istri saya besok sore");
  const g = guessSender({ patients: [RINA], contactName: "Doni", transcript });
  assert.equal(g.kind, "other");
  assert.equal(g.sapaan, "Bapak Doni");
});

// 11. Pasien lama dicatat dengan nomor anaknya (data pasien: pemilik nomor Dewi, anak): sapa Dewi, sebut Ibu Ani.
const BU_ANI_DEWI = { id: "p5", full_name: "Ani Rahayu", nickname: "Ibu Ani", gender: "Perempuan", phone_owner_name: "Dewi", phone_owner_relation: "anak", phone_owner_title: "Kak" };
t("pemilik nomor = anak (bukan pasien): sapa Kak Dewi", () => {
  const transcript = tr("Pasien: kak mau jadwal ibu besok sore bisa?");
  const g = guessSender({ patients: [BU_ANI_DEWI], contactName: "Ani Rahayu", transcript });
  assert.equal(g.kind, "other");
  assert.equal(g.basis, "owner");
  assert.equal(g.sapaan, "Kak Dewi");
  assert.match(senderHint(g, [BU_ANI_DEWI], transcript), /Kak Dewi/);
  assert.match(senderHint(g, [BU_ANI_DEWI], transcript), /untuk Ibu Ani/);
  const tpl = "[2026-12-16 07:00] Klinik (template otomatis): Selamat Pagi Ibu Ani, mengingatkan jadwal ... konfirmasi dengan memilih";
  assert.equal(hadirReply(tpl, guessSender({ patients: [BU_ANI_DEWI], contactName: "", transcript, aboutName: "Ani" })),
    "Terima kasih atas konfirmasinya untuk jadwal Ibu Ani ya Kak Dewi 🙏");
});

// 12. Tanpa tanda pemilik nomor, perilaku lama: satu pasien di nomor = pengirimnya.
t("tanpa pemilik nomor: tetap pasien sendiri", () => {
  const g = guessSender({ patients: [{ ...BU_ANI_DEWI, phone_owner_name: null }], contactName: "", transcript: tr("Pasien: mau jadwal besok") });
  assert.equal(g.kind, "patient");
  assert.equal(g.sapaan, "Ibu Ani");
});

// 13. Pemilik nomor juga pasien terdaftar di nomor yang sama (Dewi pernah terapi): pengirim = Dewi (pasien).
t("pemilik nomor juga pasien di nomor itu", () => {
  const DEWI = { id: "p6", full_name: "Dewi Lestari", nickname: "Kak Dewi", gender: "Perempuan" };
  const g = guessSender({ patients: [BU_ANI_DEWI, DEWI], contactName: "", transcript: tr("Pasien: jadwal ibu saya kak") });
  assert.equal(g.kind, "patient");
  assert.equal(g.patient?.id, "p6");
  assert.equal(g.sapaan, "Kak Dewi");
});

// 14. Nomor dipakai pasien lain yang bukan pemiliknya: tanda pemilik tidak dipakai (data tidak konsisten).
t("pemilik nomor tidak konsisten: abaikan", () => {
  assert.equal(phoneOwnerOf([BU_ANI_DEWI, RINA]), null);
  assert.equal(phoneOwnerOf([BU_ANI_DEWI, { ...RINA, phone_owner_name: "Budi" }]), null);
  const bapak = { id: "p7", full_name: "Joko", gender: "Laki-laki", phone_owner_name: "Dewi Lestari", phone_owner_relation: "anak", phone_owner_title: "Kak" };
  assert.equal(phoneOwnerOf([BU_ANI_DEWI, bapak])?.patients.length, 2);
});

// 15. Sapaan pilihan admin dipakai: suami pemilik nomor -> "Bapak Budi".
t("sapaan pemilik nomor Bapak", () => {
  const g = guessSender({ patients: [{ ...RINA, phone_owner_name: "Budi Santoso", phone_owner_relation: "suami", phone_owner_title: "Bapak" }], contactName: "Rina", transcript: "" });
  assert.equal(g.sapaan, "Bapak Budi");
});

// 16. Nama profil orang lain, satu pasien di nomor, tanpa petunjuk hubungan: sapa "Kak" tanpa nama dan tanya sekali.
t("profil beda nama, tidak jelas: Kak dan tanya", () => {
  const transcript = tr("Pasien: kak besok sore masih ada jadwal kosong?");
  const g = guessSender({ patients: [EKA], contactName: "Rudi Hartono", transcript });
  assert.equal(g.kind, "unknown");
  assert.equal(g.sapaan, "");
  assert.equal(g.confident, false);
  const h = senderHint(g, [EKA], transcript);
  assert.match(h, /BELUM JELAS/);
  assert.match(h, /"Mohon maaf Kak, boleh tahu yang sedang chat ini Ibu Eka langsung, atau keluarganya\? Kalau keluarga, boleh sebut nama Kakak\? Ini untuk pendataan nomor HP di sistem kami\."/);
  assert.match(h, /JANGAN menanyakan hubungannya/);
  assert.doesNotMatch(h, /Keluarganya Ibu Eka kah/);
  assert.doesNotMatch(h, /dengan siapa kami berbicara/);
  assert.match(h, /"Kak" saja, TANPA nama/);
  // Template Hadir tetap memakai sapaan template (tidak menebak pengirim).
  const tpl = "[2026-12-16 07:00] Klinik (template otomatis): Selamat Pagi Ibu Eka, mengingatkan jadwal ... konfirmasi dengan memilih";
  assert.equal(hadirReply(tpl, g), "Terima kasih atas konfirmasinya ya Ibu Eka 🙏");
});

// 17. Satu pasien di nomor dan nama profil menunjuk pasien itu walau ejaan/potongan beda: sapa pasien, tidak bertanya.
t("profil ejaan lama/potongan nama: pasien sendiri, tidak tanya", () => {
  const ABDUL = { id: "p5", full_name: "Abdul Manan", nickname: "Mas Abdul", gender: "Laki-laki" };
  const transcript = tr("Pasien: Untuk punya saya masih ada 1 kali trapi kk ya?");
  for (const prof of ["Abdoel-M", "Abdul", "abdul manan", "ABDOEL", "Manan 🙏"]) {
    const g = guessSender({ patients: [ABDUL], contactName: prof, transcript });
    assert.equal(g.kind, "patient", prof);
    assert.equal(g.sapaan, "Mas Abdul", prof);
    assert.doesNotMatch(senderHint(g, [ABDUL], transcript), /BELUM JELAS/, prof);
  }
  const PRAS = { id: "p6", full_name: "Prasetyo Wibowo", nickname: "Bapak Prasetyo", gender: "Laki-laki" };
  assert.equal(guessSender({ patients: [PRAS], contactName: "Setio", transcript }).sapaan, "Bapak Prasetyo");
  const MA = { id: "p7", full_name: "Muhammad Abdul Ghofur", nickname: "Bapak Muhammad", gender: "Laki-laki" };
  assert.equal(guessSender({ patients: [MA], contactName: "Abdul G", transcript }).kind, "patient");
  const DJ = { id: "p8", full_name: "Djoko Susilo", nickname: "Bapak Djoko", gender: "Laki-laki" };
  assert.equal(guessSender({ patients: [DJ], contactName: "Joko", transcript }).kind, "patient");
});

// 18. Tetap bertanya: nama profil orang lain, atau cocok ke dua pasien di nomor yang sama.
t("profil tidak cocok / cocok dua pasien: tetap tanya", () => {
  const transcript = tr("Pasien: kak besok ada jadwal?");
  const ABDUL = { id: "p5", full_name: "Abdul Manan", nickname: "Mas Abdul", gender: "Laki-laki" };
  assert.equal(guessSender({ patients: [ABDUL], contactName: "Siti Aminah", transcript }).kind, "unknown");
  const A1 = { id: "a1", full_name: "Abdul Rahman", nickname: "Bapak Abdul", gender: "Laki-laki" };
  const A2 = { id: "a2", full_name: "Abdul Aziz", nickname: "Mas Abdul", gender: "Laki-laki" };
  assert.equal(matchProfileToPatients("Abdoel", [A1, A2]).status, "none");
  assert.notEqual(guessSender({ patients: [A1, A2], contactName: "Abdoel", transcript }).kind, "patient");
  assert.equal(matchProfileToPatients("Rahman", [A1, A2]).patient?.id, "a1");
  // Potongan di tengah nama bukan kecocokan: "Anto" bukan "Santoso".
  const S1 = { id: "s1", full_name: "Santoso Pratama", nickname: "Bapak Santoso", gender: "Laki-laki" };
  const S2 = { id: "s2", full_name: "Rina Wati", nickname: "Ibu Rina", gender: "Perempuan" };
  assert.notEqual(matchProfileToPatients("Anto", [S1, S2]).status, "match");
});

// Pasien nonaktif (mis. meninggal) di nomor yang sama: namanya tidak pernah jadi sapaan.
const ALM = { id: "p9", full_name: "Sinta Maharani", nickname: "Ibu Sinta", gender: "Perempuan" };
t("nomor hanya milik pasien nonaktif, profil = nama almarhumah: sapa Kak tanpa nama", () => {
  const transcript = tr("Pasien: suami saya mau terapi kak");
  const g = guessSender({ patients: [], contactName: "Sinta Maharani", transcript, inactive: [ALM] });
  assert.doesNotMatch(g.sapaan, /Sinta/);
  assert.deepEqual(g.input?.inactive, [ALM]);
});
t("nomor dipakai pasien aktif + pasien nonaktif, profil = nama almarhumah: belum jelas, Kak", () => {
  const transcript = tr("Pasien: halo kak mau tanya jadwal");
  const g = guessSender({ patients: [EKA], contactName: "Sinta", transcript, inactive: [ALM] });
  assert.equal(g.kind, "unknown");
  assert.equal(g.sapaan, "");
  assert.doesNotMatch(senderHint(g, [EKA], transcript), /Sinta/);
});
t("pemilik nomor ditandai pada pasien aktif: sapaan pemilik tetap dipakai", () => {
  const ekaOwned = { ...EKA, phone_owner_name: "Rina Marlina", phone_owner_relation: "anak", phone_owner_title: "Mba" };
  const g = guessSender({ patients: [ekaOwned], contactName: "", transcript: tr("Pasien: halo"), inactive: [ALM] });
  assert.equal(g.basis, "owner");
  assert.equal(g.sapaan, "Mba Rina");
});
t("dua pasien aktif, profil tidak cocok: Kak tanpa nama", () => {
  const g = guessSender({ patients: [EKA, RINA], contactName: "Budi", transcript: tr("Pasien: halo kak") });
  assert.equal(g.sapaan, "");
  assert.equal(g.basis, "none");
});
t("petunjuk pasien nonaktif: larang sebut nama dan booking", () => {
  const h = inactiveHint([ALM]);
  assert.match(h, /"Sinta Maharani"/);
  assert.match(h, /JANGAN pernah menyebut nama itu/);
  assert.match(h, /JANGAN membuat, memindah, atau menawarkan jadwal/);
  assert.match(h, /handoff_to_admin/);
  assert.equal(inactiveHint([]), "");
});

// 19. Kalimat tanya pengirim: sapaan pasien, beberapa pasien disebut bergantian, tanpa tanya hubungan.
t("kalimat tanya pengirim", () => {
  const A = { id: "x1", full_name: "Ani Lestari", nickname: "Ibu Ani", gender: "Perempuan" };
  const B = { id: "x2", full_name: "Adi Nugroho", nickname: "Bapak Adi", gender: "Laki-laki" };
  const C = { id: "x3", full_name: "Abdul Manan", nickname: "Mas Abdul", gender: "Laki-laki" };
  assert.equal(askWhoQuestion([C]), "Mohon maaf Kak, boleh tahu yang sedang chat ini Mas Abdul langsung, atau keluarganya? Kalau keluarga, boleh sebut nama Kakak? Ini untuk pendataan nomor HP di sistem kami.");
  assert.equal(askWhoQuestion([A, B]), "Mohon maaf Kak, boleh tahu yang sedang chat ini Ibu Ani, Bapak Adi, atau keluarganya? Kalau keluarga, boleh sebut nama Kakak? Ini untuk pendataan nomor HP di sistem kami.");
  assert.match(askWhoQuestion([A, B, C]), /yang sedang chat ini Ibu Ani, Bapak Adi, Mas Abdul, atau keluarganya\?/);
  assert.doesNotMatch(askWhoQuestion([C]), /apakah benar ini dengan/);
  assert.doesNotMatch(askWhoQuestion([A, B]), /hubungan/);
  // Dua pasien dengan sapaan sama: sebut nama lengkap supaya tetap bisa dibedakan.
  const A2 = { id: "x4", full_name: "Ani Rahmawati", nickname: "Ibu Ani", gender: "Perempuan" };
  assert.match(askWhoQuestion([A, A2]), /yang sedang chat ini Ani Lestari, Ani Rahmawati, atau keluarganya\?/);
});


// Nomor dipastikan milik pasien sendiri (Pemilik Nomor HP: Pasien sendiri): nama profil lain tidak membuat agent bertanya.
const EKA_SELF = { ...EKA, phone_owner_name: null, phone_owner_relation: "sendiri", phone_owner_title: null };
t("nomor pasien sendiri: profil beda, tidak bertanya", () => {
  const transcript = tr("Pasien: kak besok sore masih ada jadwal kosong?");
  const g = guessSender({ patients: [EKA_SELF], contactName: "Rudi Hartono", transcript });
  assert.equal(g.kind, "patient");
  assert.equal(g.basis, "self");
  assert.equal(g.sapaan, "Ibu Eka");
  assert.ok(isOwnNumber(EKA_SELF));
  const h = senderHint(g, [EKA_SELF], transcript);
  assert.match(h, /JANGAN menanyakan siapa yang chat/);
  assert.doesNotMatch(h, /BELUM JELAS/);
});
t("nomor pasien sendiri bukan pemilik keluarga", () => {
  assert.equal(phoneOwnerOf([EKA_SELF]), null);
});
t("nomor pasien sendiri + pasien lain bertanda pemilik = dia", () => {
  const anak = { id: "p9", full_name: "Rafi", nickname: "Ka Rafi", gender: "Laki-laki", phone_owner_name: "Eka Wulandari", phone_owner_relation: "orang_tua", phone_owner_title: "Ibu" };
  const g = guessSender({ patients: [EKA_SELF, anak], contactName: "Awe", transcript: tr("Pasien: jadwal rafi besok kak") });
  assert.equal(g.kind, "patient");
  assert.equal(g.patient?.id, EKA.id);
  assert.equal(g.basis, "owner");
});
t("nomor pasien sendiri + pasien lain tanpa tanda: pengirim tetap dia", () => {
  const g = guessSender({ patients: [EKA_SELF, PAK_ADI], contactName: "Awe", transcript: tr("Pasien: mau jadwal besok") });
  assert.equal(g.basis, "self");
  assert.equal(g.patient?.id, EKA.id);
});
t("nomor pasien sendiri, data dobel pasien yang sama", () => {
  const dup = { ...EKA_SELF, id: "p10", full_name: "Eka Wulandari S" };
  const g = guessSender({ patients: [EKA_SELF, dup], contactName: "Atha", transcript: "" });
  assert.equal(g.basis, "self");
});
t("nomor pasien sendiri tapi chat 'istri saya' dan pasien perempuan: HP dipinjam, tidak dipaksa", () => {
  const g = guessSender({ patients: [EKA_SELF], contactName: "Budi", transcript: tr("Pasien: mau daftar terapi istri saya") });
  assert.notEqual(g.basis, "self");
});
t("nomor pasien sendiri mendaftarkan suaminya: pengirim tetap dia", () => {
  const transcript = tr("Pasien: mau daftar suami saya besok");
  const g = guessSender({ patients: [EKA_SELF], contactName: "Eka", transcript });
  assert.equal(g.kind, "patient");
  assert.match(senderHint(g, [EKA_SELF], transcript), /orang ketiga/);
});
t("nomor pasien sendiri (perempuan) mendaftarkan ibunya: pengirim tetap dia", () => {
  const transcript = tr("Pasien: mau daftar ibu saya besok");
  const g = guessSender({ patients: [EKA_SELF], contactName: "Awe", transcript });
  assert.equal(g.basis, "self");
  assert.equal(g.patient?.id, EKA.id);
});

t("pemilik nomor = menantu: hubungan disebut menantu", () => {
  const mertua = { id: "p11", full_name: "Sumarni", nickname: "Ibu Sumarni", gender: "Perempuan", phone_owner_name: "Kiki", phone_owner_relation: "menantu", phone_owner_title: "Kak" };
  const g = guessSender({ patients: [mertua], contactName: "Kiki", transcript: tr("Pasien: mau jadwal ibu besok") });
  assert.equal(g.basis, "owner");
  assert.equal(g.sapaan, "Kak Kiki");
  assert.match(g.why, /menantu dari Sumarni/);
});
t("pemilik nomor = pasien terdaftar di nomor itu: sapaan = nama panggilannya, bukan Kak", () => {
  const khoiril = { id: "p12", full_name: "Khoiril Anwar", nickname: "Bapak Khoiril", gender: "Laki-laki", phone_owner_name: "Khoiril Anwar", phone_owner_relation: "sendiri", phone_owner_title: null };
  const dwi = { id: "p13", full_name: "Dwi Ratnaningsih", nickname: "Ibu Dwi", gender: "Perempuan", phone_owner_name: "Khoiril", phone_owner_relation: null, phone_owner_title: null };
  assert.ok(isOwnNumber(khoiril));
  assert.ok(!isOwnNumber(dwi));
  const g = guessSender({ patients: [khoiril, dwi], contactName: "Khoiril", transcript: tr("Pasien: jadwal istri saya besok") });
  assert.equal(g.basis, "owner");
  assert.equal(g.patient?.id, "p12");
  assert.equal(g.sapaan, "Bapak Khoiril");
  const alone = guessSender({ patients: [khoiril], contactName: "Khoiril", transcript: "" });
  assert.equal(alone.basis, "self");
  assert.equal(alone.sapaan, "Bapak Khoiril");
});
t("pasien sendiri dengan nama pemilik = nama pasien, profil lain (Selvia/\"cel\"): tidak ditanya", () => {
  const selvia = { id: "p14", full_name: "Selvia Canora Indah Putri", nickname: "Ka Selvia", gender: "Perempuan", phone_owner_name: "Selvia Canora Indah Putri", phone_owner_relation: "sendiri", phone_owner_title: null };
  assert.ok(isOwnNumber(selvia));
  assert.ok(isOwnNumber({ ...selvia, phone_owner_relation: " Sendiri " }));
  const g = guessSender({ patients: [selvia], contactName: "cel", transcript: tr("Pasien: kak besok bisa jam 4?") });
  assert.equal(g.basis, "self");
  assert.equal(g.sapaan, "Ka Selvia");
  const h = senderHint(g, [selvia], "") || "";
  assert.ok(!/Mohon maaf Kak/.test(h));
  // Bentuk yang dikirim agent setelah data pasien dimuat (phone_is_own -> relation "sendiri", tanpa nama pemilik).
  const loaded = { ...selvia, phone_owner_name: null, phone_owner_relation: "sendiri" };
  assert.equal(guessSender({ patients: [loaded], contactName: "cel", transcript: "" }).basis, "self");
});
t("pemilik nomor juga pasien dengan beberapa keluarga (Mas Sakti): sapa Mas Sakti, tanya untuk siapa, tanpa contoh nama keluarga", () => {
  const own = (o: any) => ({ phone_owner_name: "Sakti Bagaskara", phone_owner_relation: "lainnya", phone_owner_title: "Kak", ...o });
  const sakti = { id: "s1", full_name: "Sakti Bagaskara", nickname: "Mas Sakti", gender: "Laki-laki", phone_owner_name: null, phone_owner_relation: "sendiri", phone_owner_title: null };
  const pts = [sakti, own({ id: "s2", full_name: "Mukhtar Dg Talle", nickname: "Bapak Mukhtar", gender: "Laki-laki" }), own({ id: "s3", full_name: "Endang Susiyani", nickname: "Bu Endang", gender: "Perempuan" })];
  const g = guessSender({ patients: pts, contactName: "Sakti Bagaskara", transcript: tr("Pasien: Jam 15.30 masih kosong ya ?") });
  assert.equal(g.basis, "owner");
  assert.equal(g.sapaan, "Mas Sakti");
  const h = senderHint(g, pts, "");
  assert.match(h, /Sapa pengirim dengan "Mas Sakti" \(bukan "kak"\)/);
  assert.match(h, /tanyakan dulu untuk siapa/);
  assert.ok(!/BUKAN nomor pasien sendiri/.test(h));
  assert.ok(!/mis\. "untuk Bapak Mukhtar"/.test(h));
});
t("pemilik nomor bukan pasien, satu pasien keluarga: contoh nama pasien tetap dipakai", () => {
  const ani = { id: "a1", full_name: "Ani Lestari", nickname: "Ibu Ani", gender: "Perempuan", phone_owner_name: "Dewi", phone_owner_relation: "anak", phone_owner_title: "Kak" };
  const g = guessSender({ patients: [ani], contactName: "Dewi", transcript: "" });
  const h = senderHint(g, [ani], "");
  assert.match(h, /BUKAN nomor pasien sendiri/);
  assert.match(h, /mis\. "untuk Ibu Ani"/);
});
t("pasien anak tanpa pemilik nomor (Adik Keenan): yang chat orang tuanya, sapa nama profil, tidak ditanya", () => {
  const keenan = { id: "k1", full_name: "Muhammad Keenan Baheen Pangestu", nickname: "Adik Keenan", gender: "Laki-laki", birth_date: "2022-08-24", phone_owner_name: null, phone_owner_relation: null, phone_owner_title: null };
  assert.ok(isChildPatient(keenan, Date.parse("2026-12-16")));
  assert.ok(!isChildPatient({ ...keenan, birth_date: "1990-01-01" }));
  assert.ok(isChildPatient({ id: "k9", full_name: "Anak", age: 4 }));
  const g = guessSender({ patients: [keenan], contactName: "ayudina", transcript: tr("Pasien: baik terima kasih") });
  assert.equal(g.kind, "other");
  assert.equal(g.sapaan, "Kak Ayudina");
  const h = senderHint(g, [keenan], "");
  assert.match(h, /BUKAN pasien terdaftar/);
  assert.match(h, /"Kak Ayudina"/);
  assert.ok(!/BELUM JELAS/.test(h));
  // Profil kosong: tetap bukan anaknya, sapaan netral.
  const g2 = guessSender({ patients: [keenan], contactName: "", transcript: "" });
  assert.equal(g2.kind, "other");
  assert.equal(g2.sapaan, "");
  // Profil = nama anaknya: tidak dipakai sebagai sapaan.
  assert.equal(guessSender({ patients: [keenan], contactName: "Keenan", transcript: "" }).sapaan, "");
  // Admin memastikan nomor milik orang tua (Ayudina): tetap dari data pemilik.
  const owned = { ...keenan, phone_owner_name: "Ayudina", phone_owner_relation: "orang_tua" };
  assert.equal(guessSender({ patients: [owned], contactName: "ayudina", transcript: "" }).basis, "owner");
  // Admin memastikan nomor milik anak sendiri: dihormati.
  assert.equal(guessSender({ patients: [{ ...keenan, phone_owner_relation: "sendiri" }], contactName: "x", transcript: "" }).basis, "self");
});

// Kasus Mas Sakti: nomor punya beberapa pasien, pengirim belum menyebut untuk siapa; nama dari balasan klinik tidak dihitung.
t("pasien belum disebut pengirim: tanya dulu, kecuali pengirim yang terakhir terapi", () => {
  const pts = [
    { full_name: "Budi Santoso", nickname: null, last_visit: "2026-12-12", is_sender: true, sapaan: "Mas Budi" },
    { full_name: "Karim Dg Tola", nickname: null, last_visit: null },
  ];
  const transcript = tr("Pasien: Jam 15.30 masih kosong ya ?", "Klinik: Masih ada kak. Berkenan kami jadwalkan untuk Bapak Karim?", "Pasien: Kalau jam 14.30");
  // Pengirim (Mas Budi) yang terakhir terapi: jadwal dianggap untuknya, tidak ditanya "sendiri atau keluarga".
  const h = unnamedPatientHint(pts, transcript);
  assert.match(h, /PASIEN DEFAULT/);
  assert.match(h, /untuk Mas Budi sendiri/);
  assert.match(h, /JANGAN menanyakan "untuk sendiri atau keluarga"/);
  assert.doesNotMatch(h, /seperti biasa, atau untuk keluarga/);
  // Pengirim menyebut orang lain di pesan terbaru: tetap ditanya untuk siapa.
  const hk = unnamedPatientHint(pts, tr("Pasien: Jam 15.30 masih kosong ya ?", "Pasien: buat bapak saya kak"));
  assert.match(hk, /BELUM menyebut/);
  // Yang terakhir terapi pasien lain (bukan pengirim): tetap ditanya, disebut pasien terakhir itu.
  const other = [{ ...pts[0], last_visit: "2026-10-01" }, { ...pts[1], last_visit: "2026-12-12" }];
  const ho = unnamedPatientHint(other, transcript);
  assert.match(ho, /BELUM menyebut/);
  assert.match(ho, /untuk Karim Dg Tola seperti biasa/);
  // Terapi terakhir di tanggal yang sama: tidak dianggap pengirim, tetap ditanya.
  const tie = [{ ...pts[0] }, { ...pts[1], last_visit: "2026-12-12" }];
  assert.match(unnamedPatientHint(tie, transcript), /BELUM menyebut/);
  assert.equal(unnamedPatientHint(pts, tr("Pasien: jadwalkan pak karim jam 14.30")), "");
  assert.equal(unnamedPatientHint(pts, tr("Pasien: untuk saya ya jam 14.30")), "");
  assert.equal(unnamedPatientHint([pts[0]], transcript), "");
});

// Pengingat klinik yang diteruskan pasien dari nomor lain (kasus Ibu Harni): nama + jam + tanggal terbaca.
t("pengingat diteruskan: nama, jam, tanggal", () => {
  const rem = "Selamat Pagi Ibu Sari\n\nKami dari Kaffah Physiotherapy ingin mengingatkan bahwa sesi fisioterapi Anda akan berlangsung hari ini pukul 13:00.\n\nDatang tepat waktu sangat membantu kami. Apabila keterlambatan lebih dari 15 menit, sesi terapi tetap berjalan.\nSalam sehat,\nKaffah Physiotherapy";
  assert.deepEqual(parseForwardedReminder(rem, "2026-12-16"), { name: "Ibu Sari", time: "13:00", dates: ["2026-12-16"] });
  const book = "Terima kasih sudah melakukan booking jadwal fisioterapi di Kaffah Physiotherapy.Jadwal Ibu Sari sudah tercatat untuk Sabtu, 12 Dec 2026 dipukul 13:30 .\nSalam sehat, Kaffah Physiotherapy";
  assert.deepEqual(parseForwardedReminder(book, "2026-12-10"), { name: "Ibu Sari", time: "13:30", dates: ["2026-12-12"] });
  assert.equal(parseForwardedReminder("Bisa reschedule jadwal jam 13:00?", "2026-12-16"), null);
  assert.equal(parseForwardedReminder("Selamat pagi kak, saya ingin mengingatkan bahwa sesi saya pukul 10.00", "2026-12-16"), null);
});
// Kasus Mas Rifqi: pemilik nomor (pasien) yang terakhir terapi; keluarga di grup tidak membuat agent bertanya ulang.
t("pemilik nomor yang terakhir terapi: tidak ditanya sendiri atau keluarga", () => {
  const pts = [
    { full_name: "Rifqi Pratama", nickname: "Mas Rifqi", last_visit: "2026-12-13", is_sender: true, sapaan: "Mas Rifqi" },
    { full_name: "Kevin", nickname: "Ka Kevin", last_visit: "2025-04-19" },
  ];
  const transcript = tr("Pasien: Kak jadwal dilla ada kosong malam ini ?", "Klinik: Jadwalnya untuk Mas Rifqi sendiri atau untuk Ka Kevin?", "Pasien: Boleh kak yang jam 15.00 deh");
  const h = unnamedPatientHint(pts, transcript);
  assert.match(h, /PASIEN DEFAULT/);
  assert.match(h, /Ka Kevin/); // disebut hanya sebagai larangan
  assert.match(h, /bukan alasan untuk bertanya lagi/);
  assert.match(h, /TIDAK mengunci/);
  // Sesudah minta jam, pengirim menulis "An <nama lain>" (kasus Mba Jayanti -> Yayuk): anggapan pengirim dilepas.
  const tAn = tr("Pasien: Book jm 3 ya mba", "Pasien: Dgn terapis annisa", "Pasien: An yayuk suharyati", "Pasien: Sakit di punggung");
  assert.match(unnamedPatientHint(pts, tAn), /BELUM menyebut/);
  assert.match(unnamedPatientHint(pts, tr("Pasien: jam 3 atas nama Sri Wahyuni")), /BELUM menyebut/);
  // "an" di dalam kata lain tidak dihitung.
  assert.match(unnamedPatientHint(pts, tr("Pasien: jadwalnya jam 3 aja, makan siang dulu")), /PASIEN DEFAULT/);
  // Pemilik nomor juga mendaftarkan keluarganya (basis owner): bila ia yang terakhir terapi, tidak ditanya.
  const SAKTI = { id: "s1", full_name: "Sakti Wijaya", nickname: "Mas Sakti", gender: "Laki-laki", phone_owner_relation: "sendiri" };
  const AYAH = { id: "s2", full_name: "Mukhlis", nickname: "Bapak Mukhlis", gender: "Laki-laki", phone_owner_name: "Sakti Wijaya", phone_owner_relation: "anak" };
  const tq = tr("Pasien: kak besok ada jadwal kosong?");
  const g = guessSender({ patients: [SAKTI, AYAH], contactName: "Sakti", transcript: tq });
  assert.equal(g.basis, "owner");
  assert.equal((g.patient as any)?.id, "s1");
  assert.match(senderHint(g, [SAKTI, AYAH], tq, { senderIsLatest: true }), /JANGAN menanyakan "untuk sendiri atau keluarga"/);
  assert.match(senderHint(g, [SAKTI, AYAH], tq), /tanyakan dulu untuk siapa/);
  assert.match(senderHint(g, [SAKTI, AYAH], tr("Pasien: kak besok ada jadwal kosong buat bapak saya?"), { senderIsLatest: true }), /tanyakan dulu untuk siapa/);
});
// Kasus Evelyn: chat dari nomor lain, pengirim menyebut nama dan nomor terdaftarnya.
t("nomor dan nama yang disebut pengirim terbaca", () => {
  assert.deepEqual(phonesInText("Ini yang sama atas nama alviannus/ evelyn ya, yang pake nomor 082155510518"), ["6282155510518"]);
  assert.deepEqual(phonesInText("no saya +62 812-5381-5821 ya, jam 10.30"), ["6281253815821"]);
  assert.deepEqual(phonesInText("jam 15.00 ya kak, 2 orang"), []);
  assert.deepEqual(namesInText("Pagi kak, ini evelyn\n\nMau menanyakan apakah untuk sesi hari ini bisa digantikan"), ["evelyn"]);
  assert.deepEqual(namesInText("Ini yang sama atas nama alviannus/ evelyn ya"), ["alviannus", "evelyn"]);
  assert.deepEqual(namesInText("mau reschedule jadwal pak darsono besok"), ["darsono"]);
  assert.deepEqual(namesInText("Book jm 3 ya mba"), []);
  assert.deepEqual(namesInText("saya mau tanya jadwal hari ini"), []);
});
console.log(`\n${n} uji lulus`);
