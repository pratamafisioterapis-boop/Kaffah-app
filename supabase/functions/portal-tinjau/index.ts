// Review portal dan PDF pasien dari grup Telegram "review", tanpa tanggal lahir (docs/TINJAU_PORTAL.md). Hanya klinik Kaffah.
//
// Pemanggilan (verify_jwt = false, diperiksa sendiri):
//  - header x-internal-secret: { action: "tick" } dari SOAP yang baru disimpan dan cron (kirim dan perbarui kartu), { telegram_update } dari telegram-webhook
//    (tombol tj:, /pasien, /perbaikan, /tutup, balasan catatan, /start tinjau_...). Hanya akun owner (TELEGRAM_CHAT_ID).
//  - halaman /tinjau di dalam Telegram: { aksi: "masuk", kode, init_data } menukar tanda masuk Telegram milik owner dengan sesi
//    30 menit untuk satu SOAP, lalu { aksi: "portal" | "booking" | "media" | "pdf" | "acuan" | "tandai", sesi, ... }.
//
// Data pasien hanya dibaca (tinjau_baca di database). Tidak ada WhatsApp atau notifikasi ke pasien dari sini.
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_INTERNAL_SECRET
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  bacaMulai, bacaPerintah, bacaTombol, type Bot, JENIS, type Kartu, kartuTeks, penggunaDari, samaAman, tautan, tombolJenis, tombolKartu, tombolPribadi,
} from "../_shared/tinjau.ts";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const OWNER = String(Deno.env.get("TELEGRAM_CHAT_ID") ?? "");
const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET") ?? "";
const ASAL = ["https://kaffahphysio.id", "https://www.kaffahphysio.id"];
const UMUR_MEDIA = 1800; // sama dengan umur sesi

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
// deno-lint-ignore no-explicit-any
type Baris = Record<string, any>;

const rpc = async (nama: string, args: Baris = {}) => {
  const { data, error } = await db.rpc(nama, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
};

// ---------- Telegram ----------
const tg = async (metode: string, isi: Baris): Promise<Baris> => {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${metode}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(isi), signal: AbortSignal.timeout(15000),
  });
  const hasil = await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
  if (!hasil.ok && !/message is not modified/.test(hasil.description ?? "")) console.error(`telegram ${metode} gagal:`, hasil.description);
  return hasil;
};
let botnya: Bot | null = null, botAt = 0;
const bot = async (): Promise<Bot> => {
  // Belum ada Mini App: ditanyakan lagi tiap 30 detik, supaya tombol langsung aktif begitu diatur di BotFather.
  if (!botnya || Date.now() - botAt > (botnya.app ? 600_000 : 30_000)) {
    const r = await tg("getMe", {});
    if (!r.ok) throw new Error("Bot Telegram tidak menjawab");
    botnya = { username: r.result.username, app: !!r.result.has_main_web_app }; botAt = Date.now();
  }
  return botnya;
};
const grup = async () => String((await db.from("telegram_group_routes").select("chat_id").eq("route", "tinjau_portal").maybeSingle()).data?.chat_id ?? "");

const kirimKartu = async (chat: string, k: Kartu, senyap = false) => {
  const b = await bot();
  const isi = { text: kartuTeks(k), reply_markup: tombolKartu(b, k), disable_notification: senyap,
    ...(k.revisi > 0 && k.message_id && k.chat_id === chat ? { reply_parameters: { message_id: k.message_id, allow_sending_without_reply: true } } : {}) };
  let r = await tg("sendMessage", { chat_id: chat, ...isi });
  // Grup biasa yang berubah menjadi supergroup berganti nomor.
  const baru = r.parameters?.migrate_to_chat_id;
  if (baru) {
    chat = String(baru);
    await db.from("telegram_group_routes").update({ chat_id: chat }).eq("route", "tinjau_portal");
    r = await tg("sendMessage", { chat_id: chat, ...isi });
  }
  await rpc("tinjau_terkirim", { p_id: k.id, p_chat: r.ok ? chat : null, p_message: r.ok ? r.result.message_id : null });
  if (r.ok) await db.from("portal_tinjauan").update({ tombol_langsung: b.app }).eq("id", k.id);
  return !!r.ok;
};
const perbaruiKartu = async (k: Kartu, tombol?: Baris) => {
  if (!k.chat_id || !k.message_id) return null;
  return await tg("editMessageText", { chat_id: k.chat_id, message_id: k.message_id, text: kartuTeks(k), reply_markup: tombol ?? tombolKartu(await bot(), k) });
};

