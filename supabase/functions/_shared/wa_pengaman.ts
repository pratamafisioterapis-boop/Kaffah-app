// Pengaman balasan agent WA (26 Des 2026), dibuat dari chat nyata saat Haiku diam, menyerahkan ke admin tanpa perlu,
// atau menulis sesuatu yang belum dikerjakan. Semua pemeriksaan di sini murni teks (tanpa jaringan, tanpa AI):
// hasilnya berupa catatan yang dikembalikan ke model supaya ia memperbaiki sendiri SATU kali sebelum pesan dikirim.
// Uji: node --experimental-strip-types scripts/test-wa-pengaman.ts
import { HOMECARE_RE } from "./wa_homecare.ts";

export type Baris = { siapa: "pasien" | "klinik"; teks: string; waktu: string };

/** Pecah transkrip "[YYYY-MM-DD HH:MM] Pasien: ..." menjadi pesan utuh (pesan bisa beberapa baris). */
export function barisChat(transcript: string): Baris[] {
  return String(transcript || "").split(/\n(?=\[\d{4}-\d{2}-\d{2} )/).map((e) => {
    const m = e.match(/^\[([^\]]*)\]\s*(Pasien|Klinik)[^:]*:\s*([\s\S]*)$/);
    return m ? { waktu: m[1], siapa: m[2] === "Pasien" ? "pasien" as const : "klinik" as const, teks: m[3].trim() } : null;
  }).filter((x): x is Baris => !!x);
}

/** Pesan pasien yang belum dibalas (semua pesan pasien sesudah pesan klinik terakhir), digabung. */
export function pesanBelumDibalas(transcript: string): string {
  const b = barisChat(transcript);
  const out: string[] = [];
  for (let i = b.length - 1; i >= 0 && b[i].siapa === "pasien"; i--) out.unshift(b[i].teks);
  return out.join("\n");
}

const klinikTerakhir = (transcript: string) => barisChat(transcript).filter((x) => x.siapa === "klinik").pop()?.teks || "";

/**
 * Pesan pasien yang jelas butuh tanggapan (pertanyaan, keluhan/nyeri/bagian tubuh, urusan jadwal/booking/harga/lokasi).
 * Bila model diam untuk pesan seperti ini, pesan tidak boleh dilewati: dicoba ulang, lalu diserahkan ke admin.
 */
export function needsResponse(body: string): boolean {
  const t = String(body || "").toLowerCase();
  if (!/[a-z]/.test(t)) return false; // hanya emoji/angka/tanda baca
  if (t.includes("?")) return true;
  // Kata tanya tanpa tanda tanya ("Jadi yg dibayar berapa itu") + urusan pembayaran/promo/voucher.
  if (/\b(berapa|brp|apakah|bagaimana|gimana|gmn|kapan|dimana|di mana|siapa|kenapa|mengapa|dibayar|membayar|pembayaran|diskon|promo|voucher|potongan)\b/.test(t)) return true;
  // "paha" dan "buka" sebagai kata utuh: "paham" dan "bukan" bukan urusan klinik ("okee min paham", 18 Des 2026).
  return /(sakit|nyeri|pegal|linu|kaku|bengkak|keluh|cedera|sesak|napas|nafas|pusing|mual|kebas|kesemutan|bahu|leher|punggung|pinggang|lutut|kaki|tangan|lengan|kepala|\bpaha(nya|ku)?\b|betis|pergelangan|reserv|booking|book\b|jadwal|daftar|jam\s*\d|\d{1,2}[.:]\d{2}|harga|tarif|biaya|alamat|lokasi|\bbuka(nya)?\b|tutup|batal|cancel|pindah|ganti|reschedule|besok|hari ini|lusa)/.test(t);
}

