// Uji pengecekan isi SOAP (src/lib/cekSoap.js). Data karangan.
// Jalankan: node scripts/test-cek-soap.mjs
import assert from 'node:assert/strict';
import { batasAngka, pesanAngka, ukurSalah, cekSoap, isiSegmen, rapikanLubang, tanpaAlasan, temuanSimpan, tulisAlasan, alasanCukup, LUBANG } from '../src/lib/cekSoap.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const DX = { labels: ['Low back pain'] };
const BAGUS = {
  subjective: 'Pasien datang dengan keluhan nyeri pinggang kanan yang dirasakan sejak 2 minggu yang lalu. Keluhan bertambah saat duduk lama.',
  objective: '**Vital Sign:** TD 120/80 mmHg | Nadi 78 x/mnt | SpO2 98%\nPalpasi\n- Nyeri tekan pada area gluteus kanan.\nPemeriksaan Gerak\n- Fleksi lumbal : terbatas, nyeri Ada\nKekuatan Otot\n- Kekuatan fleksi (0-5) : 4\nUpdate Kondisi: Nyeri sekarang 4/10 (turun dari 6/10).',
  assessment: 'Low back pain', plan: 'Modalitas elektrofisis: TENS\nExercise:\nFase 1 - Awal: Bridging (3 x 10)',
};
const kode = (ubah, konteks = DX) => cekSoap({ ...BAGUS, ...ubah }, konteks).map((x) => `${x.tingkat}:${x.kode}`);
const LALU = { ...BAGUS, subjective: 'Pasien datang dengan keluhan nyeri pinggang kanan sejak 1 minggu yang lalu.', objective: 'Vital Sign: TD 140/90 mmHg | Nadi 90 x/mnt' };

