// Uji bot penjawab pesan portal (supabase/functions/_shared/portal_bot.ts). Data karangan, tanpa AI sungguhan. Jalankan: node scripts/test-bot-portal.mjs
import assert from 'node:assert/strict';
import { bacaSetelan, bacaTombol, kalimatTeruskan, kartuTeks, kartuTombol, penutup, periksaJawaban, putuskan, saring, susunFakta } from '../supabase/functions/_shared/portal_bot.ts';

let n = 0;
const t = async (nama, fn) => { await fn(); n += 1; console.log('ok -', nama); };
const DATA = {
  home: { complaint: 'Knee osteoarthritis', sessions_done: 2, therapist: 'Rina Contoh, S.Fis', next_appointment: { appointment_date: '2026-12-28T02:00:00+00:00', therapist: 'Rina Contoh, S.Fis' },
    latest_education: '- Kompres hangat selama 10–15 menit apabila terasa kaku, dan kompres dingin apabila nyeri meningkat setelah aktivitas.\n- Segera ke dokter apabila lutut terkunci.\n@@x' },
  progress: { area: 'lutut kiri', entries: [{ no: 1, date: '2026-12-24', vas: 5 }, { no: 2, date: '2026-12-26', vas: 4, vas_after: 3, update: 'Nyeri 4/10, bengkak tetap.', aktivitas: [{ teks: 'Berdiri dari kursi', status: 'bantuan' }] }] },
  goals: [{ text: 'Nyeri lutut turun', progress: 20 }], features: { booking_enabled: true },
  program: [{ title: 'Quad set', dose: '10 kali x tahan 10 detik', freq: { week: 3, day: 2 }, how_to: 'Kencangkan paha', caution: 'Tanpa nyeri tajam.', done_today: false }],
};
const bahan = (pesan, lain = {}) => ({ panggilan: 'Ibu Sari', data: DATA, pesan: [].concat(pesan), riwayat: [], kini: '2026-12-26 19.12', ...lain });
const BAIK = 'Boleh kak, lutut Ibu Sari yang bengkak bisa dikompres dingin 10 sampai 15 menit, esnya dibungkus handuk tipis ya.';
// AI tiruan: daftar jawaban berurutan
const ai = (...x) => { const f = async (...a) => { f.panggilan.push(a); const r = x[Math.min(f.panggilan.length, x.length) - 1]; if (r instanceof Error) throw r; return typeof r === 'string' ? r : JSON.stringify(r); }; f.panggilan = []; return f; };

