// Uji kemajuan aktivitas (src/lib/aktivitas.js). Jalankan: node scripts/test-aktivitas.mjs
import assert from 'node:assert/strict';
import { aktivitasDari, aktivitasKurang, bedaAktivitas, contohAktivitas, jawabAktivitas, kemajuanAktivitas, labelStatus, rapikanAktivitas, salinanAktivitas, STATUS_AKTIVITAS, tulisAktivitas, tulisKemampuan, ubahAktivitas } from '../src/lib/aktivitas.js';
import { aktivitasDariKeluhan, semuaUkuran, ukurAktivitas } from '../src/lib/ukurAktivitas.js';
import { temuanSimpan } from '../src/lib/cekSoap.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const KOA = 'Knee osteoarthritis', LBP = 'Low back pain';
t('satu aktivitas per keluhan, isian Plan lain tidak berubah', () => {
  let pd = ubahAktivitas({ epa: ['TENS'] }, KOA, { teks: 'Naik turun tangga' });
  pd = ubahAktivitas(pd, KOA, { status: 'bantuan' }); pd = ubahAktivitas(pd, LBP, { teks: 'Duduk lama', status: 'sulit' });
  assert.equal(pd.aktivitas.length, 2); assert.deepEqual(pd.epa, ['TENS']);
  assert.equal(aktivitasDari(pd, KOA).status, 'bantuan');
  assert.equal(ubahAktivitas(pd, KOA, { teks: '', status: '' }).aktivitas.length, 1);
});
t('yang belum lengkap atau diagnosanya sudah dilepas tidak disimpan', () => {
  const pd = { epa: [], aktivitas: [{ dx: LBP.toLowerCase(), teks: 'Duduk\nlama.', status: 'sulit' }, { dx: KOA.toLowerCase(), teks: 'Jongkok', status: '' }] };
  assert.deepEqual(rapikanAktivitas(pd, [LBP, KOA]).aktivitas, [{ dx: LBP.toLowerCase(), teks: 'Duduk lama', status: 'sulit' }]);
  assert.equal('aktivitas' in rapikanAktivitas(pd, [KOA]), false);
  assert.equal(rapikanAktivitas(null, [KOA]), null);
});
t('baris Subjective dipasang, diganti, dan dihapus tanpa menyentuh teks lain', () => {
  const S = 'Nyeri lutut kanan saat naik tangga.\n**Skrining red flag:** tidak ditemukan.';
  const pd = (status) => ({ aktivitas: [{ dx: 'x', teks: 'Naik turun tangga', status }] });
  const a = tulisAktivitas(S, pd('bantuan'));
  assert.equal(a, `${S}\n**Aktivitas:** Naik turun tangga, bisa dengan bantuan.`);
  assert.equal(tulisAktivitas(a, pd('lancar')), `${S}\n**Aktivitas:** Naik turun tangga, sudah lancar.`);
  assert.equal(tulisAktivitas(a, {}), S); assert.equal(tulisAktivitas(S, null), S);
});
t('barisnya tidak membuat SOAP ditolak dan tidak dihitung sebagai keluhan', () => {
  const o = '- Fleksi lutut : 90 derajat', isi = { objective: o, assessment: 'Knee osteoarthritis kanan.', plan: 'TENS (15 menit)' };
  const baris = '**Aktivitas:** Naik turun tangga, bisa sendiri, masih sulit.';
  assert.deepEqual(temuanSimpan({ ...isi, subjective: `Nyeri lutut kanan sejak 2 bulan.\n${baris}` }, null, { labels: [KOA] }), []);
  assert.ok(temuanSimpan({ ...isi, subjective: baris }, null, { labels: [KOA] }).some((x) => x.kolom === 'subjective'));
});
t('kemajuan dibanding sesi pertama aktivitas yang sama', () => {
  const s = (teks, status) => ({ aktivitas: [{ dx: 'x', teks, status }] });
  assert.deepEqual(kemajuanAktivitas([s('Jongkok', 'belum'), {}, s('jongkok', 'sulit')]), [{ teks: 'jongkok', kini: 'Bisa sendiri, masih sulit', awal: 'Belum bisa', naik: 2, status: 'Bisa sendiri, masih sulit', ukur: '', mula: 'Belum bisa' }]);
  assert.equal(kemajuanAktivitas([s('Jongkok', 'belum'), s('Berjalan', 'lancar')])[0].awal, '');
  assert.deepEqual(kemajuanAktivitas([]), []);
});
t('contoh mengikuti bagian tubuh', () => {
  assert.ok(contohAktivitas('Frozen shoulder').includes('Mengangkat tangan')); assert.ok(contohAktivitas(KOA).includes('Naik turun tangga'));
  assert.ok(contohAktivitas(LBP).includes('Duduk lama')); assert.ok(contohAktivitas("Bell's palsy").includes('Menutup mata rapat')); assert.equal(contohAktivitas('').length, 4);
});
t('setiap ukuran: 4 atau 5 pilihan, urut, dan berakhir di lancar', () => {
  const urut = STATUS_AKTIVITAS.map((s) => s.key);
  semuaUkuran().forEach((u) => {
    assert.ok(u.nama && u.tanya.endsWith('?') && u.pilih.length >= 4 && u.pilih.length <= 5, u.nama);
    const i = u.pilih.map((p) => urut.indexOf(p.status));
    assert.ok(i.every((x, k) => x >= 0 && (!k || x >= i[k - 1])), `${u.nama}: keterangan turun`);
    assert.equal(i.filter((x) => x === 3).length, 1, u.nama); assert.equal(i.at(-1), 3, u.nama);
    assert.equal(new Set(u.pilih.map((p) => p.ukur)).size, u.pilih.length, u.nama);
  });
});
t('contoh tiap bagian tubuh punya ukuran sendiri; yang tidak dikenal memakai ukuran umum', () => {
  ["Bell's palsy", 'Stroke', 'Asthma', 'BPPV', 'Frozen shoulder', 'Tennis elbow', 'Cervical root syndrome', LBP, KOA, ''].forEach((l) => contohAktivitas(l).forEach((x) => assert.ok(ukurAktivitas(x, l).nama, `${l}: ${x}`)));
  assert.equal(ukurAktivitas('Duduk lama').pilih[1].ukur, '10 sampai 30 menit');
  assert.equal(ukurAktivitas('Bermain biola').nama, ''); assert.equal(ukurAktivitas('Bermain biola').pilih.length, 5);
  assert.equal(ukurAktivitas('Makan', "Bell's palsy").tanya, 'Makanan apa yang bisa dimakan?');
});
t('baris Subjective dari semua pilihan tidak membuat SOAP ditolak', () => {
  const o = '- Fleksi lutut : 90 derajat';
  semuaUkuran().forEach((u) => u.pilih.forEach((_, i) => {
    const pd = { aktivitas: [{ dx: KOA.toLowerCase(), ...jawabAktivitas(u.nama, KOA, i) }] }, s = tulisAktivitas('Nyeri lutut kanan sejak 2 bulan.', pd);
    assert.deepEqual(temuanSimpan({ subjective: s, objective: o, assessment: 'Knee osteoarthritis kanan.', plan: 'TENS (15 menit)', plan_data: pd }, null, { labels: [KOA] }), [], s);
  }));
});
t('jawaban menulis keterangan dan ukurannya; ganti aktivitas mengosongkan jawaban', () => {
  let pd = ubahAktivitas({}, LBP, jawabAktivitas('Duduk lama', LBP, 1));
  assert.deepEqual(pd.aktivitas, [{ dx: LBP.toLowerCase(), teks: 'Duduk lama', status: 'sulit', ukur: '10 sampai 30 menit', tingkat: 1, dari: 3 }]);
  assert.equal(tulisKemampuan(pd.aktivitas[0]), 'Bisa sendiri, masih sulit (10 sampai 30 menit)');
  pd = ubahAktivitas(pd, LBP, { teks: 'Membungkuk' });
  assert.deepEqual(pd.aktivitas, [{ dx: LBP.toLowerCase(), teks: 'Membungkuk', status: '' }]);
});
t('sesi berikutnya hanya membawa nama aktivitas, jawabannya wajib dipilih lagi', () => {
  const lalu = { epa: ['TENS'], aktivitas: [{ dx: LBP.toLowerCase(), ...jawabAktivitas('Duduk lama', LBP, 1) }] }, baru = salinanAktivitas(lalu);
  assert.deepEqual(baru, { epa: ['TENS'], aktivitas: [{ dx: LBP.toLowerCase(), teks: 'Duduk lama', status: '' }] });
  assert.deepEqual(aktivitasKurang(baru, lalu, [LBP]), [LBP]);
  assert.deepEqual(aktivitasKurang(ubahAktivitas(baru, LBP, jawabAktivitas('Duduk lama', LBP, 2)), lalu, [LBP]), []);
  assert.deepEqual(aktivitasKurang({}, {}, [LBP]), []);
  const mata = { aktivitas: [{ dx: "bell's palsy", teks: 'Menutup mata rapat', status: 'sulit' }] };
  assert.equal('aktivitas' in salinanAktivitas(mata), false); assert.deepEqual(aktivitasKurang({}, mata, ["Bell's palsy"]), []);
});
t('kemajuan memakai ukuran konkret; SOAP lama memakai keterangannya', () => {
  const a = (i) => ({ dx: 'x', ...jawabAktivitas('Duduk lama', LBP, i) });
  assert.equal(bedaAktivitas(a(0), a(1)), 1); assert.equal(labelStatus(a(0).status), labelStatus(a(1).status));
  assert.equal(bedaAktivitas({ dx: 'x', teks: 'Duduk lama', status: 'bantuan' }, a(1)), 1);
  assert.equal(bedaAktivitas(a(1), { dx: 'x', ...jawabAktivitas('Berjalan', LBP, 4) }), 0);
  assert.deepEqual(kemajuanAktivitas([{ aktivitas: [a(0)] }, { aktivitas: [a(1)] }]).map((x) => [x.naik, x.status, x.ukur]), [[1, 'Bisa sendiri, masih sulit', '10 sampai 30 menit']]);
});
t('aktivitas dibaca dari keluhan; yang disangkal atau hanya pekerjaan tidak ikut', () => {
  assert.deepEqual(aktivitasDariKeluhan('Nyeri pinggang bawah sejak 2 minggu, memberat saat duduk lama dan membungkuk.'), ['Duduk lama', 'Membungkuk']);
  assert.deepEqual(aktivitasDariKeluhan('Pasien kesulitan menyisir rambut. Nyeri terasa saat mengangkat tangan.'), ['Menyisir rambut', 'Mengangkat tangan']);
  assert.deepEqual(aktivitasDariKeluhan('Tidak ada nyeri saat berjalan. Pasien bekerja sebagai kasir dengan posisi berdiri.'), []);
  assert.deepEqual(aktivitasDariKeluhan('Nyeri lutut bertambah saat naik tangga, sedangkan pada keluhan lainnya nyeri bertambah saat menoleh.', 1, 2), ['Menoleh']);
});
console.log(`${n} uji lulus`);
