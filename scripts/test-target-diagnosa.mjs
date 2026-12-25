// Uji saran target terapi (src/lib/targetDiagnosa.js, src/lib/goalSuggestions.js). Contoh S/O karangan, bentuknya sama dengan template.
// Jalankan: node scripts/test-target-diagnosa.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sasaranNyeri, suggestGoals } from '../src/lib/goalSuggestions.js';
import { daftarKelompok, kelompokTarget, NYERI, targetKhas } from '../src/lib/targetDiagnosa.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const semuaTeks = (g) => [...(g.target || []), ...(g.umum || []), ...(g.fase || []).flatMap((f) => f[1])].map((x) => x.teks || x);
const ada = (s, re) => assert.ok(s.some((x) => re.test(x)), `${re} tidak ada di: ${s.join(' | ')}`);
const tidak = (s, re) => assert.ok(!s.some((x) => re.test(x)), `${re} mestinya tidak ada: ${s.find((x) => re.test(x))}`);

t('semua diagnosa klinik punya kelompok sendiri, bukan tebakan', () => {
  const isi = readFileSync(new URL('./test-cari-diagnosa.mjs', import.meta.url), 'utf8');
  const daftar = /const DAFTAR = `([^`]+)`/.exec(isi)[1].split('|');
  const punya = new Set(daftarKelompok().flatMap((g) => g.diagnosa));
  assert.deepEqual(daftar.filter((d) => !punya.has(d.trim().toLowerCase())), []);
});
t('satu diagnosa hanya di satu kelompok, teks target muat di form dan utuh', () => {
  const milik = {};
  daftarKelompok().forEach((g) => {
    g.diagnosa.forEach((d) => { assert.ok(!milik[d], `${d}: ${milik[d]} dan ${g.id}`); milik[d] = g.id; });
    assert.ok(semuaTeks(g).filter((x) => x !== NYERI).length >= 2, g.id);
    semuaTeks(g).filter((x) => x !== NYERI).forEach((x) => { assert.ok(x.length <= 110, x); assert.match(x, /^\p{Lu}/u); assert.doesNotMatch(x, /[.;]$|—/); });
  });
});
t('stroke, paru, wajah, skoliosis: target khas di tiga teratas, tanpa target nyeri', () => {
  [['Stroke with hemiparesis', /Duduk tegak|Pindah|Berdiri/], ['Pneumonia', /Dahak|Napas/], ["Bell's palsy", /Mata|Senyum/], ['Scoliosis', /sejajar|postur/]].forEach(([d, re]) => {
    const s = suggestGoals({ diagnoses: [d], subjective: 'Pasien datang untuk terapi.' });
    assert.ok(s.slice(0, 3).filter((x) => re.test(x)).length >= 2, d);
    tidak(s, /^Nyeri/);
  });
});
t('target yang sudah tercapai tidak ditawarkan lagi', () => {
  const s = suggestGoals({ diagnoses: ['Stroke with hemiparesis'], objective: 'Koordinasi dan Keseimbangan\n- Keseimbangan duduk dinamis : baik\n- Keseimbangan berdiri : baik\nFungsi\n- Transfer : mandiri' });
  tidak(s, /Duduk tegak|Pindah dari|Berdiri seimbang/);
  ada(s, /Berjalan aman/);
  ada(suggestGoals({ diagnoses: ['Stroke with hemiparesis'], objective: 'Keseimbangan berdiri : baik, dengan pegangan' }), /Berdiri seimbang/);
});
t('nyeri: angka hari ini, turun minimal 2, hilang bila 0', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 7, 10].map(sasaranNyeri), [0, 0, 1, 2, 3, 4, 5]);
  const s = suggestGoals({ diagnoses: ['Knee osteoarthritis'], subjective: 'Pasien datang dengan keluhan nyeri pada lutut kanan, terutama saat naik tangga.', objective: 'Pengukuran\n- NPRS : 6/10', objectiveLalu: 'Pengukuran\n- NPRS : 8/10' });
  assert.equal(s[0], 'Nyeri lutut kanan turun dari 6/10 menjadi ≤3/10');
  tidak(suggestGoals({ diagnoses: ['Low back pain'], objective: 'Pengukuran\n- NPRS : 0/10' }), /^Nyeri/);
  // Hari ini belum diisi: angka kunjungan lalu tidak dipakai.
  tidak(suggestGoals({ diagnoses: ['Low back pain'], subjective: 'Nyeri pinggang.', objectiveLalu: 'Update Kondisi: Nyeri sekarang 7/10' }), /7\/10/);
});
t('gerak yang sudah normal tidak menjadi target, yang kurang diberi angka', () => {
  const s = suggestGoals({ diagnoses: ['Knee osteoarthritis'], objective: 'Pemeriksaan Gerak\n- Fleksi lutut : 145 derajat, nyeri Tidak ada\n- Ekstensi lutut : 0 derajat, nyeri Tidak ada' });
  tidak(s, /Gerak fleksi|lurus penuh/);
  ada(suggestGoals({ diagnoses: ['Knee osteoarthritis'], objective: 'Pemeriksaan Gerak\n- Fleksi lutut : 90 derajat, nyeri Ada' }), /fleksi lutut bertambah dari 90° menjadi minimal 115°/);
  ada(suggestGoals({ diagnoses: ['Knee osteoarthritis'], objective: 'Pemeriksaan Gerak\n- Ekstensi lutut : 10 derajat, nyeri Ada' }), /Lutut dapat lurus penuh/);
  assert.equal(suggestGoals({ diagnoses: ['Cervicalgia'], objective: 'Pemeriksaan Gerak\n- Fleksi servikal : terbatas, nyeri Ada\n- Ekstensi servikal : terbatas, nyeri Ada\n- Rotasi kanan : terbatas, nyeri Ada' }).filter((x) => /^Gerak/.test(x)).join(), 'Gerak leher ke segala arah bertambah hingga penuh tanpa nyeri');
});
t('yang tertulis tidak ada tidak menjadi target, juga di baris gabungan dua diagnosa', () => {
  const o = 'Inspeksi\n- Tidak ditemukan luka tekan atau bengkak pada kulit.\nPalpasi\n- Tidak ditemukan peningkatan ketegangan pada otot betis kanan.';
  const s = suggestGoals({ diagnoses: ['Pneumonia'], subjective: 'Tidak terdapat keluhan kesemutan, baal, atau kelemahan. Tidak terdapat mengi, nyeri dada, demam.', objective: o });
  tidak(s, /Bengkak|Kesemutan|tegang|Nyeri/);
  ada(suggestGoals({ diagnoses: ['Knee osteoarthritis'], objective: 'Inspeksi\n- Tidak ditemukan perubahan warna kulit, sedangkan pada diagnosa lainnya ditemukan pembengkakan atau efusi pada lutut, serta tidak ditemukan atrofi otot quadriceps' }), /^Bengkak/);
  // Hari ini disangkal, kunjungan lalu ada: yang berlaku hari ini.
  tidak(suggestGoals({ diagnoses: ['Knee osteoarthritis'], objective: 'Inspeksi\n- Tidak ditemukan pembengkakan pada lutut.', objectiveLalu: 'Inspeksi\n- Ditemukan pembengkakan pada lutut.' }), /^Bengkak/);
});
t('kalimat tidak utuh dan tes ligamen tidak ikut', () => {
  const s = suggestGoals({
    diagnoses: ['Rotator cuff syndrome', 'Ankle sprain'],
    subjective: 'Pasien datang dengan keluhan nyeri bahu kiri terutama saat mengangkat lengan. Pasien merasa kesulitan saat nyeri dirasakan saat tidur menindih sisi bahu tersebut, sedangkan pada keluhan lainnya pasien merasa kesulitan saat berlari.',
    objective: 'Palpasi\n- Ditemukan peningkatan ketegangan pada otot betis, serta otot-otot sekitar pergelangan kaki kanan, sedangkan pada diagnosa lainnya tidak ditemukan peningkatan suhu lokal\nTes Spesifik\n- Anterior drawer : Positif\n- Popeye sign : Ada\n- Hawkins-Kennedy : Positif\nPengukuran\n- NPRS : 5/10',
  });
  tidak(s, /sedangkan|Mampu nyeri|terutama|drawer|Popeye|sekitar/);
  ada(s, /^Nyeri bahu kiri turun dari 5\/10/);
  ada(s, /Hawkins-Kennedy tidak lagi memicu keluhan/);
  ada(s, /tidak rata|satu kaki/);
});
t('pasca operasi mengikuti minggu dan batas dokter bedah', () => {
  const s = (m, o = '') => suggestGoals({ diagnoses: ['Post op ACL and meniscus'], mingguOperasi: m, objective: o });
  ada(s(2), /menekuk bertahap sampai 90°/); tidak(s(2), /Berlari|90% sisi sehat/);
  ada(s(8), /Berjalan normal/); ada(s(30), /90% sisi sehat/);
  const o = 'Pemeriksaan Gerak\n- Fleksi lutut : 60 derajat, nyeri Ada\nKekuatan Otot\n- Kekuatan quadriceps (0-5) : 3';
  ada(s(3, o), /60° sesuai batas dari dokter/); tidak(s(3, o), /Kekuatan quadriceps|minimal 1\d\d°/);
  assert.notDeepEqual(targetKhas('Post joint replacement (knee)', { minggu: 1 }).target, targetKhas('Post joint replacement (knee)', { minggu: 20 }).target);
  assert.ok(targetKhas('Post op fracture', {}).target.length >= 3);
});
t('diagnosa umum mengikuti bagian tubuh yang dipilih', () => {
  ada(suggestGoals({ diagnoses: ['Myalgia (betis kanan)'] }), /betis/);
  ada(suggestGoals({ diagnoses: ['Joint stiffness (bahu kiri)'] }), /rak atas/);
  assert.equal(kelompokTarget('Rotator cuff syndrome (supraspinatus tear)').kelompok.id, 'bahu');
});
t('lebih dari satu diagnosa: semuanya terwakili di tiga teratas, tanpa target kembar', () => {
  const s = suggestGoals({ diagnoses: ['Rotator cuff syndrome', 'Plantar fasciitis'], objective: 'Pengukuran\n- NPRS : 5/10' });
  ada(s.slice(0, 3), /bahu/); ada(s.slice(0, 3), /tumit/);
  assert.equal(new Set(s).size, s.length);
  assert.equal(s.filter((x) => /^Nyeri/.test(x)).length, 1);
});
t('isi SOAP bagian lain tidak menjadi target diagnosa leher', () => {
  const s = suggestGoals({ diagnoses: ['Cervical radiculopathy'], subjective: 'Pasien datang dengan keluhan nyeri di punggung bawah yang dirasakan sejak 2 bulan.', objective: 'Pemeriksaan Gerak\n- Fleksi lumbal : penuh, nyeri Ada\nPengukuran\n- NPRS : 4/10' });
  tidak(s, /lumbal|punggung bawah/);
  ada(s, /lengan/);
});
t('diagnosa ketikan bebas: dikenali dari katanya, atau target umum', () => {
  assert.equal(kelompokTarget('Osteoartritis lutut kanan').kelompok.id, 'lutut-oa');
  assert.equal(kelompokTarget('post orif Fraktur Femur Sinistra').kelompok.id, 'op-patah-tungkai');
  assert.ok(suggestGoals({ diagnoses: ['zzz'], subjective: 'x' }).length >= 2);
  assert.deepEqual(suggestGoals({}), []);
});
console.log(`${n} uji lolos`);
