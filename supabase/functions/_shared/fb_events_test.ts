import { assertEquals } from "jsr:@std/assert@1";
import { isFbConv, parseComment, parseDm } from "./fb_events.ts";

const PAGE = "100200300";

Deno.test("parseDm: pesan teks masuk dari pengguna Messenger", () => {
  const r = parseDm({ sender: { id: "555" }, recipient: { id: PAGE }, timestamp: 1767000000000, message: { mid: "m_1", text: " Halo, mau booking " } }, PAGE);
  assertEquals(r, {
    kind: "in", psid: "555", mid: "m_1", ts: new Date(1767000000000).toISOString(),
    type: "text", body: " Halo, mau booking ", replyTo: null, // isi apa adanya, sama dengan jalur DM Instagram
  });
});

Deno.test("parseDm: kiriman dari Page (echo) dicatat sebagai keluar, lawan bicaranya penerima", () => {
  const r = parseDm({ sender: { id: PAGE }, recipient: { id: "555" }, timestamp: 1767000000000, message: { mid: "m_2", text: "Baik, kami bantu", is_echo: true } }, PAGE);
  assertEquals(r?.kind, "echo");
  assertEquals(r?.psid, "555");
});

Deno.test("parseDm: membalas pesan tertentu mencatat reply_to", () => {
  const r = parseDm({ sender: { id: "555" }, recipient: { id: PAGE }, timestamp: 1, message: { mid: "m_3", text: "iya", reply_to: { mid: "m_0" } } }, PAGE);
  assertEquals(r?.replyTo, "m_0");
});

Deno.test("parseDm: abaikan baca, pesan terhapus, dan pesan tanpa id", () => {
  assertEquals(parseDm({ sender: { id: "555" }, recipient: { id: PAGE }, read: { watermark: 1 } }, PAGE), null);
  assertEquals(parseDm({ sender: { id: "555" }, recipient: { id: PAGE }, message: { mid: "m_4", text: "x", is_deleted: true } }, PAGE), null);
  assertEquals(parseDm({ sender: { id: "555" }, recipient: { id: PAGE }, message: { text: "tanpa id" } }, PAGE), null);
});

Deno.test("parseDm: lampiran gambar dicatat sebagai image tanpa teks", () => {
  const r = parseDm({ sender: { id: "555" }, recipient: { id: PAGE }, timestamp: 1, message: { mid: "m_5", attachments: [{ type: "image", payload: { url: "https://x.test/a.jpg" } }] } }, PAGE);
  assertEquals(r?.type, "image");
  assertEquals(r?.kind, "in");
});

Deno.test("parseComment: komentar baru dari orang lain dengan teks", () => {
  const r = parseComment({
    field: "feed",
    value: { item: "comment", verb: "add", comment_id: "c_1", post_id: "p_1", from: { id: "777", name: "Sari" }, message: " Harga fisioterapi berapa? ", created_time: 1767000000 },
  }, PAGE);
  assertEquals(r, {
    commentId: "c_1", postId: "p_1", fromId: "777", fromName: "Sari",
    body: "Harga fisioterapi berapa?", ts: new Date(1767000000 * 1000).toISOString(),
  });
});

Deno.test("parseComment: abaikan komentar Page sendiri, edit, hapus, like, dan komentar tanpa teks", () => {
  const base = { field: "feed" };
  assertEquals(parseComment({ ...base, value: { item: "comment", verb: "add", comment_id: "c", from: { id: PAGE }, message: "balasan kami" } }, PAGE), null);
  assertEquals(parseComment({ ...base, value: { item: "comment", verb: "edited", comment_id: "c", from: { id: "1" }, message: "x" } }, PAGE), null);
  assertEquals(parseComment({ ...base, value: { item: "comment", verb: "remove", comment_id: "c", from: { id: "1" }, message: "x" } }, PAGE), null);
  assertEquals(parseComment({ ...base, value: { item: "like", verb: "add", from: { id: "1" } } }, PAGE), null);
  assertEquals(parseComment({ ...base, value: { item: "comment", verb: "add", comment_id: "c", from: { id: "1" }, message: "  " } }, PAGE), null);
  assertEquals(parseComment({ field: "messages", value: {} }, PAGE), null);
});

Deno.test("isFbConv mengenali percakapan Facebook dan tidak tertukar dengan WA/IG", () => {
  assertEquals(isFbConv({ wa_id: "fb:555" }), true);
  assertEquals(isFbConv({ wa_id: "ig:555" }), false);
  assertEquals(isFbConv({ wa_id: "6281233339435" }), false);
  assertEquals(isFbConv(null), false);
});
