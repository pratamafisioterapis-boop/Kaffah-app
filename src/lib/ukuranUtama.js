// Ukuran utama tiap kelompok diagnosa: yang tampil besar di portal, ditanya "Setelah terapi", dan masuk PDF.
// Kelompoknya sama dengan target terapi (targetDiagnosa.js), jadi diagnosa baru cukup didaftarkan di sana.
// Tiga bentuk saja: skala 0-10, gerak wajah (5 gerakan), dan aktivitas (4 keterangan, aktivitas.js).
// Kelompok yang tidak disebut di sini memakai nyeri. Isinya diperiksa pemilik klinik; jangan mengubah tanpa persetujuannya.
import { kelompokTarget } from './targetDiagnosa.js';
import { labelStatus, STATUS_AKTIVITAS } from './aktivitas.js';

/** Skala 0-10, 0 selalu yang terbaik. baris: awal baris di Objective ("**Sesak:** 4/10."). kata: 11 keterangan untuk 0-10. */
const kata = (nol, s) => [nol, 'Sangat ringan', 'Ringan', 'Ringan', 'Sedang', 'Sedang', 'Cukup berat', 'Berat', 'Berat', 'Sangat berat', s];
export const SKALA = {
  nyeri: { nama: 'Nyeri', judul: 'Skala nyeri', tanya: 'Seberapa nyeri Anda sekarang?', kata: kata('Tidak nyeri', 'Tak tertahankan') },
  sesak: { nama: 'Sesak', judul: 'Skala sesak napas', tanya: 'Seberapa sesak Anda sekarang?', kata: kata('Tidak sesak', 'Sesak sekali') },
  pusing: { nama: 'Pusing', judul: 'Skala pusing', tanya: 'Seberapa pusing Anda sekarang?', kata: kata('Tidak pusing', 'Pusing sekali') },
  kesemutan: { nama: 'Kesemutan atau baal', judul: 'Skala kesemutan', tanya: 'Seberapa kuat kesemutannya sekarang?', kata: kata('Tidak kesemutan', 'Kesemutan sekali') },
  kedutan: { nama: 'Kedutan wajah', judul: 'Skala kedutan', tanya: 'Seberapa sering wajah berkedut hari ini?', kata: kata('Tidak berkedut', 'Terus berkedut') },
  lelah: { nama: 'Lelah', judul: 'Skala lelah', tanya: 'Seberapa lelah Anda sekarang?', kata: kata('Tidak lelah', 'Lelah sekali') },
};

const N = { jenis: 'skala', kunci: 'nyeri' };
const s = (kunci, pendamping) => ({ jenis: 'skala', kunci, pendamping });
const a = (aktivitas, pendamping) => ({ jenis: 'aktivitas', kunci: 'aktivitas', aktivitas, pendamping });

