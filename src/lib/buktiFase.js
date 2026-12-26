// Bukti klinis untuk naik fase setelah operasi: logika murni (tanpa akses database).
// Fase naik karena syaratnya terbukti di Objective hari ini; waktu hanya batas paling cepat. Aplikasi mengusulkan, terapis menetapkan.
// SYARAT disetujui pemilik klinik (26 Des 2026); jangan diubah atau ditambah tanpa persetujuannya. Uji: node scripts/test-bukti-fase.mjs
import { kataEkstensi } from './romEkstensi.js';

// Diketuk di kartu "Syarat ke Fase ...". lulus: pilihan yang memenuhi syarat.
// singkat dan kalimat: sebutannya di dalam kalimat usulan dan Assessment, bila nama lengkapnya membingungkan di sana.
export const PEMERIKSAAN = {
  efusi: { nama: 'Efusi (stroke test)', pilihan: ['Tidak ada', 'Trace', '1+', '2+', '3+'], lulus: ['Tidak ada', 'Trace'] },
  lag: { nama: 'Angkat tungkai lurus', pilihan: ['Tanpa lag', 'Ada lag'], lulus: ['Tanpa lag'] },
  jalan: { nama: 'Cara jalan', pilihan: ['Normal tanpa alat', 'Pincang', 'Pakai alat'], lulus: ['Normal tanpa alat'] },
  bengkak: { nama: 'Bengkak', pilihan: ['Minimal', 'Masih jelas'], lulus: ['Minimal'] },
  nyeriJalan: { nama: 'Nyeri saat jalan', pilihan: ['Tidak ada', 'Ada'], lulus: ['Tidak ada'] },
  alat: { nama: 'Alat bantu jalan', pilihan: ['Tidak pakai', 'Pakai'], lulus: ['Tidak pakai'] },
  trendelenburg: { nama: 'Trendelenburg', pilihan: ['Negatif', 'Positif'], lulus: ['Negatif'] },
  squat: { nama: 'Mini squat satu kaki 30°, 5 kali', pilihan: ['Terkontrol', 'Lutut jatuh ke dalam', 'Belum mampu'], lulus: ['Terkontrol'], singkat: 'mini squat satu kaki' },
  robekan: { nama: 'Robekan kompleks, radial, root, atau horizontal', pilihan: ['Bukan', 'Ya, dokter mengizinkan', 'Ya, belum ada izin'], lulus: ['Bukan', 'Ya, dokter mengizinkan'], singkat: 'jenis robekan meniskus',
    kalimat: { Bukan: 'robekan meniskus tidak kompleks', 'Ya, dokter mengizinkan': 'robekan meniskus kompleks dengan izin dokter', 'Ya, belum ada izin': 'robekan meniskus kompleks belum diizinkan dokter' } },
  goyah: { nama: 'Lutut mengunci atau goyah', pilihan: ['Tidak ada', 'Ada'], lulus: ['Tidak ada'] },
  squat60: { nama: 'Squat satu kaki 60°, 10 kali', pilihan: ['Terkontrol', 'Lutut jatuh ke dalam', 'Belum mampu'], lulus: ['Terkontrol'], singkat: 'squat satu kaki 60°' },
  lompat: { nama: 'Lompat kecil satu kaki, 10 kali', pilihan: ['Tanpa nyeri', 'Nyeri', 'Belum mampu'], lulus: ['Tanpa nyeri'], singkat: 'lompat kecil satu kaki' },
  satuKaki: { nama: 'Berdiri satu kaki 10 detik', pilihan: ['Panggul rata dan badan tegak', 'Panggul turun', 'Badan miring', 'Belum mampu'], lulus: ['Panggul rata dan badan tegak'] },
  abduktor: { nama: 'Kekuatan abduktor (MMT)', pilihan: ['0', '1', '2', '3', '4', '5'], lulus: ['4', '5'], ket: 'Minimal 4.' },
  kursi: { nama: 'Bangun dari kursi 5 kali', pilihan: ['Tanpa bantuan tangan', 'Dibantu tangan', 'Belum mampu'], lulus: ['Tanpa bantuan tangan'] },
  tangga: { nama: 'Naik turun tangga', pilihan: ['Kaki bergantian', 'Satu per satu', 'Belum mampu'], lulus: ['Kaki bergantian'], ket: 'Boleh berpegangan.' },
};
// rom_ext bertanda (romEkstensi.js): 0 lurus, positif kurang lurus, minus hiperekstensi; dua yang bukan kurang lurus dianggap penuh.
// SYARAT[operasi][fase sekarang] = syarat naik ke fase berikutnya. ukur: angka sisi operasi dari Pengukuran, jadi tidak ditanyakan dua kali
// (selisih: paling banyak sekian derajat di bawah sisi sehat; persen: paling sedikit sekian persen sisi sehat). minggu: paling cepat, null = tanpa batas.
// cadangan: dipakai bila alat utamanya tidak ada. Leg extension cenderung melebihkan kekuatan sisi operasi (doi 10.2519/jospt.2017.6651), jadi batasnya lebih ketat.
// tunda: baru diperiksa sejak minggu itu, karena membebani jahitan atau belum menentukan.
const SYARAT = {
  acl_meniscus_repair: {
    1: { minggu: 6, ukur: { rom_ext: { maks: 0 }, rom_flex: { min: 115 } }, cek: ['efusi', 'lag', 'jalan'] },
    2: { minggu: 12, ukur: { rom_ext: { maks: 0 }, rom_flex: { selisih: 10 } }, cek: ['efusi', 'jalan', 'squat', 'robekan'], tunda: ['squat', 'robekan'] },
    3: {
      minggu: 22, ukur: { rom_ext: { maks: 0 }, rom_flex: { persen: 95 }, nprs: { maks: 1 }, quad_strength: { persen: 80, cadangan: { kode: 'leg_extension', persen: 90 } } },
      cek: ['efusi', 'goyah', 'squat60', 'lompat', 'robekan'], tunda: ['quad_strength', 'squat60', 'lompat', 'robekan'],
    },
  },
  tka: {
    1: { minggu: null, ukur: { rom_ext: { maks: 0 }, rom_flex: { min: 110 } }, cek: ['lag', 'jalan', 'bengkak'] },
    2: { minggu: null, ukur: { rom_ext: { maks: 0 }, rom_flex: { min: 120 } }, cek: ['bengkak', 'kursi', 'tangga'] },
  },
  tha: {
    1: { minggu: null, ukur: {}, cek: ['nyeriJalan', 'alat', 'trendelenburg'] },
    2: { minggu: null, ukur: {}, cek: ['nyeriJalan', 'alat', 'satuKaki', 'abduktor', 'kursi', 'tangga'] },
  },
};
// nama di kartu, sebutannya di Pengukuran, dan cara menulis angkanya.
const UKUR = {
  rom_ext: { nama: 'Ekstensi', isian: 'ROM ekstensi' },
  rom_flex: { nama: 'Fleksi', isian: 'ROM fleksi' },
  nprs: { nama: 'Nyeri', isian: 'Nyeri' },
  quad_strength: { nama: 'Kekuatan quadriceps', isian: 'Kekuatan quadriceps' },
};