t('SOAP yang benar lolos', () => {
  assert.deepEqual(kode({}), []);
  assert.deepEqual(kode({}, { ...DX, lalu: LALU, vital: { sistolik: 120, diastolik: 80, nadi: 78, spo2: 98 } }), []);
});
t('sesi lanjutan yang tidak berubah tetap bisa disimpan', () => {
  const s = { subjective: 'Update Perkembangan: Tetap. Home program: rutin.', objective: '**Vital Sign:** TD 120/80 mmHg\nUpdate Kondisi: Nyeri sekarang 3/10 (tetap 3/10).' };
  assert.deepEqual(kode(s, { ...DX, lalu: { ...BAGUS, ...s } }), []);
});
t('isian asal', () => {
  ['tes', 'tesss', '-', 'p', ''].forEach((x) => assert.ok(kode({ subjective: x }).includes('tolak:asal'), x));
  assert.deepEqual(kode({ assessment: 'DOMS' }), []);
});
t('hanya nama diagnosa atau hanya skala', () => {
  assert.ok(kode({ subjective: 'low back pain' }).includes('tolak:s_nama'));
  assert.ok(kode({ objective: 'Low back pain' }).includes('tolak:o_nama'));
  assert.ok(kode({ subjective: '**Skala Nyeri (NRS):** 5/10.' }).includes('tolak:s_skor'));
  assert.ok(kode({ objective: 'VAS = 7' }).includes('tolak:o_skor'));
  assert.ok(kode({ subjective: 'recovery treatment' }, { labels: ['Recovery treatment'] }).includes('cek:s_nama'));
});
t('kalimat bolong', () => {
  assert.ok(kode({ objective: `${BAGUS.objective}\n- Nyeri tekan pada area L.... dan gluteus kiri.` }).includes('tolak:lubang'));
  assert.ok(kode({ subjective: `${BAGUS.subjective} Pasien bekerja sebagai dengan posisi duduk.` }).includes('tolak:lubang'));
  assert.deepEqual(kode({ subjective: `${BAGUS.subjective} Pasien bekerja sebagai guru dengan posisi berdiri 5 jam per hari.` }), []);
  assert.deepEqual(kode({ objective: `${BAGUS.objective}\nTrigger point (+) pada otot yang terlibat.` }), []);
});
t('merapikan lubang tidak mengubah kalimat utuh dan angka', () => {
  assert.equal(rapikanLubang(BAGUS.subjective), BAGUS.subjective);
  assert.equal(rapikanLubang(BAGUS.objective), BAGUS.objective);
  assert.equal(rapikanLubang('- Tidak ditemukan skoliosis atau lateral shift ke arah.'), '- Tidak ditemukan skoliosis atau lateral shift.');
  assert.equal(rapikanLubang('Pasien bekerja sebagai dengan posisi duduk 8 jam per hari.'), 'Pasien bekerja dengan posisi duduk 8 jam per hari.');
  assert.equal(rapikanLubang('Terapi sebelumnya berupa dengan hasil.'), 'Terapi sebelumnya.');
  assert.equal(rapikanLubang('- nyeri Ada'), '- nyeri Ada'); // sendinya hanya diketahui terapis
});
t('segmen bisa dipilih', () => {
  assert.equal(isiSegmen('area (L..../SIJ) (kanan/kiri)'), 'area (L1/L2/L3/L4/L5/SIJ) (kanan/kiri)');
  assert.ok(isiSegmen('(paraspinal/prosesus spinosus C..)').endsWith('C6/C7)'));
  assert.equal(isiSegmen('Springing PA T.. : (nyeri/tidak)'), 'Springing PA : (nyeri/tidak)');
  assert.equal(isiSegmen('NPRS : (.....)/10'), 'NPRS : (.....)/10');
});
t('angka mustahil', () => {
  ['MMT : 34', '- Kekuatan quadriceps (0-5) : 7', 'NPRS : 12/10', 'SpO2 : 980%', '- Tekanan darah : 80/120 mmHg'].forEach((b) => assert.ok(kode({ objective: `${BAGUS.objective}\n${b}` }).includes('tolak:mustahil'), b));
});
t('angka mustahil di tempat lain, dan yang wajar tidak kena', () => {
  ['MMT : kanan 5, kiri 34', '• Kekuatan otot manual (MMT 0-5): 141 / - (operasi / sehat)', '- Berg Balance : 60/56', '- Suhu : 99 C', '- Nadi : 7 x/menit', '- RR : 180 x/menit', '- Fleksi lutut : 900 derajat', '- BB : 700 kg']
    .forEach((b) => assert.ok(kode({ objective: `${BAGUS.objective.replace(/^.*\n/, '')}\n${b}` }).includes('tolak:mustahil'), b));
  ['MMT : 5/5', 'MMT : 4, ROM : 120 derajat', '- Kekuatan otot (0-5) : kanan 5, kiri 4', 'Kekuatan Otot (MMT 0-5)', '- Berg Balance : 45/56', '- Lingkar sendi/segmen (bengkak): 43 / 41 (operasi / sehat)', '- Tidak ditemukan peningkatan suhu lokal.', '- Fleksi lutut : 135 derajat', '- Suhu : 36,5 C']
    .forEach((b) => assert.deepEqual(kode({ objective: `${BAGUS.objective}\n${b}` }), [], b));
  assert.ok(kode({ objective: `${BAGUS.objective}\n- Plantarfleksi pergelangan kaki : 140 derajat` }).includes('cek:gerak'));
  assert.ok(kode({ subjective: `${BAGUS.subjective} Kejadian dialami pada tanggal 5 Oktober 2026.` }, { ...DX, hariIni: '2026-10-03' }).includes('tolak:tanggal'));
  assert.deepEqual(kode({ subjective: `${BAGUS.subjective} Kejadian dialami pada tanggal 5 Oktober 2026.` }, { ...DX, hariIni: '2026-10-06' }), []);
});
t('dosis Plan yang kelebihan nol ditanyakan', () => {
  const plan = 'Modalitas elektrofisis: TENS (150 menit)';
  assert.ok(kode({ plan }).includes('cek:dosis'));
  assert.deepEqual(kode({ plan: 'TENS (2x15 menit)\nBridging (10 kali x tahan 5 detik, 3 set, 2x/hari)' }), []);
  const soap = { ...BAGUS, plan }, beres = tulisAlasan(soap, temuanSimpan(soap, null, DX), 'memang sengaja lebih lama');
  assert.equal(beres.plan, plan);
  assert.deepEqual(temuanSimpan(beres, null, DX), []);
});
t('batas di kolom isian', () => {
  assert.equal(pesanAngka('60', batasAngka('/56', 'Berg Balance')), 'Paling besar 56');
  assert.equal(pesanAngka('45', batasAngka('/56')), '');
  assert.equal(pesanAngka('99', batasAngka('C', 'Suhu')), 'Paling besar 45');
  assert.equal(pesanAngka('', batasAngka('derajat', 'Fleksi lutut')), '');
  assert.equal(pesanAngka('-5', batasAngka('derajat', 'Ekstensi lutut')), '');
  assert.equal(pesanAngka('3-4', batasAngka('jam')), '');
  assert.equal(pesanAngka('7', batasAngka('halaman')), '');
  const mmt = { code: 'mmt', scale_min: '0', scale_max: '5' };
  assert.equal(ukurSalah(mmt, { operated: '141', contralateral: '' }), 'Paling besar 5');
  assert.equal(ukurSalah(mmt, { operated: '4', contralateral: '5' }), '');
  assert.equal(ukurSalah({ code: 'rom_flex', unit: 'derajat' }, { single: '120' }), '');
});
t('angka nyeri bertentangan', () => {
  const s = `**Skala Nyeri (NRS):** 7/10.\n${BAGUS.subjective}`;
  assert.ok(kode({ subjective: s }).includes('tolak:nyeri_beda'));
  assert.ok(kode({ subjective: s }, { labels: ['A', 'B'] }).includes('cek:nyeri_beda'));
  assert.ok(kode({ objective: `NPRS : 6/10\n${BAGUS.objective}` }).includes('tolak:nyeri_lama'));
  assert.deepEqual(kode({ objective: `NPRS : 6/10 saat gerak\n${BAGUS.objective}` }), []);
  assert.ok(kode({ objective: BAGUS.objective.replace('turun dari', 'naik dari') }).includes('tolak:nyeri_arah'));
});
t('tanda vital', () => {
  const vital = { sistolik: 131, diastolik: 85, nadi: 80, spo2: 98 };
  assert.ok(kode({}, { ...DX, vital }).includes('cek:vital_beda'));
  assert.ok(kode({}, { ...DX, vital, lalu: { ...LALU, objective: BAGUS.objective } }).includes('tolak:vital_lama'));
  assert.ok(kode({ objective: `${BAGUS.objective}\nTD 150/90` }).includes('cek:vital_ganda'));
  assert.deepEqual(kode({ objective: `${BAGUS.objective}\nTD 130/85 setelah latihan` }), []);
});
t('sisi berbeda dan salinan utuh ditanyakan, bukan ditolak', () => {
  assert.ok(kode({ objective: BAGUS.objective.replace('gluteus kanan', 'gluteus kiri') }).includes('cek:sisi'));
  assert.ok(kode({ subjective: `Pasien dominan menggunakan tangan kiri. ${BAGUS.subjective}` }).length === 0);
  assert.deepEqual(kode({}, { ...DX, lalu: BAGUS }), ['cek:sama_persis']);
});
t('alasan terapis, dan SOAP lama yang diedit', () => {
  const soap = { ...BAGUS, objective: BAGUS.objective.replace('gluteus kanan', 'gluteus kiri') };
  const temuan = temuanSimpan(soap, null, DX);
  assert.equal(temuan.length, 1);
  const sesudah = tulisAlasan(soap, temuan, 'nyeri menjalar ke sisi kiri');
  assert.ok(sesudah.objective.endsWith('Catatan terapis: Nyeri menjalar ke sisi kiri.'));
  assert.deepEqual(temuanSimpan(sesudah, null, DX), []);
  assert.equal(tanpaAlasan(sesudah.objective), soap.objective);
  assert.ok(!alasanCukup('ok') && !alasanCukup('iyaaaaaaaaa') && alasanCukup('memang belum berubah'));
  assert.deepEqual(temuanSimpan({ ...soap, plan: `${soap.plan}\nCatatan: kompres es` }, soap, DX), []);
  assert.equal(temuanSimpan({ ...sesudah, subjective: 'tes' }, sesudah, DX)[0].kode, 'asal');
});
t('kondisi memburuk tapi aktivitas membaik ditanyakan, dan sebaliknya', () => {
  const pd = (tingkat, ukur) => ({ aktivitas: [{ dx: 'low back pain', teks: 'Duduk lama', status: 'sulit', ukur, tingkat, dari: 3 }] });
  const A = pd(0, 'Di bawah 10 menit'), B = pd(1, '10 sampai 30 menit');
  const isi = (kata, plan_data) => ({ subjective: `${BAGUS.subjective}\nUpdate Perkembangan: ${kata}.`, objective: BAGUS.objective.replace(/\nUpdate Kondisi[^\n]*/, ''), plan_data });
  const ada = (kata, kini, dulu) => kode(isi(kata, kini), { ...DX, lalu: { ...LALU, plan_data: dulu } }).includes('cek:arah_aktivitas');
  assert.ok(ada('memburuk', B, A)); assert.ok(ada('membaik', A, B));
  assert.ok(!ada('membaik', B, A)); assert.ok(!ada('memburuk', A, B)); assert.ok(!ada('memburuk', A, A)); assert.ok(!ada('memburuk', B, null));
});
assert.ok(LUBANG.every(([re]) => !re.global));
console.log(`${n} uji lulus`);
