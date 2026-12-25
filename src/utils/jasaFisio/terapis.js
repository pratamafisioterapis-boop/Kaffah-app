// Pembagian swasta per terapis: membaca daftar tindakan dari terapis (Excel)
// dan mencocokkannya dengan baris PDF rumah sakit.

import * as XLSX from 'xlsx';
import { isKonsul } from './pdf.js';

export const TANPA_NAMA = 'BELUM ADA NAMA';

// Nama tindakan di daftar terapis disingkat (USD, IR, EXC.TA), di PDF ditulis lengkap.
export function kodeTindakan(teks) {
  const t = String(teks || '').toUpperCase();
  if (/TRAKSI|TRACTION/.test(t)) return 'TRAKSI';
  if (/L[IY]M(P|F)/.test(t)) return 'LYMP';
  if (/EXERCISE TANPA|EXC\.? ?TA|TANPA ALAT/.test(t)) return 'EXTA';
  if (/EXERCISE|EXC/.test(t)) return 'EXA';
  if (/ULTRASOUND|\bUSD\b/.test(t)) return 'USD';
  if (/INFRA|\bIR\b/.test(t)) return 'IR';
  if (/CHEST|\bCPT\b/.test(t)) return 'CPT';
  if (/LASER/.test(t)) return 'LASER';
  if (/TENS/.test(t)) return 'TENS';
  if (/UKG/.test(t)) return 'UKG';
  return t.trim();
}