const PENUTUP = /^(ha+dir|o+k+e*y*|okay|okey|okai+|si+a+p+|ba+i+k+|i+ya+|ya+|yup|sip+|insya ?allah|terima|kasih|terima ?kasih|tri?makasi+h?|terimakasi+h?|makasi+h?|mksh?|tks|thx|thanks|thank|you|tengs|sama|sama2|amin|a+mi+n|alhamdulillah|noted|monitor|done|banyak|bnyk|kak+a*|ka+|mbak?|mba|bu|ibu|pak|bapak|mas|min|admin|dek|sayang|semua|dulu|ini|itu|nya|deh|dong|aja)$/;

/** Penutup/basa-basi singkat yang memang boleh tidak dibalas ("okee min", "baikk", "siap kak, makasih"). */
export function pesanPenutup(body: string): boolean {
  const kata = String(body || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  if (!kata.length) return true;
  return kata.length <= 8 && kata.every((k) => PENUTUP.test(k));
}

/**
 * Seberapa butuh pesan ini dijawab:
 * "wajib"  = pertanyaan/keluhan/jadwal yang jelas; bila tetap kosong, admin diberi tahu.
 * "mungkin" = kemungkinan butuh jawaban (menjawab pertanyaan klinik, atau tanya dengan kata pendek "apa/bisa/boleh");
 *             model diminta memeriksa sekali lagi, dan boleh tetap diam.
 */
export function perluDijawab(lastBody: string, transcript: string): "wajib" | "mungkin" | "tidak" {
  if (needsResponse(lastBody)) return "wajib";
  if (!/\p{L}/u.test(String(lastBody || "")) || pesanPenutup(lastBody)) return "tidak";
  const t = String(lastBody).toLowerCase();
  if (/\b(otw|on the way|di ?jalan|meluncur|menuju)\b/.test(t)) return "tidak";
  if (/\b(apa|apakah|bisakah|bisa|boleh(kah)?|masih|ada|mau|minta|tolong|gapapa|gpp|yang|yg)\b/.test(t) && !/\bnanti (saya|sy|aku|kami) (kabar|kabr|info|hubung)/.test(t)) return "mungkin";
  const k = klinikTerakhir(transcript).slice(-300);
  if (/\?|boleh dibantu|silakan kabari|mohon (dibantu|info)/i.test(k)) return "mungkin";
  return "tidak";
}

const JADWAL_RE = /jadwal|kosong|slot|booking|\bbook(ed)?\b|reschedule|pindah|undur|majukan|diganti|hari ini|besok|\bbsk\b|lusa|senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|\bjam\s*\d|\bjm\s*\d|\d{1,2}[.:]\d{2}|\bpagi\b|\bsiang\b|\bsore\b|\bmalam\b|\bbuka\b|\blibur(nya)?\b|\btgl\b|tanggal|\bdaftar\b/i;

/** Alasan yang memang bagian admin; selalu langsung diserahkan. */
const ALASAN_MUTLAK_RE = /darurat|gawat|red ?flag|nyeri dada|pingsan|kurang dari 30 menit|(terlalu )?mepet|notify_therapist|fitur kirim ke terapis|komplain|kecewa|refund|marah|slot baru saja/i;
/** Topik yang memang bagian admin, dilihat dari pesan pasien. */
const TOPIK_ADMIN_RE = /home\s?care|home\s?(visit|service|terapi)|kwitansi|kuitansi|invoice|nota\b|rekam medis|resume medis|\bsurat\b|refund|komplain|kecewa|reward|referral|\bref-|apresiasi|voucher|vocer|promo|diskon|potongan|transfer|\btf\b|qris|bayar|payment|total(nya)?\b|telepon|telpon|nomor (hp|wa|pribadi)|lowongan|\bcv\b|rekrut|tertinggal|ketinggalan|nyeri dada|sesak|pingsan|(sudah|sdh|udah|udh)\s+(selesai|slsai|slesai)|selesai jam|batuk|bapil|nebul/i;
const BELUM_JELAS_RE = /(tidak|belum|kurang|ga|gak) (jelas|pasti|menyebut|disebut|diberikan|terdaftar|ditemukan|diketahui|dikenal)|ambigu|kemungkinan|placeholder|tidak tahu maksud|bisa (minta|berarti)/i;

/**
 * Serah-terima pertama ke admin ditahan bila masalahnya bisa diselesaikan agent sendiri (jadwal, atau satu hal yang belum
 * jelas). Pasien tidak dibalas sama sekali saat diserahkan, jadi model diminta memeriksa sekali lagi; panggilan kedua
 * langsung diterima. null = terima sekarang.
 */
export function tahanSerahTerima(i: { reason: string; priority?: string; transcript: string; lastBody: string; identitasDiam?: boolean }): string | null {
  const alasan = String(i.reason || "").trim();
  const pesan = pesanBelumDibalas(i.transcript) || i.lastBody || "";
  if (i.priority === "high" || ALASAN_MUTLAK_RE.test(alasan)) return null;
  // Aturan owner: nama profil tidak cocok dan pasien tidak menyebut nama = diam, admin yang mengurus.
  if (i.identitasDiam && /nama|siapa|identitas|pasien mana/i.test(alasan)) return null;
  if (TOPIK_ADMIN_RE.test(pesan)) return null;
  const jadwal = JADWAL_RE.test(pesan);
  if (!jadwal && (TOPIK_ADMIN_RE.test(alasan) || !(BELUM_JELAS_RE.test(alasan) || alasan.length < 15))) return null;
  return "BELUM diserahkan. Bila diserahkan, pasien tidak dibalas sama sekali, jadi periksa sekali lagi. " +
    (jadwal
      ? "Pesan ini soal jadwal dan itu tugasmu: panggil get_available_slots (atau get_my_appointments/reschedule_booking) lalu jawab. "
      : "") +
    "Bila hanya ada satu hal yang belum jelas (hari, jam, untuk siapa, atau maksudnya), tulis balasan berisi SATU pertanyaan pendek yang menentukan, tanpa menebak. " +
    "Nomor yang belum terdaftar bukan alasan menyerahkan. " +
    "Hanya bila kasusnya memang ada di daftar handoff, atau jawabannya tidak ada di knowledge dan alat, panggil handoff_to_admin sekali lagi dengan alasan yang jelas.";
}

// ------------------------------------------------------------------ riwayat home care lama

/** Kalimat agent yang menanyakan tempat terapi; tidak boleh dihitung sebagai "percakapan home care". */
export const TANYA_TEMPAT_RE = /di klinik atau (di )?rumah|di rumah atau (di )?klinik/i;
const KLINIK_RE = /\bklinik(nya)?\b|\bdi kaffah\b/i;
const TAWARAN_KLINIK_RE = /(fisio|ns)\s+\p{L}+[\s\S]*\d{1,2}[.:]\d{2}/iu;

/**
 * Chat ini dulu membahas home care dan pasien sekarang menanyakan jadwal tanpa menyebut tempat (kasus 26 Des 2026, "Apakah
 * ada jadwal pagi dalam waktu dekat?"): agent menanyakan tempatnya, bukan diam dan bukan langsung memberi jadwal klinik.
 */
export function tempatBelumJelas(transcript: string, lastBody: string): boolean {
  if (!JADWAL_RE.test(lastBody) || HOMECARE_RE.test(lastBody) || KLINIK_RE.test(lastBody)) return false;
  const b = barisChat(transcript);
  let i = -1;
  b.forEach((x, k) => { if (HOMECARE_RE.test(x.teks) && !TANYA_TEMPAT_RE.test(x.teks)) i = k; });
  if (i < 0) return false;
  return !b.slice(i + 1).some((x) => x.siapa === "pasien" ? KLINIK_RE.test(x.teks) : TAWARAN_KLINIK_RE.test(x.teks) || TANYA_TEMPAT_RE.test(x.teks));
}

export const PETUNJUK_TEMPAT =
  "TEMPAT TERAPI BELUM JELAS: chat ini sebelumnya membahas terapi di rumah, dan pesan terakhir menanyakan jadwal tanpa menyebut tempat. " +
  "JANGAN kirim daftar jadwal, JANGAN handoff, dan JANGAN menyebut terapi di rumah tersedia, harga, atau jamnya. " +
  'Balas satu kalimat pendek yang menanyakan tempatnya dan memuat kata-kata "di klinik atau di rumah", mis. "Untuk jadwal paginya, mau terapi di klinik atau di rumah seperti sebelumnya, Pak?"';

/**
 * Pengirim jelas PASIEN home care lama (pernah dilayani: klinik mengabari terapi selesai, menagih, atau menjadwalkan home
 * care). Arahan owner 26 Des 2026: jawab "kami bantu cekkan jadwalnya dulu ke terapisnya", tanpa menyebut hari/jam, lalu admin
 * yang mengonfirmasi ke terapis.
 */
export function pasienHomecareLama(transcript: string, lastBody: string): boolean {
  if (!tempatBelumJelas(transcript, lastBody)) return false;
  return barisChat(transcript).some((x) => x.siapa === "klinik" &&
    /terapi[\s\S]{0,60}sudah selesai|pembayaran lewat transfer|home\s?care(nya)?[\s\S]{0,40}(terjadwal|dijadwalkan|tercatat)|konfirmasi[\s\S]{0,60}home\s?care/i.test(x.teks));
}

/** Balasan untuk pasien home care lama yang menanyakan jadwal. Tanpa hari, jam, harga, atau kata "tersedia". */
export function balasanHomecareLama(transcript: string, lastBody: string): string {
  let sapaan = "kak";
  for (const x of barisChat(transcript).filter((b) => b.siapa === "klinik").reverse()) {
    const m = x.teks.match(/\b(ibu|bu|bapak|pak|mas|mbak|mba|kak)\b/i);
    if (m) { sapaan = ({ ibu: "bu", bapak: "pak", mba: "mbak" } as Record<string, string>)[m[1].toLowerCase()] ?? m[1].toLowerCase(); break; }
  }
  const waktu = lastBody.match(/\b(pagi|siang|sore|malam)\b/i)?.[1]?.toLowerCase();
  return `Baik ${sapaan}, kami bantu cekkan dulu jadwal${waktu ? ` ${waktu}` : ""}nya ke terapisnya ya. Nanti kami kabari lagi 🙏`;
}

/** Pasien menjawab "rumah" atas pertanyaan tempat di atas: lanjut sebagai percakapan home care. */
export function pilihRumah(transcript: string, lastBody: string): boolean {
  return TANYA_TEMPAT_RE.test(klinikTerakhir(transcript)) && /\brumah(nya)?\b|\brmh\b/i.test(lastBody) && !KLINIK_RE.test(lastBody);
}

// ------------------------------------------------------------------ pemeriksaan balasan sebelum dikirim

const jamDari = (t: string) => new Set([...String(t).matchAll(/\b(\d{1,2})[.:](\d{2})\b/g)]
  .filter((m) => +m[1] < 24 && +m[2] < 60).map((m) => `${m[1].padStart(2, "0")}:${m[2]}`));
const rupiahDari = (t: string) => {
  const out = new Set<number>();
  for (const m of String(t).matchAll(/(?:rp\.?\s*)?(\d{1,3}(?:\.\d{3})+|\d+)\s*(rb|ribu|k|jt|juta)?\b/gi)) {
    const n = Number(m[1].replace(/\./g, "")) * (/^(rb|ribu|k)$/i.test(m[2] || "") ? 1e3 : /^(jt|juta)$/i.test(m[2] || "") ? 1e6 : 1);
    if (n >= 10_000) out.add(n);
  }
  return out;
};

export type Temuan = { jenis: string; keras: boolean; catatan: string };

/**
 * Periksa balasan sebelum dikirim. `sumber` = semua data yang sudah dilihat model (chat, data pasien, hasil alat);
 * `pengetahuan` = knowledge klinik (untuk harga). keras = bila tetap salah setelah diperbaiki, jangan dikirim.
 */
export function periksaBalasan(i: {
  reply: string; transcript: string; lastBody: string; sumber: string; pengetahuan: string;
  aksi: string[]; namaDiketahui?: boolean;
}): Temuan | null {
  const r = String(i.reply || "");
  if (!r.trim()) return null;
  const ada = (...t: string[]) => t.some((x) => i.aksi.includes(x));
  const jam = jamDari(r);
  const sumberJam = jamDari(i.sumber);

  // 1. Mengaku sudah mengerjakan sesuatu padahal alatnya belum dipanggil.
  const klaim = r.match(/(?:(?:sudah|telah|udah)\s+(?:kami|saya|kita)|(?:kami|saya)\s+(?:sudah|telah|udah))\s+(?:bantu\s+)?(jadwalkan|booking(?:kan)?|reservasikan|daftarkan|pindahkan|reschedule|undurkan|majukan|batalkan|cancel)/i);
  if (klaim) {
    const kerja = klaim[1].toLowerCase();
    const beres = /batalkan|cancel/.test(kerja)
      ? ada("cancel_booking", "release_slot_hold")
      : ada("create_booking", "reschedule_booking", "confirm_slot_hold") || (jam.size > 0 && /JADWAL TERBOOKING & PAKET/.test(i.sumber));
    if (!beres) {
      return { jenis: "klaim_tanpa_aksi", keras: true, catatan: `Balasanmu menyatakan "${klaim[0]}" tetapi alatnya belum dipanggil atau gagal, jadi itu BELUM terjadi. Panggil alat yang sesuai sekarang bila pasien memang sudah setuju dan datanya lengkap; bila belum, tulis ulang balasan tanpa klaim itu.` };
    }
  }

  // 2. Jam yang ditawarkan tidak ada di data mana pun yang sudah dilihat.
  if (/kosong|tersedia|masih ada|jadwalkan|full booked|penuh/i.test(r)) {
    const asing = [...jam].filter((x) => !sumberJam.has(x));
    if (asing.length) {
      return { jenis: "jam_tidak_ada_di_data", keras: true, catatan: `Jam ${asing.map((x) => x.replace(":", ".")).join(", ")} di balasanmu tidak ada di jadwal yang sudah kamu lihat. Panggil get_available_slots untuk tanggal yang dibahas, lalu tulis ulang hanya dengan jam dari hasilnya.` };
    }
  }

  // 3. Harga yang tidak ada di knowledge atau hasil alat.
  const harga = [...String(r).matchAll(/rp\.?\s*\d[\d.]*(?:\s*(?:rb|ribu|k|jt|juta)\b)?/gi)].flatMap((m) => [...rupiahDari(m[0])]);
  if (harga.length) {
    const tahu = new Set([...rupiahDari(i.pengetahuan), ...rupiahDari(i.sumber)]);
    const asing = harga.filter((h) => !tahu.has(h));
    if (asing.length) {
      return { jenis: "harga_tidak_ada_di_data", keras: true, catatan: `Harga ${asing.map((h) => "Rp" + h.toLocaleString("id-ID")).join(", ")} tidak ada di knowledge atau hasil alat. Panggil calculate_price, atau pakai harga yang tertulis di knowledge, lalu tulis ulang.` };
    }
  }

  // 4. Pasien sudah memberi nama dan jam setelah ditanya nama, tetapi belum dibooking.
  const b = barisChat(i.transcript).slice(-10);
  const tanyaNama = b.reduce((k, x, n) => (x.siapa === "klinik" && /nama lengkap|atas nama siapa|nama pasien|namanya/i.test(x.teks) ? n : k), -1);
  const namaDijawab = tanyaNama >= 0 && b.slice(tanyaNama + 1).some((x) => x.siapa === "pasien");
  const mintaNama = /nama lengkap|atas nama siapa|boleh (tahu|dibantu) nama/i.test(r) && !/teman|keluarga yang ikut|pasien kedua/i.test(r);
  if (mintaNama && namaDijawab && !/lengkapnya yang/i.test(r)) {
    return { jenis: "nama_ditanya_ulang", keras: false, catatan: "Nama sudah ditanyakan dan pasien sudah menjawab. Terima nama itu apa adanya dan jangan ditanyakan lagi: bila hari, jam, dan terapisnya sudah jelas panggil create_booking sekarang; bila belum, tanyakan yang kurang saja. Bila jawaban pasien memang bukan nama, balasanmu boleh tetap." };
  }
  if (mintaNama && i.namaDiketahui) {
    return { jenis: "nama_sudah_ada", keras: false, catatan: "Pengirim sudah terdaftar dan datanya ada di DATA PASIEN TERDAFTAR. Bila jadwal ini untuk pasien itu, jangan minta nama: pakai patient_id-nya. Bila untuk orang lain yang belum terdaftar, balasanmu boleh tetap." };
  }

  // 5. Berjanji mengecek/mengabari tanpa ada yang mengerjakan: pasien menunggu, tidak ada yang tahu.
  if (/(kami|saya)\s+(cek|cekkan|tanyakan|pastikan|konfirmasi(kan)?)\s+(dulu|dahulu|terlebih)/i.test(r)
    && !ada("notify_therapist", "waiting_list", "handoff", "hold_reminder")) {
    return { jenis: "janji_tanpa_tindak_lanjut", keras: false, catatan: "Balasanmu berjanji mengecek dulu, padahal tidak ada yang akan mengecek setelah pesan ini. Cek sekarang dengan alat (jadwal, data pasien) lalu jawab langsung. Bila tidak bisa dijawab dari alat atau knowledge, panggil notify_therapist atau handoff_to_admin." };
  }

  // 6. Mengulang pesan klinik sebelumnya persis: pasien sudah membacanya.
  const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const kl = klinikTerakhir(i.transcript);
  if (norm(r).length > 40 && norm(r) === norm(kl)) {
    return { jenis: "balasan_berulang", keras: false, catatan: "Balasanmu sama persis dengan pesan klinik sebelumnya. Pasien sudah membacanya: tanggapi pesan terakhir pasien dengan kalimat baru, dan maju satu langkah." };
  }
  return null;
}

/** Catatan untuk model saat balasannya kosong padahal pesan pasien mungkin/pasti butuh jawaban. */
export function catatanKosong(tingkat: "wajib" | "mungkin"): string {
  return tingkat === "wajib"
    ? "Balasanmu kosong, padahal pesan terakhir pasien BUTUH jawaban. Baca lagi riwayatnya: bila ini lanjutan booking (nama, keluhan, jam, atau \"boleh\"), lanjutkan bookingnya dengan alat; bila pertanyaan, jawab dari knowledge atau alat; bila satu hal belum jelas, tanyakan itu saja. Kosong hanya boleh bila booking/perubahan jadwal baru saja berhasil. Bila memang bagian admin, panggil handoff_to_admin."
    : "Balasanmu kosong. Periksa sekali lagi apakah pesan terakhir pasien menjawab pertanyaan klinik (nama, pilihan jam, keluhan) atau menanyakan sesuatu. Bila ya, tanggapi atau lanjutkan bookingnya. Bila memang hanya penutup, atau jadwalnya sudah tercatat dan tidak ada yang perlu dijawab, tulis lagi <balasan>[[KOSONG]]</balasan>.";
}
