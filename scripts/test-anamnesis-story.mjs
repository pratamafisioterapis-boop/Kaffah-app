// Uji penyusun cerita anamnesis (src/lib/anamnesisStory.js).
// Jalankan: node scripts/test-anamnesis-story.mjs
// Yang dijaga: fakta salah tidak boleh masuk rekam medis. Yang ambigu harus muncul di `check`.
import assert from 'node:assert/strict';
import { buildAnamnesisStory as build, buildFollowUpStory as lanjut, mergeAnamnesis } from '../src/lib/anamnesisStory.js';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok -', name); };
const has = (r, s) => assert.ok(r.text.includes(s), `harus memuat "${s}"\n${r.text}`);
const not = (r, s) => assert.ok(!r.text.includes(s), `tidak boleh memuat "${s}"\n${r.text}`);
const checks = (r, s) => assert.ok(r.check.some((c) => c.includes(s)), `check harus menyebut "${s}": ${r.check}`);

t('percakapan lengkap menjadi cerita runtut', () => {
  const r = build(`keluhannya apa bu
ini mas boyok saya sakit banget
sebelah mana bu kanan apa kiri
yang kanan
sejak kapan bu
udah dua mingguan
awalnya kenapa bu
habis angkat galon di dapur
skala nyerinya dari 0 sampai 10 berapa bu
tujuh mas
menjalar nggak bu
iya sampai betis kanan
ada kesemutan nggak
ada kadang di jari kaki
kapan paling sakit bu
kalau duduk lama sama bungkuk
terus enakannya kalau ngapain
enakan kalau rebahan
aktivitas apa yang jadi susah bu
naik tangga sama sholat susah
BAB BAK gimana bu
lancar
harapannya apa bu
pengen bisa jalan jauh lagi`);
  has(r, 'keluhan nyeri pada pinggang kanan sejak 2 minggu yang lalu');
  has(r, 'setelah mengangkat galon');
  has(r, 'menjalar hingga ke betis kanan');
  has(r, 'kesemutan di jari kaki');
  has(r, 'bertambah saat duduk lama dan membungkuk, serta berkurang dengan berbaring');
  has(r, 'kesulitan naik tangga dan salat');
  has(r, 'Tidak ada gangguan BAB/BAK');
  has(r, 'kembali berjalan jauh');
  has(r, '**Skala Nyeri (NRS):** 7/10.');
  assert.deepEqual(r.check, []);
});

t('dikte satu arah oleh terapis', () => {
  const r = build('Pasien mengeluh nyeri lutut kiri sejak 3 bulan yang lalu, nyeri 6 dari 10. Bertambah saat naik tangga dan jongkok, berkurang dengan istirahat. Tidak ada kesemutan maupun kebas. Tidak ada red flag.');
  has(r, 'nyeri pada lutut kiri sejak 3 bulan yang lalu');
  has(r, 'saat naik tangga dan jongkok, serta berkurang dengan istirahat');
  has(r, 'Tidak ada kesemutan dan tidak ada kebas');
  has(r, '**Skrining red flag:** tidak ditemukan.');
});

t('jawaban "nggak" menyangkal, bukan mengiyakan', () => {
  const r = build('demam\nnggak\nberat badan turun\nnggak ada\nduduk lama sakit nggak bu\nnggak');
  has(r, 'Tidak ada demam dan tidak ada penurunan berat badan');
  not(r, 'bertambah');
  assert.deepEqual(r.redFlags, []);
});

t('jawaban tidak jelas tidak ditulis, tetapi diminta cek', () => {
  const r = build('ada kesemutan atau kebas\nada\nada riwayat diabetes nggak\nnggak tahu mas');
  assert.equal(r.text, '');
  ['kesemutan', 'kebas', 'diabetes'].forEach((x) => checks(r, x));
});

t('dua angka nyeri tidak dipilihkan', () => {
  const r = build('sakitnya berapa dari sepuluh\nkalau diam 3 kalau gerak 7');
  not(r, 'NRS');
  checks(r, '3 / 7');
});