// "NAMA SATU & NAMA DUA ( SABTU )" -> ['NAMA SATU', 'NAMA DUA'], disamakan
// dengan nama yang sudah ada walau ejaannya beda di ujung (SITI = SITIH).
export function pecahNama(teks, dikenal = []) {
  const bersih = String(teks || '').toUpperCase().replace(/\(.*?\)/g, ' ').replace(/^.*:/, ' ');
  const nama = bersih.split(/&|,|\/|\+|\bDAN\b/).map((n) => n.replace(/[^A-Z' .]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  return [...new Set(nama.map((n) => dikenal.find((d) => d === n || (Math.min(d.length, n.length) >= 4 && (d.startsWith(n) || n.startsWith(d)))) || n))];
}

const BULAN = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MEI: '05', JUN: '06', JUL: '07', AGU: '08', AGS: '08', SEP: '09', OK: '10', OKT: '10', NOV: '11', DES: '12' };
function bacaTanggal(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${String(v.getDate()).padStart(2, '0')}/${String(v.getMonth() + 1).padStart(2, '0')}/${v.getFullYear()}`;
  }
  const m = /(\d{1,2})\s+([A-Z]+)\s+(\d{4})/.exec(String(v || '').toUpperCase());
  const b = m && (BULAN[m[2].slice(0, 3)] || BULAN[m[2]]);
  return b ? `${m[1].padStart(2, '0')}/${b}/${m[3]}` : '';
}

const jenisLembar = (nama, isi) => {
  const n = nama.toUpperCase();
  if (/RANAP|RAWAT INAP/.test(n)) return 'ranap';
  const t = `${n} ${isi}`;
  if (/NON[\s-]*BPJS|ASURANSI|JAMINAN/.test(t)) return 'asuransiSwasta';
  if (/TUNAI/.test(t)) return 'tunaiSwasta';
  if (/BPJS/.test(t)) return 'bpjsSwasta';
  return null;
};

// Sel tanggal, nama, registrasi, dan terapis hanya diisi di baris pertama tiap
// kelompok, jadi yang kosong mengikuti baris di atasnya.
export function bacaDaftarTerapis(buffer, dikenal = []) {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const hasil = {};
  const terapis = [...dikenal];
  for (const lembar of wb.SheetNames) {
    const data = XLSX.utils.sheet_to_json(wb.Sheets[lembar], { header: 1, defval: null, raw: true });
    const idx = data.findIndex((r) => r.some((c) => /^\s*TINDAKAN\s*$/i.test(String(c ?? ''))) && r.some((c) => /REGISTRASI/i.test(String(c ?? ''))));
    if (idx === -1) continue;
    const kepala = data[idx].map((c) => String(c ?? '').toUpperCase());
    const atas = data.slice(0, idx).flat().filter(Boolean).join(' ');
    const jenis = jenisLembar(lembar, atas);
    if (!jenis) continue;
    const kol = (re) => kepala.findIndex((c) => re.test(c));
    const [cTgl, cNama, cReg, cTind, cKet] = [/TANGGAL/, /NAMA/, /REGISTRASI/, /^\s*TINDAKAN/, /KETERANGAN|TERAPIS/].map(kol);
    const bawaan = /FISIOTERAPI\s*:\s*[^:]+/i.exec(data.slice(0, idx).flat().filter((c) => /FISIOTERAPI\s*:/i.test(String(c ?? ''))).join(' '))?.[0] || '';
    let tgl = ''; let nama = ''; let reg = ''; let ket = bawaan;
    const rows = hasil[jenis] || (hasil[jenis] = []);
    let kelompok = [];
    for (const r of data.slice(idx + 1)) {
      // Penjamin ditulis di bawah nama pasien; "CASH" berarti bayar sendiri.
      const barisReg = !!r[cReg];
      if (barisReg) kelompok = [];
      const tind = String(r[cTind] ?? '').trim();
      if (!tind || /^TOTAL$/i.test(tind)) continue;
      if (r[cTgl]) tgl = bacaTanggal(r[cTgl]) || tgl;
      if (cKet !== -1 && r[cKet] && /[A-Z]{3}/i.test(String(r[cKet]))) ket = String(r[cKet]);
      if (r[cReg]) { reg = String(r[cReg]).trim().toUpperCase(); nama = String(r[cNama] ?? '').trim(); }
      const oleh = pecahNama(ket, terapis).filter((n) => n !== TANPA_NAMA);
      oleh.forEach((n) => { if (!terapis.includes(n)) terapis.push(n); });
      const baris = { tgl, nama, reg, tindakan: tind, oleh };
      if (kelompok[0]?.cash) baris.cash = true;
      rows.push(baris); kelompok.push(baris);
      if (!barisReg && /\b(CASH|TUNAI)\b/i.test(String(r[cNama] ?? ''))) kelompok.forEach((k) => { k.cash = true; });
    }
  }
  return { daftar: hasil, terapis };
}

// Satu baris = satu tindakan (qty 2 dipecah dua), supaya bisa dibagi ke terapis berbeda.
export function pecahTindakan(rows, sumber) {
  const out = [];
  rows.filter((r) => !isKonsul(r)).forEach((r, i) => {
    for (let q = 0; q < r.qty; q += 1) {
      out.push({ id: `${sumber}-${i}-${q}`, sumber, reg: r.reg, nama: r.nama, tgl: r.tgl, tindakan: r.tindakan, hak: r.hak / r.qty, oleh: [] });
    }
  });
  return out;
}

// Tarif jasa per tindakan (100%), dipakai saat tidak ada PDF.
const TARIF = { CPT: 90000, EXA: 90000, LASER: 100000, TRAKSI: 100000 };
const tarif = (t) => TARIF[kodeTindakan(t)] || 67500;

// Ranap dihitung dari tarif: bagian dokter 70% (asuransi) atau 80% (CASH).
// Swasta: total tindakannya sudah pasti, jadi dibagi menurut bobot tarif.
export function unitDariDaftar(daftar, sumber, totalTindakan = 0) {
  const ranap = sumber === 'ranap';
  const bobot = daftar.reduce((s, d) => s + tarif(d.tindakan), 0);
  return daftar.map((d, i) => ({
    id: `kira-${sumber}-${i}`, sumber, reg: d.reg, nama: d.nama, tgl: d.tgl, tindakan: d.tindakan,
    oleh: d.oleh, cocok: 'daftar',
    ...(ranap
      ? { hak: tarif(d.tindakan) * (d.cash ? 0.8 : 0.7), asal: d.cash ? 'tunaiPagi' : 'asuransiPagi' }
      : { hak: bobot ? (totalTindakan * tarif(d.tindakan)) / bobot : 0 }),
  }));
}

const awal = (s) => String(s || '').toUpperCase().split(/[\s.,]+/).find((w) => w.length > 1) || '';
const acak = (s) => [...String(s || '')].sort().join('');

// Dicocokkan bertahap, dari yang paling pasti. Hasil: baris PDF yang sudah
// bernama, ditambah daftar yang tidak ada di PDF (biasanya belum cair).
export function cocokkan(unit, daftar, { ketat = false } = {}) {
  const rows = unit.map((u) => ({ ...u, oleh: [], cocok: '' }));
  const sisa = new Set(rows.map((_, i) => i));
  const belum = new Set(daftar.map((_, i) => i));
  const siap = daftar.map((d) => ({ ...d, kode: kodeTindakan(d.tindakan) }));
  const kode = rows.map((r) => kodeTindakan(r.tindakan));
  const tahap = (nama, uji) => {
    for (const d of belum) {
      for (const i of sisa) {
        if (uji(siap[d], rows[i], kode[i])) {
          rows[i].oleh = siap[d].oleh; rows[i].cocok = nama;
          sisa.delete(i); belum.delete(d);
          break;
        }
      }
    }
  };
  tahap('tepat', (d, r, k) => d.reg === r.reg && d.kode === k && d.tgl === r.tgl);
  tahap('tepat', (d, r, k) => d.reg === r.reg && d.kode === k);
  if (!ketat) tahap('tindakan beda', (d, r) => d.reg === r.reg);
  tahap('registrasi beda', (d, r, k) => d.kode === k && awal(d.nama) === awal(r.nama) && acak(d.reg) === acak(r.reg));
  return { rows, belumCair: [...belum].map((i) => daftar[i]) };
}

// Bagian terapis = hak dokter x rasio x (1 - pajak) / 2, dibagi rata bila lebih dari satu nama.
export function hitungPerTerapis(rows, rasio, { pajak = 0.15, bagian = 0.5 } = {}) {
  const per = {};
  const tambah = (nama, sumber, nilai) => {
    const p = per[nama] || (per[nama] = { nama, bpjsSwasta: 0, asuransiSwasta: 0, tunaiSwasta: 0, ranap: 0, total: 0, tindakan: 0 });
    p[sumber] += nilai; p.total += nilai; p.tindakan += 1;
  };
  for (const r of rows) {
    const nilai = r.hak * (rasio[r.asal || r.sumber] || 0) * (1 - pajak) * bagian;
    const oleh = r.oleh?.length ? r.oleh : [TANPA_NAMA];
    oleh.forEach((n) => tambah(n, r.sumber, nilai / oleh.length));
  }
  return Object.values(per).sort((a, b) => (a.nama === TANPA_NAMA) - (b.nama === TANPA_NAMA) || b.total - a.total);
}
