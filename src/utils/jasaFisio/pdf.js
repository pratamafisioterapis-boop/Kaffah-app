// Pembaca PDF jasa dokter per pasien (RSPB) untuk halaman Jasa Bulanan.
//
// Tiap PDF dikenali dari judulnya, lalu semua barisnya diseragamkan menjadi:
//   { reg, nama, tgl, tindakan, poli, inap, qty, jasa, hak }
// `hak` = kolom paling kanan ("Hak Dokter", di PDF BPJS judulnya "Total").
//
// Layout yang didukung:
//   - "RINCIAN INSENTIF JASA DOKTER PASIEN JAMINAN / TUNAI" (sejak Okt 2026, ada poli)
//   - "PERINCIAN INSENTIF JASA DOKTER BPJS INDIVIDU [PRAKTEK SWASTA]"
//   - layout lama "(PWTT/PWT)" lewat insentifDokterParser

import {
  extractPagesWords, clusterLines, extractPeriodeRange, parseInsentifDokterPdf, toNumber,
} from '../insentifDokterParser.js';

export const JENIS = {
  bpjsPagi: { label: 'BPJS pagi', jeda: 2 },
  bpjsSwasta: { label: 'BPJS swasta', jeda: 2 },
  asuransiPagi: { label: 'Asuransi pagi', jeda: 2 },
  tunaiPagi: { label: 'Tunai pagi', jeda: 1 },
  asuransiSwasta: { label: 'Asuransi swasta', jeda: 1 },
  tunaiSwasta: { label: 'Tunai swasta', jeda: 1 },
};
export const JENIS_SWASTA = ['bpjsSwasta', 'asuransiSwasta', 'tunaiSwasta'];

const TGL = /^\d{2}\/\d{2}\/\d{4}$/;
const ANGKA = /^\d{1,3}(\.\d{3})*$/;
// Nomor empat digit menyatu dengan registrasinya: "1000. R123456789".
const NOMOR = /^\d+\.(?:\s+([A-Z]\w{6,}))?$/;
const rapi = (s) => (s || '').replace(/\s+/g, ' ').trim();

export const isKonsul = (r) => /KONSUL|VISITE/i.test(r.tindakan);

// ── "RINCIAN ..." : tiap transaksi diawali "12." di kolom paling kiri ──
function bacaRincian(pages) {
  const rows = [];
  let inap = false;
  let tercetak = 0;
  for (const words of pages) {
    const kepala = words.filter((w) => w.x < 45 && NOMOR.test(w.text)).map((w) => ({ y: w.y, reg: NOMOR.exec(w.text)[1] }));
    const status = words.filter((w) => /^Rawat (Inap|Jalan)$/i.test(w.text) && w.x < 200)
      .map((w) => ({ y: w.y, inap: /Inap/i.test(w.text) }));
    const urut = [...kepala.map((k) => ({ ...k, baris: true })), ...status].sort((a, b) => b.y - a.y);

    urut.forEach((k, i) => {
      if (!k.baris) { inap = k.inap; return; }
      const bawah = urut[i + 1] ? urut[i + 1].y + 6 : -Infinity;
      const blok = words.filter((w) => w.y <= k.y + 5 && w.y > bawah);
      const atas = blok.filter((w) => Math.abs(w.y - k.y) <= 5);
      const reg = k.reg || atas.find((w) => w.x >= 40 && w.x < 110 && /^[A-Z]\w{6,}$/.test(w.text))?.text;
      const angka = atas.filter((w) => w.x > 530 && ANGKA.test(w.text)).sort((a, b) => a.x - b.x);
      if (!reg || angka.length < 2) return;
      const tanggal = blok.filter((w) => w.x > 100 && w.x < 155 && TGL.test(w.text)).sort((a, b) => b.y - a.y);
      const yBawah = tanggal[1]?.y ?? -Infinity;
      const kol = (dari, ke, cek) => rapi(blok.filter((w) => w.x >= dari && w.x < ke && cek(w))
        .sort((a, b) => b.y - a.y || a.x - b.x).map((w) => w.text).join(' '));
      const dataBawah = (w) => Math.abs(w.y - yBawah) <= 4;
      rows.push({
        reg,
        nama: kol(155, 270, () => true),
        tgl: (tanggal[1] || tanggal[0])?.text || '',
        tindakan: kol(270, 530, (w) => !dataBawah(w) && !/GRAND TOTAL/i.test(w.text)),
        poli: kol(270, 530, dataBawah),
        inap,
        qty: toNumber(angka[0].text) || 1,
        jasa: toNumber(angka[angka.length - 2].text),
        hak: toNumber(angka[angka.length - 1].text),
      });
    });

    const total = words.find((w) => /GRAND TOTAL/i.test(w.text));
    if (total) {
      const nilai = words.filter((w) => Math.abs(w.y - total.y) <= 5 && w.x > total.x && ANGKA.test(w.text));
      if (nilai.length) tercetak = toNumber(nilai[nilai.length - 1].text);
    }
  }
  return { rows, tercetak };
}