/** Syarat naik dari fase `dari` ke fase berikutnya untuk satu kode operasi, atau null bila belum disetujui pemilik. */
export const syaratFase = (kode, dari = 1) => SYARAT[kode]?.[dari] || null;
const capai = (min, minggu) => min == null || (minggu != null && minggu >= min);
/** Pengukuran yang diminta untuk naik dari fase `dari` di minggu itu. Yang punya cadangan diminta cadangannya; dinamometer ditambah sendiri oleh klinik yang punya. */
export const kodeUkurFase = (kode, dari = 1, minggu = null) => {
  const s = syaratFase(kode, dari);
  return Object.entries(s?.ukur || {}).filter(([k]) => !s.tunda?.includes(k) || capai(s.minggu, minggu)).map(([k, b]) => b.cadangan?.kode || k);
};

// ── Objective ──
const JUDUL = 'Syarat fase:';
const BLOK = /(?:^|\n)Syarat fase:\n(?:• [^\n]*(?:\n|$))+/;
const rapat = (t) => t.replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n').trimEnd();
/** Nomor baris (mulai 0) milik blok syarat fase, supaya jawabannya tidak terbaca sebagai temuan pemeriksaan biasa. */
export const barisBukti = (objective) => {
  const m = BLOK.exec(objective || '');
  if (!m) return new Set();
  const awal = objective.slice(0, m.index).split('\n').length - (m[0].startsWith('\n') ? 0 : 1);
  return new Set(m[0].trim().split('\n').map((_, i) => awal + i));
};
/** Objective tanpa blok syarat fase; hasilnya milik satu kunjungan, jadi tidak ikut tersalin. */
export const tanpaBukti = (objective) => (BLOK.test(objective || '') ? rapat(objective.replace(BLOK, '\n')) : objective || '');
/** { efusi: '1+', lag: 'Ada lag' } dari Objective. */
export const bacaBukti = (objective) => {
  const blok = BLOK.exec(objective || '')?.[0] || '';
  return Object.fromEntries(Object.entries(PEMERIKSAAN).map(([k, p]) => {
    const isi = blok.split('\n').find((b) => b.startsWith(`• ${p.nama}: `))?.slice(p.nama.length + 4).trim();
    return [k, p.pilihan.includes(isi) ? isi : null];
  }).filter(([, v]) => v));
};
export const tulisBukti = (objective, bukti) => {
  const sisa = tanpaBukti(objective);
  const baris = Object.entries(PEMERIKSAAN).filter(([k]) => bukti[k]).map(([k, p]) => `• ${p.nama}: ${bukti[k]}`);
  return baris.length ? [sisa, `${JUDUL}\n${baris.join('\n')}`].filter(Boolean).join('\n\n') : sisa;
};

