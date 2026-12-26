// Pengaman balasan agent WA (26 Des 2026), dibuat dari chat nyata saat Haiku diam, menyerahkan ke admin tanpa perlu,
// atau menulis sesuatu yang belum dikerjakan. Semua pemeriksaan di sini murni teks (tanpa jaringan, tanpa AI):
// hasilnya berupa catatan yang dikembalikan ke model supaya ia memperbaiki sendiri SATU kali sebelum pesan dikirim.
// Uji: node --experimental-strip-types scripts/test-wa-pengaman.ts
import { HOMECARE_RE } from "./wa_homecare.ts";
import { catatanSesiLewat, LABEL_DOKUMEN, sesiLewatDisebut, type Sesi } from "./wa_sesi.ts";

export type Baris = { siapa: "pasien" | "klinik"; teks: string; waktu: string };

/** Pecah transkrip "[YYYY-MM-DD HH:MM] Pasien: ..." menjadi pesan utuh (pesan bisa beberapa baris). PDF laporan/kwitansi
 *  otomatis dilewati: ia bukan jawaban klinik, jadi pertanyaan sebelum PDF itu tetap terhitung belum dibalas. */
export function barisChat(transcript: string): Baris[] {
  return String(transcript || "").split(/\n(?=\[\d{4}-\d{2}-\d{2} )/).map((e) => {
    const m = e.match(/^\[([^\]]*)\]\s*(Pasien|Klinik)[^:]*:\s*([\s\S]*)$/);
    return m && !e.includes(`] ${LABEL_DOKUMEN}:`) ? { waktu: m[1], siapa: m[2] === "Pasien" ? "pasien" as const : "klinik" as const, teks: m[3].trim() } : null;
  }).filter((x): x is Baris => !!x);
}

/** Pesan pasien yang belum dibalas (semua pesan pasien sesudah pesan klinik terakhir), digabung. */
export function pesanBelumDibalas(transcript: string): string {
  const b = barisChat(transcript);
  const out: string[] = [];
  for (let i = b.length - 1; i >= 0 && b[i].siapa === "pasien"; i--) out.unshift(b[i].teks);
  return out.join("\n");
}

export const klinikTerakhir = (transcript: string) => barisChat(transcript).filter((x) => x.siapa === "klinik").pop()?.teks || "";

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
  if (kutipanTakDikenal(i.transcript, i.lastBody)) return null;
  // Pesan hanya penutup atau menunda ("ok baik, nanti saya kabari"): tidak ada yang perlu dikerjakan admin.
  if (pesanPenutup(pesan) || (pesan.length < 90 && !pesan.includes("?") && /nanti\b.{0,15}\b(kab?a?ri|info|hubungi)/i.test(pesan))) {
    return "BELUM diserahkan. Pesan terakhir pasien hanya penutup atau menunda. Bila pesan klinik sebelumnya menawarkan jadwal dan pasien baru saja setuju, lanjutkan bookingnya; " +
      "bila tidak, balas satu kalimat pendek atau tulis <balasan>[[KOSONG]]</balasan>. Panggil handoff_to_admin sekali lagi hanya bila memang ada pekerjaan admin yang belum tercatat.";
  }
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

