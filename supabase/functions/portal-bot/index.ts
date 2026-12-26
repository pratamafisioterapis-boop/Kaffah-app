// Bot penjawab pesan pasien (atau keluarganya) di portal (docs/BOT_PORTAL.md). Hanya klinik Kaffah.
//
// Pemanggilan (verify_jwt = false, header x-internal-secret):
//  - { action: "tick", tunggu? } dari pemicu pesan portal dan cron: menyiapkan jawaban, mengabari terapis, mengirim kartu ke grup Telegram.
//  - { telegram_update } dari telegram-webhook: tombol pb:, kalimat pengganti, /botportal. Hanya akun owner (TELEGRAM_CHAT_ID).
//  - { action: "uji", kasus: [...] }: menjalankan putusan bot pada kasus yang dikirim, tanpa membaca atau menulis database dan tanpa Telegram.
//
// Mode 'tombol' (bawaan): tidak ada yang masuk ke portal sebelum owner menekan Kirim. Tidak ada WhatsApp ke pasien dari sini.
// Secrets: ANTHROPIC_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_INTERNAL_SECRET
import { createClient } from "npm:@supabase/supabase-js@2";
import { aturUsaha, batasSingkat, hanyaHaiku } from "../_shared/ai_model.ts";
import {
  AWAL_TANYA, bacaSetelan, bacaTombol, type Bahan, gentingkah, kalimatTeruskan, type Kartu, kartuTeks, kartuTombol, MODE, type Putusan, putuskan, singkatNama, type Tanya,
} from "../_shared/portal_bot.ts";
import { samaAman } from "../_shared/tinjau.ts";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const OWNER = String(Deno.env.get("TELEGRAM_CHAT_ID") ?? "");
const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET") ?? "";
const MODEL = hanyaHaiku(null);
const KAFFAH = "bfdc3fd8-a052-4753-a5b7-229930b3237a";
const RUTE = "portal_aktivitas"; // grup yang sama dengan kabar pesan pasien, jadi kartunya membalas kabar itu

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
// deno-lint-ignore no-explicit-any
type Baris = Record<string, any>;
const rpc = async (nama: string, args: Baris = {}) => {
  const { data, error } = await db.rpc(nama, args);
  if (error) throw new Error(`${nama}: ${error.message}`);
  return data;
};

// ---------- AI ----------
const tanya: Tanya = async (sistem, isi, usaha) => {
  for (let ke = 0; ; ke++) {
    let r: Response;
    try {
      r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: AbortSignal.timeout(40000),
        headers: { "Content-Type": "application/json", "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "", "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: MODEL, max_tokens: batasSingkat(2200), ...aturUsaha(MODEL, usaha), system: [{ type: "text", text: sistem, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: isi }] }),
      });
    } catch (e) {
      if (ke) throw e;
      continue;
    }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (!ke && (r.status === 429 || r.status >= 500)) { await new Promise((s) => setTimeout(s, 2000)); continue; }
      throw new Error(`Anthropic ${r.status}: ${d?.error?.message ?? ""}`);
    }
    const u = d.usage ?? {}, hari = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
    await db.rpc("wa_ai_usage_add", { p_day: hari, p_model: MODEL, p_in: u.input_tokens ?? 0, p_cr: u.cache_read_input_tokens ?? 0, p_cw: u.cache_creation_input_tokens ?? 0, p_out: u.output_tokens ?? 0 }).then(() => {}, () => {});
    return (d.content ?? []).filter((b: Baris) => b.type === "text").map((b: Baris) => b.text).join("");
  }
};

// ---------- Telegram ----------
const tg = async (metode: string, isi: Baris): Promise<Baris> => {
  try {
    const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${metode}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(isi), signal: AbortSignal.timeout(10000),
    });
    const h = await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
    if (!h.ok && !/message is not modified/.test(h.description ?? "")) console.error(`telegram ${metode} gagal:`, h.description);
    return h;
  } catch (e) {
    return { ok: false, description: (e as Error).message };
  }
};
/** Grup aktivitas portal; sebelum grupnya ada, chat pribadi owner. */
const tujuan = async () => String((await db.from("telegram_group_routes").select("chat_id").eq("route", RUTE).maybeSingle()).data?.chat_id ?? "") || OWNER;
const malam = () => { const j = (new Date().getUTCHours() + 8) % 24; return j >= 21 || j < 7; }; // WITA

