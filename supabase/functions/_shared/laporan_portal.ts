// Bagian murni laporan aktivitas portal pasien (fungsi portal-laporan, docs/LAPORAN_PORTAL.md).
// Uji: node scripts/test-laporan-portal.mjs

type Selesai = { nama: string; detik: number | null; set: number | null; target: number | null; nyeri: number | null; catatan: string | null };
export type Harian = {
  tanggal: string; buka: { jam: string; cara: string | null }[]; total: number | null; selesai: Selesai[]; mulai: { nama: string; jam: string }[]; pesan: number; keluhan: number;
};
export type Kabar = { id: string; versi: number; chat_id: string | null; message_id: number | null; nama: string; terapis: string | null } & (
  | { jenis: "harian"; isi: Harian | null }
  | { jenis: "pesan"; isi: { jam: string; pesan: string } | null }
  | { jenis: "keluhan"; isi: { jam: string; nyeri: number | null; ukuran: string | null; keluhan: string[]; cerita: string | null } | null }
  | { jenis: "pasang"; isi: { jam: string; perangkat: string | null; cara: string | null } | null }
);

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const PERANGKAT: Record<string, string> = { android: "Android", ios: "iPhone atau iPad", komputer: "Komputer" };
const MAKS = 3900; // batas Telegram 4096

const tanggal = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${BULAN[m - 1]}`;
};
const lama = (d: number) => (d < 60 ? `${d} detik` : `${Math.round(d / 60)} menit`);

const barisBuka = (buka: Harian["buka"]) => {
  const cara = new Set(buka.map((b) => b.cara)), satu = cara.size === 1 ? buka[0].cara : null;
  const jam = buka.map((b) => (cara.size > 1 && b.cara ? `${b.jam} (${b.cara})` : b.jam)).join(", ");
  return `Buka portal ${buka.length > 1 ? `${buka.length} kali: ` : ""}${jam}${satu ? ` lewat ${satu}` : ""}`;
};
const barisSelesai = (l: Selesai) => {
  const rinci = [
    l.set ? `${l.set}${l.target ? ` dari ${l.target}` : ""} set` : "", l.detik ? lama(l.detik) : "",
    l.nyeri != null ? `nyeri ${l.nyeri}/10${l.nyeri > 5 ? " ⚠️" : ""}` : "",
  ].filter(Boolean).join(", ");
  return `✅ ${l.nama}${rinci ? `: ${rinci}` : ""}${l.catatan ? `\n     "${l.catatan}"` : ""}`;
};
const harian = (i: Harian) => {
  const n = i.selesai.length, latihan = n || i.mulai.length;
  return [
    ...(i.buka.length ? [barisBuka(i.buka)] : []),
    ...(latihan ? ["", `Latihan selesai ${n}${i.total != null && i.total >= n ? ` dari ${i.total}` : ""}`] : []),
    ...i.selesai.map(barisSelesai),
    ...i.mulai.map((m) => `▶️ ${m.nama}: mulai ${m.jam}, belum ditandai selesai`),
    ...(i.pesan || i.keluhan ? ["", [i.pesan && `${i.pesan} pesan`, i.keluhan && `${i.keluhan} keluhan atau laporan kondisi`].filter(Boolean).join(", ")] : []),
  ];
};

/** Isi pesan grup. Tanpa nomor RM, tanggal lahir, nomor HP, diagnosa, atau tautan portal pasien. null = tidak ada yang dikirim. */
export const kabarTeks = (k: Kabar): string | null => {
  if (!k.isi) return null;
  const siapa = [k.nama, k.terapis && `terapis ${k.terapis}`].filter(Boolean).join(" · ");
  let baris: string[];
  if (k.jenis === "harian") baris = [`📱 Aktivitas portal, ${tanggal(k.isi.tanggal)}`, siapa, "", ...harian(k.isi)];
  else if (k.jenis === "pesan") baris = [`💬 Pesan pasien, ${k.isi.jam}`, siapa, "", k.isi.pesan];
  else if (k.jenis === "pasang") {
    const alat = PERANGKAT[k.isi.perangkat ?? ""];
    baris = [`📲 Aplikasi portal dipasang, ${k.isi.jam}`, siapa, ...(alat ? [alat] : [])];
  } else {
    const { nyeri, ukuran, keluhan, cerita } = k.isi;
    // Angka saja, tanpa keluhan atau cerita, adalah laporan kondisi harian dari beranda portal.
    baris = [`${keluhan.length || cerita ? "📝 Keluhan pasien" : "📝 Laporan kondisi"}, ${k.isi.jam}`, siapa, "",
      ...(nyeri != null ? [`Nyeri ${nyeri}/10${nyeri > 5 ? " ⚠️" : ""}`] : []), ...(ukuran ? [ukuran] : []),
      ...(keluhan.length ? [keluhan.join(", ")] : []), ...(cerita ? [`"${cerita}"`] : [])];
  }
  const teks = baris.join("\n");
  return teks.length > MAKS ? `${teks.slice(0, MAKS)}…` : teks;
};

/** Pesan dan keluhan berbunyi; kartu harian dan kabar pasang aplikasi tidak. */
export const berbunyi = (k: Kabar) => k.jenis === "pesan" || k.jenis === "keluhan";
