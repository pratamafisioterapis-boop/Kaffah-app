// Tes untuk teks balasan & jeda DM Instagram yang sudah disepakati dengan owner.
// Bila salah satu tes ini gagal setelah mengubah kata-kata/jeda: pastikan owner menyetujui perubahannya,
// lalu perbarui tes ini di commit yang sama. Jalankan: deno test --node-modules-dir=none supabase/functions/_shared
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import {
  describeIg,
  IG_DEFAULT_FIRST_DELAY_SECONDS,
  IG_HANDOFF_SENTENCE,
  IG_MIN_DELAY_SECONDS,
  igFirstDelaySeconds,
  igBookingInstruction,
  igHandoffInstruction,
  igNormalizePhone,
  igSendAndRecord,
  igValidFullName,
  igWaLink,
  isUnifiedToken,
  salamUntukJam,
  shortenWaLink,
  shortWaCode,
  shortWaUrl,
  splitIgText,
  validSignature,
} from "./instagram.ts";

const WA = "081233339435";
const KLINIK = "Kaffah Physiotherapy";
const jam = (h: number, m = 0) => h * 60 + m;
const teksDariLink = (u: string) => decodeURIComponent(new URL(u).searchParams.get("text") || "");

Deno.test("salam: batas pagi/siang/sore/malam", () => {
  assertEquals(salamUntukJam(jam(0)), "Selamat pagi");
  assertEquals(salamUntukJam(jam(10, 59)), "Selamat pagi");
  assertEquals(salamUntukJam(jam(11)), "Selamat siang");
  assertEquals(salamUntukJam(jam(14, 59)), "Selamat siang");
  assertEquals(salamUntukJam(jam(15)), "Selamat sore");
  assertEquals(salamUntukJam(jam(17, 59)), "Selamat sore");
  assertEquals(salamUntukJam(jam(18)), "Selamat malam");
  assertEquals(salamUntukJam(jam(23, 59)), "Selamat malam");
});

Deno.test("tautan wa.me: nama + akun Instagram, salam sesuai jam (teks yang disepakati)", () => {
  const u = igWaLink(WA, KLINIK, "@adiptm (Adi Pratama)", jam(21));
  assert(u.startsWith("https://wa.me/6281233339435?text="));
  assertEquals(
    teksDariLink(u),
    "Selamat malam, saya Adi Pratama (Instagram @adiptm). Saya ingin lanjut untuk menjadwalkan terapi di Kaffah Physiotherapy",
  );
  assertEquals(
    teksDariLink(igWaLink(WA, KLINIK, "@adiptm (Adi Pratama)", jam(8))),
    "Selamat pagi, saya Adi Pratama (Instagram @adiptm). Saya ingin lanjut untuk menjadwalkan terapi di Kaffah Physiotherapy",
  );
});

Deno.test("tautan wa.me: variasi nama kontak", () => {
  assertEquals(
    teksDariLink(igWaLink(WA, KLINIK, "@adiptm", jam(13))),
    "Selamat siang, saya pengguna Instagram @adiptm. Saya ingin lanjut untuk menjadwalkan terapi di Kaffah Physiotherapy",
  );
  assertEquals(
    teksDariLink(igWaLink(WA, KLINIK, "Budi", jam(16))),
    "Selamat sore, saya Budi. Saya ingin lanjut untuk menjadwalkan terapi di Kaffah Physiotherapy",
  );
  assertEquals(
    teksDariLink(igWaLink(WA, KLINIK, null, jam(9))),
    "Selamat pagi, saya dari Instagram. Saya ingin lanjut untuk menjadwalkan terapi di Kaffah Physiotherapy",
  );
  assertStringIncludes(teksDariLink(igWaLink(WA, "", "Budi", jam(9))), "di klinik");
});