t('rentang NRS tidak dibulatkan', () => {
  const r = build('skalanya berapa bu\nsekitar 6 atau 7');
  not(r, '**Skala Nyeri');
  checks(r, 'rentang');
});

t('ralat sisi memunculkan cek, sisi tidak ditulis', () => {
  const r = build('sakit di lutut kanan\neh bukan yang kiri');
  not(r, 'lutut kanan');
  checks(r, 'kanan / kiri');
});

t('penyakit keluarga dan operasi yang baru disarankan bukan riwayat pasien', () => {
  const r = build('suami saya stroke\nbapak saya ada diabetes\ndokter bilang harus operasi\nsaya takut operasi');
  assert.equal(r.text, '');
  assert.equal(r.leftovers.length, 4);
});

t('durasi obat dan jadwal kontrol bukan onset', () => {
  const r = build('obatnya diminum sudah 5 hari\nkontrol lagi 2 minggu lagi ya bu');
  not(r, 'sejak');
});

t('sisi yang disebut belakangan tetap terbaca', () => {
  has(build('ini mas boyok saya sakit banget sebelah kanan'), 'nyeri pada pinggang kanan');
});

t('red flag positif dilaporkan', () => {
  const r = build('kaki kiri kesemutan sama lemas\nsulit menahan kencing');
  assert.deepEqual(r.redFlags, ['gangguan BAB/BAK']);
  not(r, 'tidak ditemukan');
});

t('campuran sangkal dan iya dalam satu kalimat', () => {
  const r = build('nggak sakit kalau jalan tapi sakit kalau naik tangga\npunya diabetes tapi jantung aman');
  has(r, 'bertambah saat naik tangga.');
  has(r, 'riwayat diabetes.');
  has(r, 'Tidak ada riwayat penyakit jantung');
});

t('kosong atau basa-basi tidak menghasilkan cerita', () => {
  assert.equal(build('').text, '');
  assert.equal(build('selamat pagi bu silakan duduk').text, '');
});

t('penggabungan mempertahankan isian dan NRS pilihan terapis', () => {
  const out = mergeAnamnesis('**Skala Nyeri (NRS):** 5/10.', '**Keluhan Utama:** X.\n**Skala Nyeri (NRS):** 7/10.');
  assert.equal((out.match(/NRS/g) || []).length, 1);
  assert.ok(out.startsWith('**Skala Nyeri (NRS):** 5/10.') && out.endsWith('**Keluhan Utama:** X.'));
  assert.equal(mergeAnamnesis('', 'A'), 'A');
});

t('sesi lanjutan: hanya perubahan, tanpa kalimat pasien baru', () => {
  const r = lanjut(`gimana lututnya sejak sesi kemarin bu
sudah lebih enak, sekarang bisa naik tangga tanpa pegangan
nyerinya berapa dari sepuluh
tiga
kapan masih terasa
masih nyeri kalau jongkok lama
latihannya dikerjakan bu
iya latihannya rutin tiap pagi`);
  assert.equal(r.text, 'Keluhan membaik sejak sesi lalu. Sudah bisa naik tangga tanpa pegangan. Masih terasa saat jongkok.');
  assert.deepEqual([r.status, r.nrs, r.home], ['Membaik', 3, 'Rutin']);
  not(r, 'Pasien datang');
});

t('sesi lanjutan: memburuk dengan pemicu, latihan belum dikerjakan', () => {
  const r = lanjut(`gimana pinggangnya pak
makin sakit
kenapa pak
habis angkat galon
latihannya gimana
belum sempat mas`);
  assert.equal(r.status, 'Memburuk');
  assert.equal(r.home, 'Belum');
  has(r, 'mengangkat galon');
});

t('sesi lanjutan: yang bertentangan tidak ditulis, peringan bukan kondisi', () => {
  const r = lanjut('sudah enakan\ntapi kemarin tambah parah');
  assert.equal(r.status, null);
  checks(r, 'Kondisi terdengar berbeda');
  assert.equal(lanjut('enakan kalau rebahan').status, null);
  assert.equal(lanjut('belum enakan').status, null);
  assert.equal(lanjut('').text, '');
});

console.log(`${n} uji lulus`);
