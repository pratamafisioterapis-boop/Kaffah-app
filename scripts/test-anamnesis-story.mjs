// Uji penyusun cerita anamnesis (src/lib/anamnesisStory.js).
// Jalankan: node scripts/test-anamnesis-story.mjs
// Yang dijaga: fakta salah tidak boleh masuk rekam medis. Yang ambigu harus muncul di `check`.
import assert from 'node:assert/strict';
import { buildAnamnesisStory as build, buildFollowUpStory as lanjut, mergeAnamnesis } from '../src/lib/anamnesisStory.js';
import { buatPencatatJeda } from '../src/lib/jedaUcapan.js';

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

t('pertanyaan yang dijawab "nggak ada" tidak pernah menjadi fakta', () => {
  const r = build('bahu saya sakit\nawalnya gimana pak ada jatuh atau terbentur\nenggak ada tiba-tiba aja sakit');
  not(r, 'setelah jatuh');
  has(r, 'Tidak ada riwayat jatuh dan tidak ada riwayat terbentur');
  has(r, 'secara mendadak');
  const o = build('tidak ada riwayat operasi maupun jatuh');
  has(o, 'Tidak ada riwayat jatuh');
  has(o, 'belum pernah menjalani operasi');
  const h = build('ada penyakit jantung hipertensi diabetes\nhipertensi saja');
  has(h, 'riwayat hipertensi.');
  ['jantung', 'diabetes'].forEach((x) => { not(h, x); checks(h, x); });
});

t('gejala yang sudah hilang bukan keluhan yang masih ada', () => {
  assert.equal(lanjut('kesemutannya sudah hilang').text, 'Kesemutan sudah hilang.');
  has(build('sudah nggak kesemutan lagi, tinggal pegal'), 'Kesemutan yang sempat dirasakan sudah hilang');
});

t('sebab dan akibat tidak tertukar', () => {
  const r = build('nggak bisa tidur gara-gara sakit\nhabis jalan beberapa langkah berkurang');
  has(r, 'kesulitan tidur');
  not(r, 'setelah');
  assert.ok(r.leftovers.some((l) => /beberapa langkah/.test(l)));
  const u = build('bertambah saat membungkuk batuk dan duduk berkurang saat berdiri');
  has(u, 'bertambah saat membungkuk, batuk, dan duduk, serta berkurang dengan berdiri');
});

t('satu baris panjang tanpa jeda tetap terpisah tanya dan jawabnya', () => {
  const r = build('keluhannya apa bu ini mas pinggang saya sakit sebelah kanan sejak kapan bu sudah 2 minggu awalnya kenapa habis angkat galon skala nyerinya berapa dari 0 sampai 10 ya 7 mas menjalar tidak bu iya sampai ke betis ada kesemutan tidak bu tidak ada paling sakit kapan bu kalau duduk lama enakan kalau ngapain bu kalau tiduran ada riwayat diabetes tidak bu tidak ada kalau darah tinggi ada pernah jatuh tidak bu tidak pernah');
  ['pinggang kanan sejak 2 minggu yang lalu', 'mengangkat galon', '7 dari 10', 'hingga ke betis', 'duduk lama, serta berkurang dengan berbaring', 'Tidak ada kesemutan', 'riwayat hipertensi.', 'Tidak ada riwayat diabetes dan tidak ada riwayat jatuh'].forEach((x) => has(r, x));
  assert.deepEqual(r.check, []);
});

t('angka nyeri: ucapan sehari-hari, perubahan, dan pilihan', () => {
  const nrs = (x) => /\(NRS\):\*\* (\d+)\/10/.exec(build(x).text)?.[1];
  assert.equal(nrs('nyerinya 5'), '5');
  assert.equal(nrs('skalanya\nenam'), '6');
  assert.equal(nrs('nyerinya cuma tiga'), '3');
  assert.equal(nrs('nyeri dari 8 menjadi 5'), '5');
  assert.equal(nrs('nyerinya 7 per 10\nsebelumnya 9 per 10'), '7');
  assert.equal(nrs('nyeri di 3 tempat'), undefined);
  assert.equal(nrs('nyeri 2 minggu'), undefined);
  assert.deepEqual(build('nyerinya berapa\nkalau gerak 8 kalau diam 2').nrsOptions, [2, 8]);
  assert.deepEqual(build('skala nyerinya 7,5').nrsOptions, [7, 8]);
  assert.equal(build('nyerinya berapa\nkalau gerak 8 kalau diam 2').text.includes('digerakkan'), false);
});