// Kartu yang terkirim sebelum Mini App bot diatur: tombolnya diganti sekali menjadi yang membuka halaman langsung di atas grup.
const gantiTombol = async () => {
  const b = await bot();
  if (!b.app) return;
  const { data } = await db.from("portal_tinjauan").select("id").eq("tombol_langsung", false).not("message_id", "is", null)
    .gt("created_at", new Date(Date.now() - 7 * 86400_000).toISOString()).order("created_at", { ascending: false }).limit(10);
  for (const { id } of data ?? []) {
    const k = await rpc("tinjau_kartu", { p_id: id }) as Kartu;
    const r = await tg("editMessageReplyMarkup", { chat_id: k.chat_id, message_id: k.message_id, reply_markup: tombolKartu(b, k) });
    if (r.ok || r.error_code === 400) await db.from("portal_tinjauan").update({ tombol_langsung: true }).eq("id", id);
  }
};

const kirimAntrean = async () => {
  const chat = await grup();
  if (!chat) return { terkirim: 0 };
  const jam = (new Date().getUTCHours() + 8) % 24; // WITA
  let terkirim = 0;
  for (const k of (await rpc("tinjau_antre", { p_batas: 10 })) as Kartu[]) if (await kirimKartu(chat, k, jam >= 21 || jam < 7)) terkirim++;
  // Hasil setelah terapi atau perubahan SOAP yang menyusul: kartu yang sama ditulis ulang. Gagal sementara dicoba lagi nanti;
  // penolakan tetap (pesannya sudah dihapus, isinya sama) tidak diulang.
  let diperbarui = 0;
  for (const k of (await rpc("tinjau_perubahan", { p_batas: 10 })) as (Kartu & { tampil_soap: string; tampil_setelah: string | null })[]) {
    const r = await perbaruiKartu(k);
    if (r?.ok) diperbarui++;
    if (r?.ok || r?.error_code === 400) await rpc("tinjau_diperbarui", { p_id: k.id, p_soap: k.tampil_soap, p_setelah: k.tampil_setelah });
  }
  await gantiTombol();
  return { terkirim, diperbarui };
};

const tanganiTombol = async (cb: Baris) => {
  const jawab = (text?: string) => tg("answerCallbackQuery", { callback_query_id: cb.id, ...(text ? { text } : {}) });
  const t = bacaTombol(String(cb.data ?? "")), chat = String(cb.message?.chat?.id ?? "");
  if (!t) return false;
  if (String(cb.from?.id) !== OWNER || !chat || chat !== await grup()) { await jawab("Tidak diizinkan."); return true; }
  if (t.aksi === "c") {
    const k = await rpc("tinjau_siapkan", { p_patient: t.id }) as Kartu | null;
    await jawab(k ? undefined : "Pasien ini belum punya SOAP.");
    if (k) await kirimKartu(chat, k);
    return true;
  }
  if (t.aksi === "o" || t.aksi === "u") {
    const k = await rpc("tinjau_tandai", { p_id: t.id, p_status: t.aksi === "o" ? "oke" : "menunggu" }) as Kartu | null;
    await jawab(!k ? "SOAP ini sudah tidak ada." : t.aksi === "o" ? "Ditandai oke" : undefined);
    if (k) await perbaruiKartu({ ...k, chat_id: chat, message_id: cb.message.message_id });
    return true;
  }
  const { data: baris } = await db.from("portal_tinjauan").select("id, patients(full_name)").eq("id", t.id).maybeSingle();
  if (!baris) { await jawab("SOAP ini sudah tidak ada."); return true; }
  await jawab();
  const di = { chat_id: chat, message_id: cb.message.message_id };
  if (t.aksi === "x") await tg("editMessageReplyMarkup", { ...di, reply_markup: tombolJenis(t.id) });
  else {
    const k = await rpc("tinjau_kartu", { p_id: t.id }) as Kartu;
    await tg("editMessageReplyMarkup", { ...di, reply_markup: tombolKartu(await bot(), k) });
    if (t.aksi === "b") return true;
    const jenis = t.aksi === "s" ? "soap" : "tampilan";
    const r = await tg("sendMessage", {
      chat_id: chat, text: `Balas pesan ini: apa yang perlu diperbaiki di ${JENIS[jenis]} ${k.nama}?`,
      reply_markup: { force_reply: true, input_field_placeholder: "Tulis perbaikannya" }, reply_parameters: { message_id: di.message_id, allow_sending_without_reply: true },
    });
    if (r.ok) await db.from("portal_tinjauan").update({ jenis, tanya_message_id: r.result.message_id, chat_id: chat, message_id: di.message_id }).eq("id", t.id);
  }
  return true;
};

