// Uji lingkar tungkai kasus lutut (src/lib/lingkarTungkai.js). Data karangan.
// Jalankan: node scripts/test-lingkar-tungkai.mjs
import assert from 'node:assert/strict';
import { artiTitik, bacaLingkar, deretLingkar, gabungUkurPostop, kasusLutut, keadaan, pengingatLingkar, perubahan, pisahLingkar, susunLingkar, TITIK, titikTerakhir, tulisLingkar } from '../src/lib/lingkarTungkai.js';
import { adalahLingkar, bacaTemuan, masihBermasalah, objectiveSalinan, tulisTemuan } from '../src/lib/temuanSoap.js';
import { susunPemeriksaan } from '../src/lib/ringkasanPasien.js';
import { suggestGoals } from '../src/lib/goalSuggestions.js';
import { cekSoap } from '../src/lib/cekSoap.js';
import { susunLaporan } from '../src/lib/laporanTerapi/isi.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const rapi = (nilai) => Object.fromEntries(Object.entries(nilai).sort());
const tulis = (kanan, kiri, sisi = 'kanan', lalu = {}, o = '') => tulisLingkar(o, { sisi, nilai: Object.fromEntries(TITIK.map((j, i) => [j, { kanan: kanan[i], kiri: kiri[i] }]).filter(([, v]) => v.kanan != null || v.kiri != null)) }, lalu);
const _ = null;
const A = tulis([47, 45.5, 44, 42.5, 38, 37, 34], [49, 47.5, 43, 39, 36.5, 37, 34]);
const sesi = (tanggal, objective, lain = {}) => ({ objective, subjective: '', created_at: `${tanggal}T03:00:00Z`, tanggal, ...lain });