Deno.test("tautan wa.me: aman di Instagram (tanpa tanda baca di ujung, kurung/titik di-encode)", () => {
  const u = igWaLink(WA, KLINIK, "@adiptm (Adi Pratama)", jam(21));
  assert(!/[()!'*.]/.test(u.split("?text=")[1]), "karakter berisiko harus ter-encode");
  assert(/[A-Za-z0-9]$/.test(u), "tautan harus berakhir huruf/angka");
  assert(!/\s/.test(u));
});

Deno.test("tautan wa.me: format nomor (08..., 8..., 62...) menjadi 62...", () => {
  for (const n of ["081233339435", "81233339435", "6281233339435", "+62 812-3333-9435"]) {
    assert(igWaLink(n, KLINIK, "Budi", jam(9)).startsWith("https://wa.me/6281233339435?text="), n);
  }
});

Deno.test("arahan ke AI memuat kalimat yang disepakati dan tautannya persis", () => {
  const link = igWaLink(WA, KLINIK, "@adiptm (Adi Pratama)", jam(21));
  const arahan = igHandoffInstruction(link);
  assertEquals(IG_HANDOFF_SENTENCE, "Silakan klik link WA di bawah ini, pesan akan dilanjutkan oleh admin WA klinik kami");
  assertStringIncludes(arahan, IG_HANDOFF_SENTENCE);
  assertStringIncludes(arahan, link);
  assert(arahan.endsWith(link), "tautan harus jadi bagian paling akhir arahan");
  assertStringIncludes(arahan, "jangan menjanjikan AI yang mencatat jadwal");
  // Tanpa nomor WA: ajakan biasa tanpa tautan.
  assertEquals(igHandoffInstruction(""), "ajak lanjut lewat WhatsApp klinik dengan ramah");
});

Deno.test("jeda Instagram: bawaan 20 detik, batas bawah 15 detik, WA_AI_IG_DELAY_SECONDS menggantikan", () => {
  assertEquals(IG_DEFAULT_FIRST_DELAY_SECONDS, 20);
  assertEquals(IG_MIN_DELAY_SECONDS, 15);
  assertEquals(igFirstDelaySeconds(undefined), 20);
  assertEquals(igFirstDelaySeconds(""), 20);
  assertEquals(igFirstDelaySeconds("abc"), 20);
  assertEquals(igFirstDelaySeconds("30"), 30);
  assertEquals(igFirstDelaySeconds("5"), 15);
  assertEquals(igFirstDelaySeconds("0"), 20);
});

Deno.test("pecah teks panjang di bawah batas byte Meta", () => {
  assertEquals(splitIgText("halo"), ["halo"]);
  const panjang = ("Kalimat contoh yang cukup panjang untuk diuji. ").repeat(80);
  const bagian = splitIgText(panjang);
  assert(bagian.length > 1);
  for (const b of bagian) assert(new TextEncoder().encode(b).length <= 950);
});

Deno.test("isi pesan Instagram: teks, tombol, lampiran, tidak didukung", () => {
  assertEquals(describeIg({ message: { text: "Malam" } }), { type: "text", body: "Malam" });
  assertEquals(describeIg({ postback: { title: "Booking" } }), { type: "button", body: "Booking" });
  assertEquals(describeIg({ message: { attachments: [{ type: "image" }] } }), { type: "image", body: "🖼️ Gambar" });
  assertEquals(describeIg({ message: {} }).type, "unsupported");
});

Deno.test("jenis token: EAA = Unified Login", () => {
  assert(isUnifiedToken("EAAB123"));
  assert(!isUnifiedToken("IGAA123"));
});

Deno.test("tanda tangan webhook: valid diterima, salah/kosong ditolak", async () => {
  Deno.env.set("IG_APP_SECRET", "rahasia-uji");
  const raw = JSON.stringify({ object: "instagram" });
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("rahasia-uji"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  assert(await validSignature(raw, `sha256=${sig}`));
  assert(!(await validSignature(raw, `sha256=${"0".repeat(64)}`)));
  assert(!(await validSignature(raw, null)));
  assert(!(await validSignature(raw + " ", `sha256=${sig}`)));
});

// Pencatatan balasan: satu baris per DM terkirim, tidak ada baris ganda untuk kiriman yang sama.
Deno.test("igSendAndRecord: gagal kirim dicatat failed, tanpa token tidak memanggil Meta", async () => {
  Deno.env.delete("IG_ACCESS_TOKEN");
  const inserted: any[] = [];
  const db: any = {
    from: (t: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null }) }) }),
      insert: (row: any) => { inserted.push({ t, row }); return Promise.resolve({ error: null }); },
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }),
  };
  const r = await igSendAndRecord(db, "klinik-1", { id: "c1", wa_id: "ig:123" }, { text: "halo" }, null);
  assertEquals(r.ok, false);
  assertEquals(inserted.length, 1);
  assertEquals(inserted[0].row.status, "failed");
  assertEquals(inserted[0].row.channel, "instagram");
});

// ---- Link WA pendek (/wa/<kode>) ----

Deno.test("kode link pendek: 8 karakter, alfabet aman, acak", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const c = shortWaCode();
    assert(/^[A-HJ-NP-Za-km-z2-9]{8}$/.test(c), c);
    seen.add(c);
  }
  assertEquals(seen.size, 500);
});