// pendamping: angka dari pemeriksaan terapis yang ikut tampil kecil di bawah ukuran utama.
const UTAMA = {
  // Saraf
  stroke: a('Berjalan di rumah', 'kekuatan'),
  'cedera-saraf-tulang-belakang': a('Pindah ke kursi roda', 'kekuatan'),
  paraparesis: a('Berjalan di rumah', 'kekuatan'),
  parkinson: a('Berjalan di rumah'),
  'sklerosis-multipel': a('Berjalan di rumah', 'kekuatan'),
  ataksia: a('Berjalan di rumah'),
  spastik: a('Memakai baju'),
  hipotonia: a('Duduk sendiri'),
  'jalan-jinjit': a('Berjalan dengan tumit menapak'),
  wicara: a('Mengucapkan kata'),
  wajah: { jenis: 'wajah', kunci: 'wajah' },
  'kedutan-wajah': s('kedutan'),
  vertigo: s('pusing'),
  neuropati: s('kesemutan'),
  'kelemahan-pasca-icu': a('Pindah ke kursi', 'kekuatan'),
  'kaki-lunglai': a('Mengangkat kaki saat melangkah', 'kekuatan'),
  'saraf-lengan': a('Mengangkat lengan', 'kekuatan'),
  'saraf-belikat': a('Mengangkat lengan ke atas kepala', 'kekuatan'),
  'saraf-radialis': a('Meluruskan pergelangan tangan', 'kekuatan'),
  'saraf-ulnaris': s('kesemutan'),
  'carpal-tunnel': s('kesemutan'),
  'stenosis-leher': a('Mengancing baju'),
  'thoracic-outlet': s('kesemutan'),
  // Paru dan stamina
  'paru-dahak': s('sesak', 'spo2'),
  'paru-kronis': s('sesak', 'spo2'),
  bronkospasme: s('sesak', 'spo2'),
  'gagal-napas': s('sesak', 'spo2'),
  'pasca-covid': s('sesak', 'spo2'),
  'kelelahan-kronis': s('lelah'),
  pots: s('pusing'),
  // Lansia
  jatuh: a('Berjalan tanpa pegangan'),
  'lemah-umum': a('Bangkit dari kursi', 'kekuatan'),
  'aktivitas-harian': a('Mandi dan berpakaian'),
  // Dasar panggul dan perempuan
  inkontinensia: a('Menahan BAK saat batuk atau tertawa'),
  'turun-peranakan': a('Berdiri lama tanpa rasa mengganjal'),
  diastasis: a('Bangun dari tempat tidur'),
  'kanker-payudara': a('Mengangkat lengan penuh'),
  // Leher, siku, jari
  tortikolis: a('Menoleh ke kanan dan kiri'),
  'siku-kaku': a('Menekuk dan meluruskan siku'),
  'jari-pelatuk': a('Menekuk dan meluruskan jari'),
  dupuytren: a('Meluruskan jari'),
  'achilles-putus': a('Berjalan tanpa alat bantu'),
  // Postur dan bentuk
  bungkuk: a('Menahan postur tegak sendiri'),
  'postur-panggul': a('Menahan postur tegak sendiri'),
  'postur-umum': a('Menahan postur tegak sendiri'),
  'bentuk-lutut': a('Jongkok dengan lutut lurus'),
  'dada-cekung': a('Menarik napas dalam'),
  'kelainan-bawaan': a('Bergerak dan bermain'),
  // Sendi, amputasi, luka bakar
  'sendi-kaku': a('Menggerakkan sendi yang kaku'),
  'amputasi-kaki': a('Berjalan dengan kaki palsu atau alat bantu'),
  'amputasi-lengan': a('Makan dan berpakaian'),
  'luka-bakar': a('Menggerakkan sendi di dekat luka'),
};

/** Ukuran utama satu diagnosa: { jenis, kunci, aktivitas?, pendamping? }. Diagnosa yang tidak dikenal memakai nyeri. */
export const ukuranUtama = (label) => UTAMA[kelompokTarget(label)?.kelompok.id] || N;
/** Kelompok yang ukurannya bukan nyeri, untuk uji dan dokumen. */
export const kelompokUkuran = () => ({ ...UTAMA });

/** Ukuran untuk satu SOAP (bisa dua diagnosa): tanpa yang sama, urut menurut diagnosanya. Kosong = nyeri. */
export const ukuranDari = (labels) => {
  const isi = (labels || []).filter(Boolean).map((dx) => ({ ...ukuranUtama(dx), dx }));
  const beda = isi.filter((u, i) => u.jenis === 'aktivitas' || isi.findIndex((x) => x.kunci === u.kunci) === i);
  return beda.length ? beda : [{ ...N, dx: '' }];
};
/** Nyeri wajib ditanya hanya bila menjadi ukuran utama salah satu diagnosanya. */
export const nyeriUtama = (labels) => ukuranDari(labels).some((u) => u.kunci === 'nyeri');

