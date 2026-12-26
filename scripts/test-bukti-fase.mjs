// Uji syarat naik fase setelah operasi (src/lib/buktiFase.js).
// Jalankan: node scripts/test-bukti-fase.mjs
import assert from 'node:assert/strict';
import { bacaBukti, bacaFase, denganFase, kodeUkurFase, nilaiSyarat, PEMERIKSAAN, perluAlasan, syaratFase, tanpaBukti, tanpaFase, tulisBukti, tulisFase, usulanFase } from '../src/lib/buktiFase.js';
import { applyMeasureBlock, stripMeasureBlock } from '../src/lib/postopSoap.js';
import { bacaTemuan, objectiveSalinan } from '../src/lib/temuanSoap.js';
import { cekSoap } from '../src/lib/cekSoap.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const rom = (ext, flex) => ({ rom_ext: { operated: ext }, rom_flex: { operated: flex } });
const ACL = 'acl_meniscus_repair';
const baik = { efusi: 'Trace', lag: 'Tanpa lag', jalan: 'Normal tanpa alat' };
const usul = (kode, bukti, nilai, opsi) => usulanFase(kode, nilaiSyarat(kode, { objective: tulisBukti('', bukti), nilai }), opsi).kode;

t('syarat yang disetujui pemilik', () => {
  assert.equal(usul(ACL, baik, rom('0', '115'), { minggu: 6 }), 'naik');
  assert.equal(usul(ACL, baik, rom('0', '114'), { minggu: 11 }), 'tetap');
  assert.equal(usul(ACL, baik, rom('5', '120'), { minggu: 11 }), 'tetap');
  assert.equal(usul(ACL, { ...baik, efusi: '1+' }, rom('0', '120'), { minggu: 11 }), 'tetap');
  assert.equal(usul(ACL, { ...baik, jalan: 'Pincang' }, rom('0', '120'), { minggu: 11 }), 'tetap');
  const tka = { lag: 'Tanpa lag', jalan: 'Normal tanpa alat', bengkak: 'Minimal' };
  assert.equal(usul('tka', tka, rom('0', '110'), { minggu: 2 }), 'naik');
  assert.equal(usul('tka', tka, rom('0', '109,5'), { minggu: 175 }), 'tetap');
  assert.equal(usul('tha', { nyeriJalan: 'Tidak ada', alat: 'Tidak pakai', trendelenburg: 'Negatif' }, {}, { minggu: 1 }), 'naik');
  assert.equal(usul('tha', { nyeriJalan: 'Tidak ada', alat: 'Tidak pakai', trendelenburg: 'Positif' }, {}, { minggu: 141 }), 'tetap');
});
t('ekstensi memakai isian tombol arah', () => {
  const ext = (v) => { const { status, isi } = nilaiSyarat(ACL, { nilai: rom(v, '') })[0]; return `${status}: ${isi}`; };
  assert.equal(ext('0'), 'terpenuhi: lurus');
  assert.equal(ext('+5'), 'belum: kurang lurus 5°');
  assert.equal(ext('-5'), 'terpenuhi: hiperekstensi 5°');
  ['', '+', '-'].forEach((v) => assert.equal(ext(v), 'kosong: ', v));
});
t('waktu hanya batas paling cepat', () => {
  assert.equal(usul(ACL, baik, rom('0', '120'), { minggu: 5 }), 'tunggu');
  assert.equal(usul(ACL, baik, rom('0', '120'), { minggu: null }), 'tunggu');
  assert.equal(usul(ACL, {}, {}, { minggu: 40 }), 'kosong');
});
t('yang belum diperiksa tidak dianggap lulus, red flag menahan', () => {
  Object.keys(baik).forEach((k) => assert.equal(usul(ACL, { ...baik, [k]: null }, rom('0', '120'), { minggu: 9 }), 'kosong', k));
  assert.equal(usul(ACL, baik, rom('', '120'), { minggu: 9 }), 'kosong');
  assert.equal(usul(ACL, baik, { rom_ext: { contralateral: '0' }, rom_flex: { operated: '120' } }, { minggu: 9 }), 'kosong');
  assert.equal(usul(ACL, baik, rom('0', '120'), { minggu: 9, bahaya: true }), 'tahan');
});
t('operasi lain belum punya syarat', () => {
  ['acl_recon', 'meniscus_repair', 'lumbar_fusion', 'other', null, undefined].forEach((k) => { assert.equal(syaratFase(k), null); assert.deepEqual(nilaiSyarat(k), []); });
  assert.deepEqual(kodeUkurFase(ACL), ['rom_ext', 'rom_flex']);
  assert.deepEqual(kodeUkurFase('tha'), []);
});
t('semua pilihan terbaca lagi dari Objective', () => {
  Object.entries(PEMERIKSAAN).forEach(([k, p]) => p.pilihan.forEach((x) => assert.deepEqual(bacaBukti(tulisBukti('Palpasi : hangat', { [k]: x })), { [k]: x })));
});
t('blok syarat tidak mengganggu pengukuran dan catatan lain', () => {
  const ukur = ['ROM fleksi (goniometer): 96 / 135 derajat (operasi / sehat), LSI 71%'];
  const o = tulisBukti(applyMeasureBlock('Luka kering.', ukur), baik);
  assert.deepEqual(bacaBukti(o), baik);
  assert.deepEqual(bacaBukti(applyMeasureBlock(o, ['Nyeri (NPRS 0-10): 3/10'])), baik);
  assert.deepEqual(bacaBukti(stripMeasureBlock(o)), baik);
  assert.equal(tulisBukti(o, {}), applyMeasureBlock('Luka kering.', ukur));
  assert.equal(tanpaBukti(`Luka kering.\n\n${tulisBukti('', baik)}\n\nCatatan bawah.`), 'Luka kering.\n\nCatatan bawah.');
  assert.equal(tulisBukti(tulisBukti(o, { ...baik, efusi: '2+' }), baik), o);
});
t('tidak ikut tersalin ke kunjungan berikutnya', () => {
  assert.ok(!/Syarat fase|lag|Efusi/.test(objectiveSalinan(tulisBukti('Palpasi : hangat', baik))));
});
t('tidak ditolak pengecekan SOAP dan tidak terbaca sebagai temuan template', () => {
  assert.equal(bacaTemuan(tulisBukti('', { ...baik, efusi: '1+' })).length, 0);
  const isi = { subjective: 'Nyeri lutut kanan sejak operasi 2 bulan yang lalu.', objective: 'Luka kering.', assessment: 'Membaik.', plan: 'Latihan.' };
  const kode = (x) => (cekSoap(x, {}) || []).map((y) => y.kode).sort();
  const baris = nilaiSyarat(ACL, { objective: tulisBukti('', baik), nilai: rom('5', '96') });
  assert.deepEqual(kode({ ...isi, objective: tulisBukti(isi.objective, baik), assessment: tulisFase(isi.assessment, { arah: 'tetap', dari: 1, ke: 1 }, { minggu: 11, baris }) }), kode(isi));
});
t('keputusan satu baris di Assessment', () => {
  const baris = nilaiSyarat(ACL, { objective: tulisBukti('', { efusi: '1+', lag: 'Ada lag' }), nilai: rom('0', '120') });
  const a = tulisFase('Gangguan mobilitas.', { arah: 'tetap', dari: 1, ke: 1, alasan: '' }, { minggu: 11, baris });
  assert.equal(a, 'Gangguan mobilitas.\n**Fase rehabilitasi:** Tetap di Fase 1, minggu ke-11. Terpenuhi: ekstensi lurus, fleksi 120°. Belum terpenuhi: efusi (stroke test) 1+, angkat tungkai lurus ada lag. Belum diperiksa: cara jalan.');
  const b = tulisFase(a, { arah: 'naik', dari: 1, ke: 2, alasan: 'dokter mengizinkan. ' }, { minggu: 11, baris });
  assert.deepEqual(bacaFase(b), { arah: 'naik', dari: 1, ke: 2, alasan: 'dokter mengizinkan. ' });
  assert.equal(b.match(/Fase rehabilitasi/g).length, 1);
  assert.equal(tanpaFase(b), 'Gangguan mobilitas.');
  assert.equal(tulisFase(b, null), 'Gangguan mobilitas.');
  assert.deepEqual(bacaFase(denganFase('Teks baru.', b)), bacaFase(b));
  assert.equal(denganFase('Teks baru.', 'Lama.'), 'Teks baru.');
  assert.deepEqual(bacaFase(tulisFase('', { arah: 'turun', dari: 2, ke: 1, alasan: 'bengkak lagi' })), { arah: 'turun', dari: 2, ke: 1, alasan: 'bengkak lagi' });
  assert.equal(bacaFase('Fase 1 sudah lewat.'), null);
});
t('alasan hanya ditagih bila berbeda dari usulan atau turun', () => {
  assert.equal(perluAlasan('naik', { kode: 'naik' }), false);
  assert.equal(perluAlasan('tetap', { kode: 'tetap' }), false);
  assert.equal(perluAlasan('naik', { kode: 'kosong' }), true);
  assert.equal(perluAlasan('tetap', { kode: 'naik' }), true);
  assert.equal(perluAlasan('turun', { kode: 'tetap' }), true);
});
console.log(`${n} uji lolos`);
