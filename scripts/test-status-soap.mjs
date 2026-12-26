// Uji status di judul bagian SOAP (src/lib/statusSoap.js) memakai pengecekan simpan yang asli. Isinya karangan.
// Jalankan: node scripts/test-status-soap.mjs
import assert from 'node:assert/strict';
import { cekSoap } from '../src/lib/cekSoap.js';
import { cuplikan, statusBagian } from '../src/lib/statusSoap.js';

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };
const S = 'Pasien mengeluh nyeri lutut kanan sejak 2 minggu yang lalu, bertambah saat naik tangga.';
const O = '- Fleksi lutut kanan : 110 derajat\n- Nyeri tekan sisi dalam lutut kanan';
const status = (soap, kolom, kurang = []) => statusBagian({
  terisi: !!String(soap[kolom] || '').trim(), kurang, temuan: cekSoap({ subjective: S, objective: O, assessment: 'Nyeri lutut', plan: 'TENS 15 menit', ...soap }).filter((x) => x.kolom === kolom),
});

t('belum ada tulisan', () => assert.deepEqual(status({ objective: '' }, 'objective'), { kode: 'kosong', pesan: '', tanpaIsi: true }));
t('Objective yang baru berisi tanda vital atau nyeri belum lengkap', () => {
  ['TD : 120/80 mmHg, Nadi 80 x/menit, SpO2 98%', 'NPRS : 6/10', 'Vital Sign: TD 120/80 mmHg\nNPRS : 6/10'].forEach((objective) => {
    const x = status({ objective }, 'objective');
    assert.equal(x.kode, 'kurang', objective);
    assert.ok(x.tanpaIsi && /pemeriksaan/.test(x.pesan));
  });
});
t('Subjective yang baru berisi skala nyeri belum lengkap', () => assert.equal(status({ subjective: '**Skala Nyeri (NRS):** 6/10' }, 'subjective').kode, 'kurang'));
t('isian wajib yang kurang disebut', () => assert.deepEqual(status({ subjective: S }, 'subjective', ['skrining red flag']), { kode: 'kurang', pesan: 'Kurang: skrining red flag', tanpaIsi: false }));
t('isi yang akan ditolak tidak ditulis lengkap', () => assert.equal(status({ objective: `${O}\n- MMT fleksor lutut kanan : 34` }, 'objective').kode, 'betulkan'));
t('yang hanya perlu alasan tidak menahan status', () => assert.equal(statusBagian({ terisi: true, temuan: [{ kode: 'gerak', tingkat: 'cek', pesan: 'x' }] }).kode, 'lengkap'));
t('lengkap bila semua pengecekan lolos', () => ['subjective', 'objective', 'assessment', 'plan'].forEach((k) => assert.equal(status({ subjective: S, objective: O, assessment: 'Nyeri lutut', plan: 'TENS 15 menit' }, k).kode, 'lengkap', k)));
t('cuplikan satu baris tanpa tanda tebal dan butir', () => {
  assert.equal(cuplikan('**Lokasi nyeri:** lutut kanan\n\n- Fleksi : 110 derajat'), 'Lokasi nyeri: lutut kanan · Fleksi : 110 derajat');
  assert.equal(cuplikan('Palpasi :\n- Nyeri tekan lutut'), 'Nyeri tekan lutut');
  assert.equal(cuplikan(null), '');
});
console.log(`${n} uji lolos`);
