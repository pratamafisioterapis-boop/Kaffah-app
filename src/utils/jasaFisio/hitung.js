// Mesin hitung Jasa Bulanan, sama dengan tab "DESEMBER 2026" di spreadsheet:
// total masuk -> tindakan -> swasta & ranap -> tumbang -> pool -> pembagian
// -> laporan final -> tabungan pajak -> jaspel dokter -> cek klop.
// Semua fungsi murni, tidak menyentuh database.

export const SUMBER = [
  { id: 'bpjs', label: 'BPJS (pagi + swasta)', jeda: 2 },
  { id: 'asuransiPagi', label: 'Asuransi pagi', jeda: 2 },
  { id: 'tunaiPagi', label: 'Tunai pagi', jeda: 1 },
  { id: 'asuransiSwasta', label: 'Asuransi swasta', jeda: 1 },
  { id: 'tunaiSwasta', label: 'Tunai swasta', jeda: 1 },
];

export const ATURAN_AWAL = {
  pajak: 0.15,
  dokterTumbang: 0.29,
  otTumbang: 0.142,
  otFisio: 0.568,
  kasPerOrang: 250000,
  potonganDibagi: 2800000,
  potonganKhusus: 3050000,
  bagianKhusus: 0.4,
};

// peran: dokter | tim | khusus (sebagian besar bagiannya dibagi ke tim) | tetap (nominal tetap)
export const PENERIMA_AWAL = [
  { id: 'dokter', nama: 'Dokter', peran: 'dokter', persen: 29 },
  { id: 'adi', nama: 'Adi', peran: 'tim', persen: 10 },
  { id: 'dewi', nama: 'Teh Dewi', peran: 'tim', persen: 15.25 },
  { id: 'rigi', nama: 'Mas Rigi', peran: 'tim', persen: 15.25 },
  { id: 'yani', nama: 'Mba Yani', peran: 'tim', persen: 15.25 },
  { id: 'phius', nama: 'Om Phius', peran: 'khusus', persen: 15.25 },
];

const n = (v) => Number(v) || 0;
const total = (daftar, kunci) => daftar.reduce((s, d) => s + d[kunci], 0);

// Angka dari PDF. BPJS butuh dua PDF (pagi dan swasta); kalau baru satu, kosong.
export function angkaDariPdf(berkas = {}, ranapCocok = null) {
  const b = (j) => berkas[j]?.ringkas;
  const jumlahBpjs = (k) => (b('bpjsPagi') && b('bpjsSwasta') ? n(b('bpjsPagi')[k]) + n(b('bpjsSwasta')[k]) : null);
  const out = {
    'sebelum.bpjs': jumlahBpjs('total'),
    'tindakan.bpjs': jumlahBpjs('tindakan'),
    'swasta.bpjs': b('bpjsSwasta')?.tindakan ?? null,
    'swasta.ranap': ranapCocok,
    'tumbang.bpjs': b('bpjsPagi')?.tumbang ?? null,
    'tumbang.ot': b('bpjsPagi')?.otPertama ?? null,
    'tumbang.asuransi': b('asuransiPagi')?.tumbang ?? null,
    'tumbang.tunai': b('tunaiPagi')?.tumbang ?? null,
  };
  ['asuransiPagi', 'tunaiPagi', 'asuransiSwasta', 'tunaiSwasta'].forEach((j) => {
    out[`sebelum.${j}`] = b(j)?.total ?? null;
    out[`tindakan.${j}`] = b(j)?.tindakan ?? null;
  });
  return out;
}

// ── Tanpa PDF per pasien ──
// Laporan bertanda tangan hanya memuat total dan tindakan. Pecahannya (swasta,
// tumbang) diperkirakan dari porsi bulan terakhir yang datanya asli, ranap dari
// tarif di daftar terapis.
const PORSI = [
  { kunci: 'swasta.bpjs', dari: 'tindakan.bpjs', label: 'BPJS swasta', sumber: 'BPJS' },
  { kunci: 'tumbang.bpjs', dari: 'tindakan.bpjs', label: 'BPJS tumbang', sumber: 'BPJS' },
  { kunci: 'tumbang.ot', dari: 'tindakan.bpjs', label: 'BPJS OT Pertama', sumber: 'BPJS' },
  { kunci: 'tumbang.asuransi', dari: 'tindakan.asuransiPagi', label: 'Asuransi tumbang', sumber: 'asuransi pagi' },
  { kunci: 'tumbang.tunai', dari: 'tindakan.tunaiPagi', label: 'Tunai tumbang', sumber: 'tunai pagi' },
];
const PER_PASIEN = { 'tumbang.bpjs': 33000, 'tumbang.ot': 11000 };

export function porsiBulan({ isi = {}, berkas = {} }) {
  const pdf = angkaDariPdf(berkas);
  const v = (k) => isi[k] ?? pdf[k] ?? null;
  const out = {};
  PORSI.forEach(({ kunci, dari }) => {
    if (n(v(dari)) > 0 && v(kunci) !== null) out[kunci] = n(v(kunci)) / n(v(dari));
  });
  return out;
}

