// Pengecekan isi SOAP sebelum disimpan (klinik Kaffah). Polanya diambil dari 2.710 SOAP Kaffah, 7 Mei - 25 Des 2026.
//   tingkat 'tolak' : pasti salah atau belum ada isinya, SOAP tidak bisa disimpan.
//   tingkat 'cek'   : janggal tapi bisa benar, terapis membetulkan atau menulis alasannya.
// Setiap temuan menyebut kolom, kutipan yang salah, dan apa yang harus dilakukan. Tidak pernah mengusulkan nilai klinis.
// Aturan baru wajib diuji ke SOAP lama dulu: node scripts/test-cek-soap.mjs

const huruf = (t) => (String(t || '').match(/\p{L}/gu) || []).length;
const satuSpasi = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const polos = (t) => satuSpasi(String(t || '').toLowerCase().replace(/[^\p{L}\d]+/gu, ' '));
const kutip = (t, n = 80) => { const s = satuSpasi(t); return s.length > n ? `${s.slice(0, n).trimEnd()}…` : s; };

// Baris yang ditulis tombol, bukan cerita atau pemeriksaan terapis.
const BARIS_SKOR = /^\s*(?:[-•]\s*)?\**\s*(?:skala nyeri(?: *\((?:nrs|nprs|vas)\))?|nprs|nrs|vas)\s*:?\**\s*[:=]?\s*\(?\s*\d{0,2}\s*\)?\s*(?:\/\s*10)?\s*\.?\s*$/i;
const BARIS_SKRINING = /^\s*\**\s*Skrining red flag\s*:/i;
const BARIS_VITAL = /^\s*(?:[-•]\s*)?\**\s*(?:Vital Signs?|Tanda Vital|TTV|TD|Tekanan darah|Nadi|RR|SpO2|Suhu|BB|TB)\b/i;
const isiPokok = (teks, re) => String(teks || '').split('\n').filter((b) => b.trim() && !re.some((r) => r.test(b))).join('\n').trim();

const recovery = (t) => /^\W*(?:sesi )?recovery(?: treatment)?\W*$/i.test(t); // sesi pemulihan memang singkat

export const NAMA_KOLOM = { subjective: 'Subjective', objective: 'Objective', assessment: 'Assessment', plan: 'Plan' };
const KOLOM = Object.keys(NAMA_KOLOM);

// 1. Isian asal: "tes", "-", "p", "aaa".
const asal = (t) => {
  const s = String(t).trim(), h = s.toLowerCase().replace(/[^\p{L}\d]/gu, '');
  return !h || /^t+e+s+t*$/.test(h) || /^(\p{L}|\d)\1*$/u.test(h) || /^(?:asdf\w*|qwer\w*|opp|crs|xxx+)$/.test(h);
};

// 2. Kalimat bolong: kata sambung atau judul yang isiannya tidak ada.
export const LUBANG = [
  [/\bke arah\s*(?=[.,;\n]|$)/i, 'arahnya'],
  [/\bbekerja sebagai\s+(?:dengan|dan)\b|\bbekerja sebagai\s*(?=[.,;\n]|$)/i, 'pekerjaannya'],
  [/\b(?:berkurang|bertambah)(?: saat)? dan terutama terasa\b/i, 'kapan berkurang atau bertambahnya'],
  [/\b(?:berupa|dengan hasil)\s*(?=[.,;\n]|$)|\bberupa\s+dengan hasil\b/i, 'jenis atau hasilnya'],
  [/\bdengan kondisi rumah\s*(?=[.,;\n]|$)/i, 'kondisi rumahnya'],
  [/(?:^|\n)\s*[-•]\s*nyeri (?:tidak )?ada\s*(?=\n|$)/i, 'nama gerakannya'],
  [/\b(?:berupa|posisi|dan|selama|sekitar) per hari\b/i, 'jumlah per harinya'],
  [/\bpada area\s*(?=[.;\n]|$)/i, 'nama areanya'],
  [/\bdengan warna dan jumlah\b/i, 'warna dan jumlahnya'],
  [/\bpada dan sejak\b/i, 'tanggalnya'],
  [/\bpada otot\s+yang dirasakan\b/i, 'nama ototnya'],
  [/\bpada otot\s+\d+\b/i, 'nama ototnya'],
  [/\b(?:C|T|Th|L|S)\s*\.{2,}/, 'segmennya'],
  [/\(\s*(?:[\p{L} ]{0,20})\.{3,}\s*\)|\.{4,}|…{2,}|_{3,}/u, 'isiannya'],
];

