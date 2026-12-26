// Uji ringkasan saran untuk pasien (src/lib/laporanTerapi/saran.js), dipakai PDF dan portal. Data karangan.
// Jalankan: node scripts/test-saran-pasien.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { BATAS, saranPasien, tandaDikenal } from '../src/lib/laporanTerapi/saran.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const folder = new URL('../supabase/migrations/', import.meta.url);
const sql = readdirSync(folder).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(new URL(f, folder), 'utf8')).join('\n');
const MERAH = Object.fromEntries([...sql.matchAll(/\('(r\d\d)','red',array\[(.*?)\]\)/g)].map(([, id, isi]) => [id, [...isi.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'"))]));
const daftar = (...b) => b.map((x) => `- ${x}`).join('\n');
const LAT = (x) => `Lakukan latihan di rumah secara rutin sesuai arahan terapis, misalnya ${x}.`;
const UMUM = 'Informasikan kepada terapis apabila keluhan terasa bertambah atau muncul keluhan baru, agar program dapat disesuaikan.';

// Tanda darurat tiap daftar tanda waspada. Mengubah daftar ini perlu persetujuan pemilik klinik.
const DARURAT = {
  r01: ['sesak', 'nyeri dada', 'bibir kebiruan', 'batuk darah', 'kesadaran', 'demam'], r02: ['buang air', 'menyakiti diri'], r03: ['nyeri dada', 'pingsan', 'pelo', 'tiba-tiba lemah', 'jatuh'], r04: [],
  r05: ['demam', 'perut', 'muntah', 'berdarah'], r06: ['sesak', 'pucat', 'betis', 'luka', 'demam'], r07: ['pucat', 'demam', 'berubah bentuk', 'bengkak cepat'], r08: ['pucat', 'demam'],
  r09: ['sesak', 'penglihatan', 'mata sangat merah', 'demam'], r10: ['sesak', 'nyeri dada'], r11: ['betis', 'demam', 'menapak', 'bengkak cepat'], r12: ['sesak', 'nyeri dada', 'demam', 'berubah bentuk'],
  r13: ['pelo', 'pandangan ganda', 'menelan', 'pusing berputar', 'nyeri leher setelah'], r14: ['sakit kepala hebat', 'leher kaku', 'pelo', 'tiba-tiba lemah', 'penglihatan', 'terbentur'], r15: ['kejang', 'demam', 'anak tidak mau', 'kemampuan anak'],
  r16: ['otot sangat kencang'], r17: ['sesak', 'nyeri dada', 'kaki makin lemah'], r18: ['demam'], r19: ['pucat', 'demam', 'berubah bentuk'], r20: ['buang air', 'cepat memburuk'], r21: ['buang air', 'selangkangan', 'kaki makin lemah'],
  r22: ['pingsan', 'bengkak cepat', 'sendi lepas'], r23: ['buang air', 'kaki makin lemah', 'demam', 'menapak'], r24: ['demam', 'berubah bentuk'], r25: ['pelo', 'tiba-tiba lemah', 'sakit kepala hebat', 'mata sangat merah', 'penglihatan'],
  r26: ['sesak', 'kejang', 'pelo', 'mencong', 'tiba-tiba lemah', 'sakit kepala hebat', 'demam', 'jatuh'], r27: ['pandangan ganda', 'pelo', 'tiba-tiba lemah', 'sakit kepala hebat', 'pingsan', 'nyeri dada'],
  r28: ['perdarahan', 'demam', 'cairan berbau', 'betis', 'sesak', 'tidak bisa kencing', 'kencing berdarah'], r29: ['rahang', 'demam', 'terbentur'], r30: ['cepat memburuk', 'pucat'],
};
const cek = (ids) => {
  const g = saranPasien(daftar(LAT('peregangan'), UMUM), ids.map((id) => ({ advice: '', red: MERAH[id] })));
  // "sulit kencing atau menahan buang air" sudah mencakup "tidak bisa kencing"; "tidak bisa menapak, bergerak, atau berubah bentuk" mencakup keduanya.
  const ada = (x) => g.darurat.toLowerCase().includes(x) || (x === 'tidak bisa kencing' && /sulit kencing/i.test(g.darurat)) || (x === 'cepat memburuk' && /kaki makin lemah/.test(g.darurat)) || (x === 'leher kaku' && /\bdemam\b/i.test(g.darurat));
  ids.forEach((id) => DARURAT[id].forEach((x) => assert.ok(ada(x), `${ids.join('+')}: "${x}" hilang dari "${g.darurat}"`)));
  assert.ok(g.kabari.length <= BATAS.kabari);
};
t('tanda darurat tiap kelompok diagnosa tetap tampil, sendiri maupun digabung dua kelompok', () => {
  const ids = Object.keys(DARURAT);
  assert.deepEqual(Object.keys(MERAH).sort(), ids);
  ids.forEach((a) => { cek([a]); ids.forEach((b) => cek([a, b])); });
  cek(['r21', 'r18', 'r04', 'r08', 'r20']);
});
t('semua kalimat tanda di template dikenali', () => {
  const penutup = new Set([...sql.matchAll(/((?:Informasikan kepada|Segera ke (?:dokter|IGD)|Apabila (?:muncul|pusing))\b[^\n'\\]*?\.)(?=['\n\\$])/g)].map((m) => m[1]));
  assert.ok(penutup.size > 35);
  assert.deepEqual([...new Set([...Object.values(MERAH).flat(), ...penutup])].filter((k) => !tandaDikenal(k)), []);
});
t('saraf tangan tidak membawa tanda saraf kaki, tanda dari leher tetap ada', () => {
  const g = saranPasien(daftar(LAT('median nerve glide'), UMUM), [{ advice: '', red: MERAH.r30 }]);
  assert.equal(g.darurat, 'Rasa lemah yang cepat memburuk atau jari pucat/kebiruan.');
  assert.deepEqual(g.kabari, ['Keluhan bertambah atau muncul keluhan baru.', 'Tangan terasa kikuk atau jalan jadi sulit.', 'Kesemutan, baal, atau rasa lemah bertambah.', 'Ada luka yang sulit sembuh.']);
});
const BANYAK = daftar(
  'Tetap bergerak ringan, dan tunda latihan berat pada area yang nyeri sampai nyerinya mereda.', 'Ubah posisi dan lakukan peregangan ringan setiap 30–60 menit saat duduk atau berdiri lama.',
  'Saat mengangkat beban, tekuk lutut dan dekatkan beban ke badan.', LAT('menarik lutut ke dada'), LAT('meregangkan bokong'), LAT('meregangkan betis'), 'Gunakan alas kaki yang menopang dan sesuai ukuran.',
  'Hindari duduk terlalu lama; berdiri dan berjalan sebentar setiap 30–45 menit.', 'Hindari duduk terlalu lama; luruskan kaki setiap 30–45 menit.', 'Hindari berdiri terlalu lama; istirahatkan kaki secara berkala.',
  'Hindari duduk bersila, menyilangkan kaki, atau menaruh dompet di saku belakang.', 'Hindari lari cepat, tendangan, atau peregangan paksa selama masih nyeri.', 'Hindari menekan area yang terasa kesemutan atau baal dalam waktu lama.',
  'Segera ke dokter apabila betis bengkak, merah, dan hangat, atau muncul sesak napas mendadak.', UMUM);
t('banyak diagnosa: jumlah dibatasi dan satu ide tampil sekali', () => {
  const g = saranPasien(BANYAK, [{ advice: BANYAK, red: MERAH.r21 }]);
  assert.equal(g.lakukan.length, 4);
  assert.equal(g.hindari.length, 3);
  assert.equal(g.lakukan.filter((x) => /latihan di rumah/.test(x)).length, 1);
  assert.equal(g.hindari.filter((x) => /terlalu lama/.test(x)).length, 1);
  assert.ok(!g.lakukan.some((x) => /30/.test(x)), 'ubah posisi sudah ada di Hindari');
  assert.match(g.darurat, /^Tiba-tiba sesak napas.*betis bengkak/);
  [...g.lakukan, ...g.hindari, ...g.kabari].forEach((x) => assert.ok(x.length <= 100 && /\.$/.test(x), x));
});
t('tulisan terapis sendiri didahulukan dan tidak dipotong', () => {
  const g = saranPasien(`${BANYAK}\n- Tidur dengan bantal di bawah lutut kiri\n- Jangan menyetir jauh minggu ini\n- Hubungi terapis bila lutut terasa panas\n- Segera ke dokter bila jahitan terbuka`, [{ advice: BANYAK, red: [] }]);
  assert.equal(g.lakukan[0], 'Tidur dengan bantal di bawah lutut kiri');
  assert.equal(g.hindari[0], 'Menyetir jauh minggu ini');
  assert.equal(g.kabari[0], 'Lutut terasa panas.');
  assert.match(g.darurat, /^Jahitan terbuka/);
  assert.deepEqual([g.lakukan.length, g.hindari.length], [4, 3]);
});
t('larangan dari dokter tidak dipotong dan paling atas', () => {
  const a = daftar('Kompres dingin pada area yang nyeri atau bengkak selama 10–15 menit pada beberapa hari pertama, terutama setelah beraktivitas.', LAT('gerak jari'), 'Pakai penyangga lengan sesuai anjuran, dan hindari mengangkat lengan melewati bahu sebelum diizinkan.');
  assert.equal(saranPasien(a, [{ advice: a, red: [] }]).lakukan[0], 'Pakai penyangga lengan sesuai anjuran, dan hindari mengangkat lengan melewati bahu sebelum diizinkan.');
});
t('demam tidak muncul dengan dua anjuran', () => {
  const g = saranPasien(BANYAK, [{ advice: BANYAK, red: [...MERAH.r04, ...MERAH.r08, ...MERAH.r21] }]);
  assert.match(g.darurat, /demam/);
  assert.ok(!g.kabari.some((x) => /demam/i.test(x)));
});
t('edukasi kosong memakai template diagnosanya; teks bebas tampil apa adanya; tanpa acuan tetap jalan', () => {
  assert.equal(saranPasien('', [{ advice: BANYAK, red: [] }]).lakukan.length, 4);
  assert.deepEqual(saranPasien('rest sebelum lari', []), { lakukan: [], hindari: [], kabari: [], darurat: '', lain: ['rest sebelum lari'] });
  assert.equal(saranPasien(BANYAK, undefined).hindari.length, 3);
  assert.deepEqual(saranPasien(null, null), { lakukan: [], hindari: [], kabari: [], darurat: '', lain: [] });
});
t('format lama berjudul tetap terbaca', () => {
  const g = saranPasien('EDUKASI PASIEN - Contoh\n\nApa itu:\nPenjelasan.\n\nYang perlu dilakukan:\n• Minum obat teratur\n\nYang sebaiknya dihindari:\n• Merokok\n\nSegera kontrol atau ke dokter bila:\n• Demam, luka merah/bernanah/terbuka.', []);
  assert.deepEqual([g.lakukan, g.hindari, g.lain], [['Minum obat dan kontrol rutin sesuai anjuran dokter.'], ['Merokok.'], ['Apa itu:', 'Penjelasan.']]);
  assert.match(g.darurat, /luka makin merah atau bernanah, atau demam/i);
});
console.log(`${n} uji lolos`);
