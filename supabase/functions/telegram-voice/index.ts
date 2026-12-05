// Laporan suara Telegram untuk owner Kaffah: asisten "melapor" lewat voice note.
//
// TANPA AI Anthropic / kredit AI. Isi laporan dari database (tgreport.build_nightly_report),
// diubah jadi naskah lisan dengan aturan teks biasa, lalu dibacakan oleh Google Cloud
// Text-to-Speech (suara pria). Balasan suara owner diubah jadi teks oleh Google
// Speech-to-Text lalu dicocokkan dengan kata kunci (bukan AI generatif).
//
// Deploy dengan --no-verify-jwt; dijaga header x-internal-secret (= TELEGRAM_INTERNAL_SECRET).
//
// Body:
//   { "action": "report", "kind": "keuangan"|"operasional"|"semua", "date": "YYYY-MM-DD"? }
//        dipanggil cron malam; diam saja bila GOOGLE_SPEECH_API_KEY belum dipasang.
//   { "action": "report_from_text", "text": "laporan keuangan" }   (dari telegram-webhook)
//   { "action": "voice_reply", "file_id": "...", "duration": 5 }    (dari telegram-webhook)
//
// Laporan selalu dikirim ke chat pribadi owner (TELEGRAM_CHAT_ID), bukan ke grup.
//
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_INTERNAL_SECRET,
//          GOOGLE_SPEECH_API_KEY (API key Google Cloud dengan Text-to-Speech + Speech-to-Text aktif),
//          GOOGLE_TTS_VOICE (opsional, default id-ID-Wavenet-B = pria)
import { createClient } from "npm:@supabase/supabase-js@2";
import { decodeBase64, encodeBase64 } from "jsr:@std/encoding@1/base64";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
const CHAT_ID = Deno.env.get("TELEGRAM_CHAT_ID");
const SECRET = Deno.env.get("TELEGRAM_INTERNAL_SECRET");
const GKEY = Deno.env.get("GOOGLE_SPEECH_API_KEY");
const VOICE = Deno.env.get("GOOGLE_TTS_VOICE") || "id-ID-Wavenet-B"; // B dan D = pria
const WITA_OFFSET_MS = 8 * 3600 * 1000;
const MAX_CHUNK = 4000; // batas Google TTS 5000 byte per permintaan
const MAX_VOICE_SECONDS = 60; // batas Speech-to-Text sinkron

type Kind = "keuangan" | "operasional" | "semua";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function safeEqual(a: string, b: string) {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

// ---------- Telegram ----------
async function tgText(text: string) {
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT_ID, text }),
  }).catch(() => null);
}