// ── BPJS individu: satu transaksi satu baris, 7 angka di kanan ──
const BARIS_BPJS = /^\d+\s+([A-Z]?\d{6,})\s+(.*?)\s+(\d{2}\/\d{2}\/\d{4})\s+(.*?)\s+[\d.]+\s+[\d.]+\s+[\d.,]+\s+(\d+)\s+([\d.]+)\s+[\d.]+\s+([\d.]+)$/;
// PDF lama menulis nama dokter di depan tindakan: "NAMA, DR, SPKFR, TENS".
const tanpaDokter = (t) => rapi(t).replace(/^.*?,\s*DR\.?,\s*[A-Z.\-]+,\s*/i, '');
function bacaBpjs(pages) {
  const rows = [];
  let tercetak = 0;
  for (const words of pages) {
    for (const line of clusterLines(words)) {
      const teks = rapi([...line].sort((a, b) => a.x - b.x).map((w) => w.text).join(' '));
      const m = BARIS_BPJS.exec(teks);
      if (m) {
        rows.push({ reg: m[1], nama: rapi(m[2]), tgl: m[3], tindakan: tanpaDokter(m[4]), poli: '', inap: false, qty: Number(m[5]) || 1, jasa: toNumber(m[6]), hak: toNumber(m[7]) });
      } else if (/^(TOTAL|JUMLAH)/i.test(teks)) {
        const akhir = teks.split(' ').pop();
        if (ANGKA.test(akhir)) tercetak = toNumber(akhir);
      }
    }
  }
  return { rows, tercetak };
}

// Layout lama: hasil parser lama disamakan bentuknya. Tidak ada kolom poli.
async function bacaLama(file) {
  const h = await parseInsentifDokterPdf(file);
  const rows = h.rows.map((r) => ({
    reg: r.noReg, nama: rapi(r.namaPasien), tgl: r.tanggal,
    tindakan: rapi(r.deskripsi || r.descTransaksi), poli: '', inap: false,
    qty: toNumber(r.qty) || 1,
    jasa: toNumber(r.jasaMedis || r.jasaMedisTarif),
    hak: h.format === 'B' ? toNumber(r.total)
      : h.format === 'C' ? toNumber(r.tunai)
        : ['pertamina', 'pertamedika', 'jaminan', 'pribadi'].reduce((s, k) => s + toNumber(r[k]), 0),
  }));
  return { rows, tercetak: h.verification.printedTotal };
}

// Judul "RINCIAN ..." tidak menyebut pagi/swasta. Dibaca dari nama berkas, dan
// dicek dengan persentase hak dokter (asuransi: pagi 70%, swasta 80%; tunai:
// pagi 80%, swasta 90%).
function tebakSwasta({ judul, namaFile, tunai, rows }) {
  if (/SWASTA/.test(judul)) return { swasta: true, yakin: true };
  const nama = namaFile.toUpperCase();
  const dariNama = /HARIAN|PAGI/.test(nama) ? false
    : /SWASTA|SORE|(^|[^A-Z])P\.?S\.?([^A-Z]|JAMINAN|TUNAI)/.test(nama) ? true : null;
  const rasio = rows.filter((r) => !isKonsul(r) && r.jasa > 0).map((r) => r.hak / r.jasa).sort((a, b) => a - b);
  const tengah = rasio.length ? rasio[Math.floor(rasio.length / 2)] : null;
  const dariRasio = tengah === null ? null : tengah > (tunai ? 0.85 : 0.75);
  if (dariNama === null) return { swasta: dariRasio ?? false, yakin: dariRasio !== null };
  return { swasta: dariNama, yakin: dariRasio === null || dariRasio === dariNama };
}

