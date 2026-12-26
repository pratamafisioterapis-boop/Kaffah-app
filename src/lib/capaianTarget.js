// Persen target terapi (plan_data.goals) dihitung dari hasil periksa, bukan digeser terapis.
//   persen = (awal - sekarang) / (awal - sasaran), 0-100. Nyeri memakai angka saat pasien datang, bukan setelah terapi.
//   awal: angka yang tertulis di target ("dari 6/10"), atau hasil periksa di SOAP pertama yang memuat target itu.
//   sekarang: hasil terbaru. Yang tidak diperiksa hari ini memakai hasil terakhir.
// Target yang tidak punya ukuran dipilih terapis: belum, sebagian, hampir, tercapai.
// Tersimpan: { id, text, progress, cara, hitung }. cara: 'otomatis' | 'koreksi' (terapis mengganti hitungan) | 'pilih'; kosong = SOAP lama atau target baru.
// Angkanya hanya ditulis saat SOAP itu disimpan; SOAP lama tidak pernah dihitung ulang. Uji: node scripts/test-capaian-target.mjs
import { analyzeIcf } from './icfAssessment.js';
import { bacaTemuan, tulisAngka } from './temuanSoap.js';
import { bacaWajah, GERAK_WAJAH, kataWajah, LEMAH } from './ukuranUtama.js';
import { labelStatus, STATUS_AKTIVITAS, ukuranNyata } from './aktivitas.js';
import { aktivitasDisebut, ukurAktivitas } from './ukurAktivitas.js';
import { bedaLingkar, BUKAN_GERAK, cariAngka, DAERAH, GERAK, kurangLurus, namaKuat, rapiGerak, TES_NYERI } from './goalSuggestions.js';

export const PILIHAN_CAPAIAN = [{ persen: 0, label: 'Belum' }, { persen: 50, label: 'Sebagian' }, { persen: 80, label: 'Hampir' }, { persen: 100, label: 'Tercapai' }];

const angka = (s) => Number(String(s).replace(',', '.'));
const rata = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const samaKata = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// SOAP lama dibaca sekali saja; form menghitung ulang di setiap ketikan.
const terbaca = new WeakMap();
const urai = (r) => { if (!terbaca.has(r)) terbaca.set(r, { temuan: bacaTemuan(r.objective), wajah: bacaWajah(r.objective) }); return terbaca.get(r); };
/** Keadaan dari beberapa SOAP; yang disebut lebih dulu menang. soap: { objective, nyeri, aktivitas } */
const keadaan = (daftar) => {
  const k = { nyeri: null, temuan: [], wajah: null, aktivitas: [], objective: daftar.map((r) => r.objective || '') };
  daftar.forEach((r) => {
    if (k.nyeri === null && r.nyeri != null) k.nyeri = r.nyeri;
    urai(r).temuan.forEach((t) => { if (!k.temuan.some((x) => x.key === t.key)) k.temuan.push(t); });
    k.wajah = { ...(urai(r).wajah || {}), ...(k.wajah || {}) };
    (r.aktivitas || []).forEach((a) => { if (a?.teks && labelStatus(a.status) && !k.aktivitas.some((x) => samaKata(x.teks, a.teks))) k.aktivitas.push(a); });
  });
  return k;
};

// ── Pembaca: kalimat target -> { awal?, sasaran, nilai(keadaan) -> angka | null, tulis(angka) } ──
const derajat = (n) => `${tulisAngka(n)}°`, persen = (n) => `${Math.round(n * 100)}%`;
const namaGerak = (t) => [rapiGerak(t.label), ...DAERAH.map(([, , d]) => rapiGerak(t.label.replace(/ (kanan|kiri)$/i, ` ${d} $1`)))];
const geraknya = (k, nama, jenis) => k.temuan.find((t) => GERAK.test(t.label) && !BUKAN_GERAK.test(t.label) && jenis(t) && namaGerak(t).some((n) => samaKata(n, nama)));
const skorGerak = (t, hanyaNyeri) => (hanyaNyeri ? (t.nyeri === null ? null : t.nyeri ? 0 : 1) : t.jenis !== 'pilih' ? null : t.nilai === 'terbatas' ? 0 : t.nilai === 'penuh' ? (t.nyeri ? 0.5 : 1) : null);

