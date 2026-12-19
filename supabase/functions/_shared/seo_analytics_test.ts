import { assertEquals } from "jsr:@std/assert@1";
import {
  ga4DailyBody,
  ga4DateToIso,
  gscDailyBody,
  gscQueryBody,
  mergeDaily,
  parseGa4Daily,
  parseGscDaily,
  parseGscQueries,
  window,
} from "./seo_analytics.ts";

Deno.test("window menggeser akhir mundur sesuai keterlambatan GSC dan panjang 28 hari", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  // 28 hari inklusif yang berakhir 16 Des: 19 Nov s.d. 16 Des.
  assertEquals(window(now, 3), { startDate: "2026-11-19", endDate: "2026-12-16" });
  assertEquals(window(now, 0, 1), { startDate: "2026-12-19", endDate: "2026-12-19" });
});

Deno.test("body permintaan GSC dan GA4 berisi dimensi yang benar", () => {
  const r = { startDate: "2026-12-01", endDate: "2026-12-10" };
  assertEquals(gscDailyBody(r).dimensions, ["date"]);
  assertEquals(gscQueryBody(r).dimensions, ["query"]);
  const g = ga4DailyBody(r);
  assertEquals(g.dateRanges, [r]);
  assertEquals(g.dimensions, [{ name: "date" }]);
  assertEquals(g.metrics.map((m) => m.name), ["sessions", "activeUsers", "screenPageViews"]);
});

Deno.test("parseGscDaily membaca tanggal, klik, tayang, CTR, dan posisi; membuang baris tanpa tanggal", () => {
  const rows = parseGscDaily({
    rows: [
      { keys: ["2026-12-10"], clicks: 12, impressions: 340, ctr: 0.035, position: 8.4 },
      { keys: ["bukan-tanggal"], clicks: 1 },
      { clicks: 5 },
    ],
  });
  assertEquals(rows, [{ metric_date: "2026-12-10", gsc_clicks: 12, gsc_impressions: 340, gsc_ctr: 0.035, gsc_position: 8.4 }]);
  assertEquals(parseGscDaily({}), []);
});

Deno.test("parseGscQueries membuang kueri kosong dan memotong panjang kueri", () => {
  const rows = parseGscQueries({
    rows: [
      { keys: ["fisioterapi bintaro"], clicks: 4, impressions: 90, ctr: 0.04, position: 6.1 },
      { keys: ["   "], clicks: 9 },
      { keys: ["x".repeat(400)], clicks: 1, impressions: 1, ctr: 1, position: 1 },
    ],
  });
  assertEquals(rows.length, 2);
  assertEquals(rows[0].query, "fisioterapi bintaro");
  assertEquals(rows[1].query.length, 300);
});

Deno.test("ga4DateToIso mengubah YYYYMMDD dan menolak format lain", () => {
  assertEquals(ga4DateToIso("20261210"), "2026-12-10");
  assertEquals(ga4DateToIso("2026-12-10"), null);
  assertEquals(ga4DateToIso(undefined as unknown as string), null);
});

Deno.test("parseGa4Daily memetakan sesi, pengguna aktif, dan tayang halaman", () => {
  const rows = parseGa4Daily({
    rows: [{ dimensionValues: [{ value: "20261210" }], metricValues: [{ value: "31" }, { value: "27" }, { value: "96" }] }],
  });
  assertEquals(rows, [{ metric_date: "2026-12-10", ga_sessions: 31, ga_active_users: 27, ga_pageviews: 96 }]);
});

Deno.test("mergeDaily menggabungkan GSC dan GA4 per tanggal tanpa saling menimpa", () => {
  const merged = mergeDaily(
    [{ metric_date: "2026-12-10", gsc_clicks: 12 }, { metric_date: "2026-12-09", gsc_clicks: 3 }],
    [{ metric_date: "2026-12-10", ga_sessions: 31 }],
  );
  assertEquals(merged, [
    { metric_date: "2026-12-09", gsc_clicks: 3 },
    { metric_date: "2026-12-10", gsc_clicks: 12, ga_sessions: 31 },
  ]);
});