// ── Penilaian ──
const angka = (v) => (v === '' || v == null ? NaN : Number(String(v).replace(',', '.')));
const derajat = (n) => `${String(Math.round(n * 10) / 10).replace('.', ',')}°`;
/** Satu baris per syarat: { kunci, nama, jenis: 'ukur' | 'cek', status: 'terpenuhi' | 'belum' | 'kosong', isi, ket, tunda }. nilai: isian Pengukuran hari ini. */
export const nilaiSyarat = (kode, { dari = 1, objective = '', nilai = {}, minggu = null } = {}) => {
  const s = syaratFase(kode, dari);
  if (!s) return [];
  const bukti = bacaBukti(objective);
  return [
    ...Object.entries(s.ukur).map(([k, utama]) => {
      const lengkap = (x) => Number.isFinite(angka(nilai[x]?.operated)) && angka(nilai[x]?.contralateral) > 0;
      const cadangan = utama.cadangan && !lengkap(k) && lengkap(utama.cadangan.kode) ? utama.cadangan : null, b = cadangan || utama, v = nilai[cadangan?.kode || k];
      const n = angka(v?.[k === 'nprs' ? 'single' : 'operated']), sehat = angka(v?.contralateral), banding = b.selisih != null || b.persen != null;
      const ada = Number.isFinite(n) && (!banding || sehat > 0);
      const persen = (n / sehat) * 100;
      const lulus = ada && (b.persen != null ? n * 100 >= b.persen * sehat : banding ? sehat - n <= b.selisih : b.min != null ? n >= b.min : n <= b.maks);
      const isi = !ada ? '' : k === 'rom_ext' ? kataEkstensi(n, '°') : k === 'nprs' ? `${n}/10`
        : k === 'quad_strength' ? `${lulus ? Math.round(persen) : Math.floor(persen)}% sisi sehat${cadangan ? ' (leg extension)' : ''}` : banding ? `${derajat(n)} (sisi sehat ${derajat(sehat)})` : derajat(n);
      const batas = k === 'rom_ext' ? 'Harus lurus.' : k === 'nprs' ? `Paling tinggi ${b.maks}/10.` : b.persen != null ? `Minimal ${b.persen}% sisi sehat.`
        : banding ? `Selisih paling banyak ${derajat(b.selisih)} dari sisi sehat.` : `Minimal ${derajat(b.min)}.`;
      const tunda = !ada && !!s.tunda?.includes(k) && !capai(s.minggu, minggu);
      const ket = tunda ? '' : utama.cadangan && !ada ? `Leg extension minimal ${utama.cadangan.persen}% sisi sehat, bila dokter mengizinkan tes beban. Dengan dinamometer minimal ${utama.persen}%.` : [batas, !ada && `Isi ${UKUR[k].isian}${banding ? ' kedua sisi' : ''} di Pengukuran.`].filter(Boolean).join(' ');
      return { kunci: k, nama: UKUR[k].nama, jenis: 'ukur', tunda, status: !ada ? 'kosong' : lulus ? 'terpenuhi' : 'belum', isi, ket };
    }),
    ...s.cek.map((k) => ({
      kunci: k, nama: PEMERIKSAAN[k].nama, jenis: 'cek', isi: bukti[k] || '', ket: PEMERIKSAAN[k].ket || '',
      tunda: !bukti[k] && !!s.tunda?.includes(k) && !capai(s.minggu, minggu),
      status: !bukti[k] ? 'kosong' : PEMERIKSAAN[k].lulus.includes(bukti[k]) ? 'terpenuhi' : 'belum',
    })),
  ];
};

const sebut = (baris, status) => baris.filter((b) => b.status === status);
const namaKecil = (b) => PEMERIKSAAN[b.kunci]?.singkat || b.nama.charAt(0).toLowerCase() + b.nama.slice(1);
const daftar = (baris) => baris.map((b) => PEMERIKSAAN[b.kunci]?.kalimat?.[b.isi] || (b.isi ? `${namaKecil(b)} ${b.isi.charAt(0).toLowerCase()}${b.isi.slice(1)}` : namaKecil(b))).join(', ');

