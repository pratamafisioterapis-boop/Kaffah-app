// Temuan pemeriksaan di Objective untuk sesi lanjutan (diagnosa sama).
// Tiap temuan satu baris "- Label : nilai", bentuk yang sama dengan hasil template, jadi catatan lama
// langsung terbaca dan catatan baru terbaca lagi di sesi berikutnya. Teks lain di Objective tidak disentuh.
//   - Fleksi lutut : 110 derajat, nyeri Tidak ada (sebelumnya 95 derajat, nyeri Ada)
//   - Lingkar paha kanan (10 cm di atas patella) : 43 cm, kiri 45 cm, tujuan ukur atrofi (sebelumnya 42 cm)
// "sebelumnya" selalu dihitung dari catatan sesi lalu; bila tidak ada nilai lama, tidak ditulis.

import { barisLingkar, labelLingkar } from './lingkarTungkai.js';
import { barisBukti, tanpaBukti } from './buktiFase.js';
import { bacaKataEkstensi, kataEkstensi, kataUbah, labelEkstensi, ubahEkstensi } from './romEkstensi.js';

const ANGKA = '-?\\d+(?:[.,]\\d+)?';
const SATUAN = 'derajat|°|cm|mm|kg|%|detik|repetisi|kali|m\\/detik|meter|m';
const angka = (s) => Number(String(s).replace(',', '.'));
export const tulisAngka = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kecil = (s) => (/^[A-Z]{2}|^[A-Z]\d/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

// Tanda vital dan skala nyeri punya tempat sendiri, bukan temuan.
const LABEL_VITAL = /^(?:td|tekanan darah|nadi|hr|heart rate|rr|laju napas|respirasi|spo2|saturasi(?: oksigen)?|suhu)\b/i;
const LABEL_NYERI = /^(?:skala nyeri|nprs|nrs|vas)\b/i;
const LABEL_BADAN = /^(?:bb|tb|berat badan|tinggi badan|imt|bmi)\b/i;

const PASANGAN = [ // [baik, buruk]
  ['penuh', 'terbatas'], ['Negatif', 'Positif'], ['Tidak ada', 'Ada'], ['Tidak', 'Ya'], ['normal', 'menurun'],
];
// "Ada" atau "Ya" pada label ini justru baik atau tidak punya arah; tidak ditawarkan sebagai pilihan.
const TANPA_ARAH = /pulsasi|denyut|refleks(?! patologis)|twitch|kontraksi|gerak pasif|ritme|tanpa lag|mandiri|teraba/i;

// Refleks tendon punya empat hasil. Hanya "normal" yang baik; sisanya masih bermasalah.
const REFLEKS = ['normal', 'menurun', 'hilang', 'meningkat'];
const LABEL_REFLEKS = /^refleks\b(?!.*patologis)/i;

const TURUN_BAIK = /tonus|ashworth|\bodi\b|oswestry|\bndi\b|disability|spadi|\bdash\b|womac|\blag\b|\btug\b|timed up|jari-lantai|occiput|memar|bengkak|edema|refill|skoliometer|kifosis|selisih|perbedaan|\bird\b|gatal|intermalleolar|desaturasi|girdle questionnaire|luka/i;
const ARAH_TIDAK_PASTI = /ekstensi (?:lutut|siku|knee|elbow)|panjang|hamstring|popliteal|tilt|q-angle|stump/i;
const LINGKAR = /\blingkar\b/i;
export const adalahLingkar = (t) => t.jenis === 'angka' && t.unit === 'cm' && LINGKAR.test(t.label);

export const TUJUAN = [{ key: 'bengkak', label: 'Bengkak' }, { key: 'atrofi', label: 'Atrofi' }];
// Beda di bawah ini masih wajar karena letak pita ukur.
export const AMBANG_LINGKAR = 1;

export const kunciTemuan = (label) => label.toLowerCase().replace(/\s+/g, ' ').trim();

const NOMOR = new RegExp(`^(${ANGKA})\\s*(${SATUAN})?\\s*(/\\s*5)?$`, 'i');
const SISI_NILAI = new RegExp(`^(kanan|kiri)\\s+(${ANGKA})\\s*(${SATUAN})?$`, 'i');
const rapiUnit = (u) => (u === '°' ? 'derajat' : (u || '').toLowerCase());

const batasDari = (t) => {
  if (t.skala5) return { langkah: 1, min: 0, maks: 5 };
  if (/tonus|ashworth/i.test(t.label)) return { langkah: 1, min: 0, maks: 4 };
  if (t.unit === 'derajat') return { langkah: 5, min: -40, maks: 200 };
  if (t.unit === 'cm') return { langkah: 0.5, min: 0, maks: 200 };
  if (t.unit === '%') return { langkah: 1, min: 0, maks: 100 };
  return { langkah: 1, min: 0, maks: 1000 };
};

const angkaBaru = (label, nilai, unit, lain = {}) => {
  const t = { key: kunciTemuan(label), label, jenis: 'angka', unit: rapiUnit(unit), nilai: angka(nilai), nyeri: null, ...lain };
  return { ...t, ...batasDari(t) };
};

// Satu potong "Label : nilai" menjadi daftar temuan (kosong bila bentuknya tidak dikenal).
const uraikan = (potong, judul) => {
  const m = /^(.{2,110}?)\s*:\s+(.+)$/.exec(potong.replace(/^\s*[-•]\s*/, '').trim());
  if (!m) return [];
  let label = m[1].replace(/\s+/g, ' ').trim();
  if (LABEL_VITAL.test(label) || LABEL_NYERI.test(label) || LABEL_BADAN.test(label) || /^(?:\*\*|update )/i.test(label)) return [];
  const isi = m[2].replace(/\s*\(sebelumnya [^()]*\)\s*$/i, '').replace(/\.$/, '').trim();
  let skala5 = /\(\s*(?:MMT\s*)?0\s*-\s*5\s*\)/i.test(label) || /^MMT\b/i.test(label);
  label = label.replace(/\s*\(\s*(?:MMT\s*)?0\s*-\s*5\s*\)/i, '').trim();
  // Label pendek ("Lengan kiri") baru berarti bersama judul bagiannya.
  if (/kekuatan otot|\bMMT\b/i.test(judul) && !/fleksibilitas/i.test(judul) && !/kekuatan|mmt|oxford|atrofi/i.test(label) && /^\s*\d(?:\s*\/\s*5)?\s*$/.test(isi)) { label = `Kekuatan ${kecil(label)}`; skala5 = true; }
  else if (/^tonus/i.test(judul) && !/tonus/i.test(label)) label = `Tonus ${kecil(label)}`;
  else if (/^lingkar/i.test(judul) && !LINGKAR.test(label)) label = `${judul.replace(/\s*:$/, '')} ${kecil(label)}`;
  else if (/sensasi/i.test(judul) && !/sensasi|refleks|babinski/i.test(label)) label = `Sensasi ${kecil(label)}`;
  label = besar(label);

  const bagian = isi.split(/,\s+/).map((s) => s.trim()).filter(Boolean);
  // "kanan 4, kiri 3" adalah dua temuan.
  const dua = bagian.length === 2 && bagian.map((s) => SISI_NILAI.exec(s));
  if (dua && dua[0] && dua[1] && dua[0][1].toLowerCase() !== dua[1][1].toLowerCase()) {
    return dua.map((d) => angkaBaru(`${label} ${d[1].toLowerCase()}`, d[2], d[3] || dua[1][3], { skala5 }));
  }

  let nyeri = null;
  const sisa = bagian.filter((s) => {
    const n = /^nyeri\s+(ada|tidak ada)\b/i.exec(s);
    if (n) nyeri = n[1].toLowerCase() === 'ada';
    return !n;
  });
  if (!sisa.length) return nyeri === null ? [] : [{ key: kunciTemuan(label), label, jenis: 'nyeri', nilai: null, nyeri }];
  const awal = sisa[0];

  // Ekstensi lutut dan siku ditulis dengan arahnya; kata: true membedakannya dari angka polos di catatan lama.
  const lurus = labelEkstensi(label) ? bacaKataEkstensi(awal) : null;
  if (lurus !== null) return [angkaBaru(label, lurus, 'derajat', { nyeri, kata: true })];

  const titik = /^(.*\bcm)\s+pada titik\s+(.+)$/i.exec(awal);
  if (titik) label = `${label} (${titik[2].trim()})`;
  const no = NOMOR.exec(titik ? titik[1] : awal.replace(/^lingkar\s+/i, '').replace(/\s+dibandingkan sisi sehat$/i, ''));
  if (no && !(no[3] && /positif/i.test(label))) {
    const lain = { nyeri, skala5: skala5 || !!no[3] };
    sisa.slice(1).forEach((s) => {
      const b = SISI_NILAI.exec(s), j = /^tujuan ukur (bengkak|atrofi)$/i.exec(s);
      if (b) lain.banding = { sisi: b[1].toLowerCase(), nilai: angka(b[2]) };
      if (j) lain.tujuan = j[1].toLowerCase();
    });
    if (/^lingkar\s/i.test(awal) && !LINGKAR.test(label)) label = `${label} (lingkar)`;
    return [angkaBaru(label, no[1], no[2], lain)];
  }

  const teks = awal.replace(/^full(?: rom)?$/i, 'penuh');
  const derajat = /^(positif|negatif)\s+pada\s+(\d{1,3})\s*derajat$/i.exec(teks);
  // "menurun pada area wrist": hasil sensasi dengan lokasinya.
  const area = /^(normal|menurun)\s+pada\s+(.{2,80})$/i.exec(teks);
  const nama = (derajat ? derajat[1] : area ? area[1] : teks).toLowerCase();
  const refleks = LABEL_REFLEKS.test(label);
  const pasang = refleks ? (REFLEKS.includes(nama) ? REFLEKS : null) : PASANGAN.find((p) => p.some((x) => x.toLowerCase() === nama));
  if (!pasang || (!refleks && TANPA_ARAH.test(label))) return [];
  return [{
    key: kunciTemuan(label), label, jenis: 'pilih', pasangan: pasang, nyeri,
    nilai: pasang.find((x) => x.toLowerCase() === nama), derajat: derajat ? Number(derajat[2]) : null, ket: sisa.slice(1).join(', '), ...(area ? { area: area[2] } : {}),
  }];
};

const adalahJudul = (baris) => !/^\s*[-•*]/.test(baris) && !/:\s+\S/.test(baris) && baris.trim().length < 70 && !/[.;]$/.test(baris.trim());

/** Semua temuan di teks Objective: [{ key, label, jenis, nilai, ..., baris, tunggal }]. */
export const bacaTemuan = (objective) => {
  const hasil = [], syarat = barisBukti(objective);
  let judul = '';
  String(objective || '').split('\n').forEach((baris, i) => {
    if (!baris.trim() || syarat.has(i)) return;
    if (adalahJudul(baris)) { judul = baris.trim(); return; }
    // Template dua diagnosa digabung menjadi satu baris.
    const daftar = baris.split(/,\s*sedangkan pada diagnosa lainnya\s+/i).flatMap((p) => uraikan(p, judul));
    daftar.forEach((t) => hasil.push({ ...t, baris: i, tunggal: daftar.length === 1 }));
  });
  return hasil;
};

const isiTemuan = (t) => {
  const unit = !t.unit ? '' : t.unit === '%' ? '%' : ` ${t.unit}`;
  const nilai = t.nilai === null || t.nilai === undefined ? ''
    : t.kata ? kataEkstensi(t.nilai)
    : t.jenis === 'angka' ? `${tulisAngka(t.nilai)}${unit}`
      : `${t.nilai}${t.derajat != null && t.nilai === t.pasangan?.[1] ? ` pada ${t.derajat} derajat` : t.area ? ` pada ${t.area}` : ''}`;
  return [
    nilai,
    t.nyeri === true ? 'nyeri Ada' : t.nyeri === false ? 'nyeri Tidak ada' : '',
    t.banding && t.banding.nilai != null ? `${t.banding.sisi} ${tulisAngka(t.banding.nilai)} cm` : '',
    t.tujuan ? `tujuan ukur ${t.tujuan}` : '',
  ].filter(Boolean).join(', ');
};
/** Nilai singkat untuk layar: "95°", "terbatas, nyeri". */
export const ringkasTemuan = (t) => {
  if (!t) return '';
  const u = t.skala5 ? '/5' : t.unit === 'derajat' ? '°' : t.unit === '%' ? '%' : t.unit ? ` ${t.unit}` : '';
  const n = t.nilai === null || t.nilai === undefined ? '' : t.kata ? kataEkstensi(t.nilai, '°') : t.jenis === 'angka' ? `${tulisAngka(t.nilai)}${u}` : `${String(t.nilai).toLowerCase()}${t.derajat != null ? ` (${t.derajat}°)` : t.area ? ` pada ${t.area}` : ''}`;
  return [n, t.nyeri === true ? 'nyeri' : t.nyeri === false && !n ? 'tanpa nyeri' : ''].filter(Boolean).join(', ');
};

export const barisTemuan = (t, lalu) => {
  const isi = isiTemuan(t);
  if (!isi) return '';
  const dulu = lalu ? isiTemuan({ ...lalu, banding: null, tujuan: null }) : '';
  return `- ${t.label}${t.skala5 ? ' (0-5)' : ''} : ${isi}${dulu ? ` (sebelumnya ${dulu})` : ''}`;
};

const DERMATOM = /^\*\*Rasa raba \(dermatom\):\*\*/i;
/** Pasang, ganti, atau hapus (t kosong) satu temuan di Objective. */
export const tulisTemuan = (objective, key, t, lalu) => {
  const baris = String(objective || '').replace(/\s+$/, '').split('\n');
  const baru = t ? barisTemuan(t, lalu) : '';
  const ada = bacaTemuan(objective).find((x) => x.key === key && x.tunggal);
  if (ada) baris.splice(ada.baris, 1, ...(baru ? [baru] : []));
  else if (baru) {
    const d = baris.findIndex((b) => DERMATOM.test(b));
    baris.splice(d < 0 ? baris.length : d, 0, baru);
  }
  return baris.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

/** Penilaian perubahan: { arah: 'baik' | 'buruk' | 'tetap' | 'netral', teks } atau null. */
export const nilaiPerubahan = (t, lalu) => {
  if (!t || !lalu) return null;
  // Dulu angka, sekarang kata (atau sebaliknya): tidak bisa dibandingkan.
  if ((t.jenis === 'angka') !== (lalu.jenis === 'angka')) return null;
  if (t.jenis !== 'angka') {
    // Refleks: hilang lebih buruk dari menurun; ke atau dari "meningkat" tidak punya arah.
    if (t.pasangan === REFLEKS && t.nilai !== lalu.nilai && [t.nilai, lalu.nilai].includes('meningkat') && ![t.nilai, lalu.nilai].includes('normal')) return { arah: 'netral', teks: 'Berubah' };
    const skor = (x) => (x.nilai ? (x.nilai === x.pasangan[0] ? 0 : x.nilai === 'hilang' ? 3 : 2) : 0) + (x.nyeri ? 1 : 0);
    if ((t.nilai && !lalu.nilai) || (t.nyeri !== null && lalu.nyeri === null) || (lalu.nilai && !t.nilai)) return null;
    const d = skor(t) - skor(lalu);
    if (!d && t.derajat != null && lalu.derajat != null && t.derajat !== lalu.derajat) return t.derajat > lalu.derajat ? { arah: 'baik', teks: 'Membaik' } : { arah: 'buruk', teks: 'Memburuk' };
    return d < 0 ? { arah: 'baik', teks: 'Membaik' } : d > 0 ? { arah: 'buruk', teks: 'Memburuk' } : { arah: 'tetap', teks: 'Tetap' };
  }
  if (t.nilai == null || lalu.nilai == null || t.unit !== lalu.unit) return null;
  const d = Math.round((t.nilai - lalu.nilai) * 100) / 100;
  if (adalahLingkar(t)) {
    const selisih = (x) => (x.banding?.nilai != null && x.nilai != null ? tulisAngka(Math.abs(x.banding.nilai - x.nilai)) : null);
    const kini = selisih(t), dulu = selisih({ ...lalu, banding: lalu.banding || null });
    const ekor = kini === null ? '' : ` · selisih dengan ${t.banding.sisi} ${dulu !== null && dulu !== kini ? `${dulu} → ` : ''}${kini} cm`;
    if (Math.abs(d) < AMBANG_LINGKAR) return { arah: 'tetap', teks: `Relatif tetap${ekor}` };
    if (!t.tujuan) return { arah: 'netral', teks: `Pilih tujuan ukur${ekor}` };
    const baik = t.tujuan === 'bengkak' ? d < 0 : d > 0;
    return { arah: baik ? 'baik' : 'buruk', teks: `${baik ? 'Membaik' : 'Memburuk'}${ekor}` };
  }
  if (t.kata || lalu.kata) {
    // Angka polos di catatan lama tidak menyebut arahnya, kecuali 0.
    if (![t, lalu].every((x) => x.kata || x.nilai === 0)) return null;
    const baik = ubahEkstensi(t.nilai, lalu.nilai).better;
    return !d ? { arah: 'tetap', teks: 'Tetap' } : baik === null ? { arah: 'netral', teks: kataUbah(d, '°') } : { arah: baik ? 'baik' : 'buruk', teks: baik ? 'Membaik' : 'Memburuk' };
  }
  if (!d) return { arah: 'tetap', teks: 'Tetap' };
  if (ARAH_TIDAK_PASTI.test(t.label) || (!t.unit && !t.skala5 && !TURUN_BAIK.test(t.label))) return { arah: 'netral', teks: `${d > 0 ? 'Naik' : 'Turun'} ${tulisAngka(Math.abs(d))}${t.unit === 'derajat' ? '°' : t.unit ? ` ${t.unit}` : ''}` };
  const baik = TURUN_BAIK.test(t.label) ? d < 0 : d > 0;
  return { arah: baik ? 'baik' : 'buruk', teks: baik ? 'Membaik' : 'Memburuk' };
};

/** Masih bermasalah di sesi lalu, jadi layak ditawarkan duluan. */
export const masihBermasalah = (t) => (
  labelLingkar(t.label) ? false // punya kartu sendiri (LingkarTungkai.jsx)
    : t.kata ? t.nilai !== 0 || t.nyeri === true
    : t.jenis === 'angka' ? !(t.skala5 && t.nilai >= 5) && !(/tonus/i.test(t.label) && t.nilai === 0)
    : t.nyeri === true || (t.jenis === 'pilih' && t.nilai !== t.pasangan[0])
);

// ── Temuan tanpa angka: spasme, nyeri tekan, bengkak, kesemutan ──
const UPDATE = /(?:^|\n)Update Kondisi:([^\n]*)/i;
const SEBUTAN = {
  spasm: { berkurang: 'berkurang', tetap: 'tetap', meningkat: 'meningkat', kata: 'spasme otot' },
  tenderness: { berkurang: 'berkurang', tetap: 'tetap', meningkat: 'meningkat', kata: 'nyeri tekan' },
  swelling: { berkurang: 'berkurang', tetap: 'tetap', bertambah: 'bertambah', kata: 'bengkak' },
  neuro: { berkurang: 'berkurang', tetap: 'tetap', bertambah: 'bertambah', kata: 'kesemutan/baal' },
};
const NARASI = [
  ['spasm', /^(tidak ditemukan|ditemukan) peningkatan ketegangan pada otot (.+)$/i],
  ['spasm', /^()spasme\s*:\s*(.+)$/i],
  ['tenderness', /^(tidak ditemukan |ditemukan )?nyeri tekan (?:pada|di) (.+)$/i],
  ['swelling', /^(tidak ditemukan|ditemukan) (?:adanya )?(?:pembengkakan|bengkak|efusi|edema)()/i],
  ['neuro', /^(tidak ditemukan|ditemukan|tidak ada|ada)? ?(?:kesemutan|baal|kebas)()/i],
];
const ringkasLokasi = (s) => {
  const sisi = /\((kanan|kiri|bilateral|kanan dan kiri)\)|\b(kanan dan kiri|kanan|kiri|bilateral)\.?$/i.exec(s.trim());
  const nama = s.replace(/,?\s*serta otot-otot.*$/i, '').replace(/,?\s*serta area.*$/i, '').replace(/\((?:kanan|kiri|bilateral|kanan dan kiri)\)/gi, '').replace(/[.()]/g, '').split(/,\s*/).slice(0, 3).join(', ').replace(/^area /i, '').trim();
  const s2 = sisi && (sisi[1] || sisi[2]);
  return nama.length > 80 ? '' : [nama, s2 && !nama.toLowerCase().endsWith(s2.toLowerCase()) && s2.toLowerCase()].filter(Boolean).join(' ');
};
const bacaNarasi = (objective, subjective) => {
  const out = {};
  const pasang = (key, ada, lokasi) => {
    if (!out[key] || (ada && !out[key].ada)) out[key] = { ada, lokasi: lokasi || '' };
    else if (ada && lokasi && !out[key].lokasi) out[key].lokasi = lokasi;
  };
  String(objective || '').split('\n').flatMap((b) => b.split(/,\s*sedangkan pada diagnosa lainnya\s+/i)).forEach((b) => {
    const p = b.replace(/^\s*[-•]\s*/, '').trim();
    NARASI.forEach(([key, re]) => {
      const m = re.exec(p);
      if (m) pasang(key, !/tidak/i.test(m[1] || ''), m[2] && ringkasLokasi(m[2]));
    });
  });
  if (!out.neuro && /(?<!tidak ada |tidak ada keluhan |tanpa )\b(?:kesemutan|baal|kebas)\b/i.test(subjective || '') && !/tidak ada (?:kesemutan|baal|kebas)/i.test(subjective || '')) pasang('neuro', true, '');
  return out;
};

/**
 * Keadaan terakhir pasien selama diagnosa ini, dari catatan terbaru ke terlama. Nilai yang tidak diperiksa di
 * sesi terakhir diambil dari sesi sebelumnya lagi (`usang: true`, tanggalnya ikut).
 * Hasil setelah terapi (`setelah.temuan`) lebih baru dari Objective hari itu, jadi dipakai duluan (`sesudah: true`).
 * @param records SOAP satu rangkaian diagnosa, terbaru dulu: [{ objective, subjective, created_at, setelah }]
 */
export const keadaanLalu = (records) => {
  const temuan = new Map(), kualitatif = {};
  (records || []).forEach((r, i) => {
    const sesudah = (Array.isArray(r.setelah) ? r.setelah[0] : r.setelah)?.temuan;
    [...bacaTemuan(sesudah).map((t) => ({ ...t, sesudah: true })), ...bacaTemuan(r.objective)].forEach(({ baris, tunggal, ...t }) => {
      if (!temuan.has(t.key)) temuan.set(t.key, { ...t, tanggal: r.created_at, usang: i > 0 });
    });
    const upd = (UPDATE.exec(r.objective || '')?.[1] || '').toLowerCase();
    const narasi = bacaNarasi(r.objective, r.subjective);
    Object.entries(SEBUTAN).forEach(([key, s]) => {
      const kini = kualitatif[key] || (kualitatif[key] = { lalu: '', ada: null, lokasi: '' });
      const arah = Object.keys(s).find((k) => k !== 'kata' && upd.includes(`${s.kata} ${s[k]}`));
      if (arah && !kini.lalu) { kini.lalu = arah; if (kini.ada === null) kini.ada = true; }
      if (narasi[key]) {
        if (kini.ada === null) kini.ada = narasi[key].ada;
        if (narasi[key].ada && !kini.lokasi) kini.lokasi = narasi[key].lokasi;
      }
    });
  });
  return { temuan: [...temuan.values()], kualitatif };
};

/** SOAP satu rangkaian diagnosa berjalan, terbaru dulu: mundur sampai SOAP yang dijawab "diagnosa berbeda". */
export const rangkaianBerjalan = (records) => {
  const urut = [...(records || [])].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const batas = urut.findIndex((r) => r.soap_continuation === 'different');
  return batas < 0 ? urut : urut.slice(0, batas + 1);
};

// ── Atrofi yang baru disebut, belum diukur ──
const OTOT_LINGKAR = [
  [/lengan bawah|thenar|hipotenar|tangan|interoseus/i, 'Lengan bawah'],
  [/bahu|deltoid|supraspinatus|infraspinatus|lengan|bisep|trisep/i, 'Lengan atas'],
  [/betis|gastroc|soleus|tibialis/i, 'Betis'],
  [/quadriceps|gluteus|paha|hamstring/i, 'Paha'],
];
/** { lokasi } bila Objective menyebut atrofi (Ditemukan / Ada) tanpa ukuran lingkar atrofi; selain itu null. lokasi '' = tidak disebut. */
export const atrofiBelumDiukur = (objective) => {
  const baris = String(objective || '').split('\n').map((b) => b.replace(/^\s*[-•]\s*/, '').trim())
    .find((b) => /^ditemukan\b[^.]*\batrofi\b/i.test(b) || /^atrofi\b[^:]*:\s*ada\b/i.test(b));
  if (!baris || bacaTemuan(objective).some((t) => t.tujuan === 'atrofi')) return null;
  return { lokasi: OTOT_LINGKAR.find(([re]) => re.test(baris))?.[1] || '' };
};

// ── Tanda vital dan penyalinan ──
const VITAL = /(^|\n)\*\*Vital Sign:\*\*[^\n]*/i;
export const adaVital = (objective) => VITAL.test(objective || '');
const TANYA_TTV = [
  /^\s*(?:- )?Tekanan darah\s*:\s*\(\.+\)\s*\/\s*\(\.+\)\s*(?:mmHg)?\.?\s*$/i,
  /^\s*(?:- )?Nadi\s*:\s*\(\.+\)\s*x\/(?:menit|mnt)\.?\s*$/i,
  /^\s*(?:- )?SpO2\s*:\s*\(\.+\)\s*%\.?\s*$/i,
];
/** Template tanpa tensi, nadi, dan SpO2: di klinik yang mewajibkan TTV, ketiganya diisi sekali di sana. Tes ortostatik (TD duduk/berdiri) tetap. */
export const templateTanpaVital = (template) => {
  const baris = String(template || '').split('\n').filter((l) => !TANYA_TTV.some((re) => re.test(l)));
  return baris.filter((l, i) => !/^\s*Tanda Vital\s*:?\s*$/i.test(l) || /\S\s*:/.test(baris[i + 1] || '')).join('\n').trim();
};
/** Baris tanda vital hari ini di awal Objective; mengganti yang lama. */
export const pasangVital = (objective, isi) => {
  const teks = String(objective || '').replace(VITAL, '').replace(/^\n+/, '').trim();
  return isi ? [`**Vital Sign:** ${isi}`, teks].filter(Boolean).join('\n') : teks;
};

/**
 * Objective kunjungan lalu yang boleh disalin: tanpa nyeri, baris "Update Kondisi", lingkar tungkai, syarat fase, dan tanda vital hari itu.
 * Semuanya milik kunjungan lalu; bila ikut tersalin, terbaca sebagai keadaan hari ini.
 */
export const objectiveSalinan = (objective) => {
  const baris = tanpaBukti(objective).split('\n').filter((b) => {
    const p = b.replace(/^\s*[-•]\s*/, '').replace(/^\*\*/, '').trim();
    if (barisLingkar(b) || /^Update Kondisi:/i.test(p) || /^Vital Signs?\b\s*:?\**\s*:?\s*\S/i.test(p)) return false;
    if (/sedangkan pada diagnosa lainnya/i.test(p)) return true;
    if (LABEL_VITAL.test(p) && /\d/.test(p) && p.length < 160) return false;
    return !(/^(?:skala nyeri|nprs|nrs|sesak|pusing|kesemutan|kedutan|lelah)\b/i.test(p) && /\d{1,2}\)?\s*\/\s*10\b/.test(p));
  });
  // Judul yang isinya habis ikut dibuang.
  return baris.filter((b, i) => {
    if (!/^\s*(?:\*\*)?(?:Tanda Vital|Vital Signs?|Pengukuran)(?:\*\*)?\s*:?\s*$/i.test(b)) return true;
    const lanjut = baris.slice(i + 1).find((x) => x.trim());
    return !!lanjut && (/^\s*[-•]/.test(lanjut) || /\s:\s/.test(lanjut));
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
};