// ── Skala selain nyeri di Objective: satu baris "**Sesak:** 4/10." ──
const NAMA_BARIS = { sesak: 'Sesak', pusing: 'Pusing', kesemutan: 'Kesemutan', kedutan: 'Kedutan', lelah: 'Lelah' };
const reBaris = (kunci) => new RegExp(`(^|\\n)\\*\\*${NAMA_BARIS[kunci]}:\\*\\* *(\\d{1,2})/10\\.?`, 'i');
const BORG = /Borg(?: dyspnea)?\s*:\s*\(?(\d{1,2})\)?\s*\/\s*10/i;
/** Angka 0-10 di Objective, atau null. Sesak juga dibaca dari isian Borg di template. */
export const bacaSkala = (objective, kunci) => {
  if (!NAMA_BARIS[kunci]) return null;
  const t = String(objective || ''), m = reBaris(kunci).exec(t)?.[2] ?? (kunci === 'sesak' ? BORG.exec(t)?.[1] : null);
  return m == null || Number(m) > 10 ? null : Number(m);
};
/** Pasang, ganti, atau hapus (n = null) angkanya. Teks lain tidak disentuh. */
export const tulisSkala = (objective, kunci, n) => {
  const t = String(objective || '').replace(/\s+$/, ''), re = reBaris(kunci), baris = n === null ? '' : `**${NAMA_BARIS[kunci]}:** ${n}/10.`;
  if (re.test(t)) return t.replace(re, (_, awal) => (baris ? `${awal}${baris}` : '')).trim();
  return baris ? [t, baris].filter(Boolean).join('\n') : t;
};
/** Baris skala dipisah dari Objective, untuk fitur yang menimpa teksnya: { baris, sisa }. */
export const pisahSkala = (objective) => Object.keys(NAMA_BARIS).reduce(({ baris, sisa }, k) => {
  const n = reBaris(k).test(sisa) ? bacaSkala(sisa, k) : null;
  return n === null ? { baris, sisa } : { baris: [baris, `**${NAMA_BARIS[k]}:** ${n}/10.`].filter(Boolean).join('\n'), sisa: tulisSkala(sisa, k, null) };
}, { baris: '', sisa: String(objective || '') });

