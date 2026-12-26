// Lingkar tungkai pada kasus lutut: titik nol di tengah patella, lalu naik dan turun tiap 5 cm sampai 15 cm.
// Satu titik satu baris di Objective, bentuk yang sama dengan temuan lain (temuanSoap.js):
//   - Lingkar lutut kanan (tengah patella) : 41 cm, kiri 39 cm, tujuan ukur bengkak (sebelumnya 42,5 cm)
//   - Lingkar paha kiri (10 cm di atas tengah patella, kaki sehat) : 47 cm      <- baru kaki sehatnya yang diukur
// Semua titik opsional. SOP dan aturan menilai: docs/LINGKAR_LUTUT.md. Uji: node scripts/test-lingkar-tungkai.mjs
import { bagianDari } from './bagianDiagnosa.js';
import { kelompokTarget } from './targetDiagnosa.js';

export const TITIK = [15, 10, 5, 0, -5, -10, -15];
export const SISI = ['kanan', 'kiri'];
export const BATAS_LINGKAR = { min: 15, maks: 100 };
export const AMBANG = 1; // beda di bawah ini masih kesalahan ukur
export const AMBANG_BEDA_TERAPIS = 1.7;
export const BETIS_BAHAYA = 3;
export const HARI_UKUR_ULANG = 14;

const bulat = (n) => Math.round(n * 10) / 10;
export const cm = (n) => `${String(Math.round(n * 100) / 100).replace('.', ',')} cm`;
const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const lawan = (sisi) => (sisi === 'kanan' ? 'kiri' : 'kanan');
export const namaBagian = (jarak) => (jarak > 0 ? 'paha' : jarak < 0 ? 'betis' : 'lutut');
export const namaTitik = (jarak) => (jarak ? `${Math.abs(jarak)} cm ${jarak > 0 ? 'atas' : 'bawah'}` : 'Tengah patella');

// ── Baca dan tulis ──
const BARIS = /^\s*(?:[-•]\s*)?Lingkar (?:paha|lutut|betis) (kanan|kiri) \((?:(\d{1,2}) cm di (atas|bawah) )?tengah patella(, kaki sehat)?\)\s*:\s*(\d+(?:[.,]\d+)?) cm(?:,\s*(kanan|kiri) (\d+(?:[.,]\d+)?) cm)?/i;
const DERMATOM = /^\*\*Rasa raba \(dermatom\):\*\*/i;
const angka = (s) => Number(String(s).replace(',', '.'));
export const barisLingkar = (baris) => BARIS.test(baris);
/** Label temuan (tanpa nilainya) milik kartu ini. */
export const labelLingkar = (label) => /^Lingkar (?:paha|lutut|betis) (?:kanan|kiri) \([^)]*tengah patella[^)]*\)$/i.test(String(label || '').trim());

/** { sisi: 'kanan' | 'kiri' | 'keduanya' | null (kaki yang dirawat), nilai: { [jarak]: { kanan, kiri } } } */
export const bacaLingkar = (teks) => {
  const nilai = {}, dirawat = new Set(), sehat = new Set();
  String(teks || '').split('\n').forEach((b) => {
    const m = BARIS.exec(b);
    if (!m) return;
    const jarak = m[2] ? Number(m[2]) * (m[3].toLowerCase() === 'atas' ? 1 : -1) : 0, s = m[1].toLowerCase();
    if (!TITIK.includes(jarak)) return;
    (m[4] ? sehat : dirawat).add(s);
    nilai[jarak] = { ...nilai[jarak], [s]: angka(m[5]), ...(m[6] ? { [m[6].toLowerCase()]: angka(m[7]) } : {}) };
  });
  const sisi = dirawat.size === 2 ? 'keduanya' : dirawat.size ? [...dirawat][0] : sehat.size === 1 ? lawan([...sehat][0]) : null;
  return { sisi, nilai };
};
export const adaLingkar = (teks) => String(teks || '').split('\n').some(barisLingkar);
/** { baris, sisa }: baris lingkar berdiri sendiri di Objective, seperti nyeri dan rasa raba. */
export const pisahLingkar = (objective) => {
  const baris = [], sisa = [];
  String(objective || '').split('\n').forEach((b) => (barisLingkar(b) ? baris : sisa).push(b));
  return baris.length ? { baris: baris.join('\n'), sisa: sisa.join('\n').replace(/\n{3,}/g, '\n\n').trim() } : { baris: '', sisa: String(objective || '') };
};

