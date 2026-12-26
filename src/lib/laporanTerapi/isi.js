// Isi laporan terapi pasien yang dihitung dari SOAP: kunjungan ke berapa, nyeri, keluhan, dan hasil pemeriksaan awal dibanding hari ini.
// Hanya membaca SOAP; yang tidak tercatat tidak ditampilkan dan tidak ditebak. Uji: node scripts/test-laporan-terapi.mjs
import { bacaKeluhan, seriSekarang, susunPemeriksaan } from '../ringkasanPasien.js';
import { findGlossaryEntry } from '../soapGlossary.js';
import { susunSetelah } from '../setelahTerapi.js';
import { kemajuanAktivitas } from '../aktivitas.js';
import { cm, susunLingkar } from '../lingkarTungkai.js';
import { GERAK_WAJAH, nilaiAwal, ringkasUkuran } from '../ukuranUtama.js';

const besar = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const KATA = new Set(['tenderness', 'spasm', 'swelling', 'neuro']);
const ADA_KELUHAN = /datang dengan|datang untuk|mengeluh|keluhan utama/i;
const PERKEMBANGAN = /(?:^|\n)Update Perkembangan:\s*([^\n]+)/i;

// Lingkup gerak normal orang dewasa (AAOS). Hanya sendi lengan dan tungkai; leher dan pinggang berbeda-beda antar rujukan.
const GERAK_NORMAL = [
  [/^fleksi (?:bahu|shoulder)/i, 180], [/^abduksi (?:bahu|shoulder)/i, 180], [/^(?:eksorotasi|eksternal rotasi) (?:bahu|shoulder)/i, 90], [/^(?:endorotasi|internal rotasi) (?:bahu|shoulder)/i, 70],
  [/^fleksi (?:siku|elbow)/i, 150], [/^(?:pronasi|supinasi) (?:siku|lengan bawah|elbow)/i, 80], [/^fleksi (?:pergelangan tangan|wrist)/i, 80], [/^ekstensi (?:pergelangan tangan|wrist)/i, 70],
  [/^fleksi (?:hip|panggul)/i, 120], [/^ekstensi (?:hip|panggul)/i, 30], [/^abduksi (?:hip|panggul)/i, 45], [/^(?:endorotasi|eksorotasi) (?:hip|panggul)/i, 45], [/^fleksi (?:lutut|knee)/i, 135],
  [/^dorsofleksi/i, 20], [/^plantarfleksi/i, 50],
];
export const gerakNormal = (label) => {
  const l = String(label || '').replace(/\b(?:aktif|pasif|aktif asistif)\b\s*/gi, '').replace(/^(?:rom|gerak|lgs)\s+/i, '').trim();
  return GERAK_NORMAL.find(([re]) => re.test(l))?.[1] ?? null;
};

const GERAKAN = /^(?:(?:aktif|pasif|gerak|rom)\s+)*(?:lateral\s+)?(?:fleksi|ekstensi|rotasi|abduksi|adduksi|endorotasi|eksorotasi|pronasi|supinasi|inversi|eversi|dorsofleksi|plantarfleksi|kekuatan)\b/i;
/** Arti satu hasil pemeriksaan untuk orang awam, atau '' bila tidak ada yang pasti. */
export const artiHasil = ({ label, kini, derajat }) => {
  const nilai = String(kini || '').toLowerCase();
  if (derajat) { const n = gerakNormal(label); return n ? `Normalnya sekitar ${n}°.` : ''; }
  if (/\/5\b/.test(nilai)) return /^5\/5/.test(nilai) ? 'Kekuatan normal.' : 'Normalnya 5/5.';
  if (/^terbatas/.test(nilai)) return `Gerakan belum penuh${/nyeri/.test(nilai) ? ' dan terasa nyeri' : ''}.`;
  const istilah = findGlossaryEntry(label);
  const hasil = /^positif/.test(nilai) ? 'Positif: tandanya ditemukan.' : /^negatif/.test(nilai) ? 'Negatif: tandanya tidak ditemukan.' : '';
  if (istilah?.test) return [istilah.lay, hasil].filter(Boolean).join(' ');
  // Nama gerakan hanya cocok dengan istilah bagian tubuhnya, bukan arti hasilnya.
  return hasil || (GERAKAN.test(label) ? '' : istilah?.lay) || '';
};

