// Uji kemajuan aktivitas (src/lib/aktivitas.js). Jalankan: node scripts/test-aktivitas.mjs
import assert from 'node:assert/strict';
import { aktivitasDari, contohAktivitas, kemajuanAktivitas, rapikanAktivitas, tulisAktivitas, ubahAktivitas } from '../src/lib/aktivitas.js';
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
  assert.deepEqual(kemajuanAktivitas([s('Jongkok', 'belum'), {}, s('jongkok', 'sulit')]), [{ teks: 'jongkok', kini: 'Bisa sendiri, masih sulit', awal: 'Belum bisa', naik: 2 }]);
  assert.equal(kemajuanAktivitas([s('Jongkok', 'belum'), s('Berjalan', 'lancar')])[0].awal, '');
  assert.deepEqual(kemajuanAktivitas([]), []);
});
t('contoh mengikuti bagian tubuh', () => {
  assert.ok(contohAktivitas('Frozen shoulder').includes('Mengangkat tangan')); assert.ok(contohAktivitas(KOA).includes('Naik turun tangga'));
  assert.ok(contohAktivitas(LBP).includes('Duduk lama')); assert.ok(contohAktivitas("Bell's palsy").includes('Menutup mata rapat')); assert.equal(contohAktivitas('').length, 4);
});
console.log(`${n} uji lulus`);