await t('tanda genting dan urusan orang ditangkap sebelum AI', async () => {
  const kasus = {
    gawat: ['Nenek saya sesak napas dari tadi', 'dadanya sakit pas latihan', 'Tadi sempat pingsan', 'tiba2 tangan kanannya lemah', 'bicaranya jadi pelo', 'dari pagi ga bisa kencing', 'kebas di area selangkangan', 'ibu susah nafas'],
    jiwa: ['rasanya mau mati aja', 'pengen bunuh diri'],
    mendesak: ['ibu demam 38,5', 'kemarin jatuh di kamar mandi', 'lututnya bengkak merah dan panas', 'betisnya bengkak', 'jari kakinya biru', 'jahitannya keluar nanah', 'sakit sekali kak', 'nyerinya 9/10', 'ga bisa jalan dari pagi', 'bekas operasinya basah', 'nyerinya sampai ga tahan'],
    terapis: ['Nyeri bertambah', 'Keluhan bertambah', 'kok makin sakit ya habis terapi', 'nyerinya tambah parah', 'boleh minum paracetamol?', 'obatnya diterusin ga', 'sebenarnya diagnosanya apa', 'perlu rontgen ga kak', 'kapan sembuhnya', 'berapa lama lagi bisa pulih', 'boleh diurut?', 'sekarang malah kesemutan', 'bengkaknya belum hilang', 'saya lagi hamil'],
    jadwal: ['Minta ubah jadwal', 'mau reschedule terapi besok', 'besok ga bisa datang', 'jadwalnya bisa diundur?', 'mau cancel terapi', 'jam terapinya bisa dimajukan?', 'bisa pindah hari?'],
    admin: ['berapa biaya paketnya', 'saya kecewa dengan pelayanannya', 'minta kwitansi dong'],
  };
  for (const [g, daftar] of Object.entries(kasus)) for (const p of daftar) {
    const f = ai(new Error('AI tidak boleh dipanggil')), h = await putuskan(bahan(p), f);
    assert.equal(h.golongan, g, `${p} -> ${h.golongan} (${h.alasan})`); assert.equal(h.keputusan, 'teruskan'); assert.equal(f.panggilan.length, 0);
  }
});
await t('pertanyaan biasa tidak tertahan saringan', () => {
  for (const p of ['Mas di catatan sesi 2 tertulis ada pembengkakan yaa. Apakah perlu di kompres pada bagian bengkak?', 'Tanya soal latihan', 'latihan quad set itu tahan berapa detik?', 'jadwal berikutnya kapan ya', 'boleh jalan kaki pagi?', 'krepitasi itu apa kak',
    'hari ini belum sempat latihan, besok digandakan?', 'latihannya dikerjakan pagi atau malam', 'tidak demam kok, cuma mau tanya cara latihan', 'pegal habis latihan wajar ga?', 'nenek saya tidak nyeri dada, cuma tanya kompres', 'Boleh latihan hari ini?', 'kompres hangat atau dingin?', 'ini dijawab bot ya?', 'kan bengkak, dikompres hangat aja boleh?', 'sudah ada kemajuan belum ya dari pertama terapi?', 'ganti posisi tidur boleh?']) assert.equal(saring(p), null, `${p}: ${JSON.stringify(saring(p))}`);
});
await t('ucapan penutup tidak dijawab', async () => {
  for (const p of ['Terima kasih kak', 'ok siap', 'Baik kak, makasih banyak infonya 🙏', '👍']) assert.ok(penutup(p), p);
  for (const p of ['ok, terus latihannya gimana', 'baik?', 'siap latihan jam berapa']) assert.ok(!penutup(p), p);
  assert.equal((await putuskan(bahan('Terima kasih kak'), ai(new Error('x')))).keputusan, 'diam');
});
await t('jawaban yang lolos dua pemeriksaan dipakai', async () => {
  const f = ai({ keputusan: 'jawab', alasan: 'kompres', sumber: ['E1', 'U1'], jawaban: BAIK }, { lolos: true });
  const h = await putuskan(bahan('perlu dikompres?'), f);
  assert.deepEqual([h.keputusan, h.jawaban, h.sumber], ['jawab', BAIK, ['E1', 'U1']]);
  assert.match(f.panggilan[0][1], /<PESAN>\nperlu dikompres\?\n<\/PESAN>/);
});
await t('draf yang salah diperbaiki sekali, lalu diteruskan', async () => {
  const buruk = { keputusan: 'jawab', alasan: 'x', sumber: ['U1'], jawaban: 'Boleh kak, kompres lutut Ibu Sari 45 menit ya.' }, f = ai(buruk, { ...buruk, jawaban: BAIK }, { lolos: true });
  assert.equal((await putuskan(bahan('kompres?'), f)).jawaban, BAIK); assert.match(f.panggilan[1][1], /Angka 45 tidak ada di FAKTA/);
  assert.equal((await putuskan(bahan('kompres?'), ai(buruk))).keputusan, 'teruskan');
  const baik = { ...buruk, jawaban: BAIK }, tolak = { lolos: false, alasan: 'tidak menjawab' };
  assert.match((await putuskan(bahan('kompres?'), ai(baik, tolak, baik, tolak))).alasan, /tidak menjawab/);
});
await t('AI rusak, diam tanpa alasan, atau balasan ngawur: diteruskan, tidak pernah hilang', async () => {
  for (const x of [new Error('putus'), 'bukan json', { keputusan: 'apa' }, { keputusan: 'diam' }]) assert.equal((await putuskan(bahan('latihannya berapa kali?'), ai(x))).keputusan, 'teruskan');
  assert.equal((await putuskan(bahan('latihan apa?', { kebanyakan: true }), ai(new Error('x')))).alasan, 'pesannya sudah banyak hari ini');
  assert.equal((await putuskan(bahan('latihan apa?', { genting_terbuka: true }), ai(new Error('x')))).keputusan, 'teruskan');
  assert.equal((await putuskan(bahan('kakinya sudah boleh menapak belum?', { data: { ...DATA, postop: { procedure_name: 'ACL' } } }), ai(new Error('x')))).alasan, 'batasan setelah operasi');
  assert.equal((await putuskan(bahan(['cara latihan?', 'oh iya tadi jatuh']), ai(new Error('x')))).golongan, 'mendesak');
});
await t('yang tidak boleh ada di jawaban', () => {
  const fakta = susunFakta(DATA), cek = (jawaban, lain = {}) => periksaJawaban({ jawaban, keputusan: 'jawab', sumber: ['U1'], fakta, panggilan: 'Ibu Sari', ...lain });
  assert.equal(cek(BAIK), null);
  for (const [j, re] of [[`${BAIK} Kalau perlu ke dokter.`, /menakuti/], [`${BAIK} Waspada ya.`, /menakuti/], ['Boleh, lutut Anda bisa dikompres dingin ya, Ibu Sari.', /Anda/], ['Boleh, nenek Kakak, Ibu Sari, bisa dikompres.', /keluarga/], ['Boleh kak, dikompres dingin saja ya.', /nama panggilan/],
    [`${BAIK} Saya terapis di sini.`, /manusia/], [`${BAIK} Hubungi 0812 3456 7890.`, /nomor/], [`${BAIK} Bayarnya Rp 80.000.`, /harga/], [`${BAIK} Pasti sembuh.`, /sembuh/], [`${BAIK} Sudah kami jadwalkan.`, /mengerjakan/], ['- Kompres Ibu Sari\n- Latihan', /daftar/]]) assert.match(cek(j) ?? 'lolos', re, j);
  assert.match(cek(BAIK, { sumber: [] }), /id FAKTA/); assert.match(cek(BAIK, { sumber: ['X9'] }), /id FAKTA/);
  assert.match(cek(BAIK, { fakta: susunFakta({ ...DATA, home: { ...DATA.home, complaint: 'Diabetic neuropathy, kesemutan', latest_education: '- Tetap aktif' } }) }), /^TERUSKAN/);
});
await t('fakta: hanya isi portal, tanpa baris ke dokter', () => {
  const f = susunFakta(DATA).map((x) => x.teks).join('\n');
  assert.match(f, /Sesi 2, Sabtu 26 Desember: nyeri 4\/10 setelah terapi 3\/10 Nyeri 4\/10, bengkak tetap\. Berdiri dari kursi: dengan bantuan/); assert.match(f, /dosis 10 kali x tahan 10 detik; 3 kali seminggu, 2 kali sehari/);
  assert.match(f, /Jadwal berikutnya: Senin 28 Desember jam 10\.00 dengan Rina/); assert.doesNotMatch(f, /dokter|@@/i); assert.ok(susunFakta({}).length > 8);
});
const kartu = (l = {}) => ({ id: '00000000-0000-0000-0000-000000000001', versi: 1, status: 'draf', golongan: null, alasan: null, diteruskan: false, dikabari: true, tulisan_owner: false, koreksi: false, otomatis: false, jawaban: BAIK, sumber: ['E1', 'U1'], jumlah: 1, pesan: 'Perlu dikompres?', nama: 'Sari Contoh', panggilan: 'Ibu Sari', terapis: 'Rina Contoh', jam: '19.14', terkirim: null, dibalas: null, ...l });
await t('kartu dan tombol', () => {
  const x = kartuTeks(kartu(), false); assert.match(x, /^🤖 Draf jawaban bot, 19\.14\nSari Contoh · terapis Rina Contoh\n\nBoleh kak[\s\S]*Diambil dari: edukasi terapis, pengetahuan umum\. Belum terkirim ke penanya\.$/); assert.doesNotMatch(x, /Perlu dikompres/); assert.match(kartuTeks(kartu(), true), /"Perlu dikompres\?"/);
  assert.deepEqual(kartuTombol(kartu()).inline_keyboard.flat().map((b) => b.text), ['✅ Kirim', '✏️ Ubah', '👩‍⚕️ Teruskan ke terapis', 'Lewati']);
  const g = kartu({ golongan: 'gawat', diteruskan: true, alasan: 'keluhan napas', jawaban: kalimatTeruskan('gawat', 'Ibu Sari', 'Rina Contoh') });
  assert.match(kartuTeks(g, false), /^🔴 Mendesak[\s\S]*Alasan: keluhan napas\nRina dikabari di aplikasi\.\nSebaiknya ditelepon sekarang\.\n\nKabar untuk penanyanya:\nTerima kasih/); assert.ok(!JSON.stringify(kartuTombol(g)).includes(':t:'));
  assert.match(kartuTeks({ ...g, golongan: 'terapis', dikabari: false }, false), /Rina dikabari di aplikasi jam 07\.00\./);
  assert.match(kartuTeks(kartu({ status: 'terkirim', terkirim: '19.20' }), false), /^✅ Terkirim ke portal, 19\.20/); assert.match(kartuTeks({ ...g, golongan: 'terapis', status: 'terkirim', terkirim: '19.20' }, false), /menunggu jawaban Rina/);
  assert.ok(kartuTeks(kartu({ jawaban: 'a'.repeat(2000), pesan: 'b'.repeat(2000) }), true).length < 4096);
  for (const b of kartuTombol(kartu({ versi: 999 })).inline_keyboard.flat()) { assert.ok(b.callback_data.length <= 64); assert.equal(bacaTombol(b.callback_data).versi, 999); }
  assert.equal(bacaTombol('pb:x:1:1'), null); assert.equal(bacaSetelan('/botportal otomatis').mode, 'otomatis'); assert.equal(bacaSetelan('/botportal').mode, null); assert.equal(bacaSetelan('/botportal apa'), null);
});
await t('kabar untuk penanya: tenang, tanpa Anda; hanya yang gawat menyebut IGD', () => {
  for (const g of ['jiwa', 'gawat', 'mendesak', 'terapis', 'jadwal', 'admin']) { const x = kalimatTeruskan(g, 'Ibu Sari', 'Rina Contoh'); assert.doesNotMatch(x, /\banda\b|bahaya/i); assert.equal(/IGD/.test(x), g === 'gawat'); }
  assert.match(kalimatTeruskan('terapis', 'Ibu Sari', null), /terapisnya/);
});
console.log(`${n} uji lolos`);
