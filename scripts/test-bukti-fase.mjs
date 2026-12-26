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
const nilaikan = (kode, bukti, nilai, opsi) => usulanFase(kode, nilaiSyarat(kode, { ...opsi, objective: tulisBukti('', bukti), nilai }), opsi);
const usul = (...x) => nilaikan(...x).kode;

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
t('Fase 2 ke 3: syarat yang disetujui pemilik', () => {
  const dua = (flex, sehat) => ({ rom_ext: { operated: '0' }, rom_flex: { operated: flex, contralateral: sehat } });
  const acl = { efusi: 'Trace', jalan: 'Normal tanpa alat', squat: 'Terkontrol', robekan: 'Bukan' };
  const a = (bukti, nilai, minggu = 12) => usul(ACL, { ...acl, ...bukti }, nilai, { dari: 2, minggu });
  assert.equal(a({}, dua('125', '135')), 'naik');
  assert.equal(a({}, dua('124,5', '135')), 'tetap');
  assert.equal(a({}, dua('140', '135')), 'naik');
  assert.equal(a({}, dua('125', '')), 'kosong');
  assert.equal(a({ efusi: '1+' }, dua('130', '135')), 'tetap');
  assert.equal(a({ jalan: 'Pakai alat' }, dua('130', '135')), 'tetap');
  assert.equal(a({ squat: 'Lutut jatuh ke dalam' }, dua('130', '135')), 'tetap');
  assert.equal(a({ robekan: 'Ya, belum ada izin' }, dua('130', '135')), 'tetap');
  assert.equal(a({ robekan: 'Ya, dokter mengizinkan' }, dua('130', '135')), 'naik');
  assert.equal(a({}, dua('130', '135'), 11), 'tunggu');
  assert.equal(usul(ACL, acl, dua('130', '135'), { dari: 2, minggu: 20, bahaya: true }), 'tahan');
  const tka = { bengkak: 'Minimal', kursi: 'Tanpa bantuan tangan', tangga: 'Kaki bergantian' };
  assert.equal(nilaikan('tka', tka, rom('0', '120'), { dari: 2, minggu: 4 }).judul, 'Siap naik ke Fase 3');
  assert.equal(nilaikan('tka', tka, rom('0', '119'), { dari: 2, minggu: 40 }).judul, 'Tetap di Fase 2');
  assert.equal(usul('tka', { ...tka, tangga: 'Satu per satu' }, rom('0', '125'), { dari: 2 }), 'tetap');
  assert.equal(usul('tka', { ...tka, kursi: 'Dibantu tangan' }, rom('0', '125'), { dari: 2 }), 'tetap');
  const tha = { nyeriJalan: 'Tidak ada', alat: 'Tidak pakai', satuKaki: 'Panggul rata dan badan tegak', abduktor: '4', kursi: 'Tanpa bantuan tangan', tangga: 'Kaki bergantian' };
  assert.equal(usul('tha', tha, {}, { dari: 2, minggu: 8 }), 'naik');
  ['Panggul turun', 'Badan miring', 'Belum mampu'].forEach((x) => assert.equal(usul('tha', { ...tha, satuKaki: x }, {}, { dari: 2 }), 'tetap', x));
  assert.equal(usul('tha', { ...tha, abduktor: '3' }, {}, { dari: 2 }), 'tetap');
  Object.keys(tha).forEach((k) => assert.equal(usul('tha', { ...tha, [k]: null }, {}, { dari: 2 }), 'kosong', k));
});
t('mini squat satu kaki dan jenis robekan baru ditanyakan sejak minggu 12', () => {
  const nilai = { rom_ext: { operated: '0' }, rom_flex: { operated: '130', contralateral: '135' } }, awal = { efusi: 'Trace', jalan: 'Normal tanpa alat' };
  const tunda = (minggu, bukti = awal) => nilaiSyarat(ACL, { dari: 2, minggu, objective: tulisBukti('', bukti), nilai }).filter((b) => b.tunda).map((b) => b.kunci);
  assert.deepEqual(tunda(8), ['squat', 'robekan']);
  assert.deepEqual(tunda(null), ['squat', 'robekan']);
  assert.deepEqual(tunda(12), []);
  assert.deepEqual(tunda(8, { ...awal, squat: 'Belum mampu' }), ['robekan']);
  assert.equal(nilaikan(ACL, awal, nilai, { dari: 2, minggu: 8 }).ket, 'Syarat lainnya sudah terpenuhi, jahitan masih perlu dilindungi.');
  assert.equal(usul(ACL, awal, nilai, { dari: 2, minggu: 12 }), 'kosong');
  assert.equal(usul(ACL, { jalan: 'Normal tanpa alat' }, nilai, { dari: 2, minggu: 8 }), 'kosong');
});
t('kalimat Assessment Fase 2 ke 3 terbaca jelas', () => {
  const baris = nilaiSyarat(ACL, { dari: 2, minggu: 13, objective: tulisBukti('', { efusi: 'Trace', squat: 'Terkontrol', robekan: 'Ya, belum ada izin' }), nilai: { rom_ext: { operated: '0' }, rom_flex: { operated: '128', contralateral: '135' } } });
  assert.equal(tulisFase('', { arah: 'tetap', dari: 2, ke: 2 }, { minggu: 13, baris }), '**Fase rehabilitasi:** Tetap di Fase 2, minggu ke-13. Terpenuhi: ekstensi lurus, fleksi 128° (sisi sehat 135°), efusi (stroke test) trace, mini squat satu kaki terkontrol. Belum terpenuhi: robekan meniskus kompleks belum diizinkan dokter. Belum diperiksa: cara jalan.');
});
t('ACL + meniskus Fase 3 ke 4: syarat yang disetujui pemilik', () => {
  const u = (o = {}) => ({ rom_ext: { operated: '0' }, rom_flex: { operated: '133', contralateral: '140' }, nprs: { single: '1' }, quad_strength: { operated: '320', contralateral: '400' }, ...o });
  const bukti = { efusi: 'Tidak ada', goyah: 'Tidak ada', squat60: 'Terkontrol', lompat: 'Tanpa nyeri', robekan: 'Bukan' };
  const a = (b, o, minggu = 22) => usul(ACL, { ...bukti, ...b }, u(o), { dari: 3, minggu });
  assert.equal(nilaikan(ACL, bukti, u(), { dari: 3, minggu: 22 }).judul, 'Siap naik ke Fase 4');
  assert.equal(a({}, { rom_flex: { operated: '132', contralateral: '140' } }), 'tetap');
  assert.equal(a({}, { rom_ext: { operated: '3' } }), 'tetap');
  assert.equal(a({}, { nprs: { single: '2' } }), 'tetap');
  assert.equal(a({}, { nprs: { single: '0' } }), 'naik');
  assert.equal(a({}, { nprs: {} }), 'kosong');
  assert.equal(a({}, { quad_strength: { operated: '319', contralateral: '400' } }), 'tetap');
  assert.equal(nilaiSyarat(ACL, { dari: 3, nilai: u({ quad_strength: { operated: '319,9', contralateral: '400' } }) })[3].isi, '79% sisi sehat');
  assert.equal(nilaiSyarat(ACL, { dari: 3, nilai: u({ quad_strength: { operated: '330', contralateral: '400' } }) })[3].isi, '83% sisi sehat');
  [{}, { operated: '320' }, { operated: '320', contralateral: '0' }, { contralateral: '400' }].forEach((q) => assert.equal(a({}, { quad_strength: q }), 'kosong', JSON.stringify(q)));
  [['efusi', '1+'], ['goyah', 'Ada'], ['squat60', 'Lutut jatuh ke dalam'], ['squat60', 'Belum mampu'], ['lompat', 'Nyeri'], ['lompat', 'Belum mampu'], ['robekan', 'Ya, belum ada izin']]
    .forEach(([k, x]) => assert.equal(a({ [k]: x }), 'tetap', k + x));
  Object.keys(bukti).forEach((k) => assert.equal(a({ [k]: null }), 'kosong', k));
  assert.equal(a({ robekan: 'Ya, dokter mengizinkan' }), 'naik');
  assert.equal(a({ squat60: null, lompat: null, robekan: null }, {}, 21), 'tunggu');
  assert.equal(a({}, {}, 21), 'tunggu');
  assert.equal(usul(ACL, bukti, u(), { dari: 3, minggu: 30, bahaya: true }), 'tahan');
  // Squat 30° dari Fase 2 tidak dianggap sebagai squat 60°.
  assert.equal(a({ squat60: null, squat: 'Terkontrol' }), 'kosong');
  const baris = nilaiSyarat(ACL, { dari: 3, minggu: 24, objective: tulisBukti('', bukti), nilai: u({ quad_strength: {} }) });
  assert.equal(tulisFase('', { arah: 'naik', dari: 3, ke: 4, alasan: 'tes kekuatan di tempat lain' }, { minggu: 24, baris }), '**Fase rehabilitasi:** Naik dari Fase 3 ke Fase 4, minggu ke-24. Terpenuhi: ekstensi lurus, fleksi 133° (sisi sehat 140°), nyeri 1/10, efusi (stroke test) tidak ada, lutut mengunci atau goyah tidak ada, squat satu kaki 60° terkontrol, lompat kecil satu kaki tanpa nyeri, robekan meniskus tidak kompleks. Belum diperiksa: kekuatan quadriceps. Alasan terapis: tes kekuatan di tempat lain');
});
t('kekuatan tanpa dinamometer: leg extension minimal 90%', () => {
  const kuat = (nilai, minggu = 22) => { const { status, isi, ket, tunda } = nilaiSyarat(ACL, { dari: 3, minggu, nilai })[3]; return { status, isi, ket, tunda }; };
  const kg = (operated, contralateral) => ({ leg_extension: { operated, contralateral } }), dino = (operated, contralateral) => ({ quad_strength: { operated, contralateral } });
  assert.deepEqual([kuat(kg('36', '40')).status, kuat(kg('36', '40')).isi], ['terpenuhi', '90% sisi sehat (leg extension)']);
  assert.deepEqual([kuat(kg('35,9', '40')).status, kuat(kg('35,9', '40')).isi, kuat(kg('35,9', '40')).ket], ['belum', '89% sisi sehat (leg extension)', 'Minimal 90% sisi sehat.']);
  for (let sehat = 10; sehat <= 1000; sehat += 10) assert.equal(kuat(kg(String((sehat * 9) / 10), String(sehat))).status, 'terpenuhi', String(sehat));
  // Dinamometer yang lengkap selalu didahulukan; yang baru terisi satu sisi tidak.
  assert.equal(kuat({ ...dino('300', '400'), ...kg('40', '40') }).status, 'belum');
  assert.equal(kuat({ ...dino('320', '400'), ...kg('20', '40') }).isi, '80% sisi sehat');
  assert.equal(kuat({ ...dino('320', ''), ...kg('36', '40') }).status, 'terpenuhi');
  [{}, kg('36', ''), kg('', '40'), kg('36', '0'), { mmt: { operated: '5', contralateral: '5' } }].forEach((x) => assert.equal(kuat(x).status, 'kosong', JSON.stringify(x)));
  assert.deepEqual([kuat({}, 21).tunda, kuat({}, 21).ket, kuat({}).tunda], [true, '', false]);
  assert.equal(kuat(kg('36', '40'), 21).status, 'terpenuhi');
});
t('fase terakhir tidak punya syarat', () => {
  [[ACL, 4], ['tka', 3], ['tha', 3]].forEach(([k, dari]) => { assert.equal(syaratFase(k, dari), null); assert.deepEqual(nilaiSyarat(k, { dari }), []); });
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
  assert.deepEqual(kodeUkurFase(ACL, 3, 22), ['rom_ext', 'rom_flex', 'nprs', 'leg_extension']);
  [21, null].forEach((m) => assert.deepEqual(kodeUkurFase(ACL, 3, m), ['rom_ext', 'rom_flex', 'nprs']));
  assert.deepEqual(kodeUkurFase('tha'), []);
  assert.deepEqual(kodeUkurFase('tka', 3), []);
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
  const semua = Object.fromEntries(Object.entries(PEMERIKSAAN).map(([k, p]) => [k, p.pilihan[0]]));
  assert.equal(bacaTemuan(tulisBukti('', semua)).length, 0);
  const campur = `Trendelenburg : Positif\n\n${tulisBukti('', semua)}\n\nKekuatan quadriceps : 4`;
  assert.deepEqual(bacaTemuan(campur).map((x) => [x.label, campur.split('\n')[x.baris]]), [['Trendelenburg', 'Trendelenburg : Positif'], ['Kekuatan quadriceps', 'Kekuatan quadriceps : 4']]);
  assert.deepEqual(bacaBukti(tulisBukti('', semua)), semua);
  assert.deepEqual(kode({ ...isi, objective: tulisBukti(isi.objective, semua) }), kode(isi));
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
