// Agent WA tahu sesi terapi mana yang sudah lewat (26 Des 2026). Tanpa jaringan, tanpa AI, tanpa import Deno.
//
// Kasus: sesi 26 Des jam 15.00 selesai 16.24, PDF laporan terkirim 16.31, pasien menulis "okee siap min terima kasih"
// 16.59, lalu agent membalas "Sama sama Ka ... Sampai ketemu nanti jam 15.00 ya". Status jadwal di database tetap
// "confirmed" setelah terapi selesai, jadi keadaan dihitung dari jam dan rekap harian, bukan dari status.
// Uji: node --experimental-strip-types scripts/test-wa-sesi.ts

/** akan_datang: belum mulai. berlangsung: jamnya sedang berjalan (hadir = terapis sudah menekan mulai).
 *  selesai: terapinya sudah selesai. lewat: jamnya habis tetapi tidak ada catatan pasien datang. */
export type Keadaan = "akan_datang" | "berlangsung" | "selesai" | "lewat";
export type Sesi = { mulai: number; akhir: number; keadaan: Keadaan; hadir: boolean };

const WITA = 8 * 3600_000;
const jamWita = (ms: number) => new Date(ms + WITA).toISOString().slice(11, 16).replace(":", ".");
const ms = (t: unknown) => (t ? Date.parse(String(t)) : NaN);

/** Keadaan satu jadwal pada waktu `kini`. mulaiNyata/akhirNyata = daily_recaps.start_time/end_time. */
export function sesiDari(a: { appointment_date: string; duration_minutes?: number | null; mulaiNyata?: string | null; akhirNyata?: string | null }, kini: Date): Sesi {
  const k = kini.getTime();
  const lama = (Number(a.duration_minutes) || 90) * 60_000;
  const jadwal = ms(a.appointment_date);
  const mulaiN = ms(a.mulaiNyata), akhirN = ms(a.akhirNyata);
  const hadir = mulaiN <= k || akhirN <= k; // NaN selalu false
  if (akhirN <= k) return { mulai: jadwal, akhir: akhirN, keadaan: "selesai", hadir };
  // Mulai terlambat: selesainya ikut mundur. Terapis lupa menekan selesai: dianggap selesai setelah durasinya habis.
  const akhir = (hadir ? Math.max(jadwal, mulaiN) : jadwal) + lama;
  if (k >= akhir) return { mulai: jadwal, akhir, keadaan: hadir ? "selesai" : "lewat", hadir };
  return { mulai: jadwal, akhir, keadaan: hadir || k >= jadwal ? "berlangsung" : "akan_datang", hadir };
}

/** Kalimat keadaan untuk model, ditempel di tiap jadwal hasil get_my_appointments. */
export function keteranganSesi(s: Sesi): string {
  if (s.keadaan === "akan_datang") return "belum mulai";
  if (s.keadaan === "selesai") return `SUDAH SELESAI pukul ${jamWita(s.akhir)}, pasien sudah diterapi`;
  if (s.keadaan === "lewat") return `JAMNYA SUDAH LEWAT (sampai ${jamWita(s.akhir)}) dan tidak ada catatan pasien datang; bila pasien ingin jadwal pengganti, bantu pindahkan seperti biasa`;
  return s.hadir
    ? `SEDANG BERLANGSUNG sampai sekitar ${jamWita(s.akhir)}, pasien sudah di klinik`
    : `jamnya sudah mulai (${jamWita(s.mulai)}) dan belum ada catatan pasien datang; bisa jadi pasien terlambat`;
}

/** Label dokumen otomatis di transkrip. Kwitansi bisa dikirim sebelum terapi (bayar di muka), jadi bukan bukti terapi selesai. */
export const LABEL_DOKUMEN = "Klinik (dokumen otomatis)";
export const teksLaporan = "PDF Laporan Terapi dikirim ke pasien setelah sesinya selesai.";
export const teksKwitansi = "PDF kwitansi pembayaran dikirim ke pasien.";