const tanganiPesan = async (msg: Baris) => {
  if (String(msg.from?.id) !== OWNER || typeof msg.text !== "string") return false;
  const chat = String(msg.chat?.id), kata = (text: string, lain: Baris = {}) => tg("sendMessage", { chat_id: chat, text, ...lain });
  const mulai = chat === OWNER ? bacaMulai(msg.text) : null;
  if (mulai) {
    const { data } = await db.from("portal_tinjauan").select("patients(full_name)").eq("kode", mulai.kode).maybeSingle();
    const nama = (data as Baris | null)?.patients?.full_name;
    await kata(nama ? `Review ${nama}` : "SOAP ini sudah tidak ada.", nama ? { reply_markup: tombolPribadi(mulai.kode) } : {});
    return true;
  }
  if (chat !== await grup()) return false;
  const p = bacaPerintah(msg.text);
  if (p?.perintah === "tutup") {
    const n = await rpc("tinjau_tutup") as number;
    await kata(n ? `${n} halaman review yang masih terbuka sudah ditutup.` : "Tidak ada halaman review yang terbuka.");
    return true;
  }
  if (p?.perintah === "perbaikan") {
    const daftar = await rpc("tinjau_daftar_perbaikan") as Kartu[], b = await bot();
    await kata(daftar.length ? `${daftar.length} belum selesai diperbaiki:\n\n${daftar.map((k, i) => `${i + 1}. ${k.nama} (${JENIS[k.jenis ?? "soap"]})\n${k.catatan}`).join("\n\n")}` : "Tidak ada yang perlu diperbaiki.",
      daftar.length ? { reply_markup: { inline_keyboard: daftar.map((k, i) => [{ text: `${i + 1}. ${k.nama}`, url: tautan(b, "p", k.kode) }]) } } : {});
    return true;
  }
  if (p?.perintah === "pasien") {
    if (p.isi.length < 3) { await kata("Tulis namanya, minimal 3 huruf. Contoh: /pasien sari"); return true; }
    const hasil = await rpc("tinjau_cari", { p_kata: p.isi }) as Baris[];
    if (hasil.length === 1) { const k = await rpc("tinjau_siapkan", { p_patient: hasil[0].id }) as Kartu | null; if (k) await kirimKartu(chat, k); }
    else await kata(hasil.length ? "Pilih pasiennya:" : `Tidak ada pasien dengan SOAP bernama "${p.isi.slice(0, 60)}".`,
      hasil.length ? { reply_markup: { inline_keyboard: hasil.map((h) => [{ text: `${h.nama} · ${h.rm ?? ""}`, callback_data: `tj:c:${h.id}` }]) } } : {});
    return true;
  }
  const balas = msg.reply_to_message?.message_id;
  if (!balas) return false;
  const { data: baris } = await db.from("portal_tinjauan").select("id, jenis").eq("chat_id", chat).eq("tanya_message_id", balas).maybeSingle();
  if (!baris) return false;
  const k = await rpc("tinjau_tandai", { p_id: baris.id, p_status: "perbaiki", p_jenis: baris.jenis, p_catatan: msg.text }) as Kartu;
  await perbaruiKartu(k);
  await kata(k.jenis === "soap" ? `Dicatat. ${k.terapis ?? "Terapisnya"} dikabari di aplikasi, dan kartunya muncul lagi setelah SOAP diubah.` : "Dicatat. Daftarnya ada di /perbaikan.",
    { reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true } });
  return true;
};

// ---------- Halaman review ----------
const tandaTangani = async (bucket: string, jalur: string[]) => {
  const unik = [...new Set(jalur)];
  if (!unik.length) return new Map<string, string>();
  const { data } = await db.storage.from(bucket).createSignedUrls(unik, UMUR_MEDIA);
  return new Map((data ?? []).flatMap((d, i) => (d.signedUrl && !d.error ? [[unik[i], d.signedUrl] as [string, string]] : [])));
};
// Bentuk dan letak sampul sama dengan portal-exercise-video; ubah keduanya bersama.
const sampul = (jalur: string, id: string) => (jalur.startsWith("clinic/") ? jalur.replace(/\.[^./]+$/, ".poster.jpg") : `posters/${id}.jpg`);
const media = async (baris: Baris[]) => {
  const video = baris.filter((m) => m.video_path);
  const [v, g] = await Promise.all([
    tandaTangani("exercise-videos", video.flatMap((m) => [m.video_path, sampul(m.original_path, m.exercise_id)])),
    tandaTangani("exercise-illustrations", baris.flatMap((m) => [...(m.image_path ? [m.image_path] : []), ...m.steps.map((s: Baris) => s.path)])),
  ]);
  return Object.fromEntries(baris.map((m) => [m.exercise_id, {
    url: v.get(m.video_path) ?? null, poster: (m.original_path && v.get(sampul(m.original_path, m.exercise_id))) || null, image: g.get(m.image_path) ?? null,
    images: m.steps.flatMap((s: Baris) => (g.has(s.path) ? [{ step_number: s.step_number, url: g.get(s.path) }] : [])),
  }]));
};
const daftarTeks = (x: unknown, maks: number) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === "string" && i.length > 0 && i.length <= 200).slice(0, maks) : []);