export async function bacaPdfJasa(file) {
  const pages = await extractPagesWords(file);
  if (!pages.length || !pages[0].length) throw new Error('PDF kosong atau berupa gambar, tidak bisa dibaca.');
  const judul = pages[0].map((w) => w.text).join(' ').toUpperCase();
  if (/KOREKSI/.test(judul)) throw new Error('Ini laporan koreksi, bukan laporan bulanan.');
  const bpjs = /BPJS INDIVIDU/.test(judul);
  const tunai = !bpjs && /PASIEN TUNAI/.test(judul);
  const jaminan = !bpjs && !tunai && /PASIEN JAMINAN/.test(judul);
  if (!bpjs && !tunai && !jaminan) {
    throw new Error('Judul tidak dikenali. Yang bisa dibaca: insentif jasa dokter BPJS individu, pasien jaminan, atau pasien tunai.');
  }

  const cocok = (h) => h.tercetak > 0 && Math.abs(h.rows.reduce((s, r) => s + r.hak, 0) - h.tercetak) <= 1000;
  let hasil = bpjs ? bacaBpjs(pages) : /PWTT/.test(judul) ? await bacaLama(file) : bacaRincian(pages);
  if (!cocok(hasil)) {
    const lama = await bacaLama(file).catch(() => null);
    if (lama && (cocok(lama) || lama.rows.length > hasil.rows.length)) hasil = lama;
  }
  const { rows, tercetak } = hasil;
  if (!rows.length) throw new Error('Tidak ada baris tindakan yang terbaca di PDF ini.');

  const { swasta, yakin } = tebakSwasta({ judul, namaFile: file.name || '', tunai, rows });
  // Judul BPJS pagi memang tanpa kata "swasta".
  const jenisSwasta = bpjs ? /SWASTA/.test(judul) : swasta;
  return {
    jenis: `${bpjs ? 'bpjs' : tunai ? 'tunai' : 'asuransi'}${jenisSwasta ? 'Swasta' : 'Pagi'}`,
    yakin: bpjs || yakin,
    periode: extractPeriodeRange(pages[0]),
    namaFile: file.name || '',
    rows,
    tercetak,
    terbaca: rows.reduce((s, r) => s + r.hak, 0),
  };
}

const jumlah = (rows) => rows.reduce((s, r) => s + r.hak, 0);

// Angka yang dibutuhkan hitungan bulanan dari satu PDF.
export function ringkasPdf(jenis, rows, tercetak = 0) {
  const tindakan = rows.filter((r) => !isKonsul(r));
  // Total memakai angka tercetak. Selisih pembulatan per baris (di bawah Rp300)
  // di laporan resmi RS dibebankan ke tindakan, kecuali di laporan BPJS.
  const total = tercetak || jumlah(rows);
  const bulat = /^bpjs/.test(jenis) || Math.abs(total - jumlah(rows)) > 1000 ? 0 : total - jumlah(rows);
  const out = { total, tindakan: jumlah(tindakan) + bulat, baris: rows.length };
  if (jenis === 'bpjsPagi') {
    // Okupasi/wicara di hari yang ada konsul dokternya = OT Pertama, selain itu tumbang.
    const kunci = (r) => `${r.reg}|${r.tgl}`;
    const konsul = new Set(rows.filter((r) => /KONSUL/i.test(r.tindakan)).map(kunci));
    const terapi = rows.filter((r) => /OKUPASI|WICARA/i.test(r.tindakan));
    out.tumbang = jumlah(terapi.filter((r) => !konsul.has(kunci(r))));
    out.otPertama = jumlah(terapi.filter((r) => konsul.has(kunci(r))));
  }
  if (jenis === 'asuransiPagi' || jenis === 'tunaiPagi') {
    out.adaPoli = rows.some((r) => r.poli);
    out.tumbang = out.adaPoli ? jumlah(tindakan.filter((r) => /TUMBUH KEMBANG/i.test(r.poli))) : null;
  }
  return out;
}
