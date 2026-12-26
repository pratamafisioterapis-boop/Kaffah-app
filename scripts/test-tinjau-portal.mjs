// Uji bagian murni review portal lewat Telegram (supabase/functions/_shared/tinjau.ts, src/pages/portal/tinjau/telegram.js).
// Data karangan. Jalankan: node scripts/test-tinjau-portal.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { bacaMulai, bacaPerintah, bacaTombol, kartuTeks, penggunaDari, tautan, tombolKartu, tombolPribadi } from '../supabase/functions/_shared/tinjau.ts';
import { bacaTelegram } from '../src/pages/portal/tinjau/telegram.js';

let n = 0;
const t = async (nama, fn) => { await fn(); n += 1; console.log('ok -', nama); };
const TOKEN = '123456:contoh-token', KODE = 'AbC_d-0123456789xyzQ', ID = '0b0e7f7e-0000-4000-8000-000000000001';
const tanda = (isi, token = TOKEN) => {
  const dcs = Object.entries(isi).map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const hash = createHmac('sha256', createHmac('sha256', 'WebAppData').update(token).digest()).update(dcs).digest('hex');
  return new URLSearchParams({ ...isi, hash }).toString();
};
const KINI = Date.UTC(2026, 11, 26, 2, 0, 0), isi = (lain = {}) => ({ auth_date: String(KINI / 1000 - 20), query_id: 'AAE', signature: 'x-y_z', user: JSON.stringify({ id: 42, first_name: 'Ünï + & = Contoh' }), ...lain });
const kartu = (lain = {}) => ({ id: ID, kode: KODE, status: 'menunggu', jenis: null, catatan: null, revisi: 0, chat_id: null, message_id: null, nama: 'Sari Contoh', terapis: 'Rina Contoh', tanggal: '2026-12-26', jam: '10.00', sesi_ke: 5, setelah: true, tautan: true, ditandai: null, ...lain });

await t('tanda masuk Telegram yang sah memberi id penggunanya', async () => assert.equal(await penggunaDari(tanda(isi()), TOKEN, KINI), 42));
await t('tanda masuk ditolak: token lain, isi diubah, hash kosong, dan pengguna kosong', async () => {
  assert.equal(await penggunaDari(tanda(isi(), '1:lain'), TOKEN, KINI), null);
  assert.equal(await penggunaDari(tanda(isi()).replace('%3A42', '%3A43'), TOKEN, KINI), null);
  assert.equal(await penggunaDari('', TOKEN, KINI), null);
  assert.equal(await penggunaDari(new URLSearchParams(isi()).toString(), TOKEN, KINI), null);
  assert.equal(await penggunaDari(tanda(isi({ user: '{}' })), TOKEN, KINI), null);
});
await t('tanda masuk lewat 5 menit, dari masa depan, atau tanpa waktu ditolak', async () => {
  assert.equal(await penggunaDari(tanda(isi()), TOKEN, KINI + 6 * 60000), null);
  assert.equal(await penggunaDari(tanda(isi({ auth_date: String(KINI / 1000 + 600) })), TOKEN, KINI), null);
  assert.equal(await penggunaDari(tanda(isi({ auth_date: 'x' })), TOKEN, KINI), null);
});
await t('pesan grup: hanya siapa dan kapan', () => {
  assert.equal(kartuTeks(kartu({ setelah: false })), '🔎 Siap dicek\nSari Contoh\nRina Contoh · sesi ke-5 · Sab 26 Des, 10.00\nHasil setelah terapi belum diisi');
  assert.match(kartuTeks(kartu({ setelah: false, tautan: false })), /Hasil setelah terapi belum diisi\nPasien belum punya tautan portal aktif$/);
  assert.equal(kartuTeks(kartu({ status: 'perbaiki', jenis: 'soap', catatan: 'Target belum pas', ditandai: '2026-12-26 11.05' })), '✏️ Perlu diperbaiki: isi SOAP\nSari Contoh\nRina Contoh · sesi ke-5 · Sab 26 Des, 10.00\nHasil setelah terapi diisi\n\nCatatan: Target belum pas\n\nDicek Sab 26 Des, 11.05');
  assert.match(kartuTeks(kartu({ revisi: 1, catatan: 'Target belum pas' })), /^🔁 SOAP sudah diubah, cek lagi/);
});
await t('kartu yang diperbarui menyebut apa yang berubah dan kapan', () => {
  assert.match(kartuTeks(kartu({ setelah_at: '2026-12-26 10.34', soap_diubah: '2026-12-27 08.05' })), /10\.00\nHasil setelah terapi diisi 10\.34\nSOAP diubah Min 27 Des, 08\.05$/);
  assert.match(kartuTeks(kartu({ status: 'oke', setelah_at: '2026-12-26 11.10', berubah: true, ditandai: '2026-12-26 11.05' })), /Dicek Sab 26 Des, 11\.05, sebelum perubahan di atas$/);
});
await t('tombol: tautan hanya membuka bot, dan muat di batas Telegram', () => {
  assert.equal(tautan({ username: 'contoh_bot', app: true }, 'p', KODE), `https://t.me/contoh_bot?startapp=p_${KODE}`);
  assert.equal(tautan({ username: 'contoh_bot', app: false }, 'd', KODE), `https://t.me/contoh_bot?start=tinjau_d_${KODE}`);
  assert.ok(`tinjau_d_${KODE}`.length <= 64);
  for (const status of ['menunggu', 'oke', 'perbaiki']) for (const b of tombolKartu({ username: 'x', app: false }, kartu({ status })).inline_keyboard.flat()) assert.ok(!b.callback_data || (b.callback_data.length <= 64 && bacaTombol(b.callback_data)?.id === ID));
  assert.equal(tombolPribadi(KODE).inline_keyboard[0][1].web_app.url, `https://kaffahphysio.id/tinjau?k=d_${KODE}`);
});
await t('perintah dan tombol yang dikenali', () => {
  assert.deepEqual(bacaMulai(`/start tinjau_p_${KODE}`), { buka: 'p', kode: KODE });
  assert.equal(bacaMulai('/start'), null);
  assert.deepEqual(bacaPerintah('/pasien@contoh_bot  Sari  '), { perintah: 'pasien', isi: 'Sari' });
  assert.deepEqual(bacaPerintah('/tutup'), { perintah: 'tutup', isi: '' });
  assert.equal(bacaPerintah('/pasienku sari'), null);
  assert.equal(bacaTombol('tj:z:' + ID), null);
});
await t('halaman membaca kode dari tombol pribadi maupun Mini App', () => {
  const init = tanda(isi()), alamat = (search, i) => ({ search, hash: `#tgWebAppData=${encodeURIComponent(i)}&tgWebAppVersion=8.0` });
  assert.deepEqual(bacaTelegram(alamat(`?k=d_${KODE}`, init)), { init, buka: 'pdf', kode: KODE });
  const mini = tanda(isi({ start_param: `p_${KODE}` }));
  assert.deepEqual(bacaTelegram(alamat(`?tgWebAppStartParam=p_${KODE}`, mini)), { init: mini, buka: 'portal', kode: KODE });
  assert.deepEqual(bacaTelegram({ search: '', hash: '' }), { init: '', buka: 'portal', kode: '' });
});
await t('tanda masuk utuh setelah melewati alamat halaman', async () => {
  const init = tanda(isi());
  assert.equal(await penggunaDari(bacaTelegram({ search: `?k=p_${KODE}`, hash: `#tgWebAppData=${encodeURIComponent(init)}` }).init, TOKEN, KINI), 42);
});
console.log(`${n} uji lolos`);
