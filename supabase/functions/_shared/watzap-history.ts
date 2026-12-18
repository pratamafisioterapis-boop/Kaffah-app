// Riwayat percakapan Watzap (API /v1/conversations). Salinan dari watzapHistory di wa-ai-reply
// (parameter endpoint tidak terdokumentasi lengkap, jadi dicoba beberapa varian). Dipakai wa-watzap-pull.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { normalizePhone } from "./wa.ts";

export async function watzapHistory(
  admin: SupabaseClient,
  clinicId: string,
  waId: string,
): Promise<{ items: any[]; variant: string }> {
  const { data: wa } = await admin.from("wa_settings")
    .select("api_key, number_key").eq("clinic_id", clinicId).maybeSingle();
  if (!wa?.api_key) throw new Error("kunci Watzap tidak ada");

  const post = async (path: string, body: Record<string, unknown>, withNumberKey: boolean) => {
    const res = await fetch(`https://api.watzap.id/v1/${path}`, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: wa.api_key,
        ...(withNumberKey && wa.number_key ? { number_key: wa.number_key } : {}),
        ...body,
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || (out?.ack && out.ack !== "success" && out.ack !== "successfully")) {
      throw new Error(`HTTP ${res.status} ${String(out?.message || "gagal").slice(0, 80)}`);
    }
    return out?.data ?? out;
  };

  const digits = normalizePhone(waId);
  const tail = digits.slice(-9);
  const itemsOf = (d: any): any[] => {
    if (Array.isArray(d)) return d;
    if (Array.isArray(d?.items)) return d.items;
    const arr = Object.values(d || {}).find((v) => Array.isArray(v));
    return (arr as any[]) || [];
  };
  const hasPhone = (c: any) =>
    Object.values(c || {}).some((v) =>
      (typeof v === "string" || typeof v === "number") &&
      String(v).replace(/\D/g, "").endsWith(tail) && String(v).replace(/\D/g, "").length >= 9
    );
  const idOf = (c: any) => c?.conversation_id ?? c?.id ?? c?._id;

  type Attempt = { label: string; nk: boolean; extra: Record<string, unknown>; maxPages?: number };
  const attempts: Attempt[] = [
    { label: "cari", nk: false, extra: { channel: "waba", search: digits }, maxPages: 1 },
    { label: "waba", nk: false, extra: { channel: "waba" } },
    { label: "polos", nk: false, extra: {} },
  ];

  let win: Attempt | null = null;
  let found: any = null;
  const diag: string[] = [];
  for (const at of attempts) {
    try {
      let seen = 0, hit: any = null;
      for (let page = 1; page <= (at.maxPages ?? 8) && !hit; page++) {
        const d = await post("conversations", { action: "list", per_page: 100, page, ...at.extra }, at.nk);
        const items = itemsOf(d);
        seen += items.length;
        hit = items.find(hasPhone);
        const more = d?.pagination?.has_more;
        if (!items.length || more === false || (more === undefined && items.length < 100)) break;
      }
      diag.push(`${at.label}=${seen}`);
      if (hit) { win = at; found = hit; break; }
    } catch (e) {
      diag.push(`${at.label}=ERR ${String((e as Error).message).slice(0, 60)}`);
    }
  }
  const convId = idOf(found);
  if (!win || !convId) throw new Error(`percakapan tidak ditemukan di Watzap: ${diag.join("; ")}`.slice(0, 300));

  // Urutan data tidak dijamin: ambil halaman pertama dan terakhir.
  const perPage = 50;
  const msgs = (page: number) =>
    post("conversations", { action: "messages", conversation_id: convId, page, per_page: perPage, ...win!.extra }, win!.nk);
  const first = await msgs(1);
  let items: any[] = itemsOf(first);
  const total = Number(first?.pagination?.total || items.length);
  if (total > perPage) items = items.concat(itemsOf(await msgs(Math.ceil(total / perPage))));
  if (!items.length) throw new Error("riwayat pesan Watzap kosong");
  return { items, variant: win.label };
}