t('tujuh titik tertulis, terbaca lagi, dan dikenali pembaca temuan', () => {
  assert.equal(A.split('\n').length, 7);
  assert.equal(A.split('\n')[3], '- Lingkar lutut kanan (tengah patella) : 42,5 cm, kiri 39 cm, tujuan ukur bengkak');
  assert.equal(A.split('\n')[1], '- Lingkar paha kanan (10 cm di atas tengah patella) : 45,5 cm, kiri 47,5 cm, tujuan ukur atrofi');
  const { sisi, nilai } = bacaLingkar(A);
  assert.equal(sisi, 'kanan');
  assert.deepEqual(nilai[-15], { kanan: 34, kiri: 34 });
  assert.equal(tulisLingkar(A, { sisi, nilai }), A);
  const temuan = bacaTemuan(A);
  assert.equal(temuan.length, 7);
  assert.ok(temuan.every((x) => adalahLingkar(x) && x.tujuan && x.banding.sisi === 'kiri' && !masihBermasalah(x)));
});
t('semua titik opsional: satu titik, hanya kaki dirawat, hanya kaki sehat', () => {
  const satu = tulis([_, _, _, 41, _, _, _], [_, _, _, _, _, _, _]);
  assert.equal(satu, '- Lingkar lutut kanan (tengah patella) : 41 cm, tujuan ukur bengkak');
  const sehat = tulis([_, _, _, _, _, _, _], [_, _, _, 39, _, _, _]);
  assert.equal(sehat, '- Lingkar lutut kiri (tengah patella, kaki sehat) : 39 cm');
  assert.deepEqual(bacaLingkar(sehat), { sisi: 'kanan', nilai: { 0: { kiri: 39 } } });
  assert.deepEqual(deretLingkar([sesi('2026-12-01', sehat)]), {}); // belum ada ukuran kaki yang dirawat
  assert.equal(tulisLingkar(A, { sisi: 'kanan', nilai: {} }), '');
});
t('kedua kaki dirawat: dua baris tanpa pembanding', () => {
  const o = tulis([_, _, _, 41, _, _, _], [_, _, _, 42, _, _, _], 'keduanya');
  assert.equal(o.split('\n').length, 2);
  assert.deepEqual(bacaLingkar(o), { sisi: 'keduanya', nilai: { 0: { kanan: 41, kiri: 42 } } });
  const k = susunLingkar([sesi('2026-12-01', o), sesi('2026-12-15', tulis([_, _, _, 39.5, _, _, _], [_, _, _, 42, _, _, _], 'keduanya'))]);
  assert.deepEqual(k.map((x) => [x.sisi, x.judul, x.zona[0].kalimat]), [['kanan', 'Ukuran kaki kanan', 'Awalnya 41 cm, sekarang 39,5 cm.'], ['kiri', 'Ukuran kaki kiri', 'Awalnya 42 cm, sekarang 42 cm.']]);
  assert.equal(k[0].zona[0].ubah.arah, 'netral');
});
t('teks lain di Objective dan baris rasa raba tetap utuh', () => {
  const o = 'Tanda Vital\n- Fleksi lutut : 110 derajat\n**Rasa raba (dermatom):** normal';
  const baru = tulis([_, _, _, 41, _, _, _], [_, _, _, 39, _, _, _], 'kanan', {}, o);
  assert.deepEqual(baru.split('\n').map((b) => b.slice(0, 9)), ['Tanda Vit', '- Fleksi ', '- Lingkar', '**Rasa ra']);
  assert.equal(pisahLingkar(baru).sisa, o);
  assert.equal(tulisLingkar(baru, { sisi: 'kanan', nilai: {} }), o);
  // Lingkar bebas (lokasi lain) bukan milik kartu ini
  const bebas = tulisTemuan('', 'x', { key: 'x', label: 'Lingkar pergelangan kaki kanan', jenis: 'angka', unit: 'cm', nilai: 25, tujuan: 'bengkak' });
  assert.deepEqual(pisahLingkar(bebas), { baris: '', sisa: bebas });
});
t('menilai dibanding kaki sehat', () => {
  assert.deepEqual([0.9, 1, -1, 3, _].map((s) => keadaan(-10, s)), ['seimbang', 'besar', 'kecil', 'awas', _]);
  assert.equal(keadaan(10, 3.5), 'besar'); // peringatan DVT hanya untuk betis
  assert.equal(artiTitik(10, -2), 'Otot mengecil 2 cm');
  assert.equal(artiTitik(0, -2), 'Lebih kecil 2 cm');
});
t('menilai dibanding ukuran sebelumnya', () => {
  const p = (j, a, b, ambang) => perubahan(j, { nilai: b[0], sehat: b[1] ?? null }, { nilai: a[0], sehat: a[1] ?? null }, ambang)?.arah;
  assert.equal(p(0, [42.5, 39], [41, 39]), 'baik');
  assert.equal(p(0, [41, 39], [42.5, 39]), 'buruk');
  assert.equal(p(10, [45, 48], [46.5, 48]), 'baik');
  assert.equal(p(10, [49.5, 48], [48, 48]), 'baik'); // bengkak paha hilang bukan atrofi
  assert.equal(p(10, [48, 48], [46, 48]), 'buruk');
  assert.equal(p(0, [42.5, 39], [41.8, 39]), 'tetap');
  assert.equal(p(0, [42.5, 39], [41, 39], 1.7), 'tetap'); // pengukur berbeda
  assert.equal(p(0, [42.5, 39], [41]), 'baik'); // kaki sehat memakai ukuran sebelumnya
  assert.equal(p(10, [50, 48], [46, 48]), 'netral'); // dari bengkak menjadi lebih kecil
  assert.equal(p(0, [42, 39], [40.5, 37.5]), 'tetap'); // kedua kaki sama-sama turun
});
t('pengingat: belum pernah diukur, sudah 2 minggu, berhenti bila seimbang', () => {
  const kini = '2026-12-20T03:00:00Z', biasa = sesi('2026-12-18', '- Fleksi lutut : 110 derajat');
  assert.equal(pengingatLingkar([], kini), null); // kunjungan pertama: hanya ditawarkan
  assert.deepEqual(pengingatLingkar([biasa], kini), { jenis: 'belum' });
  assert.equal(pengingatLingkar([biasa, sesi('2026-12-07', A)], kini), null);
  assert.deepEqual(pengingatLingkar([biasa, sesi('2026-12-06', A)], kini), { jenis: 'ulang', hari: 14 });
  const rata = tulis([_, 47, _, 39, _, 37, _], [_, 47.5, _, 39, _, 37, _]);
  assert.equal(pengingatLingkar([sesi('2026-12-01', rata), sesi('2026-11-10', rata)], kini), null);
  assert.equal(pengingatLingkar([sesi('2026-12-01', rata), sesi('2026-11-10', A)], kini).jenis, 'ulang');
});
t('kasus lutut dikenali dari diagnosa, bagian tubuh, dan regio operasi', () => {
  ['Knee Osteoarthritis', 'ACL Injury', 'Meniscus Lesion', 'Post Op ACL Reconstruction', 'Post Joint Replacement (Knee)', 'Fracture patella', 'Genu valgum', 'Genu varum'].forEach((d) => assert.ok(kasusLutut([d]), d));
  ['Frozen Shoulder', 'Low Back Pain', 'Ankle Sprain', 'Post Joint Replacement (Hip)', 'Joint Stiffness', 'Fracture metatarsal', 'Fracture of neck of femur', 'Avulsion fracture', '', null].forEach((d) => assert.ok(!kasusLutut([d]), String(d)));
  assert.ok(kasusLutut(['Joint Stiffness'], { 'joint stiffness': [{ bagian: 'lutut', sisi: 'kanan' }] }));
  assert.ok(!kasusLutut(['Joint Stiffness'], { 'joint stiffness': [{ bagian: 'bahu', sisi: 'kanan' }] }));
  assert.ok(kasusLutut(['Post Arthroscopy'], null, 'knee'));
});
t('pasca operasi: tiga titik ikut tercatat sebagai pengukuran episode', () => {
  const v = gabungUkurPostop({ nprs: { single: '3' } }, A);
  assert.deepEqual(v, { nprs: { single: '3' }, swelling_girth: { operated: 42.5, contralateral: 39 }, thigh_girth: { operated: 45.5, contralateral: 47.5 }, calf_girth: { operated: 37, contralateral: 37 } });
  assert.deepEqual(gabungUkurPostop({}, A, 'kiri').swelling_girth, { operated: 39, contralateral: 42.5 }); // sisi Data operasi yang menentukan
  const isi = { nprs: { single: '3' } };
  assert.equal(gabungUkurPostop(isi, 'tanpa lingkar'), isi);
});
t('salinan sesi lalu tidak membawa ukuran, ringkasan hanya tiga baris, target tidak dobel', () => {
  assert.equal(objectiveSalinan(`- Fleksi lutut : 110 derajat\n${A}`), '- Fleksi lutut : 110 derajat');
  const lalu = titikTerakhir([sesi('2026-12-01', A)]);
  const B = tulis([_, 46.5, 43.5, 40.5, _, 37, _], [_, 47.5, 43, 39, _, 37, _], 'kanan', lalu);
  assert.match(B, /tengah patella\) : 40,5 cm, kiri 39 cm, tujuan ukur bengkak \(sebelumnya 42,5 cm\)/);
  const seri = [sesi('2026-12-15', B), sesi('2026-12-01', A)];
  const baris = susunPemeriksaan(seri);
  assert.deepEqual(baris.map((b) => [b.label, b.awal, b.kini, b.arah.arah]).sort(), [['Lingkar betis kanan (10 cm bawah)', '37 cm', '37 cm', 'tetap'], ['Lingkar lutut kanan', '42,5 cm', '40,5 cm', 'baik'], ['Lingkar paha kanan (10 cm atas)', '45,5 cm', '46,5 cm', 'baik']]);
  const target = suggestGoals({ objective: A, diagnosisLabels: ['Knee Osteoarthritis'] });
  const teks = JSON.stringify(target).match(/selisih lingkar \w+/g) || [];
  assert.equal(new Set(teks).size, teks.length);
});
t('ringkasan pasien: judul dan kalimat', () => {
  const B = tulis([_, 46.5, _, 40, _, 37, _], [_, 47.5, _, 39, _, 37, _]);
  const [k] = susunLingkar([sesi('2026-12-15', B), sesi('2026-12-01', A)].reverse());
  assert.deepEqual([k.judul, k.ket], ['Bengkak lutut turun 2,5 cm', 'Dibanding ukuran pertama']);
  assert.deepEqual(k.zona.map((z) => `${z.nama}: ${z.judul}. ${z.kalimat}`), [
    'Lutut: bengkak berkurang. Awalnya 3,5 cm lebih besar dari kaki kiri, sekarang 1 cm.',
    'Paha: ukuran bertambah. Awalnya 2 cm lebih kecil dari kaki kiri, sekarang 1 cm.',
    'Betis: seimbang. Seukuran kaki kiri.',
  ]);
  const [w] = susunLingkar([sesi('2026-12-01', A), sesi('2026-12-15', tulis([_, _, _, 40, _, _, 37.5], [_, _, _, 39, _, _, 34]))]);
  assert.deepEqual([w.judul, w.ket], ['Betis kanan lebih besar 3,5 cm', 'Ikuti arahan terapis Anda']);
  assert.equal(w.zona.find((z) => z.nama === 'Betis').jarak, -15);
  assert.deepEqual(susunLingkar([sesi('2026-12-01', '- Fleksi lutut : 110 derajat')]), []);
});
t('PDF: hanya titik yang diukur di kunjungan ini, tidak dobel di hasil pemeriksaan', () => {
  const B = `- Fleksi lutut kanan : 120 derajat\n${tulis([_, _, _, 40, _, _, _], [_, _, _, 39, _, _, _])}`;
  const baris = (tanggal, objective, lain) => sesi(tanggal, objective, { diagnosis: ['Knee Osteoarthritis'], soap_continuation: 'same', nyeri: 3, ...lain });
  const r = susunLaporan({ riwayat: [baris('2026-12-01', A), baris('2026-12-15', B, { ini: true })], kunjungan: ['2026-12-01', '2026-12-15'] });
  assert.deepEqual(r.lingkar[0].titik.map((x) => [x.nama, x.awal.nilai, x.kini.nilai, x.kini.sehat]), [['Tengah patella', 42.5, 40, 39]]);
  assert.ok(!r.hasil.some((h) => /lingkar/i.test(h.label)));
  assert.ok(r.membaik.includes('Lingkar lutut kanan: selisih dengan kaki sehat dari 3,5 cm menjadi 1 cm'));
  const tanpa = susunLaporan({ riwayat: [baris('2026-12-01', A), baris('2026-12-15', '- Fleksi lutut kanan : 120 derajat', { ini: true })], kunjungan: [] });
  assert.deepEqual(tanpa.lingkar, []);
});
t('pengecekan SOAP tidak menolak baris lingkar', () => {
  const S = 'Pasien datang dengan keluhan nyeri pada lutut kanan sejak 2 minggu yang lalu, bertambah saat naik tangga.';
  const dasar = { subjective: S, assessment: 'Nyeri lutut kanan karena osteoartritis.', plan: 'Latihan penguatan paha depan.' };
  const tanpa = cekSoap({ ...dasar, objective: '- Fleksi lutut kanan : 120 derajat' }), ada = cekSoap({ ...dasar, objective: `- Fleksi lutut kanan : 120 derajat\n${A}` });
  assert.deepEqual(ada.map((x) => x.kode), tanpa.map((x) => x.kode));
  assert.deepEqual(rapi(bacaLingkar(A).nilai)[0], { kanan: 42.5, kiri: 39 });
});
console.log(`${n} uji lulus`);