/** Pesan klinik terakhir di chat adalah PDF laporan terapi: pasien sedang menanggapi laporan itu. */
export function menanggapiLaporan(transcript: string): boolean {
  const k = String(transcript || "").split(/\n(?=\[\d{4}-\d{2}-\d{2} )/).filter((e) => /^\[[^\]]*\] Klinik/.test(e)).pop() || "";
  return k.includes(LABEL_DOKUMEN) && k.includes(teksLaporan);
}

const AJAK_RE = /(?:sampai|smpai|sampe)\s+(?:ketemu|jumpa|bertemu|berjumpa)|(?:kami\s+|kita\s+)?(?:tunggu|nantikan|menunggu|menantikan)\s+(?:ke(?:datangan|hadiran)|di\s+klinik)|ditunggu\s+(?:ke(?:datangan|hadiran)|di\s+klinik)/i;
const KONFIRMASI_RE = /terima\s?kasih\s+(?:atas|untuk)\s+konfirmasi/i;
const NANTI_RE = /\bnanti\b|\bjangan lupa\b|\btetap\b|(?:sudah|sdh)\s+(?:kami\s+)?(?:tercatat|terjadwal|catat|jadwalkan)/i;
const LAMPAU_RE = /\btadi\b|kemarin|(?:sudah|sdh|telah)\s+(?:selesai|lewat|terlewat|berlalu)|terlewat|\blewat\b|sebelumnya/i;
const LAGI_RE = /berikut|selanjut|\blain\b|\blagi\b|kapan/i;
/** Pasien mengabari sedang menuju klinik: menunggu kedatangannya wajar walau jamnya sudah lewat. */
const MENUJU_RE = /\b(otw|di ?jalan|jalan|macet|menuju|meluncur|berangkat|sampai|sampe|nyampe|dekat|deket|telat|terlambat|tunggu)\b/i;