// ── Gerak wajah: lima gerakan, empat tingkat ──
export const GERAK_WAJAH = [
  { key: 'alis', label: 'Mengangkat alis', baris: 'Angkat alis', re: /^(?:meng)?angkat alis|^mengerutkan dahi/i },
  { key: 'mata', label: 'Menutup mata', baris: 'Menutup mata', re: /^menutup mata/i },
  { key: 'senyum', label: 'Tersenyum', baris: 'Tersenyum', re: /^tersenyum/i },
  { key: 'pipi', label: 'Mengembungkan pipi', baris: 'Mengembangkan pipi', re: /^mengemb[au]ngkan pipi/i },
  { key: 'cucu', label: 'Memoncongkan bibir', baris: 'Mencucu', re: /^mencucu|^bersiul/i },
];
export const TINGKAT_WAJAH = ['Belum bergerak', 'Sedikit bergerak', 'Hampir penuh', 'Normal'];
// Yang ditulis di Objective. Persen berasal dari skala Ugo Fisch di SOAP lama.
const TULIS_WAJAH = ['tidak ada', 'sedikit bergerak', 'hampir penuh', 'normal'];
// "lemah" di SOAP lama bisa berarti sedikit atau hampir penuh, jadi berada di antaranya dan tidak dibandingkan.
export const LEMAH = 1.5;
export const kataWajah = (n) => (n === LEMAH ? 'Masih lemah' : TINGKAT_WAJAH[n] || '');
/** Selisih tingkat, 0 bila salah satunya tidak pasti. */
export const bedaWajah = (awal, kini) => (awal == null || kini == null || awal === LEMAH || kini === LEMAH ? 0 : kini - awal);
const tingkat = (nilai) => {
  const t = nilai.replace(/\s*\(sebelumnya.*$/i, '').trim().toLowerCase(), p = /^(\d{1,3})\s*%/.exec(t);
  if (p) return Number(p[1]) >= 100 ? 3 : Number(p[1]) >= 50 ? 2 : Number(p[1]) > 0 ? 1 : 0;
  const i = TULIS_WAJAH.findIndex((x) => t.startsWith(x));
  return i >= 0 ? i : t.startsWith('lemah') ? LEMAH : null;
};
/** { alis: 0-3, mata, ... } dari teks Objective; null bila tidak satu pun tercatat. Baris terakhir yang dipakai. */
export const bacaWajah = (teks) => {
  const hasil = {};
  String(teks || '').split('\n').forEach((b) => {
    const m = /^\s*(?:[-•]\s*)?([^:]{3,40}?)\s*:\s*(.+)$/.exec(b), g = m && GERAK_WAJAH.find((x) => x.re.test(m[1]));
    const n = g ? tingkat(m[2]) : null;
    if (n !== null) hasil[g.key] = n;
  });
  return Object.keys(hasil).length ? hasil : null;
};
/** Pasang nilai satu gerakan di Objective (n = null menghapus barisnya). */
export const tulisWajah = (objective, key, n) => {
  const g = GERAK_WAJAH.find((x) => x.key === key), baris = String(objective || '').replace(/\s+$/, '').split('\n');
  const i = baris.findLastIndex((b) => { const m = /^\s*(?:[-•]\s*)?([^:]{3,40}?)\s*:/.exec(b); return !!m && g.re.test(m[1]); });
  const isi = n === null ? [] : [`- ${g.baris} : ${TULIS_WAJAH[n]}`];
  if (i >= 0) baris.splice(i, 1, ...isi);
  else if (isi.length) {
    const akhir = baris.findLastIndex((b) => GERAK_WAJAH.some((x) => x.re.test(b.replace(/^\s*[-•]\s*/, ''))));
    if (akhir >= 0) baris.splice(akhir + 1, 0, ...isi); else baris.push('Gerak Otot Wajah', ...isi);
  }
  return baris.join('\n').trim();
};
/** Template tanpa lima baris gerak wajah, karena diisi lewat kartunya. */
export const templateTanpaWajah = (template) => String(template || '').split('\n')
  .filter((b) => { const m = /^\s*(?:[-•]\s*)?([^:]{3,40}?)\s*:/.exec(b); return !/^\s*Gerak Otot Wajah\b/i.test(b) && !(m && GERAK_WAJAH.some((g) => g.re.test(m[1]))); }).join('\n');
export const wajahLengkap = (w) => !!w && GERAK_WAJAH.every((g) => w[g.key] != null);

/**
 * Perjalanan ukuran utama dari beberapa sesi, urut dari yang terlama.
 * sesi: [{ no, date, vas, ukur (baris Objective yang boleh dibaca pasien), aktivitas }]
 * -> [{ no, date, nilai }]; nilai: angka 0-10, { alis: 0-3, ... }, atau { teks, status }.
 */
export const deretUkuran = (sesi, u) => (sesi || []).map((e) => ({
  no: e.no, date: e.date,
  nilai: u.kunci === 'nyeri' ? e.vas ?? null : u.jenis === 'skala' ? bacaSkala(e.ukur, u.kunci) : u.jenis === 'wajah' ? bacaWajah(e.ukur)
    : (Array.isArray(e.aktivitas) ? e.aktivitas : []).find((x) => x?.teks && x.status && (!u.dx || samaDx(x.dx, u.dx))) || null,
})).filter((x) => x.nilai !== null);

const samaDx = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
/** Nilai terbaru satu ukuran: laporan pasien bila lebih baru dari sesi terapis. feedback: [{ at, vas, ukuran: { kunci, dx, nilai } }] */
export const ukuranTerkini = (u, sesi, feedback) => {
  const s = deretUkuran(sesi, u).at(-1);
  const milik = (f) => (u.kunci === 'nyeri' ? f.vas ?? null : f.ukuran?.kunci === u.kunci && (u.jenis !== 'aktivitas' || samaDx(f.ukuran.dx, u.dx)) ? f.ukuran.nilai ?? null : null);
  const f = (feedback || []).filter((x) => milik(x) !== null).sort((x, y) => new Date(y.at) - new Date(x.at))[0];
  if (f && (!s || new Date(f.at) >= new Date(s.date))) return { v: milik(f), dari: 'pasien', at: f.at };
  return s ? { v: s.nilai, dari: 'terapis', at: s.date } : { v: null, dari: 'terapis', at: null };
};

const bacaSatuPendamping = (ukur, pendamping) => {
  if (pendamping === 'spo2') { const m = /SpO2\s*:?\s*(\d{2,3})\s*%/i.exec(ukur || ''); return m ? [{ label: 'Saturasi oksigen (SpO2)', nilai: `${m[1]}%`, n: Number(m[1]) }] : []; }
  const hasil = {}; // server (portal_ukur) hanya mengirim baris di bawah judul kekuatan otot
  String(ukur || '').split('\n').forEach((b) => {
    const m = /^\s*(?:[-•]\s*)?(?:MMT\s+)?((?:lengan|tungkai) (?:kanan|kiri))\s*:\s*([0-5])([+-]?)/i.exec(b);
    if (m) hasil[m[1].toLowerCase()] = { label: m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase(), nilai: `${m[2]}${m[3]} dari 5`, n: Number(m[2]) + (m[3] === '+' ? 0.3 : m[3] === '-' ? -0.3 : 0) };
  });
  return Object.values(hasil);
};
/** Angka pemeriksaan yang menemani ukuran utama, dari sesi terbaru yang mencatatnya: [{ label, nilai, awal, naik }]. awal hanya bila berubah. */
export const bacaPendamping = (sesi, pendamping) => {
  if (!pendamping) return [];
  const ada = (sesi || []).map((e) => bacaSatuPendamping(e.ukur, pendamping)).filter((l) => l.length);
  return (ada.at(-1) || []).map(({ n, ...x }) => { const a = ada.map((l) => l.find((y) => y.label === x.label)).find(Boolean); return { ...x, awal: a.n === n ? '' : a.nilai, naik: Math.sign(n - a.n) }; });
};

const langkah = (k) => STATUS_AKTIVITAS.findIndex((x) => x.key === k);
/** Kalimat perjalanan ukuran utama, dari yang pertama ke yang terbaru: { judul, isi, arah } atau null bila baru satu catatan. */
export const kabarUkuran = (u, deret) => {
  if (deret.length < 2) return null;
  const [x, y] = [deret[0].nilai, deret.at(-1).nilai], sesi = `dalam ${deret.length} sesi`;
  if (u.jenis === 'skala') {
    const { nama } = SKALA[u.kunci];
    return { judul: x > y ? `${nama} turun ${x - y} poin` : x < y ? `${nama} naik ${y - x} poin` : `${nama} tetap`, isi: `Dari ${x} ke ${y} ${sesi}`, arah: Math.sign(x - y) };
  }
  if (u.jenis === 'aktivitas') {
    if (!samaDx(x.teks, y.teks)) return null;
    const d = langkah(y.status) - langkah(x.status);
    return { judul: d > 0 ? `${y.teks} membaik` : d < 0 ? `${y.teks} lebih sulit` : `${y.teks} tetap`, isi: d ? `Dari ${labelStatus(x.status).toLowerCase()} ke ${labelStatus(y.status).toLowerCase()}` : `${labelStatus(y.status)} ${sesi}`, arah: Math.sign(d) };
  }
  const naik = GERAK_WAJAH.filter((g) => bedaWajah(x[g.key], y[g.key]) > 0), turun = GERAK_WAJAH.filter((g) => bedaWajah(x[g.key], y[g.key]) < 0);
  return { judul: naik.length ? `${naik.length} gerakan wajah membaik` : turun.length ? `${turun.length} gerakan wajah menurun` : 'Gerak wajah tetap', isi: naik.length ? naik.map((g) => g.label.toLowerCase()).join(', ') : `Sama ${sesi}`, arah: naik.length ? 1 : turun.length ? -1 : 0 };
};

/** Tinggi 0-1 satu nilai untuk batang kecil: skala apa adanya, kemampuan dan gerak wajah makin tinggi makin baik. */
export const tinggiUkuran = (u, n) => (u.jenis === 'skala' ? n / 10 : u.jenis === 'aktivitas' ? (langkah(n.status) + 1) / 4 : GERAK_WAJAH.reduce((x, g) => x + (n[g.key] ?? 0), 0) / 15);
export const gerakTerlihat = (n) => GERAK_WAJAH.filter((g) => n?.[g.key] > 0).length;

/** Isi laporan pasien ({ kunci, nilai }) dalam satu kalimat: "Sesak 3/10", "Berjalan di rumah: sudah lancar", "Gerak wajah: 4 dari 5 sudah bergerak". */
export const teksUkuran = (x) => {
  if (x?.nilai == null) return '';
  if (SKALA[x.kunci]) return `${SKALA[x.kunci].nama} ${x.nilai}/10`;
  if (x.kunci === 'aktivitas') return `${x.nilai.teks}: ${labelStatus(x.nilai.status).toLowerCase()}`;
  return x.kunci === 'wajah' ? `Gerak wajah: ${gerakTerlihat(x.nilai)} dari 5 sudah bergerak` : '';
};

// ── Isian "Setelah terapi" ──
/** Kunci unik satu ukuran (dua diagnosa bisa sama-sama memakai aktivitas). */
export const kunciUkuran = (u) => (u.jenis === 'aktivitas' ? `aktivitas:${String(u.dx || '').trim().toLowerCase()}` : u.kunci);
export const namaUkuran = (u) => (u.jenis === 'skala' ? SKALA[u.kunci].nama : u.jenis === 'wajah' ? 'Gerak wajah' : u.aktivitas);
export const terisiUkuran = (u, n) => (u.jenis === 'skala' ? n != null : u.jenis === 'wajah' ? wajahLengkap(n) : !!(n?.teks && n.status));
/** Nilai ukuran selain nyeri dari satu SOAP: [{ kunci, dx, nilai }]. sesi: { ukur, aktivitas } (ukur boleh Objective utuh). */
export const nilaiSoap = (ukuran, sesi) => ukuran.filter((u) => u.kunci !== 'nyeri')
  .map((u) => ({ kunci: u.kunci, dx: u.dx, nilai: deretUkuran([sesi], u)[0]?.nilai ?? null })).filter((x) => x.nilai !== null);
const arah = (d) => (d > 0 ? 'baik' : d < 0 ? 'buruk' : 'tetap');
/** Baris sebelum dan sesudah satu ukuran: [{ label, awal, kini, arah }]. */
export const susunUkuran = (kini, awal) => {
  const n = kini?.nilai, a = awal?.nilai;
  if (n == null) return [];
  if (SKALA[kini.kunci]) return [{ label: SKALA[kini.kunci].nama, awal: a == null ? '' : `${a}/10`, kini: `${n}/10`, arah: a == null ? '' : arah(a - n) }];
  if (kini.kunci === 'wajah') return GERAK_WAJAH.filter((g) => n[g.key] != null).map((g) => ({ label: g.label, awal: a?.[g.key] == null ? '' : kataWajah(a[g.key]), kini: kataWajah(n[g.key]), arah: a?.[g.key] == null ? '' : arah(bedaWajah(a[g.key], n[g.key])) }));
  const sama = a && samaDx(a.teks, n.teks);
  return [{ label: n.teks, awal: sama ? labelStatus(a.status) : '', kini: labelStatus(n.status), arah: sama ? arah(langkah(n.status) - langkah(a.status)) : '' }];
};
/** Nilai sebelum terapi untuk tiap isian kolom utama, dari SOAP-nya. */
export const nilaiAwal = (utama, record) => nilaiSoap((Array.isArray(utama) ? utama : []).map((x) => ({ ...x, jenis: SKALA[x.kunci] ? 'skala' : x.kunci })), { ukur: record?.objective, aktivitas: record?.plan_data?.aktivitas });

/** Baris gerak wajah dipisah dari Objective, untuk fitur yang menimpa teksnya: { baris, sisa }. Yang tercatat "lemah" ikut utuh. */
export const pisahWajah = (objective) => {
  const t = String(objective || ''), wajah = (b) => { const m = /^\s*(?:[-•]\s*)?([^:]{3,40}?)\s*:/.exec(b); return /^\s*Gerak Otot Wajah\s*:?\s*$/i.test(b) || (!!m && GERAK_WAJAH.some((g) => g.re.test(m[1]))); };
  if (!bacaWajah(t)) return { baris: '', sisa: t };
  const l = t.split('\n');
  return { baris: l.filter(wajah).join('\n'), sisa: l.filter((b) => !wajah(b)).join('\n').replace(/\n{3,}/g, '\n\n').trim() };
};

/**
 * Ukuran utama selain nyeri yang belum terisi di SOAP. sesi, dasar: { ukur, aktivitas }.
 * dasar = SOAP tersimpan yang sedang diedit: yang memang kosong sejak awal tidak ditagih. null = SOAP baru, semuanya wajib.
 */
export const kurangUkuran = (ukuran, sesi, dasar = null) => {
  const ada = (x) => { const isi = nilaiSoap(ukuran, x); return new Set(ukuran.filter((u) => isi.some((i) => kunciUkuran({ ...u, dx: i.dx, kunci: i.kunci, jenis: SKALA[i.kunci] ? 'skala' : i.kunci }) === kunciUkuran(u) && terisiUkuran(u, i.nilai))).map(kunciUkuran)); };
  const kini = ada(sesi), dulu = dasar ? ada(dasar) : null;
  return ukuran.filter((u) => u.kunci !== 'nyeri' && !kini.has(kunciUkuran(u)) && (!dulu || dulu.has(kunciUkuran(u))));
};
/** Nilai terakhir satu ukuran dari rangkaian SOAP terbaru lebih dulu; hasil setelah terapi didahulukan. rangkaian: [{ objective, plan_data, setelah }] */
export const nilaiLalu = (u, rangkaian) => {
  for (const r of rangkaian || []) {
    const s = [r.setelah].flat()[0]?.utama, x = (Array.isArray(s) ? s : []).find((i) => i.kunci === u.kunci && samaDx(i.dx, u.dx));
    const n = x?.nilai ?? nilaiSoap([u], { ukur: r.objective, aktivitas: r.plan_data?.aktivitas })[0]?.nilai ?? null;
    if (n !== null) return { nilai: n, sesudah: !!x };
  }
  return null;
};
/** Awal dan sekarang tiap ukuran utama selain nyeri, untuk PDF dan resume. seri: SOAP terbaru lebih dulu; hari ini harus tercatat. */
export const ringkasUkuran = (labels, seri) => ukuranDari(labels).filter((u) => u.kunci !== 'nyeri').flatMap((u) => {
  const l = [...(seri || [])].reverse().map((r) => nilaiSoap([u], { ukur: r.objective, aktivitas: r.plan_data?.aktivitas })[0]?.nilai ?? null);
  const kini = l.at(-1) ?? null, awal = l.slice(0, -1).find((n) => n !== null) ?? null;
  if (kini === null) return [];
  return [{ u, kini, awal, baris: susunUkuran({ kunci: u.kunci, dx: u.dx, nilai: kini }, awal === null ? null : { nilai: awal }) }];
});