const POLA = [
  [/^nyeri\b.*?\bdari (\d{1,2})\/10 menjadi ≤\s*(\d{1,2})\/10/i, (m) => ({ awal: +m[1], sasaran: +m[2], nilai: (k) => k.nyeri, tulis: (n) => `${n}/10`, nama: 'Nyeri' })],
  [/^nyeri\b.*\(sekarang (\d{1,2})\/10\)/i, (m) => ({ awal: +m[1], sasaran: 0, nilai: (k) => k.nyeri, tulis: (n) => `${n}/10`, nama: 'Nyeri' })],
  [/^nyeri\b.*?≤\s*(\d{1,2})\/10/i, (m) => ({ sasaran: +m[1], turun: true, nilai: (k) => k.nyeri, tulis: (n) => `${n}/10`, nama: 'Nyeri' })],
  [/^gerak (.+) bertambah dari (-?\d+)° menjadi minimal (\d+)°/i, (m) => ({ awal: +m[2], sasaran: +m[3], nilai: (k) => geraknya(k, m[1], (t) => t.unit === 'derajat')?.nilai ?? null, tulis: derajat })],
  [/^(.+) dapat lurus penuh \(sekarang kurang (\d+)°\)/i, (m) => ({ awal: +m[2], sasaran: 0, nilai: (k) => { const t = geraknya(k, `ekstensi ${m[1]}`, (x) => x.unit === 'derajat'); return t ? kurangLurus(t) : null; }, tulis: (n) => `kurang ${derajat(n)}` })],
  [/^gerak (.+) ke segala arah (bertambah hingga penuh|bebas nyeri)/i, (m) => {
    const d = DAERAH.find(([, nama]) => samaKata(nama, m[1]));
    return d && { sasaran: 1, tulis: persen, nilai: (k) => {
      const l = k.temuan.filter((t) => GERAK.test(t.label) && !BUKAN_GERAK.test(t.label) && (d[0].test(t.label) || /^(?:lateral fleksi|rotasi) (?:kanan|kiri)$/i.test(t.label))).map((t) => skorGerak(t, /bebas/i.test(m[2])));
      return l.length < 3 || l.includes(null) ? null : rata(l);
    } };
  }],
  [/^gerak (.+) (bertambah hingga penuh tanpa nyeri|bebas nyeri)$/i, (m) => ({ sasaran: 1, nilai: (k) => { const t = geraknya(k, m[1], (x) => x.jenis !== 'angka' || /bebas/i.test(m[2])); return t ? skorGerak(t, /bebas/i.test(m[2])) : null; }, tulis: (n) => (n === 1 ? 'sudah' : n ? 'penuh, masih nyeri' : 'belum') })],
  [/^kekuatan (.+) bertambah dari (\d)\/5 menjadi (\d)\/5/i, (m) => ({ awal: +m[2], sasaran: +m[3], nilai: (k) => k.temuan.find((t) => t.skala5 && samaKata(namaKuat(t.label), m[1]))?.nilai ?? null, tulis: (n) => `${n}/5` })],
  [/^kekakuan otot (.*)berkurang \(Ashworth (\d) menjadi ≤(\d)\)/i, (m) => ({ awal: +m[2], sasaran: +m[3], tulis: (n) => `Ashworth ${n}`, nilai: (k) => {
    const l = k.temuan.filter((t) => t.jenis === 'angka' && /^tonus/i.test(t.label) && (!m[1].trim() || m[1].toLowerCase().includes(t.label.replace(/^tonus(?: otot)?\s*/i, '').toLowerCase()))).map((t) => t.nilai);
    return l.length ? Math.max(...l) : null;
  } })],
  [/selisih (.+) dengan sisi sehat turun dari ([\d,]+) cm menjadi <1 cm/i, (m) => ({ awal: angka(m[2]), sasaran: 0.9, tulis: (n) => `selisih ${tulisAngka(n)} cm`, nilai: (k) => {
    const l = k.temuan.map(bedaLingkar).filter((x) => x && samaKata(x.nama, m[1])).map((x) => Math.max(0, x.beda));
    return l.length ? Math.max(...l) : null;
  } })],
  [/^skor keseimbangan Berg naik dari (\d+)\/56 menjadi minimal (\d+)\/56/i, (m) => ({ awal: +m[1], sasaran: +m[2], nilai: (k) => cariAngka(k.objective, /Berg(?: Balance(?: Scale)?)?\s*:\s*\(?(\d{1,2})\)?\s*\/\s*56/i), tulis: (n) => `${n}/56` })],
  [/\(TUG\) dari ([\d.,]+) detik menjadi ≤(\d+) detik/i, (m) => ({ awal: angka(m[1]), sasaran: +m[2], nilai: (k) => cariAngka(k.objective, /\bTUG\s*:\s*\(?(\d{1,3}(?:[.,]\d+)?)\)?\s*detik/i), tulis: (n) => `${tulisAngka(n)} detik` })],
  [/^jarak jalan 6 menit bertambah dari (\d+) m menjadi minimal (\d+) m/i, (m) => ({ awal: +m[1], sasaran: +m[2], nilai: (k) => cariAngka(k.objective, /\b6MWT\s*:\s*\(?(\d{2,3})\)?\s*m\b/i), tulis: (n) => `${n} m` })],
  [/^skor (NDI|ODI|SPADI|\S*DASH)\b.* turun dari (\d+)% menjadi ≤(\d+)%/i, (m) => ({ awal: +m[2], sasaran: +m[3], tulis: (n) => `${n}%`, nilai: (k) => {
    for (const objective of k.objective) { const f = analyzeIcf({ subjective: '', objective, diagnoses: [] }).functional.find((x) => samaKata(x.name, m[1])); if (f) return Math.round(f.pct); }
    return null;
  } })],
  [/^berdiri satu kaki(?: dari ([\d.,]+) detik menjadi)?(?: minimal)? (\d+) detik/i, (m) => ({ ...(m[1] ? { awal: angka(m[1]) } : {}), sasaran: +m[2], nilai: (k) => cariAngka(k.objective, /Single leg stance[^:\n]*:\s*\(?(\d{1,3}(?:[.,]\d+)?)\)?\s*detik/i), tulis: (n) => `${tulisAngka(n)} detik` })],
  [/^tes (.+) tidak lagi memicu keluhan$/i, (m) => ({ sasaran: 1, tulis: persen, nilai: (k) => {
    const l = TES_NYERI.filter(([, nama]) => m[1].split(/, | dan /).includes(nama)).map(([re]) => k.temuan.find((t) => t.jenis === 'pilih' && re.test(t.label))?.nilai);
    return !l.length || l.some((x) => x === undefined) ? null : rata(l.map((x) => (x === 'Negatif' ? 1 : 0)));
  } })],
];
const WAJAH = [[/\bmata\b.*menutup rapat/i, ['mata']], [/^senyum/i, ['senyum']], [/alis.*pipi/i, ['alis', 'pipi']]];
// Kegiatan yang namanya sama tetapi tuntutannya lain dari yang ditanyakan di kartu aktivitas.
const LAIN = /tidak rata|\bcepat\b|pincang|penyangga|sesedikit mungkin|makin sedikit|lebih jauh|satu kaki|seimbang|telapak kaki|lebih panjang|tungkai lurus|sesuai (?:izin|batas)|lulus tes|berpegangan|bergantian|kruk|palsu|\brutin\b|(?:barang|benda) ringan|masuk mobil|berganti arah|dan kursi|dan beraktivitas|dan mendarat|membersihkan|lecet|menyentuh telapak|\bBAK\b/i;