/** Usulan aplikasi: { kode: 'tahan' | 'tetap' | 'kosong' | 'tunggu' | 'naik', judul, ket }. bahaya: red flag tercatat di Subjective hari ini. */
export const usulanFase = (kode, baris, { dari = 1, minggu = null, bahaya = false } = {}) => {
  const belum = sebut(baris, 'belum'), kosong = sebut(baris, 'kosong').filter((b) => !b.tunda), min = syaratFase(kode, dari)?.minggu ?? null;
  const sisaPeriksa = kosong.length ? `Belum diperiksa: ${daftar(kosong)}.` : '';
  if (bahaya) return { kode: 'tahan', judul: 'Tahan, hubungi dokter', ket: 'Ada red flag di Subjective.' };
  if (belum.length) return { kode: 'tetap', judul: `Tetap di Fase ${dari}`, ket: [`Belum terpenuhi: ${daftar(belum)}.`, sisaPeriksa].filter(Boolean).join(' ') };
  if (kosong.length) return { kode: 'kosong', judul: 'Belum bisa dinilai', ket: sisaPeriksa };
  if (!capai(min, minggu)) return { kode: 'tunggu', judul: `Tunggu minggu ke-${min}`, ket: `${baris.some((b) => b.tunda) ? 'Syarat lainnya' : 'Syaratnya'} sudah terpenuhi, jahitan masih perlu dilindungi.` };
  return { kode: 'naik', judul: `Siap naik ke Fase ${dari + 1}`, ket: 'Semua syarat terpenuhi.' };
};

/** Keputusan terapis berbeda dari usulan, jadi alasannya perlu ditulis. */
export const perluAlasan = (arah, usulan) => arah === 'turun' || (arah === 'naik') !== (usulan?.kode === 'naik');

// ── Assessment: satu baris, sekaligus riwayat keputusan fase per kunjungan ──
const BARIS = /(?:^|\n)\*\*Fase rehabilitasi:\*\*[^\n]*/;
const ALASAN = ' Alasan terapis: ';
export const tanpaFase = (assessment) => (BARIS.test(assessment || '') ? rapat(assessment.replace(BARIS, '')) : assessment || '');
/** { arah: 'tetap' | 'naik' | 'turun', dari, ke, alasan } atau null bila fase belum ditetapkan di SOAP ini. */
export const bacaFase = (assessment) => {
  const b = BARIS.exec(assessment || '')?.[0];
  if (!b) return null;
  const alasan = b.includes(ALASAN) ? b.slice(b.indexOf(ALASAN) + ALASAN.length) : '';
  const pindah = /\*\* (Naik|Turun) dari Fase (\d+) ke Fase (\d+)/.exec(b), tetap = /\*\* Tetap di Fase (\d+)/.exec(b);
  if (pindah) return { arah: pindah[1].toLowerCase(), dari: Number(pindah[2]), ke: Number(pindah[3]), alasan };
  return tetap ? { arah: 'tetap', dari: Number(tetap[1]), ke: Number(tetap[1]), alasan } : null;
};
/** Tulis atau hapus (fase null) baris fase. fase: { arah, dari, ke, alasan }; baris: nilaiSyarat. */
export const tulisFase = (assessment, fase, { minggu = null, baris = [] } = {}) => {
  const sisa = tanpaFase(assessment);
  if (!fase) return sisa;
  const judul = fase.arah === 'tetap' ? `Tetap di Fase ${fase.dari}` : `${fase.arah === 'naik' ? 'Naik' : 'Turun'} dari Fase ${fase.dari} ke Fase ${fase.ke}`;
  const isi = [['Terpenuhi', 'terpenuhi'], ['Belum terpenuhi', 'belum'], ['Belum diperiksa', 'kosong']]
    .map(([nama, s]) => [nama, sebut(baris, s)]).filter(([, x]) => x.length).map(([nama, x]) => ` ${nama}: ${daftar(x)}.`).join('');
  const alasan = String(fase.alasan || '').replace(/\n+/g, ' ');
  return [sisa, `**Fase rehabilitasi:** ${judul}${minggu != null && minggu >= 0 ? `, minggu ke-${minggu}` : ''}.${isi}${alasan ? `${ALASAN}${alasan}` : ''}`].filter(Boolean).join('\n');
};
/** Baris fase dari SOAP ini dipertahankan saat Assessment disusun ulang otomatis. */
export const denganFase = (teks, asal) => {
  const b = BARIS.exec(asal || '')?.[0]?.replace(/^\n/, '');
  return b ? [teks, b].filter(Boolean).join('\n') : teks;
};
