// Permintaan dan pembacaan data Search Console (GSC) serta Google Analytics 4 (GA4) untuk dasbor owner.
// Murni: tanpa jaringan. Pemanggilan HTTP ada di seo-analytics-sync/index.ts.
//
// Batas data: GSC terlambat sekitar 2-3 hari, jadi tanggal akhirnya digeser mundur. GA4 hampir real-time.

export const GSC_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
export const GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
export const GSC_LAG_DAYS = 3;
export const WINDOW_DAYS = 28;

const DAY_MS = 24 * 3600e3;

/** YYYY-MM-DD dalam UTC. */
export function dayString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function shiftDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

/** Jendela tanggal untuk satu sumber: awal dan akhir inklusif. */
export function window(now: Date, lagDays: number, days = WINDOW_DAYS): { startDate: string; endDate: string } {
  const end = shiftDays(now, -lagDays);
  return { startDate: dayString(shiftDays(end, -(days - 1))), endDate: dayString(end) };
}

// ---------- permintaan ----------

export function gscDailyBody(range: { startDate: string; endDate: string }) {
  return { ...range, dimensions: ["date"], type: "web", rowLimit: 100 };
}

export function gscQueryBody(range: { startDate: string; endDate: string }) {
  return { ...range, dimensions: ["query"], type: "web", rowLimit: 100 };
}

export function ga4DailyBody(range: { startDate: string; endDate: string }) {
  return {
    dateRanges: [range],
    dimensions: [{ name: "date" }],
    metrics: [{ name: "sessions" }, { name: "activeUsers" }, { name: "screenPageViews" }],
    limit: "100",
  };
}

// ---------- pembacaan ----------

export type DailyMetric = {
  metric_date: string;
  gsc_clicks?: number;
  gsc_impressions?: number;
  gsc_ctr?: number;
  gsc_position?: number;
  ga_sessions?: number;
  ga_active_users?: number;
  ga_pageviews?: number;
};

export type QueryRow = { query: string; clicks: number; impressions: number; ctr: number; position: number };

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function parseGscDaily(json: any): DailyMetric[] {
  const out: DailyMetric[] = [];
  for (const r of json?.rows ?? []) {
    const day = r?.keys?.[0];
    if (!isDay(day)) continue;
    out.push({
      metric_date: day,
      gsc_clicks: num(r.clicks),
      gsc_impressions: num(r.impressions),
      gsc_ctr: num(r.ctr),
      gsc_position: num(r.position),
    });
  }
  return out;
}

export function parseGscQueries(json: any): QueryRow[] {
  const out: QueryRow[] = [];
  for (const r of json?.rows ?? []) {
    const q = String(r?.keys?.[0] ?? "").trim();
    if (!q) continue;
    out.push({ query: q.slice(0, 300), clicks: num(r.clicks), impressions: num(r.impressions), ctr: num(r.ctr), position: num(r.position) });
  }
  return out;
}

/** GA4 mengirim tanggal sebagai YYYYMMDD. */
export function ga4DateToIso(v: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(v ?? ""));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export function parseGa4Daily(json: any): DailyMetric[] {
  const out: DailyMetric[] = [];
  for (const r of json?.rows ?? []) {
    const day = ga4DateToIso(r?.dimensionValues?.[0]?.value);
    if (!day) continue;
    const m = (r.metricValues ?? []).map((x: any) => num(x?.value));
    out.push({ metric_date: day, ga_sessions: m[0] ?? 0, ga_active_users: m[1] ?? 0, ga_pageviews: m[2] ?? 0 });
  }
  return out;
}

/** Gabungkan baris GSC dan GA4 per tanggal. Nilai dari kedua sumber tidak saling menimpa. */
export function mergeDaily(...lists: DailyMetric[][]): DailyMetric[] {
  const byDay = new Map<string, DailyMetric>();
  for (const list of lists) {
    for (const row of list) {
      const cur = byDay.get(row.metric_date) ?? { metric_date: row.metric_date };
      byDay.set(row.metric_date, { ...cur, ...row });
    }
  }
  return [...byDay.values()].sort((a, b) => a.metric_date.localeCompare(b.metric_date));
}