const pembaca = (teks) => {
  const t = String(teks || '').replace(/\s+/g, ' ').trim();
  for (const [re, buat] of POLA) { const m = re.exec(t); if (m) return buat(m) || null; }
  const w = WAJAH.find(([re]) => re.test(t))?.[1];
  if (w) return { sasaran: 1, nilai: (k) => { const l = w.map((g) => k.wajah?.[g]); return l.some((x) => x == null || x === LEMAH) ? null : rata(l) / 3; }, baca: (k) => w.map((g) => `${GERAK_WAJAH.find((x) => x.key === g).label.toLowerCase()} ${kataWajah(k.wajah[g]).toLowerCase()}`).join(', ') };
  // Satu aktivitas saja, dan kalimatnya memang dimulai dari aktivitas itu.
  const inti = t.replace(/^(?:mampu|dapat|kembali)\s+/i, ''), disebut = LAIN.test(t) ? [] : aktivitasDisebut(inti), nama = disebut[0];
  if (disebut.length !== 1 || !aktivitasDisebut(inti, true).length) return null;
  if (/alat bantu/i.test(t) && nama !== 'Berjalan di rumah') return null;
  return { teks: t, alat: /dengan atau tanpa alat bantu/i.test(t), milik: (k) => k.aktivitas.find((a) => aktivitasDisebut(a.teks)[0] === nama) || null };
};
// Pilihan yang sudah memenuhi target (0-1). "Berdiri 30 menit" cukup sampai "30 sampai 60 menit"; tanpa patokan, pilihan paling bebas.
const sasaranAktivitas = (p, a) => {
  const pilih = ukurAktivitas(a.teks, a.dx).pilih.map((x) => x.ukur), menit = Number(/(\d+) menit/i.exec(p.teks)?.[1] || 0);
  if (pilih.length - 1 !== a.dari) return 1;
  const i = p.alat ? pilih.indexOf('Stabil dengan alat bantu') : /gelas penuh|teko|belanja|\btas\b/i.test(p.teks) ? pilih.findIndex((x) => /tas belanja/.test(x))
    : menit ? pilih.findIndex((x) => Number(/^(?:Lebih dari )?(\d+)(?: sampai \d+)? menit/i.exec(x)?.[1] || 0) >= menit) : -1;
  return i > 0 ? i / a.dari : 1;
};