/** Selisih kaki dirawat dengan kaki sehat; positif = lebih besar. null bila salah satunya kosong. */
export const selisih = (x) => (x?.nilai == null || x?.sehat == null ? null : bulat(x.nilai - x.sehat));
const tujuanDari = (jarak, kini, lalu) => {
  const s = [kini, lalu].find((x) => x != null && Math.abs(x) >= AMBANG);
  return s != null ? (s > 0 ? 'bengkak' : 'atrofi') : Math.abs(jarak) >= 10 ? 'atrofi' : 'bengkak';
};

const label = (jarak, sisi, sehat) => `Lingkar ${namaBagian(jarak)} ${sisi} (${jarak ? `${Math.abs(jarak)} cm di ${jarak > 0 ? 'atas' : 'bawah'} ` : ''}tengah patella${sehat ? ', kaki sehat' : ''})`;
/**
 * Ganti semua baris lingkar di Objective. sisi: kaki yang dirawat. lalu: titikTerakhir() dari sesi sebelumnya.
 * Angka kaki sehat yang tidak diukur hari ini tidak ditulis.
 */
export const tulisLingkar = (objective, { sisi, nilai }, lalu = {}) => {
  const baris = TITIK.flatMap((j) => {
    const v = nilai[j] || {};
    return (sisi === 'keduanya' ? SISI : [sisi]).flatMap((s) => {
      const l = lalu[s]?.[j], dua = sisi === 'keduanya', sehat = dua ? null : v[lawan(s)] ?? null;
      if (v[s] == null) return sehat == null ? [] : [`- ${label(j, lawan(s), true)} : ${cm(sehat)}`];
      const tujuan = tujuanDari(j, selisih({ nilai: v[s], sehat: sehat ?? l?.sehat }), selisih(l));
      return [`- ${label(j, s)} : ${cm(v[s])}${sehat == null ? '' : `, ${lawan(s)} ${cm(sehat)}`}, tujuan ukur ${tujuan}${l ? ` (sebelumnya ${cm(l.nilai)})` : ''}`];
    });
  });
  const lain = pisahLingkar(objective).sisa.replace(/\s+$/, '').split('\n'), d = lain.findIndex((b) => DERMATOM.test(b));
  lain.splice(d < 0 ? lain.length : d, 0, ...baris);
  return lain.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

// ── Menilai ──
/** 'seimbang' | 'besar' | 'kecil' | 'awas' (betis, curiga DVT), atau null bila belum bisa dibandingkan. */
export const keadaan = (jarak, s) => (s == null ? null : Math.abs(s) < AMBANG ? 'seimbang' : jarak < 0 && s >= BETIS_BAHAYA ? 'awas' : s > 0 ? 'besar' : 'kecil');
/** Kalimat untuk terapis. */
export const artiTitik = (jarak, s) => (s == null ? 'Kaki sehat belum diukur' : Math.abs(s) < AMBANG ? 'Seimbang dengan kaki sehat' : s > 0 ? `Bengkak, lebih besar ${cm(s)}` : jarak ? `Otot mengecil ${cm(-s)}` : `Lebih kecil ${cm(-s)}`);

/**
 * Perubahan satu titik terhadap ukuran sebelumnya: { arah: 'baik' | 'buruk' | 'tetap' | 'netral', teks } atau null.
 * Yang dibandingkan selisihnya dengan kaki sehat. Tanpa kaki sehat (kedua lutut sakit) hanya disebut naik atau turun.
 */
export const perubahan = (jarak, kini, lalu, ambang = AMBANG) => {
  if (kini?.nilai == null || lalu?.nilai == null) return null;
  const sehat = kini.sehat ?? lalu.sehat ?? null;
  const a = selisih({ nilai: kini.nilai, sehat }), b = selisih({ nilai: lalu.nilai, sehat: lalu.sehat ?? sehat });
  const d = a == null || b == null ? bulat(kini.nilai - lalu.nilai) : bulat(a - b);
  if (Math.abs(d) < ambang) return { arah: 'tetap', teks: 'Tetap' };
  if (a == null || b == null) return { arah: 'netral', teks: `${d > 0 ? 'Naik' : 'Turun'} ${cm(Math.abs(d))}` };
  // Dari bengkak langsung menjadi lebih kecil (atau sebaliknya) bukan membaik dan bukan memburuk.
  if (Math.abs(a) >= AMBANG && Math.abs(b) >= AMBANG && a > 0 !== b > 0) return { arah: 'netral', teks: a > 0 ? 'Kini bengkak' : 'Bengkak hilang, kini lebih kecil' };
  const baik = tujuanDari(jarak, a, b) === 'bengkak' ? d < 0 : d > 0;
  return baik ? { arah: 'baik', teks: 'Membaik' } : { arah: 'buruk', teks: 'Memburuk' };
};

// ── Riwayat ──
/** Gambar tungkai kanan 176 x 350, 10 satuan = 1 cm: letak garis ukur dan tepi kiri-kanan kaki di tiap titik. */
export const GAMBAR = { lebar: 176, tinggi: 350, y: (jarak) => 175 - jarak * 10, tepi: { 15: [7, 168], 10: [20, 159], 5: [32, 156], 0: [39, 153], '-5': [35, 137], '-10': [27, 142], '-15': [26, 144] } };

const waktu = (r) => new Date(r.created_at || r.tanggal).getTime();
const urutLama = (rows) => [...(rows || [])].sort((a, b) => waktu(a) - waktu(b));
/**
 * Semua ukuran tiap titik, terlama dulu: { kanan: { [jarak]: [{ nilai, sehat, tanggal, oleh, no }] }, kiri: {...} }.
 * rows: [{ objective, created_at, created_by }]. Kaki sehat yang tidak diukur lagi memakai ukuran terakhirnya.
 */
export const deretLingkar = (rows) => {
  const out = {}, sehat = {};
  urutLama(rows).forEach((r, no) => {
    const { sisi, nilai } = bacaLingkar(r.objective);
    if (!sisi) return;
    Object.entries(nilai).forEach(([j, v]) => (sisi === 'keduanya' ? SISI : [sisi]).forEach((s) => {
      const k = `${s}${j}`;
      if (sisi === 'keduanya') delete sehat[k]; else if (v[lawan(s)] != null) sehat[k] = v[lawan(s)];
      if (v[s] == null) return;
      ((out[s] ||= {})[j] ||= []).push({ nilai: v[s], sehat: sehat[k] ?? null, tanggal: r.created_at || r.tanggal, oleh: r.created_by || null, no });
    }));
  });
  return out;
};
/** Ukuran terakhir tiap titik: { kanan: { [jarak]: { nilai, sehat, tanggal, oleh } } }. */
export const titikTerakhir = (rows) => Object.fromEntries(Object.entries(deretLingkar(rows)).map(([s, t]) => [s, Object.fromEntries(Object.entries(t).map(([j, d]) => [j, d.at(-1)]))]));

/** Sesi yang mengukur kaki dirawat, terbaru dulu. */
const sesiDiukur = (rows) => urutLama(rows).reverse().filter((r) => { const { sisi, nilai } = bacaLingkar(r.objective); return sisi && Object.values(nilai).some((v) => (sisi === 'keduanya' ? SISI : [sisi]).some((s) => v[s] != null)); });
/**
 * Pengingat di sesi lanjutan, tidak pernah menahan simpan: { jenis: 'belum' } atau { jenis: 'ulang', hari }, null = tidak perlu.
 * Berhenti mengingatkan bila dua pengukuran terakhir (minimal tiga titik) sudah seimbang semua.
 */
export const pengingatLingkar = (rows, kini = Date.now()) => {
  if (!rows?.length) return null;
  const ukur = sesiDiukur(rows);
  if (!ukur.length) return { jenis: 'belum' };
  const seimbang = (r) => { const { sisi, nilai } = bacaLingkar(r.objective), t = Object.entries(nilai); return sisi !== 'keduanya' && t.length >= 3 && t.every(([j, v]) => keadaan(Number(j), selisih({ nilai: v[sisi], sehat: v[lawan(sisi)] })) === 'seimbang'); };
  if (ukur.length > 1 && ukur.slice(0, 2).every(seimbang)) return null;
  const hari = Math.floor((new Date(kini).getTime() - waktu(ukur[0])) / 86400000);
  return hari >= HARI_UKUR_ULANG ? { jenis: 'ulang', hari } : null;
};

// ── Kasus lutut ──
const KELOMPOK_LUTUT = new Set(['lutut-oa', 'lutut-depan', 'lutut-tendon', 'lutut-meniskus', 'lutut-ligamen', 'lutut-samping', 'bentuk-lutut', 'op-acl', 'op-meniskus', 'op-lutut-ganti']);
const DIAGNOSA_LUTUT = new Set(['fracture patella']); // kelompok targetnya mencakup patah tulang di luar lutut
const BAGIAN_LUTUT = new Set(['lutut', 'patella', 'eminensia-tibia', 'tuberositas-tibia']);
/** Apakah salah satu diagnosa ini kasus lutut. region: medical_records.diagnosis_region; regio: postop_episodes.region. */
export const kasusLutut = (labels, region = null, regio = null) => regio === 'knee' || (labels || []).some((l) => (
  bagianDari(region, l).some((x) => BAGIAN_LUTUT.has(x.bagian)) || DIAGNOSA_LUTUT.has(String(l || '').trim().toLowerCase()) || KELOMPOK_LUTUT.has(kelompokTarget(l)?.kelompok?.id)));

// ── Pasca operasi ──
// Titik yang juga dicatat sebagai pengukuran episode, supaya grafik dan syarat naik fase tetap jalan.
export const KODE_POSTOP = { swelling_girth: 0, thigh_girth: 10, calf_girth: -10 };
/** Isian pengukuran pasca operasi ditambah titik lingkar dari Objective. sisiOperasi dari Data operasi; kosong = kaki yang dirawat. */
export const gabungUkurPostop = (values, objective, sisiOperasi = null) => {
  const { sisi: dirawat, nilai } = bacaLingkar(objective), sisi = sisiOperasi || dirawat;
  if (!sisi || sisi === 'keduanya') return values;
  const out = { ...values };
  Object.entries(KODE_POSTOP).forEach(([kode, j]) => { if (nilai[j]?.[sisi] != null) out[kode] = { operated: nilai[j][sisi], contralateral: nilai[j][lawan(sisi)] ?? '' }; });
  return out;
};

// ── Untuk pasien (portal dan PDF) dan ringkasan ──
// Lutut, paha, dan betis masing-masing diwakili satu titik: yang berbahaya dulu, lalu yang paling lazim.
const WAKIL = [['Lutut', [0]], ['Paha', [10, 15, 5]], ['Betis', [-10, -15, -5]]];
const judulPasien = (jarak, s, ubah, sAwal) => {
  if (ubah?.arah === 'baik') return (sAwal ?? s) > 0 ? 'bengkak berkurang' : 'ukuran bertambah';
  if (ubah?.arah === 'buruk') return s > 0 ? 'lebih bengkak' : 'ukuran berkurang';
  if (s == null) return ubah?.arah === 'netral' ? ubah.teks.toLowerCase() : 'ukuran tercatat';
  return { seimbang: 'seimbang', besar: 'bengkak', awas: 'perlu diperhatikan', kecil: 'belum seimbang' }[keadaan(jarak, s)];
};
const kalimatPasien = (zona, kaki) => {
  const { s, sAwal, awal, kini, ubah } = zona, sehat = `kaki ${lawan(kaki)}`;
  const banding = (n) => (Math.abs(n) < AMBANG ? `seukuran ${sehat}` : `${cm(Math.abs(n))} lebih ${n > 0 ? 'besar' : 'kecil'} dari ${sehat}`);
  if (s == null) return awal ? `Awalnya ${cm(awal.nilai)}, sekarang ${cm(kini.nilai)}.` : `${cm(kini.nilai)}.`;
  if (!awal || ubah?.arah === 'tetap' || sAwal == null) return `${besar(banding(s))}.`;
  return `Awalnya ${banding(sAwal)}, sekarang ${Math.abs(s) >= AMBANG && Math.abs(sAwal) >= AMBANG && s > 0 === sAwal > 0 ? cm(Math.abs(s)) : banding(s)}.`;
};

/**
 * Ringkasan per kaki yang dirawat: [{ sisi, dua, diukur, titik: [{ jarak, nama, awal, kini, ubah }], zona: [{ nama, jarak, s, sAwal, judul, kalimat, ... }], judul, ket }].
 * awal null bila titik itu baru sekali diukur. hanyaTerakhir: hanya titik yang diukur di baris terbaru (PDF).
 */
export const susunLingkar = (rows, { hanyaTerakhir = false } = {}) => {
  const semua = deretLingkar(rows), akhir = (rows || []).length - 1, dua = SISI.every((s) => semua[s]);
  return SISI.filter((s) => semua[s]).flatMap((sisi) => {
    const titik = TITIK.filter((j) => semua[sisi][j] && (!hanyaTerakhir || semua[sisi][j].at(-1).no === akhir)).map((jarak) => {
      const d = semua[sisi][jarak], awal = d.length > 1 ? d[0] : null, kini = d.at(-1);
      const s = selisih(kini), sAwal = awal && selisih({ nilai: awal.nilai, sehat: awal.sehat ?? kini.sehat });
      return { jarak, nama: namaTitik(jarak), awal, kini, s, sAwal, ubah: perubahan(jarak, kini, awal), keadaan: keadaan(jarak, s) };
    });
    if (!titik.length) return [];
    const zona = WAKIL.flatMap(([nama, urutan]) => {
      const ada = urutan.map((j) => titik.find((t) => t.jarak === j)).filter(Boolean), t = ada.find((x) => x.keadaan === 'awas') || ada[0];
      return t ? [{ ...t, nama, titik: t.nama, judul: judulPasien(t.jarak, t.s, t.ubah, t.sAwal), kalimat: kalimatPasien(t, sisi) }] : [];
    });
    const awas = zona.find((z) => z.keadaan === 'awas'), z = zona.find((x) => x.ubah?.arah === 'baik' && x.keadaan !== 'awas') || zona[0];
    const judul = awas ? `Betis ${sisi} lebih besar ${cm(awas.s)}` : z.ubah?.arah === 'baik' && z.sAwal > 0 ? `Bengkak ${z.nama.toLowerCase()} turun ${cm(bulat(z.sAwal - z.s))}`
      : z.ubah?.arah === 'baik' ? `${z.nama} bertambah ${cm(bulat(z.s - z.sAwal))}`
        : z.s == null ? `Ukuran kaki ${sisi}` : z.keadaan === 'seimbang' ? `${z.nama} seukuran kaki ${lawan(sisi)}` : `${z.nama} lebih ${z.s > 0 ? 'besar' : 'kecil'} ${cm(Math.abs(z.s))}`;
    const ket = awas ? 'Ikuti arahan terapis Anda' : z.ubah?.arah === 'baik' ? 'Dibanding ukuran pertama' : z.s == null ? '' : `Dibanding kaki ${lawan(sisi)}`;
    return [{ sisi, dua, tanggal: titik.reduce((a, t) => (new Date(t.kini.tanggal) > new Date(a) ? t.kini.tanggal : a), titik[0].kini.tanggal), titik, zona, judul, ket }];
  });
};
