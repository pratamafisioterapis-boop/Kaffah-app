// Alat yang boleh dipilih AI (daftarnya di supabase/functions/owner-voice). Semuanya berjalan di sini dengan login owner,
// memakai fungsi yang sama dengan jawaban tanpa AI. Tidak ada yang mengubah data; siapkan_booking hanya membuka persetujuan.
// Yang dikirim ke AI: nama, jadwal, sisa paket, dan angka. Jangan menambahkan nomor telepon, rekam medis, atau isi SOAP.
import { muatDasar, daftarTerapis, daftarPasien, awalRekap, uangPeriode, pengeluaranKategori, sesiPeriode, pendapatanPerTerapis, pasienBaru, riwayat, booking, slotKosong, paket, stokTipis, cuti, ulasan, utilisasi, ulangTahun, antre, jamRamai, dibatalkan, hariIni, geser } from './data';
import { cariPasien, HALAMAN } from './lokal';
import { siapkan } from './aksi';

const TGL = /^\d{4}-\d\d-\d\d$/;
const rentang = ({ dari, sampai }) => { if (!TGL.test(dari) || !TGL.test(sampai) || Number.isNaN(Date.parse(dari)) || Number.isNaN(Date.parse(sampai)) || dari > sampai) throw new Error('rentang tanggal tidak benar'); return [dari, sampai]; };
const sampaiKini = (s) => (s > hariIni() ? hariIni() : s);
const potong = (a, n) => (a.length > n ? { jumlah: a.length, ditampilkan: a.slice(0, n) } : { jumlah: a.length, daftar: a });

const ALAT = {
  keuangan: async (x) => {
    const [d, s0] = rentang(x); if (d > hariIni()) return { catatan: 'Tanggal itu belum berjalan, belum ada data.' }; const s = sampaiKini(s0);
    const [u, k, t, g] = await Promise.all([uangPeriode(d, s), sesiPeriode(d, s), x.rincian ? pendapatanPerTerapis(d, s) : null, x.rincian ? pengeluaranKategori(d, s) : null]);
    return { dari: d, sampai: s, pendapatan: Math.round(u.masuk), pengeluaran: Math.round(u.keluar), laba: Math.round(u.masuk - u.keluar), sesi: k.sesi, pasien_datang: k.pasien, ...(t && { pendapatan_per_terapis: t, pengeluaran_per_kategori: g }), data_mulai: awalRekap() };
  },
  jadwal: async (x) => {
    const [d, s] = rentang(x); const cari = String(x.terapis || '').toLowerCase().trim(); const a = (await booking(d, s)).filter((b) => !cari || b.terapis.toLowerCase().includes(cari));
    return { ...potong(a.map((b) => ({ tanggal: b.tgl, jam: b.jam, pasien: b.nama, terapis: b.terapis, status: b.status, ...(b.is_homecare && { homecare: true }) })), 80), dibatalkan: a.filter((b) => b.status === 'cancelled').length };
  },
  slot: async ({ tanggal }) => {
    rentang({ dari: tanggal, sampai: tanggal }); const [k, u] = await Promise.all([slotKosong(tanggal), utilisasi(tanggal)]); const per = {}; for (const z of k) (per[z.terapis] ||= []).push(z.jam);
    return { tanggal, slot_kosong: per, utilisasi_persen: u.persen, terisi: u.terisi, per_terapis: u.per };
  },
  terapis: async (x) => {
    const [d, s] = rentang(x); const [c, k] = await Promise.all([cuti(d, s), d <= hariIni() ? sesiPeriode(d, sampaiKini(s)) : null]);
    return { aktif: daftarTerapis().map((t) => t.nama), libur: c, sesi_per_terapis: k?.perTerapis || {}, soap_belum_diisi: k?.soapKosong || {} };
  },
  pasien: async ({ nama }) => {
    const c = cariPasien(nama); if (!c.length) return { catatan: `Tidak ada pasien bernama "${nama}".` }; if (c.length > 3) return { catatan: 'Ada beberapa pasien dengan nama itu.', ...potong(c.map((p) => p.full_name), 10) };
    return { pasien: await Promise.all(c.map(async (p) => { const r = await riwayat(p); return { nama: p.full_name, jumlah_terapi: r.jumlah, terakhir: r.akhir || null, sisa_paket: r.sisa ?? null, booking_berikutnya: r.berikut || null }; })) };
  },
  ringkasan_pasien: async (x) => {
    const [d, s] = rentang(x); const [b, h, j, u] = await Promise.all([pasienBaru(d, s), dibatalkan(d, s), jamRamai(d, s), ulasan(d, s)]);
    return { pasien_terdaftar: daftarPasien().length, pasien_baru: b, booking: h.total, batal: potong(h.batal, 20), dipindah: h.pindah, booking_per_jam: Object.fromEntries(j.slice(0, 6)), ulasan: { jumlah: u.jumlah, rata_rata: +u.rata.toFixed(2), tiga_ke_bawah: u.rendah } };
  },
  operasional: async () => {
    const [p, s, a] = await Promise.all([paket(), stokTipis(), antre()]); const batas = geser(hariIni(), 7);
    return { paket_aktif: p.length, paket_hampir_habis: potong(p.filter((x) => x.sisa <= 1 || x.berakhir <= batas).map((x) => ({ pasien: x.pasien, sisa: x.sisa, berakhir: x.berakhir === '9999' ? null : x.berakhir })), 25), stok_menipis: potong(s, 25), daftar_tunggu: potong(a, 25), ulang_tahun_hari_ini: ulangTahun(hariIni()) };
  },
};

// Mengembalikan { hasil, gagal?, rencana?, nav? }. rencana = obrolan berhenti dan aplikasi mengambil alih untuk persetujuan.
export const jalankanAlat = async (nama, isi) => {
  try {
    await muatDasar(); const x = isi && typeof isi === 'object' ? isi : {};
    if (nama === 'siapkan_booking') { const h = await siapkan(x); return { hasil: `Aplikasi berkata kepada owner: "${h.ucap}"`, rencana: h }; }
    if (nama === 'buka_halaman') { const h = HALAMAN.find(([k]) => k === x.halaman); if (!h) throw new Error('halaman tidak ada'); return { hasil: `Halaman ${h[2]} dibuka.`, nav: `/owner/${h[0]}` }; }
    if (!Object.hasOwn(ALAT, nama)) throw new Error('alat tidak ada'); return { hasil: JSON.stringify(await ALAT[nama](x)) };
  } catch (e) { console.warn('alat suara', nama, e); return { hasil: `Gagal: ${e?.message || 'data tidak bisa dimuat'}`, gagal: true }; }
};