/** Pasien home care lama meminta jadwal BARU (bukan menanyakan, memindah, atau membatalkan jadwal yang sudah ada). */
export function mintaJadwalBaru(body: string): boolean {
  const t = String(body || "").toLowerCase().replace(/\b(selamat|assalamu\S*|met)?\s*(pagi|siang|sore|malam|mlm)\s*(kak|ka|pak|bu|ibu|bapak|mba|mbak|mas|min|admin)\b/g, " ");
  if (/jam berapa ya|jadi jam|jadi datang|undur|majukan|reschedule|pindah|ganti|cancel|batal|tidak bisa|(ng?ga|gak?) bisa|sudah (dekat|sampai)|otw|terapisnya|terima ?kasih|makasi/.test(t)) return false;
  return /jadwal|\blanjut|terapi lagi|kapan bisa|booking|\b(besok|bsk|lusa|minggu|senin|selasa|rabu|kamis|jum'?at|sabtu|pagi|siang|sore|malam)\b|\b(jam|jm|tgl|tanggal)\s*\d/.test(t);
}

/** Pasien menjawab "rumah" atas pertanyaan tempat di atas: lanjut sebagai percakapan home care. */
export function pilihRumah(transcript: string, lastBody: string): boolean {
  if (/^\s*di\s?(rumah|rmh)\s*(ku|saya)?\s*(aja|saja|ajh)\b/i.test(lastBody)) return true; // "Dirmh saja" (22 Des 2026)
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

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"];
/** Nama hari yang tidak cocok dengan tanggalnya, mis. "Kamis 25 Desember" padahal Jumat. Null bila semua cocok. */
export function hariTanggalSalah(teks: string, kini: Date): { tertulis: string; benar: string } | null {
  const w = new Date(kini.getTime() + 8 * 3600_000);
  const re = /\b(minggu|senin|selasa|rabu|kamis|jum['’]?at|sabtu)\b[*,]?\s+(?:tanggal\s+)?(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|sep|okt|nov|des)\b\.?(?:\s+(\d{4}))?/gi;
  for (const m of String(teks).matchAll(re)) {
    const bln = BULAN.findIndex((b) => b.startsWith(m[3].toLowerCase()));
    // Tanpa tahun: tahun yang paling dekat dengan hari ini.
    const calon = (m[4] ? [+m[4]] : [-1, 0, 1].map((d) => w.getUTCFullYear() + d)).map((y) => new Date(Date.UTC(y, bln, +m[2])));
    const t = calon.sort((a, b) => Math.abs(+a - +w) - Math.abs(+b - +w))[0];
    if (t.getUTCMonth() !== bln) continue;
    const benar = HARI[t.getUTCDay()];
    if (benar.toLowerCase() !== m[1].toLowerCase().replace(/['’]/g, "")) return { tertulis: m[0], benar: `${benar}, ${m[2]} ${m[3]}` };
  }
  return null;
}

/**
 * Pasien masih BERTANYA ketersediaan ("jam 19.00 bisakah?"), belum setuju. Arahan owner 16 Des 2026: jawab "bisa, berkenan
 * kami jadwalkan?" dan booking baru dibuat setelah pasien setuju. Pesan yang juga memuat persetujuan tidak dihitung.
 */
export function masihBertanya(transcript: string, lastBody: string): boolean {
  const t = String(pesanBelumDibalas(transcript) || lastBody).toLowerCase();
  if (/\b(boleh|mau|iya|iyaa*|ya|yaa+|ok|oke+|okey|setuju|deal|fix|jadi|booking|book|daftar|jadwalkan|reservasi|tolong|ambil|pilih|aja|saja|ajaa*|berkenan)\b/.test(t)) return false;
  return /\bbisa\s?kah\b|\bbisa(\s+(gak|ga|nggak|ngga|tidak|kak|ka|mba|mbak|min|pak|bu))*\s*\?|\b(masih|ada)\b[^?]*\?|\bkosong\b[^?]*\?/.test(t);
}

/** Pesan pasien membalas pesan klinik yang isinya tidak tercatat, dan riwayatnya kosong: maksudnya tidak bisa ditebak. */
export function kutipanTakDikenal(transcript: string, lastBody: string): boolean {
  const b = barisChat(transcript);
  return b.some((x) => x.siapa === "pasien" && x.teks.startsWith("(membalas sebuah pesan klinik sebelumnya)")) && !b.some((x) => x.siapa === "klinik")
    && !/jadwal|jam|daftar|booking|alamat|lokasi/i.test(lastBody);
}
export const PETUNJUK_KUTIPAN =
  "PESAN YANG DIBALAS TIDAK TERLIHAT: pasien membalas pesan klinik (mis. voucher, promo, atau info lain) yang isinya tidak ada di riwayat. " +
  "JANGAN menebak \"ini\"/\"itu\"-nya dan jangan mengiyakan. Bila jawabannya bergantung pada isi pesan itu, panggil handoff_to_admin.";

export type Temuan = { jenis: string; keras: boolean; catatan: string };

/**
 * Periksa balasan sebelum dikirim. `sumber` = semua data yang sudah dilihat model (chat, data pasien, hasil alat);
 * `pengetahuan` = knowledge klinik (untuk harga). keras = bila tetap salah setelah diperbaiki, jangan dikirim.
 */
export function periksaBalasan(i: {
  reply: string; transcript: string; lastBody: string; sumber: string; pengetahuan: string;
  aksi: string[]; namaDiketahui?: boolean; kini?: Date; sesi?: Sesi[];
}): Temuan | null {
  const r = String(i.reply || "");
  if (!r.trim()) return null;
  const ada = (...t: string[]) => t.some((x) => i.aksi.includes(x));
  const jam = jamDari(r);
  const sumberJam = jamDari(i.sumber);

  // Jam yang memang sudah tercatat atas nama nomor ini: "sudah kami jadwalkan jam 10" boleh, karena benar.
  const terbooking = i.sumber.split("\n").filter((x) => /JADWAL TERBOOKING & PAKET|"appointments":\s*\[/.test(x)).join("\n");
  const jamTerbooking = new Set([...terbooking.matchAll(/(\d{2})[:.](\d{2})/g)].map((m) => `${m[1]}:${m[2]}`));

  // 1. Mengaku sudah mengerjakan sesuatu padahal alatnya belum dipanggil.
  const klaim = r.match(/(?:(?:sudah|telah|udah)\s+(?:kami|saya|kita)|(?:kami|saya)\s+(?:sudah|telah|udah))\s+(?:bantu\s+)?(jadwalkan|booking(?:kan)?|reservasikan|daftarkan|pindahkan|reschedule|undurkan|majukan|batalkan|cancel)/i);
  if (klaim) {
    const kerja = klaim[1].toLowerCase();
    const beres = /batalkan|cancel/.test(kerja)
      ? ada("cancel_booking", "release_slot_hold")
      : ada("create_booking", "reschedule_booking", "confirm_slot_hold") || [...jam].some((x) => jamTerbooking.has(x));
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

  // 2b. Nama hari tidak cocok dengan tanggalnya: pasien bisa datang di hari yang salah.
  const hariSalah = i.kini ? hariTanggalSalah(r, i.kini) : null;
  if (hariSalah) {
    return { jenis: "hari_tanggal_salah", keras: true, catatan: `"${hariSalah.tertulis}" keliru: tanggal itu jatuh pada ${hariSalah.benar}. Periksa hari atau tanggal mana yang dimaksud, lalu tulis ulang balasan yang sama dengan hari dan tanggal yang cocok.` };
  }

  // 2c. Sesi yang sudah selesai/lewat diperlakukan seolah masih akan datang ("sampai ketemu nanti jam 15.00", 26 Des 2026).
  if (i.kini && i.sesi && !ada("create_booking", "reschedule_booking", "confirm_slot_hold")) {
    const lewat = sesiLewatDisebut({ reply: r, sesi: i.sesi, kini: i.kini, transcript: i.transcript, lastBody: i.lastBody });
    if (lewat) return { jenis: "sesi_sudah_lewat", keras: true, catatan: catatanSesiLewat(lewat) };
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
  if (/(kami|saya)\s+(cek|cekkan|tanyakan|pastikan|konfirmasi(kan)?)\s+(dulu|dahulu|terlebih)|(kami|saya)\s+(sampaikan|teruskan)\s+(dulu\s+)?ke\s+(admin|tim\b|bagian)/i.test(r)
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
