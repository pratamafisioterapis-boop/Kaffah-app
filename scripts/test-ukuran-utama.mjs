// Uji ukuran utama per diagnosa: node scripts/test-ukuran-utama.mjs
import assert from 'node:assert/strict';
import { bacaSkala, bacaWajah, bedaWajah, LEMAH, templateTanpaWajah, deretUkuran, kelompokUkuran, nyeriUtama, pisahSkala, SKALA, tulisSkala, tulisWajah, ukuranDari, ukuranUtama } from '../src/lib/ukuranUtama.js';
import { bacaPendamping, kurangUkuran, nilaiLalu, pisahWajah, ringkasUkuran, teksUkuran } from '../src/lib/ukuranUtama.js';
import { kurangSetelah, periksaSetelah, statusSetelah, susunSetelah, tagihanSetelah } from '../src/lib/setelahTerapi.js';
import { cekSoap } from '../src/lib/cekSoap.js';
import { daftarKelompok } from '../src/lib/targetDiagnosa.js';

let n = 0; const uji = (nama, f) => { f(); n += 1; console.log('ok', nama); };

uji('semua kelompok yang disebut memang ada', () => {
  const ada = new Set(daftarKelompok().map((g) => g.id));
  Object.keys(kelompokUkuran()).forEach((id) => assert.ok(ada.has(id), id));
});
uji('semua diagnosa punya satu ukuran', () => daftarKelompok().flatMap((g) => g.diagnosa).forEach((d) => {
  const u = ukuranUtama(d);
  assert.ok(u.jenis === 'skala' ? SKALA[u.kunci].kata.length === 11 : u.jenis === 'wajah' || u.aktivitas, d);
}));
uji('diagnosa contoh', () => {
  assert.equal(ukuranUtama("Bell's palsy").jenis, 'wajah');
  assert.equal(ukuranUtama('Stroke with hemiparesis').aktivitas, 'Berjalan di rumah');
  assert.equal(ukuranUtama('Broncho Pneumonia').kunci, 'sesak');
  assert.equal(ukuranUtama('Low back pain').kunci, 'nyeri');
  assert.equal(ukuranUtama('Myalgia (Paha kanan)').kunci, 'nyeri');
  assert.equal(ukuranUtama('ketikan bebas').kunci, 'nyeri');
});
uji('nyeri wajib hanya bila utama', () => {
  assert.equal(nyeriUtama(["Bell's palsy"]), false);
  assert.equal(nyeriUtama(['Stroke with hemiparesis', 'Frozen shoulder']), true);
  assert.equal(nyeriUtama([]), true);
  assert.equal(ukuranDari(['Low back pain', 'Ankle sprain']).length, 1);
  assert.equal(ukuranDari(['Stroke with hemiparesis', 'Scoliosis']).length, 2);
});
uji('skala di Objective', () => {
  const o = 'Inspeksi\n- Pola napas tampak normal.\n**Rasa raba (dermatom):** x';
  const b = tulisSkala(o, 'sesak', 4);
  assert.equal(bacaSkala(b, 'sesak'), 4);
  assert.equal(bacaSkala(tulisSkala(b, 'sesak', 0), 'sesak'), 0);
  assert.equal(tulisSkala(b, 'sesak', null), o);
  assert.equal(bacaSkala(b, 'pusing'), null);
  assert.equal(bacaSkala('- Borg dyspnea : 3/10', 'sesak'), 3);
  assert.equal(bacaSkala('Borg dyspnea : (.....)/10', 'sesak'), null);
  assert.deepEqual(pisahSkala(b), { baris: '**Sesak:** 4/10.', sisa: o });
});
uji('gerak wajah: kata template dan persen lama', () => {
  assert.deepEqual(bacaWajah('Gerak Otot Wajah\n- Angkat alis : lemah\n- Menutup mata : normal\n- Tersenyum : tidak ada'), { alis: LEMAH, mata: 3, senyum: 0 });
  assert.deepEqual(bacaWajah('- Istirahat : 30% x 20 = 6\n- Mengerutkan Dahi : 0% x 10 = 0\n- Menutup Mata : 70% x 30 = 21\n- Tersenyum : 30% x 30 = 9\n- Bersiul : 100% x 10 = 10'), { alis: 0, mata: 2, senyum: 1, cucu: 3 });
  assert.equal(bacaWajah('- Fleksi lutut : 90 derajat'), null);
  assert.equal(bacaWajah('Angkat alis : (.....)'), null);
});
uji('menulis gerak wajah tidak menyentuh baris lain', () => {
  const o = 'Inspeksi\n- Wajah simetris.\nGerak Otot Wajah\n- Angkat alis : lemah\nTes Spesifik\n- Fungsi minum/berkumur : lemah';
  const b = tulisWajah(tulisWajah(o, 'alis', 2), 'mata', 1);
  assert.equal(b, 'Inspeksi\n- Wajah simetris.\nGerak Otot Wajah\n- Angkat alis : hampir penuh\n- Menutup mata : sedikit bergerak\nTes Spesifik\n- Fungsi minum/berkumur : lemah');
  assert.equal(tulisWajah('', 'senyum', 3), 'Gerak Otot Wajah\n- Tersenyum : normal');
});
uji('lemah tidak dibandingkan, template tanpa gerak wajah', () => {
  assert.equal(bedaWajah(2, LEMAH), 0); assert.equal(bedaWajah(0, 2), 2);
  assert.equal(templateTanpaWajah('Inspeksi\nGerak Otot Wajah (normal/lemah/tidak ada)\nAngkat alis : (.....)\nMencucu : (.....)\nTes Spesifik'), 'Inspeksi\nTes Spesifik');
});
uji('deret per sesi', () => {
  const sesi = [{ no: 1, date: '2026-12-01', vas: 6, ukur: '**Sesak:** 7/10.' }, { no: 2, date: '2026-12-03', vas: null, ukur: '' }, { no: 3, date: '2026-12-05', vas: 2, ukur: '**Sesak:** 3/10.', aktivitas: [{ dx: 'stroke with hemiparesis', teks: 'Berjalan di rumah', status: 'bantuan' }] }];
  assert.deepEqual(deretUkuran(sesi, { jenis: 'skala', kunci: 'sesak' }).map((x) => x.nilai), [7, 3]);
  assert.deepEqual(deretUkuran(sesi, { jenis: 'skala', kunci: 'nyeri' }).map((x) => x.nilai), [6, 2]);
  assert.equal(deretUkuran(sesi, { jenis: 'aktivitas', dx: 'Stroke with hemiparesis' })[0].nilai.status, 'bantuan');
});
uji('skoliosis tetap nyeri', () => ['Scoliosis', 'Functional scoliosis'].forEach((d) => assert.equal(ukuranUtama(d).kunci, 'nyeri')));
const WAJAH = { alis: 0, mata: 1, senyum: 2, pipi: 3, cucu: 1 };
const tulisSemua = (o, w) => Object.entries(w).reduce((t, [k, v]) => tulisWajah(t, k, v), o);
uji('wajib di SOAP baru, SOAP lama yang memang kosong tidak ditagih', () => {
  const u = ukuranDari(["Bell's palsy", 'Stroke with hemiparesis', 'Pneumonia']), kosong = { ukur: '', aktivitas: [] };
  assert.equal(kurangUkuran(u, kosong).length, 3);
  assert.equal(kurangUkuran(u, kosong, kosong).length, 0);
  const isi = { ukur: tulisSkala(tulisSemua('', WAJAH), 'sesak', 0), aktivitas: [{ dx: 'stroke with hemiparesis', teks: 'Berjalan', status: 'belum' }] };
  assert.equal(kurangUkuran(u, isi).length, 0);
  assert.deepEqual(kurangUkuran(u, kosong, isi).length, 3);
  assert.deepEqual(kurangUkuran(u, { ...isi, ukur: '**Sesak:** 2/10.\n- Angkat alis : normal' }).map((x) => x.jenis), ['wajah']);
  assert.equal(kurangUkuran(ukuranDari(['Osteoarthritis of knee']), kosong).length, 0);
});
uji('gerak wajah dipisah lalu kembali utuh', () => {
  const o = tulisSemua('- Wajah simetris.', WAJAH), { baris, sisa } = pisahWajah(o);
  assert.equal(sisa, '- Wajah simetris.'); assert.equal(`${sisa}\n${baris}`, o); assert.deepEqual(bacaWajah(o), WAJAH);
});
uji('setelah terapi: yang wajib ukuran utamanya', () => {
  const dx = ["Bell's palsy"], u = ukuranDari(dx);
  assert.match(periksaSetelah({ ukuran: u, nilai: {}, nyeri: 3 }), /Gerak wajah/);
  assert.equal(periksaSetelah({ ukuran: u, nilai: { wajah: WAJAH }, nyeri: null }), null);
  assert.match(periksaSetelah({ ukuran: ukuranDari(['Osteoarthritis of knee']), nyeri: null }), /Nyeri/);
  assert.deepEqual(kurangSetelah(dx, null), ['Gerak wajah']);
  assert.deepEqual(kurangSetelah(dx, { nyeri: null, utama: [{ kunci: 'wajah', dx: dx[0], nilai: WAJAH }] }), []);
  assert.deepEqual(kurangSetelah(dx, { nyeri: 2, utama: [] }), ['Gerak wajah']);
  assert.deepEqual(kurangSetelah(dx, { nyeri: 2 }), []); // versi lama
  assert.deepEqual(kurangSetelah(['Pneumonia', 'Osteoarthritis of knee'], { nyeri: 2, utama: [] }), ['Sesak']);
  const b = susunSetelah({ nyeri: null, utama: [{ kunci: 'sesak', dx: 'Pneumonia', nilai: 2 }] }, { utama: [{ kunci: 'sesak', dx: 'Pneumonia', nilai: 5 }] });
  assert.deepEqual(b, [{ label: 'Sesak', awal: '5/10', kini: '2/10', arah: 'baik' }]);
});
uji('tagihan di pulau sesi', () => {
  const s = { soapWritten: true, recordId: '1', diagnosa: ['Pneumonia'], endedAt: '2026-12-26T02:00:00Z', setelah: null }, t = new Date('2026-12-26T03:00:00Z').getTime();
  assert.deepEqual(tagihanSetelah(s, t), ['Sesak']);
  assert.deepEqual(tagihanSetelah(s, t - 7200000), []); // belum waktunya
  assert.deepEqual(tagihanSetelah({ ...s, soapWritten: false }, t), []);
  assert.deepEqual(tagihanSetelah({ ...s, setelah: { nyeri: 1, utama: [] } }, t), ['Sesak']);
  assert.equal(statusSetelah({ ...s, setelah: { nyeri: null, utama: [{ kunci: 'sesak', dx: 'Pneumonia', nilai: 0 }] } }, t), 'sudah');
});
uji('nilai sesi lalu dan ringkasan awal sampai sekarang', () => {
  const [u] = ukuranDari(['Pneumonia']);
  const seri = [{ objective: '**Sesak:** 3/10.' }, { objective: '' }, { objective: '**Sesak:** 7/10.', setelah: { utama: [{ kunci: 'sesak', dx: 'Pneumonia', nilai: 6 }] } }];
  assert.deepEqual(nilaiLalu(u, seri), { nilai: 3, sesudah: false });
  assert.deepEqual(nilaiLalu(u, seri.slice(1)), { nilai: 6, sesudah: true });
  const [r] = ringkasUkuran(['Pneumonia'], seri);
  assert.deepEqual([r.awal, r.kini, r.baris[0].arah], [7, 3, 'baik']);
  assert.deepEqual(ringkasUkuran(['Pneumonia'], [{ objective: '' }, ...seri]), []); // hari ini tidak tercatat
  assert.equal(teksUkuran({ kunci: 'wajah', nilai: WAJAH }), 'Gerak wajah: 4 dari 5 sudah bergerak');
});
uji('pengecekan isi SOAP menerima ukuran utama', () => {
  const soap = (objective, subjective = 'Update Perkembangan: Membaik. Home program: rutin.') => ({ subjective, objective, assessment: 'Pneumonia', plan: 'Latihan napas' });
  const tolak = (s) => cekSoap(s, { labels: ['Pneumonia'] }).filter((x) => x.tingkat === 'tolak').map((x) => x.kode);
  assert.deepEqual(tolak(soap('**Sesak:** 4/10.')), []);
  assert.deepEqual(tolak(soap(tulisSemua('', WAJAH))), []);
  assert.deepEqual(tolak(soap('**Sesak:** 4/10.', 'Pasien mengeluh sesak sejak dua minggu lalu.')), ['o_skor']);
});
uji('kekuatan otot dan SpO2 dari sesi terbaru', () => {
  assert.deepEqual(bacaPendamping([{ ukur: '- Lengan kiri : 2' }, { ukur: '- Lengan kiri : 4\n- Tungkai kanan : 3+' }, { ukur: null }], 'kekuatan'), [{ label: 'Lengan kiri', nilai: '4 dari 5', awal: '2 dari 5', naik: 1 }, { label: 'Tungkai kanan', nilai: '3+ dari 5', awal: '', naik: 0 }]);
  assert.equal(bacaPendamping([{ ukur: 'SpO2 96%' }], 'spo2')[0].nilai, '96%');
});
console.log(`${n} lolos`);
