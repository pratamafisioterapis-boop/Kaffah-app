import * as XLSX from 'xlsx';
import { TANPA_NAMA } from './terapis';

const RP = '"Rp"#,##0';
const LABEL = { bpjsSwasta: 'BPJS', asuransiSwasta: 'ASURANSI', tunaiSwasta: 'TUNAI', ranap: 'RANAP' };

const lembar = (isi, lebar, kolomRp) => {
  const ws = XLSX.utils.aoa_to_sheet(isi);
  ws['!cols'] = lebar.map((wch) => ({ wch }));
  Object.keys(ws).forEach((k) => {
    if (k[0] !== '!' && ws[k].t === 'n' && kolomRp.includes(k.replace(/\d+/g, ''))) ws[k].z = RP;
  });
  return ws;
};

// Satu lembar ringkasan, lalu satu lembar rincian per terapis.
export function unduhPerTerapis({ per, rows, label }) {
  const wb = XLSX.utils.book_new();
  const kunci = ['bpjsSwasta', 'asuransiSwasta', 'tunaiSwasta', 'ranap', 'total'];
  XLSX.utils.book_append_sheet(wb, lembar([
    [`PEMBAGIAN JASA SWASTA PER TERAPIS - ${label.toUpperCase()}`], [],
    ['TERAPIS', 'BPJS', 'ASURANSI', 'TUNAI', 'RANAP', 'TOTAL'],
    ...per.map((p) => [p.nama, ...kunci.map((k) => Math.round(p[k]))]),
    ['TOTAL', ...kunci.map((k) => Math.round(per.reduce((s, p) => s + p[k], 0)))],
  ], [24, 16, 16, 16, 16, 18], ['B', 'C', 'D', 'E', 'F']), 'RINGKASAN');

  per.forEach((p) => {
    const milik = rows.filter((r) => (r.oleh.length ? r.oleh.includes(p.nama) : p.nama === TANPA_NAMA));
    const isi = milik.map((r, i) => [i + 1, r.tgl, r.nama, r.reg, LABEL[r.sumber], r.tindakan, Math.round(r.nilai / (r.oleh.length || 1))]);
    XLSX.utils.book_append_sheet(wb, lembar([
      ['NO', 'TANGGAL', 'NAMA PASIEN', 'REGISTRASI', 'JENIS', 'TINDAKAN', 'BAGIAN TERAPIS'], ...isi,
      ['', '', '', '', '', 'TOTAL', Math.round(p.total)],
    ], [6, 12, 34, 14, 12, 34, 18], ['G']), p.nama.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  });
  XLSX.writeFile(wb, `Swasta per terapis ${label}.xlsx`);
}