export function perkirakan({ isi = {}, pdf = {}, acuan = null, pasienTumbang = null, ranap = null }) {
  const daftar = PORSI.map((p) => {
    const pasien = n(pasienTumbang);
    if (PER_PASIEN[p.kunci] && pasien > 0) {
      return { ...p, nilai: pasien * PER_PASIEN[p.kunci], pasien };
    }
    const dasar = isi[p.dari] ?? pdf[p.dari];
    const porsi = acuan?.porsi?.[p.kunci];
    return { ...p, porsi, nilai: porsi === undefined || !n(dasar) ? null : Math.round(n(dasar) * porsi) };
  });
  daftar.push({ kunci: 'swasta.ranap', label: 'Ranap', nilai: ranap });
  // Yang sudah ada PDF-nya tidak perlu diperkirakan.
  return daftar.filter((d) => (pdf[d.kunci] ?? null) === null);
}

export function hitungJasa({ isi = {}, pdf = {}, aturan: a0, penerima = [], tabungan = [], diTf = null }) {
  const a = { ...ATURAN_AWAL, ...a0 };
  // Yang diketik mengalahkan yang dari PDF.
  const v = (k) => n(isi[k] ?? pdf[k]);
  const net = 1 - a.pajak;

  const sumber = SUMBER.map((s) => {
    const sebelum = v(`sebelum.${s.id}`);
    const setelah = v(`setelah.${s.id}`);
    return { ...s, sebelum, setelah, rasio: sebelum > 0 ? setelah / sebelum : 0 };
  });
  const rasio = Object.fromEntries(sumber.map((s) => [s.id, s.rasio]));
  const cobSetelah = v('setelah.cob');
  const cob = { id: 'cob', label: 'BPJS COB', jeda: 2, sebelum: rasio.bpjs ? cobSetelah / rasio.bpjs : 0, setelah: cobSetelah, rasio: rasio.bpjs };
  const masuk = [...sumber, cob];
  const totalMasuk = total(masuk, 'setelah');

  const baris = (label, sebelum, r) => {
    const setelah = sebelum * r;
    return { label, sebelum, setelah, pajak: setelah * a.pajak, bersih: setelah * net };
  };

  const tindakan = sumber.map((s) => {
    const t = baris(s.label, v(`tindakan.${s.id}`), s.rasio);
    return { id: s.id, ...t, konsul: s.setelah - t.setelah };
  });
  const bersihTindakan = (id) => tindakan.find((t) => t.id === id).bersih;

  const swasta = [
    { id: 'bpjs', ...baris('BPJS swasta', v('swasta.bpjs'), rasio.bpjs) },
    { id: 'asuransi', ...baris('Asuransi swasta', v('tindakan.asuransiSwasta'), rasio.asuransiSwasta) },
    { id: 'tunai', ...baris('Tunai swasta', v('tindakan.tunaiSwasta'), rasio.tunaiSwasta) },
    { id: 'ranap', ...baris('Ranap (dari asuransi pagi)', v('swasta.ranap'), rasio.asuransiPagi) },
  ].map((s) => ({ ...s, terapis: s.bersih / 2, dokter: s.bersih / 2 }));

  const tumbang = [
    { id: 'bpjs', ...baris('BPJS tumbang', v('tumbang.bpjs'), rasio.bpjs) },
    { id: 'ot', ...baris('BPJS OT Pertama', v('tumbang.ot'), rasio.bpjs) },
    { id: 'asuransi', ...baris('Asuransi tumbang', v('tumbang.asuransi'), rasio.asuransiPagi) },
    { id: 'tunai', ...baris('Tunai tumbang', v('tumbang.tunai'), rasio.tunaiPagi) },
  ].map((t) => ({
    ...t,
    dokter: t.bersih * a.dokterTumbang,
    tumbang: t.bersih * (t.id === 'ot' ? a.otTumbang : 1 - a.dokterTumbang),
    fisio: t.id === 'ot' ? t.bersih * a.otFisio : 0,
  }));

  const sw = Object.fromEntries(swasta.map((s) => [s.id, s.bersih]));
  const tb = Object.fromEntries(tumbang.map((t) => [t.id, t.bersih]));
  const poolRinci = [
    { label: 'BPJS', tindakan: bersihTindakan('bpjs'), swasta: sw.bpjs, ranap: 0, tumbang: tb.bpjs + tb.ot },
    { label: 'Asuransi', tindakan: bersihTindakan('asuransiPagi') + bersihTindakan('asuransiSwasta'), swasta: sw.asuransi, ranap: sw.ranap, tumbang: tb.asuransi },
    { label: 'Tunai', tindakan: bersihTindakan('tunaiPagi') + bersihTindakan('tunaiSwasta'), swasta: sw.tunai, ranap: 0, tumbang: tb.tunai },
  ].map((p) => ({ ...p, pool: p.tindakan - p.swasta - p.ranap - p.tumbang }));
  const pool = total(poolRinci, 'pool');

  // ── Pembagian pool dan laporan final ──
  const berbagi = penerima.filter((p) => p.peran !== 'tetap');
  const penerimaOt = berbagi.filter((p) => p.peran !== 'khusus');
  const tim = berbagi.filter((p) => p.peran === 'tim');
  const khusus = berbagi.find((p) => p.peran === 'khusus');
  const dariPool = Object.fromEntries(berbagi.map((p) => [p.id, pool * (n(p.persen) / 100) - (p.peran === 'dokter' ? 0 : a.kasPerOrang)]));
  const kas = berbagi.filter((p) => p.peran !== 'dokter').length * a.kasPerOrang;
  const poolKhusus = khusus ? dariPool[khusus.id] : 0;
  const otFisio = total(tumbang, 'fisio');
  const cobBersih = cobSetelah * net;
  const pakai = (ke) => tabungan.filter((t) => t.ke === ke).reduce((s, t) => s + n(t.nilai), 0);

  const orang = penerima.map((p) => {
    const ikutOt = penerimaOt.includes(p);
    const bagianKhusus = p.peran === 'khusus' ? (poolKhusus - a.potonganKhusus) * a.bagianKhusus - poolKhusus
      : p.peran === 'tim' && khusus ? ((poolKhusus - a.potonganDibagi) * (1 - a.bagianKhusus)) / tim.length : 0;
    const penyesuaian = n(p.pribadi) + n(p.tf);
    const rinci = {
      pool: dariPool[p.id] || 0,
      ot: ikutOt ? otFisio / penerimaOt.length : 0,
      bagianKhusus,
      cob: ikutOt ? cobBersih / penerimaOt.length : 0,
      penyesuaian,
      titipan: pakai(p.id),
    };
    return { ...p, ...rinci, tf: Object.values(rinci).reduce((s, x) => s + x, 0), penyesuaianTf: n(p.tf) };
  });

  const pad = pakai('pad');
  const belanja = pakai('belanja');
  const dokterTf = orang.filter((o) => o.peran === 'dokter').reduce((s, o) => s + o.tf, 0);
  const totalTf = total(orang, 'tf') - dokterTf + kas + pad + belanja;

  const tabunganAwal = totalMasuk * a.pajak;
  const tabunganPakai = tabungan.reduce((s, t) => s + n(t.nilai), 0);
  const tabunganSisa = tabunganAwal - tabunganPakai;

  const konsulBersih = total(tindakan, 'konsul') * net;
  const jaspelDokter = [
    { label: 'Fisioterapi, OT, dan COB', nilai: dokterTf },
    { label: 'Tumbang OT Pertama', nilai: tumbang[1].dokter },
    { label: 'Tumbang BPJS, asuransi, tunai', nilai: total(tumbang, 'dokter') - tumbang[1].dokter },
    { label: 'Swasta BPJS, asuransi, tunai', nilai: total(swasta, 'dokter') - swasta[3].dokter },
    { label: 'Ranap', nilai: swasta[3].dokter },
    { label: 'Konsul dan visite', nilai: konsulBersih },
  ];
  const dokter = total(jaspelDokter, 'nilai');
  const terapisSwasta = total(swasta, 'terapis');
  const terapisTumbang = total(tumbang, 'tumbang');

  const klopRinci = [
    { label: 'Dokter', nilai: dokter },
    { label: 'Terapis swasta dan ranap', nilai: terapisSwasta },
    { label: 'Terapis tumbang', nilai: terapisTumbang },
    { label: 'Fisioterapi yang di-TF', nilai: totalTf },
    { label: 'Sisa tabungan pajak', nilai: tabunganSisa },
  ];
  const selisih = totalMasuk - total(klopRinci, 'nilai');

  return {
    masuk, rasio, totalSebelum: total(masuk, 'sebelum'), totalMasuk,
    tindakan, swasta, tumbang, poolRinci, pool,
    orang, kas, pad, belanja, totalTf,
    uangMakan: diTf === null || diTf === '' ? null : n(diTf) - totalTf,
    tabunganAwal, tabunganPakai, tabunganSisa,
    jaspelDokter, dokter, terapisSwasta, terapisTumbang,
    klopRinci, selisih, klop: totalMasuk > 0 && Math.abs(selisih) < 1,
  };
}

// Angka yang benar-benar dipakai hitungan (ketikan, PDF, atau perkiraan), per kunci isian.
export function angkaDipakai(isi = {}, otomatis = {}) {
  const out = {};
  new Set([...Object.keys(otomatis), ...Object.keys(isi)]).forEach((k) => { out[k] = n(isi[k] ?? otomatis[k]); });
  return out;
}

export const rupiah = (x) => {
  const b = Math.round(n(x));
  return `${b < 0 ? '-' : ''}Rp${Math.abs(b).toLocaleString('id-ID')}`;
};