const kirimKartu = async (k: Kartu, chat: string) => {
  const beres = (c?: string, m?: number) => rpc("portal_bot_kartu_selesai", { p_id: k.id, p_versi: k.versi, p_chat: c ?? null, p_message: m ?? null });
  const balas = !!k.kabar_message && k.kabar_chat === chat, isi = { text: kartuTeks(k, !balas), reply_markup: kartuTombol(k), link_preview_options: { is_disabled: true } };
  if (k.message_id && k.chat_id) {
    const r = await tg("editMessageText", { chat_id: k.chat_id, message_id: k.message_id, ...isi });
    if (r.ok || /message is not modified/.test(r.description ?? "")) { await beres(); return true; }
    if (r.error_code !== 400) return false; // gangguan sementara: dicoba lagi
    if (k.status !== "draf") { await beres(); return true; } // kartunya sudah dihapus dan tidak ada lagi yang harus ditekan
  } else if (k.status !== "draf" && k.status !== "terkirim") { await beres(); return true; } // belum sempat tampil dan sudah tidak perlu
  const kirim = (c: string) => tg("sendMessage", {
    chat_id: c, ...isi, disable_notification: k.status !== "draf" || (malam() && !gentingkah(k.golongan)),
    ...(balas ? { reply_parameters: { message_id: k.kabar_message, allow_sending_without_reply: true } } : {}),
  });
  let r = await kirim(chat);
  const baru = r.parameters?.migrate_to_chat_id; // grup biasa yang berubah menjadi supergroup berganti nomor
  if (baru) {
    await db.from("telegram_group_routes").update({ chat_id: String(baru) }).eq("route", RUTE).eq("chat_id", chat);
    chat = String(baru);
    r = await kirim(chat);
  }
  if (r.ok) await beres(chat, r.result.message_id);
  return !!r.ok;
};
const kartuUlang = async (id: string) => { const k = await rpc("portal_bot_kartu", { p_id: id }) as Kartu | null; if (k) await kirimKartu(k, await tujuan()); };

// ---------- Antrean ----------
const olah = async (a: { id: string; message_id: string; percobaan: number }) => {
  let b: Baris | null = null, p: Putusan;
  try {
    b = await rpc("portal_bot_bahan", { p_id: a.id });
    if (!b) return "hilang";
    p = b.pesan.length ? await putuskan(b as unknown as Bahan, tanya) : { keputusan: "diam", golongan: null, alasan: "sudah dibalas", jawaban: null, sumber: [] };
  } catch (e) {
    console.error("portal-bot bahan:", (e as Error).message);
    if (a.percobaan < 2) throw e; // dicoba lagi 3 menit kemudian
    b = b ?? await rpc("portal_bot_bahan", { p_id: a.id, p_data: false }) ?? {};
    p = { keputusan: "teruskan", golongan: "terapis", alasan: "bot sedang gangguan", jawaban: null, sumber: [] };
  }
  const terus = p.keputusan === "teruskan";
  const simpan = await rpc("portal_bot_simpan", {
    p_id: a.id, p_message: a.message_id, p_diam: p.keputusan === "diam", p_golongan: terus ? p.golongan : null, p_alasan: p.alasan,
    p_jawaban: terus ? kalimatTeruskan(p.golongan, b!.panggilan ?? "pasien", b!.terapis ?? null) : p.jawaban, p_sumber: p.sumber,
  });
  if (simpan && b!.mode === "otomatis") await rpc("portal_bot_kirim", { p_id: a.id, p_versi: null, p_oleh: "bot" });
  return p.keputusan;
};

const tick = async (tunggu: number) => {
  if (tunggu > 0) await new Promise((r) => setTimeout(r, Math.min(tunggu, 30) * 1000));
  const antre = await rpc("portal_bot_ambil", { p_batas: 4 }) as { id: string; message_id: string; percobaan: number }[];
  const hasil = await Promise.all(antre.map((a) => olah(a).catch((e) => { console.error("portal-bot olah:", (e as Error).message); return "gagal"; })));
  const dikabari = await rpc("portal_bot_kabari") as number, chat = await tujuan();
  let kartu = 0;
  for (const k of await rpc("portal_bot_kartu_ambil", { p_batas: 8 }) as Kartu[]) if (await kirimKartu(k, chat)) kartu++;
  for (const i of await rpc("portal_bot_ingatkan") as Baris[]) {
    const oleh = i.golongan === "jadwal" || i.golongan === "admin" ? "admin" : singkatNama(i.terapis) || "terapisnya";
    await tg("sendMessage", { chat_id: i.chat_id, reply_parameters: { message_id: i.message_id, allow_sending_without_reply: true },
      text: i.terkirim ? `⏰ 3 jam, pesan ${i.panggilan} belum dijawab ${oleh}.` : `⏰ 3 jam, balasan untuk ${i.panggilan} belum dikirim.` });
  }
  return { hasil, dikabari, kartu };
};