async function tgVoice(audio: Uint8Array, caption?: string) {
  const form = new FormData();
  form.append("chat_id", String(CHAT_ID));
  if (caption) form.append("caption", caption);
  form.append("voice", new Blob([audio], { type: "audio/ogg" }), "laporan.ogg");
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendVoice`, { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) throw new Error(String(data?.description || `Telegram HTTP ${res.status}`));
}

// ---------- Google TTS / STT ----------
async function synthesize(text: string): Promise<Uint8Array> {
  const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${GKEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: "id-ID", name: VOICE },
      audioConfig: { audioEncoding: "OGG_OPUS", speakingRate: 1.0 },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.audioContent) {
    throw new Error(`Text-to-Speech gagal: ${String(data?.error?.message || res.status).slice(0, 200)}`);
  }
  return decodeBase64(data.audioContent);
}

async function transcribe(audio: Uint8Array): Promise<string> {
  const res = await fetch(`https://speech.googleapis.com/v1/speech:recognize?key=${GKEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      config: { encoding: "OGG_OPUS", sampleRateHertz: 48000, languageCode: "id-ID", model: "default" },
      audio: { content: encodeBase64(audio) },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Speech-to-Text gagal: ${String(data?.error?.message || res.status).slice(0, 200)}`);
  return String(data?.results?.[0]?.alternatives?.[0]?.transcript ?? "").trim();
}

// ---------- Naskah lisan ----------
function rupiahSpeech(n: number): string {
  if (n === 0) return "nol rupiah";
  const neg = n < 0;
  let v = Math.abs(Math.round(n));
  if (v < 1000) return `${neg ? "minus " : ""}${v} rupiah`;
  const parts: string[] = [];
  const m = Math.floor(v / 1e9); v %= 1e9;
  const j = Math.floor(v / 1e6); v %= 1e6;
  const r = Math.floor(v / 1e3); // sisa di bawah seribu dibulatkan
  if (m) parts.push(`${m} miliar`);
  if (j) parts.push(`${j} juta`);
  if (r) parts.push(`${r} ribu`);
  return `${neg ? "minus " : ""}${parts.join(" ")} rupiah`;
}

export function toSpeech(raw: string): string {
  let t = raw;
  // Judul laporan: buang penanda "1/2", "2/2"; "Laporan Malam" jadi "Laporan".
  t = t.replace(/\s*\b[12]\/2\b/g, "").replace(/Laporan Malam/gi, "Laporan");
  // Nominal. Urutan penting: jt dan rb dulu, lalu angka penuh.
  t = t.replace(/(-?)Rp\s?(-?)([\d.]+(?:,\d+)?)\s*jt\b/g, (_m, a, b, n) => `${a || b ? "minus " : ""}${n} juta rupiah`);
  t = t.replace(/(-?)Rp\s?(-?)(\d+)\s*rb\b/g, (_m, a, b, n) => `${a || b ? "minus " : ""}${n} ribu rupiah`);
  t = t.replace(/(-?)Rp\s?(-?)(\d[\d.]*)/g, (_m, a, b, n) => {
    const v = Number(String(n).replace(/\./g, ""));
    return rupiahSpeech(a || b ? -v : v);
  });
  // Persen dan tren.
  t = t.replace(/(\d+(?:,\d+)?)\s*%/g, "$1 persen");
  t = t.replace(/▲\s*/g, "naik ").replace(/▼\s*/g, "turun ");
  t = t.replace(/\bvs\b\.?/gi, "dibanding");
  t = t.replace(/\bBEP\b/g, "titik impas");
  t = t.replace(/([A-Za-z)])\/([A-Za-z]+)/g, "$1 per $2");
  // Buang emoji dan simbol dekorasi.
  t = t.replace(/[\p{Extended_Pictographic}️‍]/gu, "");
  t = t.replace(/[•·|*_~`>#=─—–]+/g, ", ");

  const lines = t.split("\n").map((l) => l.trim().replace(/\s{2,}/g, " ")).filter((l) => l.length > 0);
  const out = lines.map((l) => {
    const isHeading = l === l.toUpperCase() && /[A-Z]/.test(l) && l.length < 40;
    const body = isHeading ? l.charAt(0) + l.slice(1).toLowerCase() : l;
    return /[.!?:]$/.test(body) ? body : body + ".";
  });
  return out.join(" ").replace(/,\s*,/g, ",").replace(/\s+([.,])/g, "$1");
}

function greeting(): string {
  const h = new Date(Date.now() + WITA_OFFSET_MS).getUTCHours();
  if (h < 11) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 18) return "Selamat sore";
  return "Selamat malam";
}

function chunk(script: string): string[] {
  const sentences = script.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && cur.length + s.length + 1 > MAX_CHUNK) {
      chunks.push(cur);
      cur = "";
    }
    cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