// Kata sambung yang isiannya kosong dibuang bersama sambungannya. Tidak menambah atau mengubah nilai apa pun.
const AKHIR = '(?=\\s*(?:[.,;]|\\n|$))';
const RAPIKAN = [
  [/(^|\n)(\s*[-•]\s*)nyeri tidak ada\s*(?=\n|$)/gi, '$1$2Gerak sendi : nyeri Tidak ada'], // label dari template, sendinya tidak dipilih
  [/\s*\(\s*[\p{L} ]{0,20}\.{3,}\s*\)/giu, ''],
  [/\bbekerja sebagai(?=\s+(?:dengan|dan)\b|\s*(?:[.,;]|\n|$))/gi, 'bekerja'],
  [/,\s*(?:berkurang|bertambah)(?: saat)? dan terutama terasa\b/gi, ', dan terutama terasa'],
  [/\b(?:berkurang|bertambah)(?: saat)? dan terutama terasa\b/gi, 'terutama terasa'],
  [/\s+(?:berupa|sebagai|sebanyak|oleh|adalah|ke arah|sekitar|seperti|pada|selama)(?=\s+(?:dengan|dan|serta|per hari|selama)\b)/gi, ''],
  [/\bwarna dan jumlah(?=\s+[^\s.,;])/gi, 'jumlah'],
  [new RegExp(`(\\bwarna [^.,;\\n]+?) dan jumlah${AKHIR}`, 'gi'), '$1'],
  [/\s+(?:dengan )?posisi per hari\b/gi, ''],
  [/\s+per hari(?<=\b(?:berulang|berupa|dan|selama|sekitar) per hari)/gi, ''],
  [new RegExp(`\\s+dengan (?:kondisi rumah|hasil|warna dan jumlah|banyak|jumlah|posisi)${AKHIR}`, 'gi'), ''],
  [new RegExp(`\\s+(?:berupa|sebanyak|ke arah|pada area|di area|secara|seperti|sekitar|selama|sejak|pada|oleh|saat|dengan|di|ke)${AKHIR}`, 'gi'), ''],
];
/** Membuang kata sambung yang menggantung dari hasil template atau salinan SOAP lama. */
export const rapikanLubang = (teks) => {
  let t = String(teks || ''), dulu;
  let putaran = 0;
  do { dulu = t; RAPIKAN.forEach(([re, ganti]) => { t = t.replace(re, ganti); }); putaran += 1; } while (t !== dulu && putaran < 5);
  return t.replace(/[^\S\n]+([.,;])/g, '$1').replace(/,\s*\./g, '.');
};

/** Untuk pilihan template yang segmennya masih titik-titik ("L....", "prosesus spinosus C.."): jadi daftar segmen yang bisa dipilih. */
const SEGMEN = { L: 5, C: 7, T: 12, Th: 12 };
export const isiSegmen = (template) => String(template || '')
  .replace(/\(([^()\n]*\b(?:Th|L|C|T)\s*\.{2,}[^()\n]*)\)/g, (_, isi) => `(${isi.split('/').flatMap((o) => {
    const m = /^(.*?)\b(Th|L|C|T)\s*\.{2,}\s*$/.exec(o);
    return m ? Array.from({ length: SEGMEN[m[2]] }, (__, i) => `${m[2]}${i + 1}`) : [o];
  }).join('/')})`)
  .replace(/\s+(?:Th|L|C|T)\s*\.{2,}(?=\s*:)/g, '');