// "95°, nyeri" menjadi "140°, nyeri": kata nyeri cukup ditulis bila justru itu yang berubah.
const tanpaNyeri = ({ awal, kini }) => {
  const [a, b] = [awal, kini].map((x) => x.toLowerCase());
  const [c, d] = [a, b].map((x) => x.replace(/, nyeri$/, ''));
  return c === d ? `dari ${a} menjadi ${b}` : `dari ${c} menjadi ${d}`;
};

const PERUBAHAN = { baik: 'Membaik.', tetap: 'Tetap.', buruk: 'Perlu perhatian.' };

/** Baris hasil pemeriksaan hari ini: [{ label, awal, kini, arti, arah, normal }]; normal = tanpa masalah dan tanpa perubahan. Nilai dari kunjungan lalu yang tidak diperiksa lagi tidak ikut. */
export const susunHasil = (seri) => {
  if (!seri.length) return [];
  const angka = susunPemeriksaan(seri).filter((b) => !KATA.has(b.key) && !b.lingkar && b.tanggal === seri[0].created_at);
  const kata = susunPemeriksaan(seri.slice(0, 1)).filter((b) => KATA.has(b.key));
  return [...angka, ...kata].map((b) => {
    const arah = b.arah?.arah || '';
    return {
      label: besar(b.label), awal: besar(b.awal), kini: besar(b.kini), arah, normal: !b.masalah && (!arah || arah === 'tetap'),
      arti: [PERUBAHAN[arah], KATA.has(b.key) ? '' : artiHasil(b)].filter(Boolean).join(' '),
    };
  });
};

/**
 * riwayat: semua SOAP pasien sampai kunjungan ini, yang ini bertanda `ini: true`:
 *   [{ subjective, objective, soap_continuation, plan_data (aktivitas), created_at, tanggal: 'yyyy-mm-dd', diagnosis: [label], nyeri }]
 * kunjungan: ['yyyy-mm-dd'] semua tanggal kunjungan pasien; null = riwayat gagal dimuat, urutan kunjungan tidak disebut.
 */
