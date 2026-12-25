// Peta isian aplikasi Jasa fisioterapi ke sel tab bulanan (format tab
// "DESEMBER 2026"). Hanya sel isian yang ditulis, rumusnya ikut hasil salinan.

export const TEMPLATE = "DESEMBER 2026";
export const BULAN_TEMPLATE = "2026-12";
const NAMA = ["JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI", "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"];
const MAKS_TETAP = 6;
const MAKS_TABUNGAN = 8;

export const judulTab = (bulan: string) => {
  const [y, m] = bulan.split("-").map(Number);
  return `${NAMA[m - 1]} ${y}`;
};
export const judulA1 = (bulan: string) => `JASA FISIOTERAPI - ${judulTab(bulan)}`;
const bulanMundur = (bulan: string, n: number) => NAMA[(Number(bulan.split("-")[1]) - 1 - n + 12) % 12];

type Penerima = { id: string; nama: string; peran: string; persen?: number; pribadi?: number | null; tf?: number | null };
type Tabungan = { ket?: string; nilai?: number | null; ke?: string };
export type Kiriman = {
  bulan: string;
  angka: Record<string, number | null>;
  penerima: Penerima[];
  aturan: Record<string, number>;
  tabungan: Tabungan[];
  diTf: number | null;
};

const angka = (v: unknown) => {
  const x = Number(v ?? 0);
  if (!Number.isFinite(x)) throw new Error("Ada angka yang tidak terbaca.");
  return x;
};
const SUMBER = ["bpjs", "asuransiPagi", "tunaiPagi", "asuransiSwasta", "tunaiSwasta"];

export function susun(k: Kiriman) {
  const a = (kunci: string) => angka(k.angka[kunci]);
  const inti = k.penerima.filter((p) => p.peran !== "tetap");
  const tetap = k.penerima.filter((p) => p.peran === "tetap");
  const urut = [...inti.filter((p) => p.peran === "dokter"), ...inti.filter((p) => p.peran === "tim"), ...inti.filter((p) => p.peran === "khusus")];
  if (urut.length !== 6 || urut[0].peran !== "dokter" || urut[5].peran !== "khusus") {
    throw new Error("Format spreadsheet berisi dokter, empat anggota tim, dan Om Phius. Susunan penerima di aplikasi berbeda.");
  }
  if (tetap.length > MAKS_TETAP) throw new Error(`Spreadsheet hanya punya ${MAKS_TETAP} baris nominal tetap, di aplikasi ada ${tetap.length}.`);

  const tabungan = k.tabungan.filter((t) => angka(t.nilai) !== 0 || (t.ket || "").trim());
  if (tabungan.length > MAKS_TABUNGAN) throw new Error(`Spreadsheet hanya punya ${MAKS_TABUNGAN} baris penggunaan tabungan pajak, di aplikasi ada ${tabungan.length}.`);
  // Di spreadsheet, "TF ADI" masuk ke anggota tim pertama.
  const ke = (t: Tabungan) => {
    if (t.ke === "pad") return "PAD";
    if (t.ke === "belanja") return "PEMBELANJAAN";
    if (t.ke === urut[1].id) return "TF ADI";
    throw new Error(`"${t.ket || "Penggunaan tabungan pajak"}" masuk ke penerima yang tidak ada pilihannya di spreadsheet.`);
  };
  const baris = <T>(n: number, isi: (i: number) => T[]) => Array.from({ length: n }, (_, i) => isi(i));

  const mentah: [string, unknown[][]][] = [
    ["A1", [[judulA1(k.bulan)]]],
    ["C7:D11", SUMBER.map((s) => [a(`sebelum.${s}`), a(`setelah.${s}`)])],
    ["D12", [[a("setelah.cob")]]],
    ["F7:F12", [2, 2, 1, 1, 1, 2].map((n) => [bulanMundur(k.bulan, n)])],
    ["C17:C21", SUMBER.map((s) => [a(`tindakan.${s}`)])],
    ["C26", [[a("swasta.bpjs")]]],
    ["C29", [[a("swasta.ranap")]]],
    ["C34:C37", ["bpjs", "ot", "asuransi", "tunai"].map((s) => [a(`tumbang.${s}`)])],
    ["C49:C54", urut.map((p) => [angka(p.persen) / 100])],
    ["M60", [[angka(urut[0].pribadi)]]],
    ["M62:M65", urut.slice(2).map((p) => [angka(p.pribadi)])],
    ["N60:N65", urut.map((p) => [angka(p.tf)])],
    ["B66:B71", baris(MAKS_TETAP, (i) => [tetap[i] ? tetap[i].nama.toUpperCase() : ""])],
    ["M66:M71", baris(MAKS_TETAP, (i) => [tetap[i] ? angka(tetap[i].pribadi) : 0])],
    ["D75", [[k.diTf === null || k.diTf === undefined ? "" : angka(k.diTf)]]],
    ["B80:D87", baris(MAKS_TABUNGAN, (i) => (tabungan[i] ? [tabungan[i].ket || "", angka(tabungan[i].nilai), ke(tabungan[i])] : ["", "", ""]))],
    ["N81:N88", ["pajak", "dokterTumbang", "otTumbang", "otFisio", "kasPerOrang", "potonganDibagi", "potonganKhusus", "bagianKhusus"].map((x) => [angka(k.aturan[x])])],
  ];
  // Penyesuaian pribadi Adi berisi rumus (tambahan dari tabel 8), format Indonesia memakai titik koma.
  const rumus: [string, string][] = [["M61", `=SUMIF(D80:D87;"TF ADI";C80:C87)+(${Math.round(angka(urut[1].pribadi))})`]];
  return { mentah, rumus };
}
