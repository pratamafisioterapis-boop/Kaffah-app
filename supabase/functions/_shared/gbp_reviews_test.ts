import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  approvalMessage,
  avoidOpenings,
  minCharsFor,
  openingKey,
  sanitizeReply,
  starToNumber,
  validateDraft,
} from "./gbp_reviews.ts";

const long = (s: string) => (s + " ").repeat(8).trim();

Deno.test("starToNumber memetakan enum Google ke angka", () => {
  assertEquals(starToNumber("FIVE"), 5);
  assertEquals(starToNumber("one"), 1);
  assertEquals(starToNumber("STAR_RATING_UNSPECIFIED"), null);
  assertEquals(starToNumber(4), 4);
});

Deno.test("sanitizeReply menghapus tanda seru", () => {
  const out = sanitizeReply("Terima kasih banyak!!! Sampai jumpa !");
  assert(!out.includes("!"));
  assertEquals(out, "Terima kasih banyak. Sampai jumpa.");
});

Deno.test("validateDraft menolak tanda seru, teks pendek, dan duplikat", () => {
  const ok = long("Terima kasih sudah berkenan menuliskan pengalaman Kak di klinik kami.");
  assertEquals(validateDraft(ok, []).ok, true);
  assertEquals(validateDraft(ok + "!", []).ok, false);
  assertEquals(validateDraft("Terima kasih.", []).ok, false);
  assertEquals(validateDraft(long("Mohon maaf atas kendalanya."), [long("Mohon maaf atas kendalanya.")]).ok, false);
});

Deno.test("validateDraft menolak pembuka yang sudah sering dipakai", () => {
  const recent = [long("Terima kasih sudah mampir ke klinik kami, senang sekali mendengarnya.")];
  const next = long("Terima kasih sudah menuliskan ulasan, Kak. Kami senang latihannya membantu.");
  const r = validateDraft(next, recent);
  assertEquals(r.ok, false);
});

Deno.test("avoidOpenings mengambil pembuka unik dari draf terbaru", () => {
  const list = avoidOpenings(["Terima kasih sudah", "Terima kasih sudah", "Mohon maaf atas"]);
  assertEquals(list, ["terima kasih sudah", "mohon maaf atas"]);
  assertEquals(openingKey("Kak Rina, terima kasih!"), "kak rina terima");
});

Deno.test("approvalMessage tidak memakai tanda seru dan menandai ulasan rendah", () => {
  const msg = approvalMessage({ reviewer: "Budi", stars: 2, when: "12 Des 2026", comment: "Lama", draft: long("Mohon maaf.") });
  assert(msg.startsWith("⚠️ ULASAN RENDAH"));
  assert(msg.includes("(2/5)"));
});

Deno.test("minCharsFor melonggarkan batas untuk ulasan tanpa teks atau sangat pendek", () => {
  assertEquals(minCharsFor(null), 60);
  assertEquals(minCharsFor("Bagus"), 60);
  assertEquals(minCharsFor("Terapisnya ramah dan sabar menjelaskan gerakan latihan di rumah."), 120);
  const short = "Terima kasih sudah berkunjung, Kak. Kami senang bisa membantu.";
  assertEquals(validateDraft(short, [], minCharsFor("Bagus")).ok, true);
  assertEquals(validateDraft(short, [], minCharsFor("Terapisnya ramah dan sabar menjelaskan gerakan latihan di rumah.")).ok, false);
});