const HARI = ["minggu", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu"];
const BULAN = "januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|sep|okt|nov|des";
/** Teks menyebut hari selain hari ini: jamnya bukan jam hari ini, jadi tidak diperiksa. */
export function sebutHariLain(teks: string, kini: Date): boolean {
  const w = new Date(kini.getTime() + WITA);
  const t = String(teks).toLowerCase().replace(/jum['’]at/g, "jumat");
  if (/\b(besok|bsk|esok|lusa|depan|pekan ini|minggu ini)\b/.test(t)) return true;
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(?:${BULAN})\\b`, "g"))) if (+m[1] !== w.getUTCDate()) return true;
  return HARI.some((h, i) => i !== w.getUTCDay() && new RegExp(`\\b${h}\\b`).test(t));
}

/** Jam di teks, tiap jam sebagai daftar kemungkinan "HH:MM" ("jam 3" = 03:00 atau 15:00). */
function jamDisebut(teks: string): string[][] {
  const out: string[][] = [];
  const f = (h: number, m: string) => `${String(h).padStart(2, "0")}:${m}`;
  for (const m of String(teks).matchAll(/(\b(?:jam|pukul|jm)\s*)?\b(\d{1,2})(?:[.:](\d{2}))?\b(?:\s*(pagi|siang|sore|malam))?/gi)) {
    const h = +m[2], mn = m[3] || "00";
    if (!m[1] && !m[3]) continue; // angka biasa ("3 sesi")
    if (h > 23 || +mn > 59) continue;
    if (h < 12 && /siang|sore|malam/i.test(m[4] || "")) out.push([f(h + 12, mn)]);
    else if (h < 8 && !/pagi/i.test(m[4] || "")) out.push([f(h, mn), f(h + 12, mn)]);
    else out.push([f(h, mn)]);
  }
  return out;
}

type Cek = { reply: string; sesi: Sesi[]; kini: Date; transcript?: string; lastBody?: string };

/** Alasan satu kalimat tidak boleh dikirim, atau "" bila aman. */
function salahKalimat(kal: string, i: Cek): string {
  const hhmm = (s: Sesi) => jamWita(s.mulai).replace(".", ":");
  const nanti = i.sesi.filter((s) => s.keadaan === "akan_datang");
  const jamNanti = new Set(nanti.map(hhmm));
  const lampau = LAMPAU_RE.test(kal);
  const ajak = AJAK_RE.test(kal);
  // 1. Menyebut jam sesi yang sudah lewat seolah masih akan datang.
  for (const s of i.sesi) {
    if (s.keadaan === "akan_datang" || jamNanti.has(hhmm(s)) || lampau) continue;
    if (!jamDisebut(kal).some((k) => k.includes(hhmm(s)))) continue;
    // Baru mulai dan pasien belum tercatat datang (bisa terlambat): hanya "nanti jam ..." yang keliru.
    if (s.keadaan === "berlangsung" && !s.hadir ? /\bnanti\b/i.test(kal) : ajak || NANTI_RE.test(kal)) {
      return `jam ${jamWita(s.mulai)} sudah lewat`;
    }
  }
  // 2. Mengajak bertemu atau menunggu kedatangan padahal terapinya sudah selesai dan tidak ada jadwal lagi.
  const habis = i.sesi.some((s) => s.keadaan === "selesai" || s.keadaan === "lewat") || (!i.sesi.length && menanggapiLaporan(i.transcript || ""));
  if (!habis || nanti.length || i.sesi.some((s) => s.keadaan === "berlangsung") || LAGI_RE.test(kal)) return "";
  const menuju = MENUJU_RE.test(i.lastBody || "") && !i.sesi.some((s) => s.keadaan === "selesai");
  if (ajak && !menuju) return "terapinya sudah selesai dan tidak ada jadwal berikutnya";
  if (KONFIRMASI_RE.test(kal) && i.sesi.some((s) => s.keadaan === "selesai")) return "pasien tidak sedang mengonfirmasi jadwal, terapinya sudah selesai";
  return "";
}

const kalimat = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).filter((x) => x.trim());

/** Balasan memperlakukan sesi yang sudah lewat seolah masih akan datang? Mengembalikan alasannya, atau null. */
export function sesiLewatDisebut(i: Cek): string | null {
  // Menyebut hari lain (jadwal baru, tawaran besok): bukan soal sesi hari ini.
  if (!i.reply.trim() || sebutHariLain(i.reply, i.kini)) return null;
  for (const k of kalimat(i.reply)) { const s = salahKalimat(k, i); if (s) return s; }
  return null;
}

/** Catatan untuk model supaya menulis ulang sendiri; tidak memberi kalimat baku. */
export const catatanSesiLewat = (alasan: string) =>
  `Balasanmu tidak cocok dengan keadaan sekarang: ${alasan}. Lihat keadaan_sekarang di JADWAL TERBOOKING dan jam sekarang. ` +
  "Jangan mengajak bertemu atau menunggu kedatangan untuk sesi itu. Tanggapi pesan terakhir pasien sesuai keadaannya sekarang dengan kalimatmu sendiri: " +
  "bila ia hanya berterima kasih, balas terima kasihnya dengan hangat dan doakan lekas membaik; bila ia ingin jadwal lagi atau jadwal pengganti, bantu carikan.";

/** Jaring terakhir bila tulisan ulang masih salah: buang bagian yang keliru saja supaya pasien tetap dibalas. "" = tidak ada sisa. */
export function buangSesiLewat(i: Cek): string {
  if (!sesiLewatDisebut(i)) return i.reply;
  const out: string[] = [];
  for (const k of kalimat(i.reply)) {
    if (!salahKalimat(k, i)) { out.push(k.trim()); continue; }
    // "Sama sama Ka X 🙏 Sampai ketemu nanti ya": bagian sebelum ajakan tetap dipakai.
    const p = k.search(AJAK_RE);
    const awal = p > 0 ? k.slice(0, p).replace(/[\s,;:]+(?:dan|jadi|ya)?[\s,;:]*$/i, "").trim() : "";
    if (awal && !salahKalimat(awal, i)) out.push(awal);
  }
  const sisa = out.join(" ").trim();
  return (sisa.match(/\p{L}/gu) || []).length >= 5 ? sisa : "";
}