Deno.test("url link pendek memakai domain klinik", () => {
  assertEquals(shortWaUrl(null, "Ab3dEf7h"), "https://kaffahphysio.id/wa/Ab3dEf7h");
  assertEquals(shortWaUrl("https://contoh.id/", "Ab3dEf7h"), "https://contoh.id/wa/Ab3dEf7h");
});

function fakeDb(opts: { existing?: string; failInsert?: boolean } = {}) {
  const inserted: any[] = [];
  const db = {
    inserted,
    from: (_t: string) => ({
      select: () => {
        const q: any = { eq: () => q, limit: () => q, maybeSingle: async () => ({ data: opts.existing ? { code: opts.existing } : null }) };
        return q;
      },
      insert: async (row: any) => {
        if (opts.failInsert) return { error: { code: "42P01" } };
        inserted.push(row);
        return { error: null };
      },
    }),
  };
  return db;
}

Deno.test("shortenWaLink: simpan teks lengkap, kembalikan link pendek", async () => {
  const long = igWaLink(WA, KLINIK, "@adiptm (Adi Pratama)", jam(21));
  const db = fakeDb();
  const short = await shortenWaLink(db, { clinicId: "c1", conversationId: "v1", longUrl: long });
  assert(/^https:\/\/kaffahphysio\.id\/wa\/[A-Za-z0-9]{8}$/.test(short), short);
  assertEquals(db.inserted.length, 1);
  assertEquals(db.inserted[0].target_url, long);
  assertEquals(db.inserted[0].conversation_id, "v1");
});

Deno.test("shortenWaLink: percakapan + teks sama memakai kode lama", async () => {
  const long = igWaLink(WA, KLINIK, "Budi", jam(9));
  const db = fakeDb({ existing: "OldCode99" });
  assertEquals(await shortenWaLink(db, { clinicId: "c1", conversationId: "v1", longUrl: long }), "https://kaffahphysio.id/wa/OldCode99");
  assertEquals(db.inserted.length, 0);
});

Deno.test("shortenWaLink: gagal simpan tetap kirim tautan panjang", async () => {
  const long = igWaLink(WA, KLINIK, "Budi", jam(9));
  assertEquals(await shortenWaLink(fakeDb({ failInsert: true }), { clinicId: "c1", conversationId: null, longUrl: long }), long);
  assertEquals(await shortenWaLink(fakeDb(), { clinicId: "c1", longUrl: "https://contoh.id/x" }), "https://contoh.id/x");
});

// ---- Booking di DM Instagram ----
Deno.test("nomor HP DM IG: format umum diterima, selain seluler ditolak", () => {
  assertEquals(igNormalizePhone("0812-3456-7890"), "6281234567890");
  assertEquals(igNormalizePhone("+62 812 3456 7890"), "6281234567890");
  assertEquals(igNormalizePhone("6281234567890"), "6281234567890");
  assertEquals(igNormalizePhone("81234567890"), "6281234567890");
  assertEquals(igNormalizePhone("0542-123456"), null);
  assertEquals(igNormalizePhone("0812"), null);
  assertEquals(igNormalizePhone(""), null);
});

Deno.test("nama lengkap DM IG: panggilan/akun IG ditolak", () => {
  assert(igValidFullName("Siti Aminah"));
  assert(igValidFullName("Bu Sulastri"));
  assert(igValidFullName("Budi"));
  assert(!igValidFullName("kak"));
  assert(!igValidFullName("Ibu"));
  assert(!igValidFullName("@adiptm"));
  assert(!igValidFullName("08123456789"));
  assert(!igValidFullName(""));
});

Deno.test("arahan DM IG: layani di DM, wajib HP+nama+keluhan, link WA cadangan", () => {
  const link = "https://kaffahphysio.id/wa/Ab3dEf7h";
  const a = igBookingInstruction({ link });
  assertStringIncludes(a, "LAYANI LANGSUNG DI DM");
  assertStringIncludes(a, "nomor HP/WhatsApp aktif");
  assertStringIncludes(a, "nama lengkap");
  assertStringIncludes(a, "keluhan");
  assertStringIncludes(a, "set_patient_data");
  assertStringIncludes(a, "berkenan kami jadwalkan?");
  assertStringIncludes(a, "LINK WA HANYA CADANGAN");
  assertStringIncludes(a, link);
  const b = igBookingInstruction({ link, phone: "081234567890", name: "Siti Aminah", registered: false });
  assertStringIncludes(b, "HP 081234567890");
  assertStringIncludes(b, "pasien baru");
});