const batas = (x) => Math.min(100, Math.max(0, Math.round(x * 100)));
const kecil = (t) => t.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase());

/**
 * Persen satu target. kini: SOAP hari ini; riwayat: SOAP satu rangkaian sebelumnya, terbaru lebih dulu. Semuanya { objective, nyeri, aktivitas, goals }.
 * -> { persen, hariIni, ket } atau null bila tidak bisa dihitung.
 */
export const hitungCapaian = (goal, kini, riwayat = []) => {
  const p = pembaca(goal?.text);
  if (!p) return null;
  const akhirIndeks = riwayat.findLastIndex((r) => (r.goals || []).some((g) => g?.id === goal.id));
  const seri = [kini, ...riwayat.slice(0, akhirIndeks + 1)], sekarang = keadaan(seri), mula = keadaan([...seri].reverse()), ini = keadaan([kini]);
  if (p.milik) {
    const b = p.milik(sekarang), a = p.milik(mula);
    if (!b) return null;
    // SOAP lama hanya punya empat keterangan, jadi keduanya dibandingkan dengan keterangan itu.
    const ukur = [a, b].every((x) => Number.isInteger(x.tingkat) && x.dari === b.dari);
    const n = (x) => (ukur ? x.tingkat / x.dari : STATUS_AKTIVITAS.findIndex((s) => s.key === x.status) / 3), sasaran = ukur ? sasaranAktivitas(p, b) : 1;
    return { persen: n(b) >= sasaran ? 100 : n(a) >= sasaran ? 0 : batas((n(b) - n(a)) / (sasaran - n(a))), hariIni: !!p.milik(ini), ket: `${b.teks}: ${kecil(ukuranNyata(b) || labelStatus(b.status))}` };
  }
  const b = p.nilai(sekarang), a = p.awal ?? p.nilai(mula);
  if (b === null || a === null) return null;
  const turun = p.turun ?? p.sasaran < a, sampai = turun ? b <= p.sasaran : b >= p.sasaran;
  const ket = p.baca ? p.baca(sekarang) : a === b ? `tetap ${p.tulis(b)}` : `awal ${p.tulis(a)}, sekarang ${p.tulis(b)}`;
  return { persen: sampai ? 100 : a === p.sasaran ? 0 : batas((a - b) / (a - p.sasaran)), hariIni: p.nilai(ini) !== null, ket: [p.nama, ket].filter(Boolean).join(' ') };
};

