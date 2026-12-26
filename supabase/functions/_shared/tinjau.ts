// Bagian murni review portal lewat Telegram (fungsi portal-tinjau, docs/TINJAU_PORTAL.md).
// Uji: node scripts/test-tinjau-portal.mjs

export type Kartu = {
  id: string; kode: string; status: "menunggu" | "oke" | "perbaiki"; jenis: "soap" | "tampilan" | null; catatan: string | null; revisi: number;
  chat_id: string | null; message_id: number | null; nama: string; terapis: string | null; tanggal: string; jam: string; sesi_ke: number;
  setelah: boolean; tautan: boolean; ditandai: string | null;
  setelah_at?: string | null; soap_diubah?: string | null; berubah?: boolean; // waktu "YYYY-MM-DD HH.MM"; berubah = isinya berubah sesudah ditandai
};
export type Bot = { username: string; app: boolean };

export const SITUS = "https://kaffahphysio.id/tinjau";
const MAKS_UMUR = 5 * 60; // detik; tanda masuk Telegram yang lebih tua ditolak

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const tanggal = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${BULAN[m - 1]}`;
};
export const JENIS = { soap: "isi SOAP", tampilan: "tampilan" };

/** Isi pesan grup: siapa, kapan, dan hasil review. Tanpa diagnosa, angka, tanggal lahir, atau tautan portal pasien. */
export const kartuTeks = (k: Kartu) => {
  const kepala = k.status === "oke" ? "✅ Oke"
    : k.status === "perbaiki" ? `✏️ Perlu diperbaiki: ${JENIS[k.jenis ?? "soap"]}`
    : k.revisi > 0 ? "🔁 SOAP sudah diubah, cek lagi" : "🔎 Siap dicek";
  const [hari, jam] = (k.ditandai ?? "").split(" ");
  // Kartu yang sama diperbarui bila isinya menyusul atau berubah, jadi waktunya disebut.
  const pukul = (x: string) => { const [h, j] = x.split(" "); return h === k.tanggal ? j : `${tanggal(h)}, ${j}`; };
  return [
    kepala,
    k.nama,
    [k.terapis, `sesi ke-${k.sesi_ke}`, `${tanggal(k.tanggal)}, ${k.jam}`].filter(Boolean).join(" · "),
    k.setelah ? `Hasil setelah terapi diisi${k.setelah_at ? ` ${pukul(k.setelah_at)}` : ""}` : "Hasil setelah terapi belum diisi",
    ...(k.soap_diubah ? [`SOAP diubah ${pukul(k.soap_diubah)}`] : []),
    ...(k.tautan ? [] : ["Pasien belum punya tautan portal aktif"]),
    ...(k.catatan ? ["", `Catatan: ${k.catatan}`] : []),
    ...(jam ? ["", `Dicek ${tanggal(hari)}, ${jam}${k.berubah ? ", sebelum perubahan di atas" : ""}`] : []),
  ].join("\n");
};

// Tautannya hanya membuka bot. Yang membuka diperiksa Telegram (tanda tangan akun), jadi diteruskan ke orang lain tidak berguna.
// Bila Mini App bot sudah diatur di BotFather, halaman langsung terbuka; bila belum, lewat chat pribadi bot dulu.
export const tautan = (bot: Bot, buka: "p" | "d", kode: string) =>
  bot.app ? `https://t.me/${bot.username}?startapp=${buka}_${kode}` : `https://t.me/${bot.username}?start=tinjau_${buka}_${kode}`;

export const tombolKartu = (bot: Bot, k: Kartu) => ({
  inline_keyboard: [
    [{ text: "📱 Portal", url: tautan(bot, "p", k.kode) }, { text: "📄 PDF", url: tautan(bot, "d", k.kode) }],
    k.status === "menunggu"
      ? [{ text: "✅ Oke", callback_data: `tj:o:${k.id}` }, { text: "✏️ Perlu diperbaiki", callback_data: `tj:x:${k.id}` }]
      : [{ text: "↩️ Ubah hasil", callback_data: `tj:u:${k.id}` }],
  ],
});
export const tombolJenis = (id: string) => ({
  inline_keyboard: [
    [{ text: "Isi SOAP", callback_data: `tj:s:${id}` }, { text: "Tampilan", callback_data: `tj:t:${id}` }],
    [{ text: "Batal", callback_data: `tj:b:${id}` }],
  ],
});
/** Tombol di chat pribadi bot: di sini halaman boleh dibuka langsung tanpa pengaturan BotFather. */
export const tombolPribadi = (kode: string) => ({
  inline_keyboard: [[
    { text: "📱 Buka portal", web_app: { url: `${SITUS}?k=p_${kode}` } },
    { text: "📄 Buka PDF", web_app: { url: `${SITUS}?k=d_${kode}` } },
  ]],
});

export const bacaMulai = (teks: string) => {
  const m = teks.trim().match(/^\/start(?:@\w+)?\s+tinjau_([pd])_([\w-]{16,40})$/);
  return m ? { buka: m[1] as "p" | "d", kode: m[2] } : null;
};
export const bacaPerintah = (teks: string) => {
  const m = teks.trim().match(/^\/(pasien|perbaikan|tutup)(?:@\w+)?(?:\s+([\s\S]*))?$/i);
  return m ? { perintah: m[1].toLowerCase() as "pasien" | "perbaikan" | "tutup", isi: (m[2] ?? "").trim() } : null;
};
export const bacaTombol = (data: string) => {
  const m = data.match(/^tj:([oxustbc]):([0-9a-f-]{36})$/);
  return m ? { aksi: m[1], id: m[2] } : null;
};

export const samaAman = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
};
const hmac = async (kunci: Uint8Array, isi: string) => {
  const k = await crypto.subtle.importKey("raw", kunci as unknown as ArrayBuffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(isi)));
};

/**
 * Tanda masuk Telegram Mini App: initData ditandatangani Telegram dengan token bot, jadi id penggunanya tidak bisa dipalsukan.
 * Mengembalikan id pengguna, atau null bila tanda tangannya salah atau sudah lama.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export const penggunaDari = async (initData: string, token: string, kini = Date.now()): Promise<number | null> => {
  const q = new URLSearchParams(initData), hash = q.get("hash") ?? "";
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  q.delete("hash");
  const isi = [...q.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const tanda = await hmac(await hmac(new TextEncoder().encode("WebAppData"), token), isi);
  if (!samaAman([...tanda].map((b) => b.toString(16).padStart(2, "0")).join(""), hash)) return null;
  const umur = kini / 1000 - Number(q.get("auth_date"));
  if (!(umur > -60 && umur < MAKS_UMUR)) return null;
  try {
    const id = JSON.parse(q.get("user") ?? "").id;
    return Number.isSafeInteger(id) ? id : null;
  } catch {
    return null;
  }
};