// 3. Angka yang tidak mungkin.
const angkaMustahil = (teks) => {
  const out = [];
  String(teks || '').split('\n').forEach((b) => {
    let m = /\bMMT\b[^\d\n]{0,25}(\d{1,3})(?!\s*[-–\d])/i.exec(b);
    if (m && Number(m[1]) > 5) out.push([m[0], 'Nilai MMT paling besar 5.']);
    m = /\(\s*0\s*-\s*5\s*\)\s*:\s*(\d{1,3})\b/.exec(b);
    if (m && Number(m[1]) > 5) out.push([b, 'Kekuatan otot paling besar 5.']);
    const skala = /(?:nyeri|NPRS|NRS|VAS)[^\d\n]{0,30}(\d{1,3})\s*\)?\s*\/\s*10\b/gi;
    while ((m = skala.exec(b))) if (Number(m[1]) > 10) out.push([m[0], 'Skala nyeri paling besar 10.']);
    m = /\bSpO2\b[^\d\n]{0,18}(\d{2,3})/i.exec(b);
    if (m && Number(m[1]) > 100) out.push([m[0], 'SpO2 paling besar 100%.']);
    m = /\b(?:TD|Tekanan darah)\b[^\d\n]{0,12}(\d{2,3})\s*\/\s*(\d{2,3})/i.exec(b);
    if (m && Number(m[1]) <= Number(m[2])) out.push([m[0], 'Angka atas tekanan darah harus lebih besar dari angka bawah.']);
    m = /:\s*(-?\d{2,4})\s*(?:derajat|°)/i.exec(b);
    if (m && Math.abs(Number(m[1])) > 200) out.push([b, 'Sudut gerak sendi tidak mungkin lebih dari 200 derajat.']);
  });
  return out;
};

