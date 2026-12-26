// Uji: permintaan home care yang dilanjutkan sesudah jeda, ejaan singkat, dan hari yang sudah disebut pasien (26 Des 2026).
// Jalankan: node --experimental-strip-types scripts/test-wa-homecare-jadwal.ts (nama dan alamat fiktif)
import assert from "node:assert/strict";
import { HOMECARE_RE } from "../supabase/functions/_shared/wa_homecare.ts";
import { arahPesan, lanjutkanPermintaan, masihBerlaku, sudahJeda } from "../supabase/functions/_shared/wa_homecare_alih.ts";
import { kalender, masihNanti, penolakanKlinik, pilihanHari, rapikanJadwal, sebutJadwal } from "../supabase/functions/_shared/wa_homecare_jadwal.ts";

let n = 0;
const t = (nama: string, f: () => void) => { f(); n++; console.log("ok -", nama); };
const KINI = Date.parse("2026-12-26T20:37:00+08:00");
const lalu = (hari: number) => new Date(KINI - hari * 86400_000).toISOString();

t("ejaan singkat 'ke rumah' dikenali", () => {
  for (const x of ["kak klo bsok apakah bisa datang k rumah ?", "Mau tanya utk visit k rmh apa bisa", "jdi gbsa di panggil krumh kahya", "Ada yg bisa disuruh kermh ga ya?", "bisa krmh kak", "terapi d rumah bisa?", "apa bisa homeservice", "dtg ke rumah kh?"]) assert.ok(HOMECARE_RE.test(x), x);
});
t("rumah sakit dan obrolan rumah biasa tidak ikut", () => {
  for (const x of ["ibu saya ke Rumah sakit kanujoso", "masih k rumah sakit", "krmh sakit dulu", "udh boleh latihan mandiri drmh", "mbk d rumah hujan deras", "terapi di rumah sakit"]) assert.ok(!HOMECARE_RE.test(x), x);
});
t("umur permintaan: 2 hari lebih masih berlaku tetapi dibaca dulu, lebih dari 14 hari tidak", () => {
  for (const stage of ["collecting", "waiting_approval"]) {
    assert.equal(sudahJeda({ stage, updated_at: lalu(1.5) }, KINI), false);
    assert.equal(sudahJeda({ stage, updated_at: lalu(2.4) }, KINI), true);
    assert.equal(masihBerlaku({ stage, updated_at: lalu(2.4) }, KINI), true);
    assert.equal(masihBerlaku({ stage, updated_at: lalu(15) }, KINI), false);
  }
  assert.equal(sudahJeda({ stage: "schedule_requested", updated_at: lalu(5) }, KINI), false);
  assert.equal(masihBerlaku({ stage: "cancelled", error: "pindah_klinik:collecting", updated_at: lalu(8) }, KINI), false);
});
t("sesudah jeda: alamat rumah melanjutkan, pesan klinik atau tanpa petunjuk tidak", () => {
  const tr = "[2026-12-20 11:42] Klinik: Boleh minta alamat lengkap tempat kunjungan home care-nya kak?\n[2026-12-26 20:36] Pasien: alamat kami di perumahan melati blok B2";
  const b = { tempat: "rumah", jelas: false, isi: "lain" };
  assert.equal(lanjutkanPermintaan("collecting", arahPesan(tr, "alamat kami di perumahan melati blok B2", b), b, "alamat kami di perumahan melati blok B2"), true);
  const k = "[2026-12-20 11:42] Klinik: Boleh minta alamat lengkap tempat kunjungan home care-nya kak?\n[2026-12-26 20:36] Pasien: kalau saya datang ke klinik besok bisa?";
  const bk = { tempat: "rumah", jelas: true, isi: "jadwal" };
  assert.equal(lanjutkanPermintaan("collecting", arahPesan(k, "kalau saya datang ke klinik besok bisa?", { ...bk, tempat: "klinik" }), { ...bk, tempat: "klinik" }, "kalau saya datang ke klinik besok bisa?"), false);
  const rumah = { tempat: "rumah", jelas: true, isi: "jadwal" };
  for (const x of ["halo kak", "kak besok ada jadwal jam 4 sore?", "utk saya yg nyeri pergelangan tangan, besok jam 10 ada fisio wanita kak?", "alamatnya di mana ya kak", "sudah bisa jalan pelan kak"]) {
    assert.equal(lanjutkanPermintaan("collecting", "jadwal", rumah, x), false, x); // tempatnya ditanyakan agent biasa
  }
  for (const x of ["jadi ya kak, di jl melati no 5 rt 3", "Jalan patriot rt 10 no 18", "Km 14 rt 24", "besok bisa k rumah?", "alamatnya perumahan melati"]) {
    assert.equal(lanjutkanPermintaan("collecting", "diam", rumah, x), true, x);
  }
  assert.equal(lanjutkanPermintaan("waiting_approval", "jadwal", { ...rumah, tempat: "" }, "besok jadi kak?"), true);
  assert.equal(lanjutkanPermintaan("collecting", "diam", null, "alamat"), false);
});
t("kalender memakai WITA", () => {
  assert.match(kalender(KINI), /^2026-12-26 = Sabtu 26 Desember \(hari ini\)\n2026-12-27 = Minggu 27 Desember \(besok\)/);
  assert.match(kalender(Date.parse("2026-12-26T17:00:00Z")), /^2026-12-27/);
});
t("dua pilihan hari ditulis dengan tanggal", () => {
  const j = rapikanJadwal({ pilihan: ["2026-12-27", "2026-12-28"], jam: "", waktu: "" }, KINI)!;
  assert.deepEqual(j, { tanggal: "2026-12-27", jam: null, ringkasan: "Minggu 27 Desember atau Senin 28 Desember" });
  assert.equal(pilihanHari(j.ringkasan), j.ringkasan);
  assert.equal(rapikanJadwal({ pilihan: ["2026-12-28"], jam: "09:00" }, KINI)!.ringkasan, "Senin 28 Desember, jam 09.00");
  assert.equal(rapikanJadwal({ pilihan: ["2026-12-28"], jam: "", waktu: "sore" }, KINI)!.ringkasan, "Senin 28 Desember, sore");
  assert.equal(pilihanHari("Senin 28 Desember, jam 09.00"), null);
  assert.equal(pilihanHari("besok atau Senin"), null);
});
t("tanggal lewat, ngawur, atau kosong dibuang", () => {
  assert.equal(rapikanJadwal({ pilihan: ["2026-12-25"] }, KINI), null);
  assert.equal(rapikanJadwal({ pilihan: ["2027-03-01", "besok"] }, KINI), null);
  assert.equal(rapikanJadwal({ pilihan: ["2026-12-26"], jam: "10:00" }, KINI), null);
  assert.equal(rapikanJadwal({}, KINI), null);
  assert.equal(rapikanJadwal({ pilihan: ["2026-12-25", "2026-12-28"] }, KINI)!.tanggal, "2026-12-28");
  assert.equal(masihNanti("2026-12-26", null, KINI), true);
  assert.equal(masihNanti("2026-12-26", "20:00", KINI), false);
  assert.equal(masihNanti(null, null, KINI), false);
});
t("model hanya dipanggil bila pasien menyebut hari atau jam di sekitar permintaannya", () => {
  const tr = "[2026-12-10 09:00] Pasien: besok bisa?\n[2026-12-26 20:35] Klinik: besok kami cek\n[2026-12-26 20:36] Pasien: ";
  assert.equal(sebutJadwal(tr + "alamat di jl melati", Date.parse("2026-12-24T00:00:00+08:00")), false);
  assert.equal(sebutJadwal(tr + "klo bsok bisa?", Date.parse("2026-12-24T00:00:00+08:00")), true);
});
t("penolakan admin dikenali sampai pasien meminta kunjungan lagi", () => {
  const awal = "[2026-12-26 20:35] Pasien: klo bsok bisa datang k rumah?\n[2026-12-26 20:52] Klinik: Untuk daerah alamat kk, belum bisa kami jangkau untuk homecarenya ka\n[2026-12-26 20:52] Pasien: owalah ok\n[2026-12-26 20:53] Klinik: Untuk layanan di klinik masih bisa ka";
  const sejak = Date.parse("2026-12-26T00:00:00+08:00");
  assert.match(penolakanKlinik(awal, sejak)!, /belum bisa kami jangkau/);
  assert.equal(penolakanKlinik(awal + "\n[2026-12-26 21:00] Pasien: kalau ke rumah kakak saya di kilo 3 bisa?", sejak), null);
  assert.equal(penolakanKlinik(awal, Date.parse("2026-12-27T00:00:00+08:00")), null);
  for (const x of ["mohon maaf untuk saat ini belum bisa melayani homecare ke daerah tsb", "alamatnya di luar jangkauan kami kak"]) assert.ok(penolakanKlinik(`[2026-12-26 20:52] Klinik: ${x}`, sejak), x);
  for (const x of ["untuk jadwal home care akan kami cek dulu ya kak", "Baik kak, kami tunggu informasi selanjutnya", "besok belum bisa kak, kalau Senin gimana?"]) assert.equal(penolakanKlinik(`[2026-12-26 20:52] Klinik: ${x}`, sejak), null, x);
});
console.log(`\n${n} lulus`);
