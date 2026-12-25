// Tes untuk antrean publikasi Instagram: aturan persetujuan, bentuk parameter container, dan keputusan polling.
// Jalankan: deno test --node-modules-dir=none --allow-env supabase/functions/_shared
import { assertEquals, assertStringIncludes, assertThrows } from "jsr:@std/assert@1";
import { containerParams, pollDecision, validatePublishItem, type PublishItem } from "./ig_publish.ts";

const base: PublishItem = {
  id: "x",
  clinic_id: "c",
  media_type: "FEED",
  media_url: "https://cdn.example.com/a.jpg",
  caption: "Halo",
  status: "approved",
};

Deno.test("hanya status approved yang boleh terbit", () => {
  assertEquals(validatePublishItem({ ...base, status: "draft" }), "status draft belum disetujui admin");
  assertEquals(validatePublishItem({ ...base, status: "rejected" }), "status rejected belum disetujui admin");
  assertEquals(validatePublishItem(base), null);
});

Deno.test("URL media harus https", () => {
  assertStringIncludes(validatePublishItem({ ...base, media_url: "http://a.example/x.jpg" })!, "https");
});

Deno.test("caption maksimal 2200 karakter kecuali Story", () => {
  const long = "a".repeat(2201);
  assertStringIncludes(validatePublishItem({ ...base, caption: long })!, "2200");
  assertEquals(validatePublishItem({ ...base, media_type: "STORIES", caption: long }), null);
});

Deno.test("Feed memakai image_url dan caption", () => {
  assertEquals(containerParams(base), { image_url: base.media_url, caption: "Halo" });
});

Deno.test("Feed menolak video, Reels menolak gambar", () => {
  assertThrows(() => containerParams({ ...base, media_url: "https://cdn.example.com/a.mp4" }), Error, "Feed hanya");
  assertThrows(() => containerParams({ ...base, media_type: "REELS" }), Error, "Reels membutuhkan");
});

Deno.test("Reels memakai video_url dengan media_type REELS", () => {
  const p = containerParams({ ...base, media_type: "REELS", media_url: "https://cdn.example.com/v.mp4", caption: "Tips" });
  assertEquals(p, { media_type: "REELS", video_url: "https://cdn.example.com/v.mp4", caption: "Tips" });
});

Deno.test("Story gambar atau video tanpa caption", () => {
  assertEquals(containerParams({ ...base, media_type: "STORIES", caption: "abaikan" }), {
    media_type: "STORIES",
    image_url: base.media_url,
  });
  assertEquals(containerParams({ ...base, media_type: "STORIES", media_url: "https://cdn.example.com/s.mov" }), {
    media_type: "STORIES",
    video_url: "https://cdn.example.com/s.mov",
  });
});

Deno.test("keputusan polling status container", () => {
  assertEquals(pollDecision("FINISHED"), "done");
  assertEquals(pollDecision("IN_PROGRESS"), "wait");
  assertEquals(pollDecision(undefined), "wait");
  assertEquals(pollDecision("ERROR"), "fail");
  assertEquals(pollDecision("EXPIRED"), "fail");
});

import { nextStatus } from "./ig_publish.ts";

Deno.test("draft hanya bisa disetujui atau ditolak", () => {
  assertEquals(nextStatus("draft", "approve"), "approved");
  assertEquals(nextStatus("draft", "reject"), "rejected");
  assertEquals(nextStatus("draft", "cancel"), null);
});

Deno.test("approved bisa dibatalkan kembali ke draft, tidak bisa langsung terbit", () => {
  assertEquals(nextStatus("approved", "cancel"), "draft");
  assertEquals(nextStatus("approved", "approve"), null);
});

Deno.test("status publishing, published, dan rejected tidak bisa diubah admin", () => {
  for (const s of ["publishing", "published", "rejected"]) {
    for (const a of ["submit", "approve", "reject", "cancel", "resubmit"] as const) {
      assertEquals(nextStatus(s, a), null, `${s} + ${a}`);
    }
  }
});

Deno.test("failed bisa dikirim ulang ke draft untuk disetujui lagi", () => {
  assertEquals(nextStatus("failed", "resubmit"), "draft");
  assertEquals(nextStatus("failed", "approve"), null);
});