// 4. Nyeri hari ini di Subjective dan Objective.
const nyeriS = (s) => { const m = /Skala Nyeri(?: *\((?:NRS|NPRS|VAS)\))?\s*:?\**\s*:?\s*(\d{1,2})\s*\/\s*10/i.exec(s || ''); return m ? Number(m[1]) : null; };
const PROGRES = /nyeri sekarang *(\d{1,2})\/10(?: *\((turun dari|naik dari|tetap) (\d{1,2})\/10\))?/i;
const nyeriO = (o) => {
  const t = String(o || ''), out = [];
  const re = /(?:NPRS|NRS)(?:\s*\(?\s*0\s*-\s*10\s*)?\)?\**\s*:?\**\s*\(?\s*(\d{1,2})\s*\)?\s*\/\s*10/gi;
  let m; while ((m = re.exec(t))) if (!/^\s*(?:saat|ketika|waktu|\()/i.test(t.slice(re.lastIndex))) out.push(Number(m[1])); // "8/10 saat aktivitas" boleh berbeda
  const p = PROGRES.exec(t);
  return { kini: p ? Number(p[1]) : null, baris: out, arah: p?.[2]?.toLowerCase() || null, dulu: p?.[3] ? Number(p[3]) : null, teks: p?.[0] || '' };
};

// 5. Sisi. "dominan tangan kanan" bukan sisi keluhan.
const sisi = (t) => {
  const s = String(t || '').replace(/dominan[^.\n]*/gi, '').replace(/sisi sehat[^.\n]*/gi, '');
  if (/kedua|bilateral|kanan (?:dan|maupun|\/|&) ?kiri|kiri (?:dan|maupun|\/|&) ?kanan/i.test(s)) return null;
  const kanan = /\b(?:kanan|dextra)\b/i.test(s), kiri = /\b(?:kiri|sinistra)\b/i.test(s);
  return kanan === kiri ? null : kanan ? 'kanan' : 'kiri';
};

const vitalDari = (o) => {
  const td = /\b(?:TD|Tekanan darah)\b[^\d\n]{0,12}(\d{2,3})\s*\/\s*(\d{2,3})/i.exec(o || '');
  const nd = /\bNadi\b[^\d\n]{0,12}(\d{2,3})/i.exec(o || ''), sp = /\bSpO2\b[^\d\n]{0,18}(\d{2,3})/i.exec(o || '');
  return { sistolik: td && Number(td[1]), diastolik: td && Number(td[2]), nadi: nd && Number(nd[1]), spo2: sp && Number(sp[1]) };
};

/**
 * @param soap  { subjective, objective, assessment, plan }
 * @param konteks { labels: nama diagnosa, lalu: SOAP sesi sebelumnya atau null, vital: TTV admin hari ini { sistolik, diastolik, nadi, spo2 } atau null }
 * @returns [{ kode, tingkat: 'tolak' | 'cek', kolom, kutipan, pesan }]
 */
export const cekSoap = (soap, { labels = [], lalu = null, vital = null } = {}) => {
  const hasil = [];
  const tambah = (tingkat, kode, kolom, kutipan, pesan) => hasil.push({ kode, tingkat, kolom, kutipan: kutip(kutipan), pesan });
  const S = String(soap.subjective || ''), O = String(soap.objective || ''), A = String(soap.assessment || ''), P = String(soap.plan || '');

  KOLOM.forEach((k) => { if (asal(soap[k] || '')) tambah('tolak', 'asal', k, soap[k], `${NAMA_KOLOM[k]} belum ada isinya.`); });
  const kosong = (k) => hasil.some((h) => h.kolom === k && h.kode === 'asal');

  const nama = new Set([...labels, ...A.split('\n')].map(polos).filter(Boolean));
  const hanyaNama = (t) => { const b = t.split('\n').map(polos).filter(Boolean); return b.length > 0 && b.every((x) => nama.has(x)); };
  if (!kosong('subjective')) {
    const pokok = isiPokok(S, [BARIS_SKOR, BARIS_SKRINING]);
    if (huruf(pokok) < 3) tambah('tolak', 's_skor', 'subjective', S, 'Baru ada skala nyeri. Tulis keluhan pasien.');
    else if (hanyaNama(pokok)) tambah(recovery(pokok) ? 'cek' : 'tolak', 's_nama', 'subjective', pokok, 'Baru nama diagnosa. Tulis keluhan pasien.');
  }
  if (!kosong('objective')) {
    const pokok = isiPokok(O, [BARIS_SKOR, BARIS_VITAL]);
    if (huruf(pokok) < 3) tambah('tolak', 'o_skor', 'objective', O, 'Baru tanda vital atau skala nyeri. Tulis hasil pemeriksaan.');
    else if (hanyaNama(pokok)) tambah(recovery(pokok) ? 'cek' : 'tolak', 'o_nama', 'objective', pokok, 'Baru nama diagnosa. Tulis hasil pemeriksaan.');
  }

  [['subjective', S], ['objective', O]].forEach(([k, t]) => { const kena = []; LUBANG.forEach(([re, apa]) => {
    const m = re.exec(t);
    if (!m || kena.some(([a, b]) => m.index < b && m.index + m[0].length > a)) return;
    kena.push([m.index, m.index + m[0].length]);
    const awal = Math.max(0, t.lastIndexOf('\n', m.index) + 1, m.index - 35);
    tambah('tolak', 'lubang', k, t.slice(awal, m.index + m[0].length + 25).split('\n').find((x) => x.trim()) || m[0], `Kalimatnya bolong. Lengkapi ${apa}, atau hapus kalimatnya.`);
  }); });

  const paragraf = S.split('\n').map(satuSpasi).filter((b) => b.length >= 60), dobel = paragraf.find((b, i) => paragraf.indexOf(b) !== i);
  if (dobel) tambah('tolak', 'dobel', 'subjective', dobel, 'Paragraf ini tertulis dua kali. Hapus salah satu.');
  const judul = /(?:^|\n)\s*((?:Modalitas elektrofisis|Manual therapy|Exercise|Strengthening|Muscle Relaxation)\s*:?)\s*$/i.exec(P);
  if (judul) tambah('tolak', 'lubang', 'plan', judul[1], 'Judul ini tidak ada isinya. Lengkapi, atau hapus.');

  angkaMustahil(`${O}\n${S}`).forEach(([k, p]) => tambah('tolak', 'mustahil', O.includes(k) ? 'objective' : 'subjective', k, p));

  const n = nyeriO(O), ns = nyeriS(S);
  if (n.kini !== null && n.dulu !== null) {
    const benar = n.kini < n.dulu ? 'turun dari' : n.kini > n.dulu ? 'naik dari' : 'tetap';
    if (n.arah !== benar) tambah('tolak', 'nyeri_arah', 'objective', n.teks, 'Angka nyeri dan keterangan naik atau turunnya tidak cocok.');
  }
  const kini = n.kini ?? (n.baris.length ? n.baris[0] : null);
  if (ns !== null && kini !== null && ns !== kini) tambah(labels.length > 1 ? 'cek' : 'tolak', 'nyeri_beda', 'subjective', `Subjective ${ns}/10, Objective ${kini}/10`, 'Angka nyeri di Subjective dan Objective berbeda. Samakan dengan nyeri hari ini.');
  if (n.kini !== null && n.baris.some((x) => x !== n.kini)) tambah(labels.length > 1 ? 'cek' : 'tolak', 'nyeri_lama', 'objective', `NPRS ${n.baris.find((x) => x !== n.kini)}/10, nyeri sekarang ${n.kini}/10`, 'Ada dua angka nyeri berbeda. Hapus yang lama, atau tulis "saat gerak" di belakang angkanya.');

  const status = /Update Perkembangan:\s*(Membaik|Memburuk|Tetap)/i.exec(S)?.[1]?.toLowerCase();
  if (status === 'membaik' && n.arah === 'naik dari') tambah('cek', 'arah_nyeri', 'subjective', `Membaik, ${n.teks}`, 'Kondisi ditulis membaik, tapi nyerinya naik.');
  if (status === 'memburuk' && n.arah === 'turun dari') tambah('cek', 'arah_nyeri', 'subjective', `Memburuk, ${n.teks}`, 'Kondisi ditulis memburuk, tapi nyerinya turun.');

  if (/\b(?:wheezing|ronkhi)\b[^.\n]{0,25}\(\+\)/i.test(O) && /tanpa suara (?:napas )?tambahan/i.test(O)) tambah('cek', 'bertentangan', 'objective', 'wheezing/ronkhi (+) dan tanpa suara tambahan', 'Dua hasil auskultasi bertentangan.');

  const palpasi = /(?:^|\n)Palpasi[^\n]*\n((?:\s*[-•][^\n]*(?:\n|$))+)/i.exec(O)?.[1];
  const keluhan = /[^.\n]*\bkeluhan\b[^.\n]*/i.exec(S)?.[0];
  const ss = keluhan && sisi(keluhan), so = palpasi && sisi(palpasi);
  if (ss && so && ss !== so) tambah('cek', 'sisi', 'objective', `Keluhan ${ss}, palpasi ${so}`, 'Sisi keluhan dan sisi yang diperiksa berbeda.');

  const v = vitalDari(O);
  const beda = vital && [['sistolik', 'TD'], ['diastolik', 'TD'], ['nadi', 'Nadi'], ['spo2', 'SpO2']].filter(([k]) => v[k] && vital[k] && v[k] !== vital[k]);
  const vl = lalu && vitalDari(lalu.objective);
  const tensi = (o) => [...new Set((String(o || '').split('\n').filter((b) => !/sebelum|sesudah|setelah|ulang|awal|akhir|istirahat|duduk|berdiri|baring|\bpre\b|\bpost\b/i.test(b)).join('\n')
    .match(/\b(?:TD|Tekanan darah)\b[^\d\n]{0,12}\d{2,3}\s*\/\s*\d{2,3}/gi) || []).map((x) => x.replace(/\D+/g, ' ').trim()))];
  const semua = tensi(O);
  if (semua.length > 1) {
    const tersalin = semua.some((x) => tensi(lalu?.objective).includes(x) && x !== `${vital?.sistolik} ${vital?.diastolik}`);
    tambah(tersalin ? 'tolak' : 'cek', 'vital_ganda', 'objective', semua.slice(0, 2).map((x) => `TD ${x.replace(' ', '/')}`).join(', '), 'Ada lebih dari satu tekanan darah. Sisakan yang hari ini.');
  }
  if (beda?.length) {
    const salin = vl && beda.every(([k]) => vl[k] === v[k]);
    const tulis = (x) => [x.sistolik && `TD ${x.sistolik}/${x.diastolik}`, x.nadi && `Nadi ${x.nadi}`, x.spo2 && `SpO2 ${x.spo2}%`].filter(Boolean).join(', ');
    tambah(salin ? 'tolak' : 'cek', salin ? 'vital_lama' : 'vital_beda', 'objective', `Di SOAP ${tulis(v)}. Dari admin ${tulis(vital)}`, salin ? 'Tanda vital ini milik kunjungan lalu.' : 'Tanda vital berbeda dari catatan admin hari ini.');
  }
  const aneh = [v.sistolik && (v.sistolik < 80 || v.sistolik > 200) && `TD ${v.sistolik}/${v.diastolik}`, v.nadi && (v.nadi < 40 || v.nadi > 140) && `Nadi ${v.nadi}`, v.spo2 && v.spo2 < 90 && `SpO2 ${v.spo2}%`].filter(Boolean);
  if (aneh.length) tambah('cek', 'vital_aneh', 'objective', aneh.join(', '), 'Tanda vital ini tidak biasa. Ukur ulang.');

  // Sesi lanjutan yang hanya diisi lewat tombol boleh sama; yang ditanya hanya cerita yang diketik.
  if (lalu && huruf(isiPokok(S, [BARIS_SKOR, BARIS_SKRINING, /^\s*Update Perkembangan:/i, /^\s*\**Lokasi nyeri:/i])) > 20 && polos(S) === polos(lalu.subjective) && polos(O) === polos(lalu.objective)) tambah('cek', 'sama_persis', 'subjective', S, 'Subjective dan Objective sama persis dengan sesi lalu.');
  return hasil;
};

export const kunciCek = (t) => `${t.kode}|${t.kolom}|${t.kutipan}`;

const CATATAN = /(?:^|\n)Catatan terapis:([^\n]*)/i;
export const alasanCukup = (alasan) => huruf(alasan) >= 8 && satuSpasi(alasan).split(' ').length >= 2;
const adaAlasan = (teks) => alasanCukup(CATATAN.exec(String(teks || ''))?.[1] || '');
/** Alasan milik sesi lalu tidak ikut tersalin ke SOAP baru. */
export const tanpaAlasan = (teks) => String(teks || '').replace(/(?:^|\n)Catatan terapis:[^\n]*/gi, '').trim();

/**
 * Temuan yang harus diurus sekarang: yang janggal gugur bila alasannya sudah ditulis,
 * dan saat mengedit, yang memang sudah ada di SOAP tersimpan tidak ditagih lagi.
 */
export const temuanSimpan = (kini, tersimpan, konteks) => {
  const semua = cekSoap(kini, konteks).filter((t) => t.tingkat === 'tolak' || !adaAlasan(kini[t.kolom]));
  if (!tersimpan) return semua;
  const lama = new Set(cekSoap(tersimpan, konteks).map(kunciCek));
  return semua.filter((t) => !lama.has(kunciCek(t)));
};

/** Alasan terapis ditulis sebagai satu baris di setiap kolom yang ditanyakan. */
export const tulisAlasan = (soap, temuan, alasan) => {
  const teks = satuSpasi(alasan).replace(/\.+$/, '');
  const baris = `Catatan terapis: ${teks.charAt(0).toUpperCase()}${teks.slice(1)}.`;
  const hasil = { ...soap };
  new Set(temuan.map((t) => t.kolom)).forEach((k) => { hasil[k] = [String(hasil[k] || '').trimEnd(), baris].filter(Boolean).join('\n'); });
  return hasil;
};

/** Tanggal WITA dari cap waktu server. */
export const tanggalWita = (iso) => (iso ? new Date(new Date(iso).getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10) : '');