t('lama keluhan: umur, operasi, dan penyakit lain tidak tertukar', () => {
  has(build('umur saya 50 tahun sakit lutut sejak 5 bulan yang lalu'), 'sejak 5 bulan yang lalu');
  has(build('lutut kiri nyeri sejak jatuh dari motor 5 hari yang lalu'), 'sejak 5 hari yang lalu');
  has(build('punggung atas sakit sudah lama dari 2019'), 'sejak tahun 2019');
  const r = build('kaki kanan sakit sudah 3 hari habis operasi 2 minggu lalu');
  not(r, 'operasi 3 hari');
  has(build('ada gula sudah 5 tahun'), 'diabetes (sudah 5 tahun)');
});

t('red flag yang terjawab lewat kata yang sama dan yang dibalik urutannya', () => {
  assert.deepEqual(build('berat badan turun nggak\nturun sih mas 5 kilo').redFlags, ['penurunan berat badan']);
  const r = build('kencing susah\nnggak lancar kencingnya\nselangkangan kebas');
  assert.deepEqual(r.redFlags, ['gangguan BAB/BAK', 'kebas di area selangkangan']);
  not(r, 'Tidak ada gangguan');
});

t('tidak ada ucapan bermakna yang hilang diam-diam', () => {
  const lost = (x, re) => { const r = build(x); assert.ok(re.test(`${r.text} ${r.check} ${r.leftovers}`), `${x}\n${r.text}`); };
  lost('dipijat malah tambah sakit', /pijat \(keluhan bertambah setelahnya\)/);
  lost('nyeri pinggang\nminum obat 3 kali sehari', /3 kali/);
  lost('lutut sakit\nsaya hamil 7 bulan', /7 bulan/);
  lost('bapak saya stroke tangan kanan lemah', /stroke/i);
});

t('rekaman kedua disambung ke judul yang sama', () => {
  const out = mergeAnamnesis('**Keluhan Utama:** Pasien datang dengan keluhan nyeri pada lutut.\n**Riwayat Sekarang:** Tidak ada demam.', '**Keluhan Utama:** Pasien datang dengan keluhan nyeri.\n**Riwayat Sekarang:** Tidak ada demam. Keluhan bertambah saat jongkok.');
  assert.equal(out, '**Keluhan Utama:** Pasien datang dengan keluhan nyeri pada lutut.\n**Riwayat Sekarang:** Tidak ada demam. Keluhan bertambah saat jongkok.');
  assert.ok(mergeAnamnesis('**Riwayat Sekarang:** Nyeri tidak menjalar.', '**Riwayat Sekarang:** Nyeri menjalar.').includes('Nyeri menjalar.'));
});

t('sesi lanjutan: ucapan sekarang yang berlaku, jawaban pendek terbaca', () => {
  const r = lanjut('habis terapi malah tambah sakit 2 hari\nsekarang sudah enakan\nnyeri 4\nlatihannya dikerjakan bu\nkadang-kadang mas');
  assert.deepEqual([r.status, r.nrs, r.home], ['Membaik', 4, 'Kadang']);
  assert.ok(r.leftovers.some((l) => /tambah sakit/.test(l)));
  const b = lanjut('tidur sudah nyaman\nmasih kaku kalau bangun pagi');
  has(b, 'Sudah lebih nyaman saat tidur');
  not(b, 'Berkurang dengan tidur');
  has(b, 'rasa kaku');
  assert.equal(lanjut('sudah tapi nggak tiap hari').home, null);
  assert.equal(lanjut('latihan di rumah gimana\nsudah tapi nggak tiap hari').home, 'Kadang');
});

t('jeda bicara memotong baris, jeda yang tidak cocok dilewati', () => {
  const j = buatPencatatJeda(1000);
  j.catat('sejak kapan', 0); j.catat('sejak kapan', 900); j.catat('sejak kapan sudah', 1500); j.catat('sejak kapan sudah dua minggu', 1800);
  assert.equal(j.potong('Sejak kapan sudah 2 minggu'), 'Sejak kapan\nsudah 2 minggu');
  j.catat('salah dengar', 0); j.catat('salah dengar lagi', 5000);
  assert.equal(j.potong('kata yang lain'), 'kata yang lain');
});

console.log(`${n} uji lulus`);
