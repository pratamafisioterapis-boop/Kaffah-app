import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  approvalText,
  buildDraftUser,
  DAILY_REPLY_LIMIT,
  keywordListText,
  normalizeKeyword,
  parseKeywordCommand,
  parseVerdict,
  pickAngle,
  preFilter,
  validateEngagementDraft,
  witaDayStartIso,
} from "./threads_engagement.ts";

const NOW = new Date("2026-12-19T06:00:00Z");
const RECENT_TS = "2026-12-19T03:00:00Z";
const OLD_TS = "2026-12-15T03:00:00Z";
const curhat = "Sudah tiga hari nyeri pinggang saya kambuh tiap bangun tidur, susah membungkuk";

Deno.test("normalizeKeyword merapikan dan menolak kata kunci tidak valid", () => {
  assertEquals(normalizeKeyword("  Nyeri   PINGGANG! "), "nyeri pinggang");
  assertEquals(normalizeKeyword("ab"), "");
  assertEquals(normalizeKeyword("x".repeat(61)), "");
});

Deno.test("parseKeywordCommand mengenali /kata, /kata_tambah, /kata_hapus", () => {
  assertEquals(parseKeywordCommand("/kata"), { cmd: "list" });
  assertEquals(parseKeywordCommand("/kata@kaffah_bot"), { cmd: "list" });
  assertEquals(parseKeywordCommand("/kata_tambah Nyeri Siku"), { cmd: "add", keyword: "nyeri siku" });
  assertEquals(parseKeywordCommand("/kata_hapus nyeri leher"), { cmd: "remove", keyword: "nyeri leher" });
  assertEquals(parseKeywordCommand("/kata_tambah ab")?.cmd, "invalid");
  assertEquals(parseKeywordCommand("halo"), null);
  assertEquals(parseKeywordCommand("/katanya"), null);
});

Deno.test("preFilter menolak iklan, akun klinik, akun sendiri, dan utas lama", () => {
  assertEquals(preFilter({ text: curhat, username: "budi", timestamp: RECENT_TS }, "kaffah_physio", NOW), null);
  assertEquals(preFilter({ text: "Promo akhir tahun, diskon 30% untuk terapi nyeri pinggang!", username: "x", timestamp: RECENT_TS }, "", NOW), "terindikasi iklan atau promosi");
  assertEquals(preFilter({ text: curhat + " https://example.com", username: "x", timestamp: RECENT_TS }, "", NOW), "terindikasi iklan atau promosi");
  assertEquals(preFilter({ text: curhat, username: "kaffah_physio", timestamp: RECENT_TS }, "", NOW), "dugaan akun klinik");
  assertEquals(preFilter({ text: curhat, username: "Budi", timestamp: RECENT_TS }, "budi", NOW), "akun sendiri");
  assertEquals(preFilter({ text: curhat, username: "budi", timestamp: OLD_TS }, "", NOW), "terlalu lama");
  assertEquals(preFilter({ text: "nyeri", username: "budi", timestamp: RECENT_TS }, "", NOW), "terlalu pendek");
  // format offset Threads (+0000) juga harus terbaca
  assertEquals(preFilter({ text: curhat, username: "budi", timestamp: "2026-12-19T03:00:00+0000" }, "", NOW), null);
  assertEquals(preFilter({ text: curhat, username: "budi", timestamp: "2026-12-15T03:00:00+0000" }, "", NOW), "terlalu lama");
});

Deno.test("parseVerdict hanya menerima keluhan pribadi yang bukan iklan atau berita", () => {
  const ok = parseVerdict('{"is_complaint": true, "is_clinic_or_promo": false, "is_news_or_general": false, "reason": "keluhan pribadi"}');
  assertEquals(ok.ok && ok.accept, true);
  const ad = parseVerdict('{"is_complaint": true, "is_clinic_or_promo": true, "is_news_or_general": false, "reason": "iklan"}');
  assertEquals(ad.ok && ad.accept, false);
  const news = parseVerdict('Hasilnya: {"is_complaint": false, "is_clinic_or_promo": false, "is_news_or_general": true}');
  assertEquals(news.ok && news.accept, false);
  assertEquals(parseVerdict("bukan json").ok, false);
  assertEquals(parseVerdict('{"is_complaint": "ya"}').ok, false);
});

Deno.test("validateEngagementDraft menolak tanda seru, jualan, tautan, nomor, dan duplikat", () => {
  const good = "Kak, coba sering gerakkan pinggang pelan-pelan saat pagi. Kalau nyerinya tidak membaik dalam seminggu, ada baiknya diperiksa fisioterapis.";
  assertEquals(validateEngagementDraft(good, []), null);
  assert(validateEngagementDraft(good + "!", []) !== null);
  assert(validateEngagementDraft("Kak, kami siap bantu cek nyeri pinggangnya hari ini ya.", []) !== null);
  assert(validateEngagementDraft(good + " Cek di https://x.id", []) !== null);
  assert(validateEngagementDraft(good + " WA 0812-3456-7890", []) !== null);
  assert(validateEngagementDraft(good, [good]) !== null);
  assert(validateEngagementDraft("Semoga cepat membaik ya Kak.", []) !== null);
});

Deno.test("validateEngagementDraft menolak pembuka yang sudah sering dipakai", () => {
  const prev = "Kak, coba kompres hangat sebentar sebelum tidur, lalu tarik napas pelan.";
  const next = "Kak coba kompres dingin sebentar, lalu gerakkan pinggang pelan ya, itu sering membantu.";
  assert(validateEngagementDraft(next, [prev]) !== null);
});

Deno.test("pickAngle memilih dari daftar sudut", () => {
  assertEquals(pickAngle(() => 0), pickAngle(() => 0));
  const a = pickAngle(() => 0.999);
  assert(a.length > 10);
});

Deno.test("buildDraftUser memuat kata kunci, isi utas, dan larangan pembuka", () => {
  const u = buildDraftUser({ keyword: "frozen shoulder", text: "bahu saya kaku", angle: "sudut", avoid: ["kak coba"] });
  assert(u.includes("frozen shoulder") && u.includes("bahu saya kaku") && u.includes('"kak coba"'));
});

Deno.test("witaDayStartIso memakai awal hari WITA", () => {
  // 19 Des 2026 06.00 UTC = 14.00 WITA, awal hari WITA = 18 Des 16.00 UTC
  assertEquals(witaDayStartIso(NOW), "2026-12-18T16:00:00.000Z");
  // 19 Des 2026 17.00 UTC = 20 Des 01.00 WITA, awal hari WITA = 19 Des 16.00 UTC
  assertEquals(witaDayStartIso(new Date("2026-12-19T17:00:00Z")), "2026-12-19T16:00:00.000Z");
});

Deno.test("approvalText memuat kata kunci, draf, dan tautan, tanpa baris kosong ganda", () => {
  const t = approvalText({ keyword: "nyeri leher", author: "budi", text: curhat, when: "19 Des 14.00 WITA", permalink: "https://www.threads.net/x", draft: "Draf." });
  assert(t.includes("nyeri leher") && t.includes("@budi") && t.includes("Draf.") && t.includes("Tautan:"));
  assert(!t.includes("\n\n\n"));
  assertEquals(DAILY_REPLY_LIMIT, 10);
  assert(keywordListText([]).includes("/kata_tambah"));
});