// ---------- Tombol dan balasan owner ----------
const tanganiTombol = async (cb: Baris) => {
  const t = bacaTombol(cb.data ?? ""), chat = String(cb.message?.chat?.id ?? "");
  const jawab = (text?: string) => tg("answerCallbackQuery", { callback_query_id: cb.id, ...(text ? { text } : {}) });
  if (!t) return false;
  if (String(cb.from?.id) !== OWNER || !chat || (chat !== OWNER && chat !== await tujuan())) { await jawab("Tidak diizinkan."); return true; }
  const k = await rpc("portal_bot_kartu", { p_id: t.id }) as Kartu | null;
  if (!k) { await jawab("Pesan ini sudah tidak ada."); return true; }
  if (t.aksi === "u") {
    if (k.status === "ganti" || k.status === "lewati") { await jawab("Kartunya sudah berubah."); await kartuUlang(t.id); return true; }
    await jawab();
    const r = await tg("sendMessage", { chat_id: chat, text: `${AWAL_TANYA}${k.panggilan}. Nanti Bapak masih tekan Kirim.`,
      reply_markup: { force_reply: true, input_field_placeholder: "Tulis kalimatnya" }, reply_parameters: { message_id: cb.message.message_id, allow_sending_without_reply: true } });
    if (r.ok) await db.from("portal_bot_jawaban").update({ tanya_message_id: r.result.message_id }).eq("id", t.id);
    return true;
  }
  const hasil = t.aksi === "k" ? await rpc("portal_bot_kirim", { p_id: t.id, p_versi: t.versi, p_oleh: "owner" })
    : t.aksi === "l" ? await rpc("portal_bot_lewati", { p_id: t.id, p_versi: t.versi })
    : await rpc("portal_bot_teruskan", { p_id: t.id, p_versi: t.versi, p_kalimat: kalimatTeruskan("terapis", k.panggilan, k.terapis) });
  await jawab(({ terkirim: "Terkirim ke portal", sudah: "Sudah terkirim", dibalas: "Sudah dibalas dari aplikasi", dilewati: "Dilewati", diteruskan: "Diteruskan", berubah: "Kartunya sudah berubah, cek lagi" } as Record<string, string>)[hasil]);
  if (hasil === "diteruskan") await rpc("portal_bot_kabari");
  await kartuUlang(t.id);
  return true;
};

const tanganiPesan = async (msg: Baris) => {
  if (String(msg.from?.id) !== OWNER || typeof msg.text !== "string") return false;
  const chat = String(msg.chat?.id), grup = await tujuan();
  if (chat !== OWNER && chat !== grup) return false;
  const kata = (text: string) => tg("sendMessage", { chat_id: chat, text, reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true } });
  const s = bacaSetelan(msg.text);
  if (s) {
    if (s.mode) { const { error } = await db.from("portal_bot_setelan").update({ mode: s.mode, updated_at: new Date().toISOString() }).eq("clinic_id", KAFFAH); if (error) { await kata("Setelan belum tersimpan. Coba lagi."); return true; } }
    const { data } = await db.from("portal_bot_setelan").select("mode").eq("clinic_id", KAFFAH).maybeSingle();
    await kata(`${MODE[data?.mode] ?? "Setelan belum ada."}${s.mode ? "" : "\nUbah: /botportal tombol, /botportal otomatis, /botportal mati"}`);
    return true;
  }
  const balas = msg.reply_to_message?.message_id;
  if (!balas || !String(msg.reply_to_message?.text ?? "").startsWith(AWAL_TANYA)) return false;
  const { data } = await db.from("portal_bot_jawaban").select("id").eq("tanya_message_id", balas).maybeSingle();
  const baru = data && await rpc("portal_bot_ubah", { p_id: data.id, p_teks: msg.text }) as string | null;
  if (!baru) { await kata("Kartunya sudah berubah. Tekan Ubah lagi di kartu terakhir."); return true; }
  await kartuUlang(data.id);
  await kartuUlang(baru);
  return true;
};

Deno.serve(async (req) => {
  const json = (isi: unknown, status = 200) => new Response(JSON.stringify(isi), { status, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!BOT_TOKEN || !OWNER || !SECRET) return json({ ok: false, error: "Secret Telegram belum lengkap" }, 500);
  if (!samaAman(req.headers.get("x-internal-secret") ?? "", SECRET)) return json({ ok: false }, 401);
  const b = await req.json().catch(() => ({})) as Baris;
  try {
    if (b.action === "tick") return json({ ok: true, ...await tick(Number(b.tunggu) || 0) });
    if (b.action === "uji" && Array.isArray(b.kasus)) {
      return json({ ok: true, hasil: await Promise.all(b.kasus.slice(0, 12).map(async (x: Baris) => {
        const p = await putuskan(x as unknown as Bahan, tanya);
        return { ...p, pesan: x.pesan, kabar: p.keputusan === "teruskan" ? kalimatTeruskan(p.golongan, x.panggilan, x.terapis ?? null) : null };
      })) });
    }
    const u = b.telegram_update;
    if (u) return json({ ok: true, handled: u.callback_query ? await tanganiTombol(u.callback_query) : u.message ? await tanganiPesan(u.message) : false });
    return json({ ok: false, error: "action tidak dikenal" }, 400);
  } catch (e) {
    console.error("portal-bot:", (e as Error).message);
    return json({ ok: false, handled: false }, 500);
  }
});
