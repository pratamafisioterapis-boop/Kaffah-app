import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  acceptsVideo,
  captionMax,
  facebookPostRequest,
  FB_MESSAGE_MAX,
  GBP_SUMMARY_MAX,
  gbpLocalPostBody,
  platformHead,
  platformLabel,
  usesSingleCaption,
} from "./social_channels.ts";

Deno.test("platformLabel dan platformHead mengenali kanal baru", () => {
  assertEquals(platformLabel("gbp"), "Google Business");
  assertEquals(platformLabel("facebook"), "Facebook Page");
  assertEquals(platformHead("gbp"), "📍 DRAF GOOGLE BUSINESS");
  assertEquals(platformHead("facebook"), "📘 DRAF FACEBOOK PAGE");
  assertEquals(platformLabel("threads"), "Threads");
});

Deno.test("Instagram, Google Business, dan Facebook memakai satu caption; Threads memakai utas", () => {
  assert(usesSingleCaption("instagram"));
  assert(usesSingleCaption("gbp"));
  assert(usesSingleCaption("facebook"));
  assertEquals(usesSingleCaption("threads"), false);
});

Deno.test("batas teks per kanal", () => {
  assertEquals(captionMax("instagram"), 2200);
  assertEquals(captionMax("gbp"), GBP_SUMMARY_MAX);
  assertEquals(captionMax("facebook"), FB_MESSAGE_MAX);
  assertEquals(captionMax("threads"), 500);
});

Deno.test("video hanya untuk Instagram", () => {
  assert(acceptsVideo("instagram"));
  assertEquals(acceptsVideo("gbp"), false);
  assertEquals(acceptsVideo("facebook"), false);
  assertEquals(acceptsVideo("threads"), false);
});

Deno.test("gbpLocalPostBody: teks saja menjadi STANDARD berbahasa Indonesia", () => {
  const r = gbpLocalPostBody("  Promo bulan ini: konsultasi gratis.  ");
  assert(r.ok);
  assertEquals(r.value, { languageCode: "id", summary: "Promo bulan ini: konsultasi gratis.", topicType: "STANDARD" });
});

Deno.test("gbpLocalPostBody: foto https dilampirkan sebagai PHOTO", () => {
  const r = gbpLocalPostBody("Jadwal baru", "https://example.supabase.co/storage/v1/object/public/ig-media/a.jpg");
  assert(r.ok);
  assertEquals(r.value.media, [{ mediaFormat: "PHOTO", sourceUrl: "https://example.supabase.co/storage/v1/object/public/ig-media/a.jpg" }]);
});

Deno.test("gbpLocalPostBody menolak teks kosong, terlalu panjang, dan foto tanpa https", () => {
  assertEquals(gbpLocalPostBody("   ").ok, false);
  assertEquals(gbpLocalPostBody("a".repeat(GBP_SUMMARY_MAX + 1)).ok, false);
  assertEquals(gbpLocalPostBody("a".repeat(GBP_SUMMARY_MAX)).ok, true);
  assertEquals(gbpLocalPostBody("ok", "http://insecure.example/a.jpg").ok, false);
});

Deno.test("facebookPostRequest: teks saja ke /feed, dengan foto ke /photos", () => {
  const t = facebookPostRequest("Halo dari Kaffah");
  assert(t.ok);
  assertEquals(t.value, { path: "feed", params: { message: "Halo dari Kaffah" } });

  const p = facebookPostRequest("Foto sesi", "https://example.com/x.jpg");
  assert(p.ok);
  assertEquals(p.value, { path: "photos", params: { url: "https://example.com/x.jpg", caption: "Foto sesi" } });
});

Deno.test("facebookPostRequest menolak teks kosong, terlalu panjang, dan foto tanpa https", () => {
  assertEquals(facebookPostRequest("").ok, false);
  assertEquals(facebookPostRequest("a".repeat(FB_MESSAGE_MAX + 1)).ok, false);
  assertEquals(facebookPostRequest("ok", "http://example.com/x.jpg").ok, false);
});
