// Mengirim aktivitas pasien di portal ke grup Telegram owner (docs/LAPORAN_PORTAL.md). Hanya klinik Kaffah.
// Dipanggil pemicu database dan cron: header x-internal-secret, { action: "tick" } (verify_jwt = false, diperiksa sendiri).
// Tidak ada pesan ke pasien dari sini. Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_INTERNAL_SECRET
import { createClient } from "npm:@supabase/supabase-js@2";
import { berbunyi, type Kabar, kabarTeks } from "../_shared/laporan_portal.ts";
import { samaAman } from "../_shared/tinjau.ts";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET") ?? "";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
// deno-lint-ignore no-explicit-any
type Baris = Record<string, any>;

const rpc = async (nama: string, args: Baris = {}) => {
  const { data, error } = await db.rpc(nama, args);
  if (error) throw new Error(`${nama}: ${error.message}`);
  return data;
};
const tg = async (metode: string, isi: Baris): Promise<Baris> => {
  try {
    const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${metode}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(isi), signal: AbortSignal.timeout(10000),
    });
    return await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
  } catch (e) {
    return { ok: false, description: (e as Error).message };
  }
};

const kirimAntrean = async () => {
  const { data } = await db.from("telegram_group_routes").select("chat_id").eq("route", "portal_aktivitas").maybeSingle();
  let chat = String(data?.chat_id ?? ""), terkirim = 0, gagal = 0;
  if (!chat) return { terkirim, gagal };
  for (const k of (await rpc("portal_kabar_ambil", { p_batas: 6 })) as Kabar[]) {
    const text = kabarTeks(k), beres = (c?: string, m?: number) => rpc("portal_kabar_selesai", { p_id: k.id, p_versi: k.versi, p_chat: c ?? null, p_message: m ?? null });
    if (!text) { await beres(); continue; } // barisnya sudah dihapus
    if (k.message_id && k.chat_id === chat) {
      const r = await tg("editMessageText", { chat_id: chat, message_id: k.message_id, text, link_preview_options: { is_disabled: true } });
      if (r.ok || /message is not modified/.test(r.description ?? "")) { await beres(); terkirim++; continue; }
      // Kartunya sudah dihapus dari grup, atau grupnya berganti nomor: tulis kartu baru di bawah. Gangguan sementara dicoba lagi nanti.
      if (r.error_code !== 400) { console.error("ubah kartu gagal:", r.description); gagal++; continue; }
    }
    const isi = { text, disable_notification: !berbunyi(k), link_preview_options: { is_disabled: true } };
    let r = await tg("sendMessage", { chat_id: chat, ...isi });
    // Grup biasa yang berubah menjadi supergroup berganti nomor.
    const baru = r.parameters?.migrate_to_chat_id;
    if (baru) {
      await db.from("telegram_group_routes").update({ chat_id: String(baru) }).eq("route", "portal_aktivitas").eq("chat_id", chat);
      chat = String(baru);
      r = await tg("sendMessage", { chat_id: chat, ...isi });
    }
    if (r.ok) { await beres(chat, r.result.message_id); terkirim++; } else { console.error("kirim kabar gagal:", r.description); gagal++; }
  }
  return { terkirim, gagal };
};

Deno.serve(async (req) => {
  const json = (isi: unknown, status = 200) => new Response(JSON.stringify(isi), { status, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!BOT_TOKEN || !SECRET) return json({ ok: false, error: "Secret Telegram belum lengkap" }, 500);
  if (!samaAman(req.headers.get("x-internal-secret") ?? "", SECRET)) return json({ ok: false }, 401);
  const b = await req.json().catch(() => ({}));
  if (b.action !== "tick") return json({ ok: false, error: "action tidak dikenal" }, 400);
  try {
    return json({ ok: true, ...await kirimAntrean() });
  } catch (e) {
    console.error("portal-laporan:", (e as Error).message);
    return json({ ok: false }, 500);
  }
});