const sama = (a, b) => !!a && !!b && String(a.text || '').trim() === String(b.text || '').trim() && (a.progress ?? 0) === (b.progress ?? 0) && (a.cara || '') === (b.cara || '');
/**
 * Target untuk layar dan simpan: [{ goal (siap simpan), keadaan, hitung, perlu, lalu }].
 *   keadaan: 'baru' | 'otomatis' | 'koreksi' | 'pilih' | 'tetap'. perlu: terapis harus memilih sebelum simpan. lalu: target yang sama di sesi terakhir.
 * tersimpan: SOAP yang sedang diedit. Persennya hanya berubah bila hasil periksanya memang diubah.
 */
export const susunTarget = (goals, { kini, riwayat = [], tersimpan = null }) => (Array.isArray(goals) ? goals : []).map((g) => {
  const lalu = riwayat.map((r) => (r.goals || []).find((x) => x?.id === g.id)).find(Boolean) || null;
  const { cara, hitung: _, ...polos } = g, h = hitungCapaian(g, kini, riwayat), n = g.progress ?? 0;
  const jadi = (k, progress, lain = {}) => ({ goal: { ...polos, progress, ...(k === 'baru' || k === 'tetap' ? {} : { cara: k }), ...(k === 'koreksi' && h ? { hitung: h.persen } : {}) }, keadaan: k, hitung: h, perlu: false, lalu, ...lain });
  const dulu = tersimpan && (tersimpan.goals || []).find((x) => x?.id === g.id);
  if (sama(g, dulu) && hitungCapaian(dulu, tersimpan, riwayat)?.persen === h?.persen) return { ...jadi('tetap', n), goal: g };
  if (cara === 'koreksi' || cara === 'pilih') return jadi(h ? 'koreksi' : 'pilih', n);
  if (cara === 'otomatis' && h) return jadi('otomatis', h.persen);
  // Target baru mulai dari 0. Yang disalin dari keluhan lain membawa persennya.
  if (!lalu && !dulu) return n > 0 ? jadi('tetap', n) : jadi('baru', 0);
  if (h) return lalu?.cara === 'koreksi' && lalu.hitung === h.persen && !dulu ? jadi('koreksi', lalu.progress ?? 0) : jadi('otomatis', h.persen);
  if (dulu) return jadi('tetap', n);
  // Yang sudah tercapai tidak ditanya terus; terapis tetap bisa menurunkannya.
  return n >= 100 ? jadi('tetap', n) : jadi('tetap', n, { perlu: true });
});
/** Target sesi lalu untuk sesi baru: tanda cara menghitungnya ditentukan lagi hari ini. */
export const salinanTarget = (planData) => (Array.isArray(planData?.goals) ? { ...planData, goals: planData.goals.map(({ cara, hitung, ...g }) => g) } : planData);