// ---------- Kata kunci (tanpa AI) ----------
function detectKind(text: string): Kind | null {
  const t = text.toLowerCase().replace(/[^a-z0-9\s/]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const keu = /\b(keuangan|omzet|omset|pendapatan|uang|kas|cash|pengeluaran|biaya|untung|laba|bep|duit)\b/.test(t);
  const ops = /\b(operasional|operasi|terapis|pasien|jadwal|besok|stok|utilisasi|soap|kerja)\b/.test(t);
  const all = /\b(semua|lengkap|keseluruhan|full)\b/.test(t);
  const asksReport = /\b(lapor|laporan|laporkan|report)\b/.test(t);
  if (all || (keu && ops)) return "semua";
  if (keu) return "keuangan";
  if (ops) return "operasional";
  if (asksReport) return "semua";
  return null;
}

const NOT_UNDERSTOOD =
  "Maaf Pak, saya belum paham. Coba katakan atau ketik: \"laporan keuangan\", \"laporan operasional\", atau \"laporan lengkap\".";

// ---------- Laporan ----------
async function sendReport(kind: Kind, date: string | null) {
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await supabase.rpc("tg_voice_report_texts", { p_date: date });
  if (error || !Array.isArray(data) || data.length === 0) {
    throw new Error(`Data laporan gagal diambil: ${error?.message ?? "kosong"}`);
  }
  const texts = data as string[];
  // build_nightly_report menghasilkan [keuangan, operasional].
  const picks: { label: string; text: string }[] = [];
  if (texts.length === 2) {
    if (kind !== "operasional") picks.push({ label: "Laporan Keuangan", text: texts[0] });
    if (kind !== "keuangan") picks.push({ label: "Laporan Operasional", text: texts[1] });
  } else {
    picks.push({ label: "Laporan", text: texts.join("\n") });
  }

  let first = true;
  for (const p of picks) {
    const script = (first ? `${greeting()}, Pak. ` : "") + toSpeech(p.text) + " Demikian laporannya, Pak.";
    first = false;
    const parts = chunk(script);
    for (let i = 0; i < parts.length; i++) {
      const audio = await synthesize(parts[i]);
      await tgVoice(audio, i === 0 ? `🎙 ${p.label}` : undefined);
    }
  }
}

async function handleAction(body: any) {
  const action = String(body?.action ?? "");
  const owner = action !== "report"; // cron diam bila belum siap; permintaan owner diberi tahu

  if (!GKEY) {
    if (owner) await tgText("⚠️ Laporan suara belum aktif: GOOGLE_SPEECH_API_KEY belum dipasang di Supabase.");
    return { ok: false, skipped: "GOOGLE_SPEECH_API_KEY belum dipasang" };
  }

  try {
    if (action === "report") {
      const kind: Kind = ["keuangan", "operasional", "semua"].includes(body?.kind) ? body.kind : "semua";
      await sendReport(kind, body?.date ? String(body.date) : null);
      return { ok: true };
    }
    if (action === "report_from_text") {
      const kind = detectKind(String(body?.text ?? ""));
      if (!kind) {
        await tgText(NOT_UNDERSTOOD);
        return { ok: true, handled: false };
      }
      await sendReport(kind, null);
      return { ok: true };
    }
    if (action === "voice_reply") {
      if (Number(body?.duration ?? 0) > MAX_VOICE_SECONDS) {
        await tgText("Pesan suaranya terlalu panjang Pak (maksimal 1 menit). Coba singkat saja, mis. \"laporan keuangan\".");
        return { ok: true };
      }
      const f = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getFile?file_id=${encodeURIComponent(String(body?.file_id ?? ""))}`)
        .then((r) => r.json()).catch(() => null);
      const path = f?.result?.file_path;
      if (!path) throw new Error("File suara tidak bisa diambil dari Telegram");
      const audio = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${path}`)).arrayBuffer());
      const heard = await transcribe(audio);
      if (!heard) {
        await tgText("Maaf Pak, suaranya kurang jelas. Coba ulangi.");
        return { ok: true };
      }
      await tgText(`🎙 Saya dengar: "${heard}"`);
      const kind = detectKind(heard);
      if (!kind) {
        await tgText(NOT_UNDERSTOOD);
        return { ok: true, handled: false };
      }
      await sendReport(kind, null);
      return { ok: true };
    }
    return { ok: false, error: "action tidak dikenal" };
  } catch (e) {
    const msg = String((e as Error)?.message || e).slice(0, 300);
    console.error("telegram-voice gagal:", msg);
    await tgText(`⚠️ Laporan suara gagal: ${msg}`);
    return { ok: false, error: msg };
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!BOT_TOKEN || !CHAT_ID || !SECRET) return json({ ok: false, error: "Secret Telegram belum lengkap" }, 500);
  if (!safeEqual(req.headers.get("x-internal-secret") ?? "", SECRET)) return json({ ok: false }, 401);
  const body = await req.json().catch(() => ({}));
  return json(await handleAction(body));
});