export const susunLaporan = ({ riwayat = [], kunjungan = [], goals = [], setelah = null, vital = null }) => {
  const semua = riwayat.map((r) => ({ ...r, nyeri: r.nyeri ?? null, dibuat: r.created_at, created_at: r.tanggal ? `${r.tanggal}T12:00:00` : r.created_at }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || !!b.ini - !!a.ini || new Date(b.dibuat) - new Date(a.dibuat));
  const mulai = Math.max(semua.findIndex((r) => r.ini), 0);
  const seri = seriSekarang(semua.slice(mulai));
  const semuaKunjungan = [...semua.slice(mulai).map((r) => r.tanggal), ...(kunjungan || [])].filter(Boolean);
  const ini = seri[0] || {};
  const awalTgl = seri[seri.length - 1]?.tanggal;
  const tanggal = new Set([...seri.map((r) => r.tanggal), ...semuaKunjungan.filter((t) => awalTgl && t >= awalTgl && t <= ini.tanggal)].filter(Boolean));
  const ke = Math.max(tanggal.size, 1);
  const pernah = semuaKunjungan.some((t) => t < ini.tanggal);

  const kabar = PERKEMBANGAN.exec(ini.subjective || '')?.[1]?.trim() || '';
  const sumber = seri.find((r) => ADA_KELUHAN.test(r.subjective || '')) || ini;
  const k = bacaKeluhan(sumber.subjective);
  const keluhan = { kabar, isi: k ? [k.utama, ...k.rinci] : [], sejak: k?.sejak || '' };

  const ada = seri.filter((r) => r.nyeri !== null);
  const kini = ini.nyeri ?? null;
  const pertama = ada[ada.length - 1];
  const nyeri = kini === null ? null : { kini, awal: pertama && pertama !== ini ? pertama.nyeri : null };

  // Ukuran utama selain nyeri. Yang sudah tampil di sini tidak diulang di hasil pemeriksaan dan aktivitas.
  const utama = ringkasUkuran(ini.diagnosis, seri), wajah = utama.some((x) => x.u.jenis === 'wajah'), giat = utama.filter((x) => x.u.jenis === 'aktivitas').map((x) => x.kini.teks);
  const hasil = susunHasil(seri).filter((h) => !(wajah && GERAK_WAJAH.some((g) => g.re.test(h.label))));
  // Lingkar tungkai punya bagian sendiri, hanya titik yang diukur di kunjungan ini.
  const lingkar = susunLingkar(seri, { hanyaTerakhir: true });
  const membaik = [
    ...utama.flatMap((x) => x.baris).filter((b) => b.arah === 'baik').map((b) => `${b.label}: dari ${b.awal.toLowerCase()} menjadi ${b.kini.toLowerCase()}`),
    ...(nyeri && nyeri.awal !== null && nyeri.kini < nyeri.awal ? [`Nyeri turun dari ${nyeri.awal}/10 menjadi ${nyeri.kini}/10`] : []),
    ...hasil.filter((h) => h.arah === 'baik').map((h) => (h.awal ? `${h.label}: ${tanpaNyeri(h)}` : `${h.label} berkurang`)),
    ...lingkar.flatMap((k) => k.zona.filter((z) => z.ubah?.arah === 'baik').map((z) => `Lingkar ${z.nama.toLowerCase()} ${k.sisi}: selisih dengan kaki sehat dari ${cm(Math.abs(z.sAwal))} menjadi ${cm(Math.abs(z.s))}`)),
  ].slice(0, 5);
  return {
    ke, label: !kunjungan ? '' : ke > 1 ? `Kunjungan ke-${ke}` : pernah ? 'Kunjungan pertama untuk keluhan ini' : 'Kunjungan pertama', keluhan, utama, nyeri, hasil, membaik, lingkar,
    adaAwal: hasil.some((h) => h.awal),
    aktivitas: Array.isArray(ini.plan_data?.aktivitas) ? kemajuanAktivitas([...seri].reverse().map((r) => r.plan_data)).filter((a) => !giat.includes(a.teks)) : [],
    setelah: susunSetelah(setelah, { nyeri: kini, objective: ini.objective, utama: nilaiAwal(setelah?.utama, ini), sistolik: vital?.systolic, diastolik: vital?.diastolic }),
    target: goals.map((g) => String(g?.text || '').trim()).filter(Boolean).slice(0, 5),
  };
};

// ── Saran (Edukasi) menjadi Lakukan dan Hindari ──
const HINDARI = /^(?:hindari|jangan|tidak boleh|kurangi|batasi)\b/i;
const PENUTUP = /^(?:informasikan|apabila|segera|bila|jika|hubungi)\b|hubungi|segera/i;
/** blocks: hasil parseClinicalText(education) -> { lakukan, hindari, penutup, bahaya, lain: [blok] } */
export const pilahSaran = (blocks) => {
  const out = { lakukan: [], hindari: [], penutup: [], bahaya: [], lain: [] };
  let bagian = '';
  blocks.forEach((b) => {
    if (b.type === 'heading') {
      const t = b.text.toLowerCase();
      bagian = /hindari/.test(t) ? 'hindari' : /segera|dokter/.test(t) ? 'bahaya' : /dilakukan|lakukan/.test(t) ? 'lakukan' : 'lain';
      if (bagian === 'lain') out.lain.push(b);
      return;
    }
    if (/^EDUKASI PASIEN/.test(b.text || '')) return;
    if (bagian && b.type !== 'para') { if (bagian === 'lain') out.lain.push(b); else out[bagian].push(b.text ?? `${b.label}: ${b.value}`); return; }
    if (b.type === 'bullet' || b.type === 'num') { (HINDARI.test(b.text) ? out.hindari : PENUTUP.test(b.text) ? out.penutup : out.lakukan).push(b.text); return; }
    if (b.type === 'para' && PENUTUP.test(b.text)) { out.penutup.push(b.text); return; }
    out.lain.push(b);
  });
  return out;
};
