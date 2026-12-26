// Saran target terapi di SOAP. Deterministik (tanpa jaringan), terapis tinggal memilih dan boleh mengubah teksnya.
// Urutannya: target khas diagnosa (targetDiagnosa.js), lalu target dari temuan Subjective/Objective dengan angkanya.
// Temuan dibaca lewat bacaTemuan (temuanSoap.js), bentuk yang sama dengan hasil template dan sesi lanjutan.
// Yang tertulis "tidak ada", sudah normal, atau kalimatnya tidak utuh tidak boleh menjadi target.
// Uji: node scripts/test-target-diagnosa.mjs
import { analyzeIcf } from './icfAssessment.js';
import { adalahLingkar, bacaTemuan } from './temuanSoap.js';
import { NYERI, targetKhas } from './targetDiagnosa.js';

const MAKS = 10;
const kecil = (t) => (/^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
const besar = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const gabung = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} dan ${l[l.length - 1]}`);

// ───────────────────────── Teks ─────────────────────────

// Template dua diagnosa digabung menjadi satu baris; dipecah lagi supaya "tidak ditemukan" tidak menular.
const klausa = (teks) => String(teks || '').replace(/\*\*/g, '')
  .split(/\n+|(?<!\b[A-Z])[.;](?=\s|$)|,?\s*sedangkan pada (?:diagnosa|keluhan) lainnya\s*:?\s*|,?\s*serta (?=(?:tidak )?ditemukan)/i)
  .map((k) => k.replace(/^\s*[-•]\s*/, '').trim()).filter((k) => k && !/^(?:Update (?:Kondisi|Perkembangan)|Catatan terapis)\s*:/i.test(k));

const PENANDA = /((?:tidak|belum|tanpa|menyangkal|bebas)(?:\s+\p{L}+)?)|(?:ditemukan|terdapat|disertai|merasakan|mengalami|namun|tetapi)/giu;
const disangkal = (k, i, panjang) => {
  let sangkal = false;
  for (const m of k.slice(0, i).matchAll(PENANDA)) sangkal = !!m[1];
  return sangkal || /^[^:,]{0,40}:?\s*(?:tidak(?: ada|$|\s*[,)])|negatif|normal|\(?\s*-\s*\)?\s*$|\(-\)|sudah hilang|hilang\b)/i.test(k.slice(i + panjang));
};
/** Klausa pertama yang menyatakan `re` memang ada. SOAP hari ini lebih dulu; bila di sana disangkal, SOAP lalu tidak dibaca. */
const dinyatakan = (sumber, re) => {
  for (const daftar of sumber) {
    const kena = daftar.map((k) => ({ k, m: re.exec(k) })).filter((x) => x.m);
    if (kena.length) return kena.find((x) => !disangkal(x.k, x.m.index, x.m[0].length))?.k || null;
  }
  return null;
};

// ───────────────────────── Nyeri ─────────────────────────

const angkaNyeri = (subjective, objective) => {
  const cari = [
    [objective, /Update Kondisi:[^\n]*?nyeri sekarang\s*(\d{1,2})\s*\/\s*10/i], [objective, /Skala nyeri \(NPRS\):\**\s*(\d{1,2})\s*\/\s*10/i],
    [objective, /(?:^|\n)[ \t]*[-•]?[ \t]*(?:Nyeri \()?(?:NPRS|NRS|VAS)[^:\n]*:\s*\(?(\d{1,2})\)?\s*\/\s*10/i], [subjective, /Skala Nyeri \(NRS\):\**\s*(\d{1,2})\s*\/\s*10/i],
  ];
  for (const [teks, re] of cari) {
    const n = Number(re.exec(teks || '')?.[1] ?? NaN);
    if (n >= 0 && n <= 10) return n;
  }
  return null;
};

// Nama tempat nyeri dari kalimat keluhan. Hanya dipakai bila semua katanya memang nama tempat.
const KATA_TEMPAT = new Set(('leher tengkuk pundak bahu belikat lengan atas bawah siku pergelangan tangan jari jempol ibu telunjuk telapak punggung pinggang bokong panggul pinggul selangkangan tulang ekor '
  + 'paha depan belakang dalam luar samping lutut betis tungkai kering kaki tumit dada perut rusuk rahang kepala wajah sendi otot kanan kiri kedua sisi bagian area di pada dan ke dari menjalar hingga sampai').split(' '));
const BUKAN_NAMA = new Set('atas bawah depan belakang dalam luar samping kanan kiri kedua sisi bagian area di pada dan ke dari menjalar hingga sampai otot sendi'.split(' '));
const tempatNyeri = (sumber) => {
  for (const teks of sumber) {
    const m = String(teks || '').match(/keluhan nyeri(?: dan kaku| atau pegal|, pegal,?)?((?:\s+[\p{L}/]+){1,9})/iu);
    if (m) {
      const kata = [];
      for (const w of m[1].trim().split(/\s+/)) { if (!KATA_TEMPAT.has(w.toLowerCase())) break; kata.push(w); }
      const hasil = kata.join(' ').toLowerCase().replace(/^(?:(?:pada|di|dan|dalam|area|bagian)\s+)+(?=\S)/, '').replace(/(?:^|\s+)(?:(?:di|pada|dan|ke|dari|sampai|hingga|menjalar|bagian|area|sisi)(?:\s+|$))+$/, '');
      return hasil.split(' ').some((w) => !BUKAN_NAMA.has(w)) ? hasil : '';
    }
  }
  return '';
};

/** Turun separuh dan minimal 2 angka (perubahan terkecil yang berarti bagi pasien). */
export const sasaranNyeri = (n) => Math.max(0, Math.min(Math.ceil(n / 2), n - 2));
const targetNyeri = (n, tempat) => {
  const nama = tempat ? `Nyeri ${tempat}` : 'Nyeri';
  if (n === null) return [`${nama} berkurang menjadi ≤2/10 saat beraktivitas`];
  if (n === 0) return [];
  const s = sasaranNyeri(n);
  return s === 0 ? [`${nama} hilang (sekarang ${n}/10)`] : [`${nama} turun dari ${n}/10 menjadi ≤${s}/10`, ...(s > 2 ? [`${nama} ≤2/10 saat beraktivitas sehari-hari`] : [])];
};

// ───────────────────────── Lingkup gerak ─────────────────────────

export const GERAK = /fleksi|ekstensi|abduksi|adduksi|rotasi|pronasi|supinasi|inversi|eversi|deviasi|gerak|\bROM\b/i;
export const BUKAN_GERAK = /kekuatan|resisted|memprovokasi|end-?feel|stres|nyeri|tonus|fleksibilitas|sensasi|kontraksi|lag\b|kapsuler|abnormal|pasif terbatas/i;
// Batas gerak yang sudah dianggap penuh (derajat). Urut: yang lebih khusus dulu.
const NORMAL = [
  [/dorso ?-?fleksi/i, 20], [/plantar ?-?fleksi/i, 45], [/inversi/i, 30], [/eversi/i, 15], [/pronasi|supinasi/i, 80],
  [/lateral fleksi (?:servikal|leher)/i, 45], [/lateral fleksi/i, 25], [/rotasi (?:servikal|leher)/i, 80], [/(?:fleksi|ekstensi) (?:servikal|leher)/i, 45], [/ekstensi lumbal/i, 25], [/fleksi lumbal/i, 60], [/rotasi torakal/i, 35],
  [/(?:fleksi|abduksi) (?:bahu|shoulder)/i, 170], [/eksorotasi (?:bahu|shoulder)/i, 80], [/endorotasi (?:bahu|shoulder)/i, 70], [/ekstensi (?:bahu|shoulder)/i, 50],
  [/fleksi (?:siku|elbow)/i, 140], [/fleksi pergelangan tangan/i, 75], [/ekstensi pergelangan tangan/i, 65],
  [/fleksi (?:hip|panggul)/i, 115], [/ekstensi (?:hip|panggul)/i, 15], [/abduksi (?:hip|panggul)/i, 40], [/adduksi (?:hip|panggul)/i, 20], [/rotasi (?:hip|panggul)/i, 40],
  [/fleksi (?:lutut|knee)/i, 135],
];
/** Derajat yang masih kurang lurus. Hiperekstensi yang ditulis dengan kata berarti sudah lurus; minus di catatan lama tetap dibaca kurang lurus. */
export const kurangLurus = (t) => (t.kata ? Math.max(0, t.nilai) : Math.abs(t.nilai));
const LURUS = /ekstensi (?:lutut|siku|knee|elbow)/i;
const rapiNama = (l) => l.replace(/^[*•\s]+/, '').replace(/\bflexion?\b|\bflexi\b/gi, 'fleksi').replace(/\bextension\b/gi, 'ekstensi').replace(/\babduction\b/gi, 'abduksi').replace(/\babductors?\b/gi, 'abduktor').replace(/\bextensors?\b/gi, 'ekstensor')
  .replace(/\bexternal rotat(?:ors?|ion)\b/gi, 'eksorotasi').replace(/\binternal rotat(?:ors?|ion)\b/gi, 'endorotasi').replace(/\bdorsi ?fleksi\b/gi, 'dorsofleksi').replace(/\bshoulder\b/gi, 'bahu').replace(/\bknee\b/gi, 'lutut').replace(/\belbow\b/gi, 'siku').replace(/\bhip\b/gi, 'panggul').replace(/\bankle\b/gi, 'pergelangan kaki').replace(/\bwrist\b/gi, 'pergelangan tangan')
  .replace(/^(panggul|lutut|bahu|siku) (fleksi|ekstensi|abduksi|eksorotasi|endorotasi|abduktor|ekstensor)\b/i, '$2 $1').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
export const rapiGerak = (l) => kecil(rapiNama(l).replace(/^gerak (?:aktif |pasif )?sendi\s+/i, '').replace(/^gerak\s+/i, '').replace(/\bterbatas\b\s*/i, '').replace(/^ROM\s*/i, 'sendi ')).trim();
export const DAERAH = [[/servikal|leher/i, 'leher', 'servikal'], [/torakal|punggung atas/i, 'punggung atas', 'torakal'], [/lumbal|pinggang/i, 'pinggang', 'lumbal']];

const targetGerak = (temuan, { sesuaiDokter, lewati }) => {
  const biasa = [], menyeluruh = new Map();
  let daerah = null;
  temuan.forEach((t) => {
    if (!GERAK.test(t.label) || BUKAN_GERAK.test(t.label) || (t.jenis === 'angka' && t.unit !== 'derajat')) return;
    const d = DAERAH.find(([re]) => re.test(t.label));
    if (d) daerah = d;
    // "Rotasi kanan" tanpa nama tempat mengikuti baris tulang belakang di atasnya.
    const punggung = d || (/^(?:lateral fleksi|rotasi) (?:kanan|kiri)$/i.test(t.label) ? daerah : null);
    const label = !d && punggung ? t.label.replace(/ (kanan|kiri)$/i, ` ${punggung[2]} $1`) : t.label;
    if (lewati?.test(label)) return;
    const nama = rapiGerak(label);
    if (!nama || /^(?:full|penuh)$/i.test(nama)) return;
    let kurang = t.nilai === 'terbatas', teks = `Gerak ${nama} bertambah hingga penuh tanpa nyeri`;
    if (t.jenis === 'angka') {
      const v = t.nilai, normal = NORMAL.find(([re]) => re.test(nama))?.[1];
      if (LURUS.test(nama)) {
        const k = kurangLurus(t);
        kurang = k > 0 && k <= 60;
        teks = `${besar(nama.replace(/^ekstensi /i, ''))} dapat lurus penuh (sekarang kurang ${k}°)`;
      } else {
        kurang = normal !== undefined && v >= 0 && v < normal;
        const sasaran = normal && Math.min(normal, Math.ceil((v + Math.min(40, Math.max(10, (normal - v) / 2))) / 5) * 5);
        teks = `Gerak ${nama} bertambah dari ${v}° menjadi minimal ${sasaran}°`;
      }
      if (kurang && sesuaiDokter) teks = LURUS.test(nama) ? teks : `Gerak ${nama} bertambah dari ${v}° sesuai batas dari dokter`;
    } else if (kurang && sesuaiDokter) teks = `Gerak ${nama} bertambah sesuai batas dari dokter`;
    if (!kurang) {
      if (!t.nyeri) return;
      teks = `Gerak ${nama} bebas nyeri`;
    }
    if (punggung) {
      const g = menyeluruh.get(punggung[1]) || { kurang: [], nyeri: [] };
      g[kurang ? 'kurang' : 'nyeri'].push(teks);
      menyeluruh.set(punggung[1], g);
    } else biasa.push({ teks, kurang });
  });
  const punggung = [...menyeluruh].flatMap(([nama, g]) => {
    if (g.kurang.length + g.nyeri.length < 3) return [...g.kurang, ...g.nyeri];
    return [g.kurang.length ? `Gerak ${nama} ke segala arah bertambah hingga penuh tanpa nyeri` : `Gerak ${nama} ke segala arah bebas nyeri`];
  });
  return [...punggung, ...biasa.filter((x) => x.kurang).map((x) => x.teks), ...biasa.filter((x) => !x.kurang).map((x) => x.teks)].slice(0, 3);
};

// ───────────────────────── Kekuatan, tonus, ukuran ─────────────────────────

/** Nama otot seperti yang tertulis di target kekuatan. */
export const namaKuat = (label) => (kecil(rapiNama(label.replace(/^(?:kekuatan|MMT)\s*/i, '')).replace(/\b(otot) \d\b/i, '$1')) || 'otot')
  .replace(/^face$/i, 'otot wajah').replace(/^otot miotom terkait/i, 'otot yang lemah').replace(/^ekstensor ibu jari$/i, 'ekstensor ibu jari kaki');
const targetKuat = (temuan) => temuan
  .filter((t) => t.jenis === 'angka' && t.skala5 && t.nilai >= 0 && t.nilai < 5 && Number.isInteger(t.nilai) && !/tonus|ashworth/i.test(t.label))
  .sort((a, b) => a.nilai - b.nilai).slice(0, 3)
  .map((t) => `Kekuatan ${namaKuat(t.label)} bertambah dari ${t.nilai}/5 menjadi ${t.nilai + 1}/5`);

const targetTonus = (temuan) => {
  const kaku = temuan.filter((t) => t.jenis === 'angka' && /^tonus/i.test(t.label) && t.nilai >= 2 && t.nilai <= 4).sort((a, b) => b.nilai - a.nilai);
  if (!kaku.length) return [];
  const anggota = [...new Set(kaku.filter((t) => t.nilai === kaku[0].nilai).map((t) => kecil(t.label.replace(/^tonus(?: otot)?\s*/i, ''))))].filter(Boolean);
  return [`Kekakuan otot ${anggota.length ? `${gabung(anggota)} ` : ''}berkurang (Ashworth ${kaku[0].nilai} menjadi ≤${kaku[0].nilai - 1})`];
};

/** Selisih lingkar dengan sisi sehat: { nama, beda } atau null bila sisi sehat atau tujuannya tidak dicatat. */
export const bedaLingkar = (t) => (adalahLingkar(t) && t.tujuan && t.banding?.nilai != null && t.nilai != null
  ? { nama: kecil(t.label.replace(/\s*\([^)]*\)/g, '')), beda: Math.round((t.tujuan === 'bengkak' ? t.nilai - t.banding.nilai : t.banding.nilai - t.nilai) * 10) / 10 } : null);
const targetLingkar = (temuan) => temuan.map((t) => {
  const { nama, beda } = bedaLingkar(t) || {};
  if (!(beda >= 1)) return '';
  return { nama, beda, teks: `${t.tujuan === 'bengkak' ? 'Bengkak' : 'Otot yang mengecil'} membaik: selisih ${nama} dengan sisi sehat turun dari ${String(beda).replace('.', ',')} cm menjadi <1 cm` };
}).filter(Boolean)
  // Beberapa titik ukur di bagian yang sama cukup satu target: yang selisihnya paling besar.
  .filter((t, _, a) => t === a.filter((x) => x.nama === t.nama).reduce((x, y) => (y.beda > x.beda ? y : x))).map((t) => t.teks).slice(0, 2);

export const cariAngka = (sumber, re) => { for (const o of sumber) { const m = re.exec(o || ''); if (m) return Number(m[1].replace(',', '.')); } return null; };
const targetUkuran = (objective, icf) => {
  const out = [];
  const berg = cariAngka(objective, /Berg(?: Balance(?: Scale)?)?\s*:\s*\(?(\d{1,2})\)?\s*\/\s*56/i), tug = cariAngka(objective, /\bTUG\s*:\s*\(?(\d{1,3}(?:[.,]\d+)?)\)?\s*detik/i), jalan = cariAngka(objective, /\b6MWT\s*:\s*\(?(\d{2,3})\)?\s*m\b/i);
  if (berg !== null && berg < 51) out.push(`Skor keseimbangan Berg naik dari ${berg}/56 menjadi minimal ${Math.min(56, berg + 5)}/56`);
  if (tug !== null && tug > 12) out.push(`Bangkit, berjalan 3 meter, dan kembali duduk (TUG) dari ${tug} detik menjadi ≤${Math.max(12, Math.round(tug * 0.8))} detik`);
  if (jalan !== null) out.push(`Jarak jalan 6 menit bertambah dari ${jalan} m menjadi minimal ${jalan + 30} m`);
  icf.functional.forEach((f) => {
    const n = Math.round(f.pct);
    if (n >= 20 && /NDI|ODI|SPADI|DASH/.test(f.name)) out.push(`Skor ${f.name} turun dari ${n}% menjadi ≤${Math.min(n - 10, Math.round(n / 2 / 5) * 5)}%`);
  });
  return out;
};

// ───────────────────────── Tes, palpasi, inspeksi ─────────────────────────

// Hanya tes yang memancing nyeri atau kesemutan. Tes ligamen, robekan, dan tanda bahaya tidak menjadi target:
// hasilnya tidak berubah dengan terapi atau urusan dokter.
export const TES_NYERI = [
  [/^(?:crossed )?slr\b|^bragard/i, 'SLR'], [/slump/i, 'Slump'], [/femoral nerve/i, 'Femoral nerve stretch'], [/spurling/i, 'Spurling'], [/\bultt/i, 'ULTT'], [/kemp/i, 'Kemp'], [/^fair\b|piriformis stretch|pace|freiberg/i, 'FAIR'], [/faber/i, 'FABER'], [/fadir/i, 'FADIR'],
  [/neer/i, 'Neer'], [/hawkins/i, 'Hawkins-Kennedy'], [/painful arc/i, 'Painful arc'], [/empty can|full can/i, 'Empty can'], [/^speed/i, 'Speed'], [/yergason/i, 'Yergason'], [/finkelstein|^what test/i, 'Finkelstein'], [/cozen/i, 'Cozen'], [/^mill\b/i, 'Mill'], [/maudsley/i, 'Maudsley'], [/golfer/i, "Golfer's elbow"],
  [/windlass/i, 'Windlass'], [/patellar grind|clarke/i, 'Patellar grind'], [/phalen/i, 'Phalen'], [/^tinel/i, 'Tinel'], [/carpal compression/i, 'Carpal compression'], [/noble/i, 'Noble'], [/metatarsal squeeze|mulder/i, 'Metatarsal squeeze'], [/elbow flexion test/i, 'Elbow flexion'],
];
const targetTes = (temuan) => {
  const nama = [...new Set(temuan.filter((t) => t.jenis === 'pilih' && t.nilai === 'Positif').map((t) => TES_NYERI.find(([re]) => re.test(t.label))?.[1]).filter(Boolean))].slice(0, 3);
  return nama.length ? [`Tes ${gabung(nama)} tidak lagi memicu keluhan`] : [];
};

const OTOT_UMUM = /^(?:otot-otot|otot)\s*/i;
const targetTegang = (sumber) => {
  const k = dinyatakan(sumber, /peningkatan ketegangan (?:otot )?pada (?:otot |area )/i);
  if (k) {
    const isi = k.replace(/^.*?peningkatan ketegangan (?:otot )?pada (?:area )?/i, '').replace(/\.$/, '');
    const sisi = /\b(kanan dan kiri|kanan|kiri)\s*$/i.exec(isi)?.[1]?.toLowerCase() || '';
    const nama = isi.replace(/\b(?:kanan dan kiri|kanan|kiri)\s*$/i, '').split(/,|\bserta\b|\bdan\b/i).map((x) => x.trim().replace(OTOT_UMUM, '')).filter((x) => x && !/^sekitar|\(|\.\.|tidak dicatat|^area/i.test(x) && x.length < 35).slice(0, 3);
    return [nama.length ? `Otot ${gabung(nama)}${sisi ? ` ${sisi}` : ''} tidak lagi tegang` : 'Otot di area keluhan tidak lagi tegang'];
  }
  const titik = dinyatakan(sumber, /^(?:trigger point aktif|taut band)\s*:?\s*ada\b/i);
  return titik ? ['Titik nyeri di otot (trigger point) berkurang'] : [];
};

const targetTampak = (sumber, temuan) => {
  const out = [];
  if (!temuan.some((t) => adalahLingkar(t) && t.tujuan === 'bengkak') && (dinyatakan(sumber, /\b(?:bengkak|pembengkakan|efusi|edema|oedema)\b/i) || temuan.some((t) => /^(?:efusi|bengkak)/i.test(t.label) && t.nilai === 'Ada'))) out.push('Bengkak berkurang hingga hilang');
  if (temuan.some((t) => /^extension lag$/i.test(t.label) && t.nilai === 'Ada')) out.push('Mengangkat tungkai lurus tanpa lutut menekuk');
  if (temuan.some((t) => /^nyeri bahu$/i.test(t.label) && t.nilai === 'Ada')) out.push('Nyeri bahu di sisi yang lemah berkurang');
  if (!temuan.some((t) => adalahLingkar(t) && t.tujuan === 'atrofi') && dinyatakan(sumber, /\batrofi (?:otot )?(?!atau (?:deformitas|kontraktur|perubahan))/i)) out.push('Otot yang mengecil kembali terbentuk, mendekati sisi sehat');
  if (dinyatakan(sumber, /gaya jalan tampak (?!normal)(?:antalgik|pincang|trendelenburg|steppage|hemiparetik|ataksik|shuffling|limbung)/i) || dinyatakan(sumber, /\bpincang\b/i)) out.push('Berjalan tanpa pincang');
  if (dinyatakan(sumber, /protracted shoulder|forward head|\bbungkuk\b|tampak (?:forward|protraksi|hiperkifosis|hiperlordosis|asimetris)/i)) out.push('Postur lebih tegak dan simetris saat duduk dan berdiri');
  return out;
};

// ───────────────────────── Subjective ─────────────────────────

const KERJA = /^(?:naik|turun|jongkok|berjongkok|duduk|berdiri|berjalan|jalan|berlari|lari|bangun|bangkit|tidur|membungkuk|menunduk|menoleh|mendongak|mengangkat|membawa|menggenggam|memegang|menjangkau|menyisir|memakai|mengetik|menulis|memutar|membuka|mengunyah|menguap|sujud|rukuk|sholat|shalat|berkendara|mengemudi|melompat|menendang|mandi|makan|berpakaian|memasak|menyapu|mengepel|mencuci|memeras|menggendong|bekerja|berolahraga|mendorong|menarik|berbalik|berpindah|berbicara|menumpu|berlutut|bersepeda|berenang|bersila)\b/i;
const targetAktivitas = (subjective, tanpaNyeri) => {
  const out = [];
  for (const teks of subjective) {
    for (const m of String(teks || '').matchAll(/kesulitan saat ([^.]+)/gi)) {
      m[1].split(/sedangkan pada/i)[0].split(/,|\bserta\b|\bdan\b|\bmaupun\b|\batau\b/i).map((x) => x.trim()).forEach((x) => {
        const a = kecil(x).replace(/^naik-turun/, 'naik turun');
        if (KERJA.test(a) && a.length <= 45 && !/nyeri|keluhan|dengan jarak|pasien|sekitar$|\d/i.test(a)) out.push(`Mampu ${a} ${tanpaNyeri ? 'tanpa nyeri' : 'dengan lancar'}`);
      });
    }
    if (out.length) break;
  }
  return [...new Set(out)].slice(0, 3);
};

// Aktivitas dalam bahasa awam menurut kode ICF, hanya untuk diagnosa yang tidak dikenal.
const AKTIVITAS_ICF = {
  d450: 'berjalan jauh', d4551: 'naik turun tangga', d4552: 'berlari', d410: 'bangkit dari duduk', d4105: 'membungkuk', d4101: 'jongkok', d4153: 'duduk lama', d4154: 'berdiri lama', d420: 'berpindah tempat secara mandiri',
  d4300: 'mengangkat beban', d4401: 'menggenggam benda', d4452: 'menjangkau ke atas', d510: 'mandi secara mandiri', d530: 'ke toilet secara mandiri', d540: 'berpakaian secara mandiri', d4751: 'berkendara', d850: 'bekerja kembali', d9201: 'berolahraga kembali', d930: 'sholat dengan nyaman',
};

// ───────────────────────── Penggabungan ─────────────────────────

// Target yang membahas hal yang sama tidak ditawarkan dua kali. Yang berisi angka hasil periksa selalu ikut.
const TOPIK = [
  [/bengkak/i, 'bengkak'], [/kesemutan|\bbaal\b/i, 'kesemutan'], [/\btidur\b|terbangun/i, 'tidur'], [/tangga/i, 'tangga'], [/jongkok/i, 'jongkok'], [/\bduduk\b/i, 'duduk'], [/berlari|\blari\b/i, 'lari'], [/pincang|berjalan|\bjalan\b/i, 'jalan'],
  [/rak atas|di atas kepala|menyisir|memakai baju/i, 'atas'], [/postur|tegak|sejajar/i, 'postur'], [/lentur|tegang|trigger point|rileks/i, 'lentur'], [/menggenggam|genggam/i, 'genggam'], [/membungkuk|mengangkat (?:barang|beban)/i, 'angkat'], [/lurus tanpa lutut menekuk/i, 'lag'], [/seimbang|satu kaki|jatuh/i, 'seimbang'],
];
const topikDari = (t) => TOPIK.filter(([re]) => re.test(t)).map(([, n]) => n);

const LEHER = new Set(['leher', 'leher-menjalar', 'stenosis-leher', 'tortikolis', 'sakit-kepala']);
const PINGGANG = new Set(['pinggang', 'pinggang-menjalar', 'pinggang-geser', 'stenosis-pinggang']);
const TANPA_GERAK = { 'sendi-lentur': /./, 'patah-tulang-belakang': /lumbal|torakal/i, 'patah-penyakit': /./, 'pinggang-geser': /ekstensi lumbal/i };

/** Yang sudah tercapai menurut Objective: { transferMandiri, dudukBaik, berdiriBaik, lenganBaik }. */
const bacaKeadaan = (objective) => {
  const nilai = (re) => { for (const o of objective) { const m = re.exec(o || ''); if (m) return m[1].trim().toLowerCase(); } return ''; };
  const baik = (v) => /^(?:baik|normal|mandiri|bagus|stabil)\b/.test(v) && !/pegang|bantu|terlentang|kurang/.test(v);
  return {
    transferMandiri: baik(nilai(/(?:^|\n)[ \t]*-?[ \t]*Transfer\s*:\s*([^\n]+)/i)),
    dudukBaik: baik(nilai(/Keseimbangan duduk dinamis\s*:\s*([^\n]+)/i)) || baik(nilai(/Keseimbangan duduk\s*:\s*([^\n]+)/i)),
    berdiriBaik: baik(nilai(/Keseimbangan berdiri\s*:\s*([^\n]+)/i)),
    lenganBaik: /menggenggam normal|^(?:baik|normal)/.test(nilai(/Fungsi lengan\s*:\s*([^\n]+)/i)),
  };
};

// Target khas yang angkanya sudah dicapai hasil periksa dibuang; yang belum memakai angka sekarang.
const denganHasilUkur = (teks, temuan, objective) => {
  const berdiri = /^Berdiri satu kaki(?: minimal)? (\d+) detik/.exec(teks);
  const detik = berdiri && cariAngka(objective, /Single leg stance[^:\n]*:\s*\(?(\d{1,3}(?:[.,]\d+)?)\)?\s*detik/i);
  if (berdiri && detik !== null) return detik >= Number(berdiri[1]) ? '' : `Berdiri satu kaki dari ${detik} detik menjadi minimal ${detik < 5 ? Math.min(10, berdiri[1]) : berdiri[1]} detik`;
  const tekuk = /menekuk (?:bertahap sampai )?minimal (\d+)°/.exec(teks) || /menekuk makin mendekati (\d+)°/.exec(teks);
  if (tekuk) {
    const cari = (re) => temuan.find((t) => t.unit === 'derajat' && re.test(t.label));
    const f = cari(/^fleksi (?:lutut|knee)/i)?.nilai, e = cari(/^ekstensi (?:lutut|knee)/i);
    if (f >= Number(tekuk[1]) && ((e && kurangLurus(e) === 0) || !/lurus/.test(teks))) return '';
  }
  return teks;
};

/**
 * @param subjective, objective   SOAP hari ini
 * @param subjectiveLalu, objectiveLalu   SOAP sebelumnya (sesi lanjutan): pelengkap bila hari ini tidak diperiksa; angka nyerinya tidak dipakai
 * @param mingguOperasi   minggu sejak operasi untuk diagnosa pasca operasi, null bila tidak diketahui
 * @returns {string[]} kalimat target siap pakai, yang paling khas diagnosa lebih dulu.
 */
export const suggestGoals = ({ subjective = '', objective = '', diagnoses = [], subjectiveLalu = '', objectiveLalu = '', mingguOperasi = null } = {}) => {
  const labels = [...new Set(diagnoses.map((d) => String(d || '').trim()).filter(Boolean))];
  const S = [subjective, subjectiveLalu], O = [objective, objectiveLalu];
  if (!labels.length && !S.concat(O).some((t) => String(t || '').trim())) return [];

  const temuan = [];
  O.forEach((o) => bacaTemuan(o).forEach((t) => { if (!temuan.some((x) => x.key === t.key)) temuan.push(t); }));
  const sO = O.map(klausa), semua = O.map((o, i) => [...klausa(S[i]), ...klausa(o)]);

  // Target khas: bergantian antar diagnosa supaya semuanya terwakili.
  const keadaan = bacaKeadaan(O);
  const khas = labels.map((l) => targetKhas(l, { keadaan, minggu: mingguOperasi })).filter((x) => x.kelompok);
  const id = khas.map((x) => x.kelompok.id);
  const n = angkaNyeri(subjective, objective);
  // Isi SOAP kadang tentang bagian lain (pinggang pada diagnosa leher, atau sebaliknya): temuannya tidak ikut menjadi target.
  const lain = id.length && id.every((x) => LEHER.has(x)) ? /lumbal|pinggang|punggung bawah/i : id.length && id.every((x) => PINGGANG.has(x)) ? /servikal|leher/i : null;
  const tempat = tempatNyeri(S);
  const nyeri = targetNyeri(n, lain?.test(tempat) ? '' : tempat);
  const nyeriDisebut = n > 0 || (n === null && !!dinyatakan(semua, /\b(?:nyeri|ngilu|linu|pegal)\b/i));
  const nyeriUtama = khas.some((x) => x.target.slice(0, 3).includes(NYERI));
  const out = [], topik = new Set();
  const tambah = (t, paksa) => {
    const isi = topikDari(t);
    if (!t || out.includes(t) || (!paksa && isi.length && isi.every((x) => topik.has(x)))) return false;
    out.push(t); isi.forEach((x) => topik.add(x));
    return true;
  };
  const jatah = khas.length > 2 ? 2 : khas.length === 2 ? 3 : 5, topikKhas = new Set();
  const antre = khas.map((x) => x.target.map((t) => (t === NYERI ? (nyeriUtama || nyeriDisebut ? nyeri[0] || '' : '') : denganHasilUkur(t, temuan, O))).filter(Boolean));
  for (let putaran = 0; putaran < jatah && out.length < 6; putaran += 1) {
    antre.forEach((a) => {
      while (a.length && out.length < 6) {
        const t = a.shift(), kunci = topikDari(t).join();
        // Dua diagnosa yang targetnya sama ("naik tangga"): satu saja, giliran dipakai target berikutnya.
        if (out.includes(t) || (khas.length > 1 && kunci && topikKhas.has(kunci))) continue;
        tambah(t, true); topikKhas.add(kunci);
        break;
      }
    });
  }

  // Target dari temuan pemeriksaan.
  const icf = analyzeIcf({ subjective, objective, diagnoses: labels });
  const operasi = id.some((x) => x.startsWith('op-')), patah = id.some((x) => x.startsWith('patah'));
  const lewati = id.map((x) => TANPA_GERAK[x]).find(Boolean) || lain;
  const temuanTarget = [
    ...(n > 0 || nyeriUtama || (!khas.length && n !== 0) || (nyeriDisebut && khas.some((x) => x.target.includes(NYERI))) ? nyeri.slice(0, khas.length ? 1 : 2) : []).map((t) => [t, true]),
    ...targetTonus(temuan).map((t) => [t, !topik.has('lentur')]),
    ...targetLingkar(temuan).map((t) => [t, true]),
    ...targetGerak(temuan, { sesuaiDokter: operasi || patah, lewati }).map((t) => [t, true]),
    ...(operasi && mingguOperasi !== null && mingguOperasi < 6 ? [] : targetKuat(temuan)).map((t) => [t, true]),
    ...targetUkuran(O, icf).map((t) => [t, true]),
    ...targetAktivitas(S, nyeriDisebut || nyeriUtama).map((t) => [t, false]),
    ...targetTampak(sO, temuan).map((t) => [t, false]),
    ...(dinyatakan(semua, /\b(?:kesemutan|baal|kebas|mati rasa)\b/i) ? [['Kesemutan atau baal berkurang secara bertahap', false]] : []),
    ...(nyeriDisebut && dinyatakan(S.map(klausa), /\b(?:terbangun|tidur terganggu|sulit tidur|susah tidur)\b/i) ? [['Tidur tidak lagi terganggu oleh nyeri', false]] : []),
    ...(lain && lain.test(dinyatakan(sO, /peningkatan ketegangan/i) || '') ? [] : targetTegang(sO)).map((t) => [t, false]),
    ...(operasi || patah ? [] : targetTes(temuan)).map((t) => [t, false]),
  ];
  if (!khas.length) icf.d.forEach((x) => { if (AKTIVITAS_ICF[x.code]) temuanTarget.push([`Mampu ${AKTIVITAS_ICF[x.code]}${/mandiri|nyaman/.test(AKTIVITAS_ICF[x.code]) ? '' : ' tanpa keluhan'}`, false]); });
  temuanTarget.forEach(([t, paksa]) => { if (out.length < MAKS - 1) tambah(t, paksa); });

  // Penutup, selalu ditawarkan karena target wajib diisi walau S dan O tidak terbaca polanya.
  if (!khas.length) tambah('Kembali beraktivitas sehari-hari tanpa keluhan', true);
  if (!out.some((t) => /di rumah (?:dengan benar|setiap hari)|latihan di rumah$/.test(t))) tambah('Latihan di rumah dilakukan dengan benar dan rutin', true);
  return out;
};