const halaman = async (b: Baris): Promise<[Baris, number]> => {
  if (b.aksi === "masuk") {
    const init = String(b.init_data ?? "").slice(0, 8000), siapa = await penggunaDari(init, BOT_TOKEN);
    if (siapa === null) return [{ alasan: "tanda_masuk" }, 401];
    if (String(siapa) !== OWNER) return [{ alasan: "bukan_owner" }, 403];
    const r = await rpc("tinjau_masuk", { p_kode: String(b.kode ?? "").slice(0, 64), p_user: siapa, p_init: init });
    return [r, r.ok ? 200 : 403];
  }
  const sesi = String(b.sesi ?? "").slice(0, 128), baca = (apa: string, args: Baris = {}) => rpc("tinjau_baca", { p_sesi: sesi, p_apa: apa, p_args: args });
  if (b.aksi === "portal" || b.aksi === "booking" || b.aksi === "pdf") return [{ data: await baca(b.aksi) }, 200];
  if (b.aksi === "media") return [{ data: await media(await baca("media", { ids: daftarTeks(b.ids, 50) })) }, 200];
  if (b.aksi === "acuan") {
    const { gambar, ...lain } = await baca("acuan", { kunci: daftarTeks(b.kunci, 40), diagnosa: daftarTeks(b.diagnosa, 20), latihan: daftarTeks(b.latihan, 50) });
    const g = await tandaTangani("exercise-illustrations", gambar.map((x: Baris) => x.path));
    return [{ data: { ...lain, gambar: gambar.map((x: Baris) => ({ exercise_id: x.exercise_id, url: g.get(x.path) ?? null })) } }, 200];
  }
  if (b.aksi === "tandai") {
    const status = ["oke", "perbaiki", "menunggu"].includes(b.status) ? b.status : null, jenis = b.jenis === "soap" || b.jenis === "tampilan" ? b.jenis : null;
    if (!status) return [{ alasan: "tidak_dikenal" }, 400];
    const { id } = await baca("kartu") as Kartu;
    const k = await rpc("tinjau_tandai", { p_id: id, p_status: status, p_jenis: jenis, p_catatan: String(b.catatan ?? "") }) as Kartu;
    await perbaruiKartu(k).catch((e) => console.error("kartu grup:", (e as Error).message));
    return [{ data: k }, 200];
  }
  return [{ alasan: "tidak_dikenal" }, 400];
};

Deno.serve(async (req) => {
  const asal = req.headers.get("origin") ?? "";
  const kepala = { "Content-Type": "application/json", "Cache-Control": "no-store", ...(ASAL.includes(asal)
    ? { "Access-Control-Allow-Origin": asal, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", Vary: "Origin" } : {}) };
  const json = (isi: unknown, status = 200) => new Response(JSON.stringify(isi), { status, headers: kepala });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: kepala });
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!BOT_TOKEN || !OWNER || !SECRET) return json({ ok: false, error: "Secret Telegram belum lengkap" }, 500);
  const b = await req.json().catch(() => ({})) as Baris;

  const rahasia = req.headers.get("x-internal-secret");
  if (rahasia !== null) {
    if (!samaAman(rahasia, SECRET)) return json({ ok: false }, 401);
    try {
      if (b.action === "tick") return json({ ok: true, ...await kirimAntrean() });
      const u = b.telegram_update;
      if (u) return json({ ok: true, handled: u.callback_query ? await tanganiTombol(u.callback_query) : u.message ? await tanganiPesan(u.message) : false });
      return json({ ok: false, error: "action tidak dikenal" }, 400);
    } catch (e) {
      console.error("portal-tinjau:", (e as Error).message);
      return json({ ok: false, handled: false }, 500);
    }
  }
  try {
    const [isi, status] = await halaman(b);
    return json(isi, status);
  } catch (e) {
    const kode = (e as { code?: string }).code;
    if (kode === "28000") return json({ alasan: "berakhir" }, 401);
    if (kode === "P0001") return json({ alasan: "catatan" }, 400);
    console.error("portal-tinjau halaman:", kode, (e as Error).message);
    return json({ alasan: "gagal" }, 500);
  }
});
