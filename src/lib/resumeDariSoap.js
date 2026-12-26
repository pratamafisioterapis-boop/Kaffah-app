// Isi resume medis dari SOAP keluhan yang sedang berjalan. Hanya menyalin yang tercatat; hasilnya diperiksa dan boleh diubah admin.
// Uji: node scripts/test-resume-soap.mjs
import { bacaKeluhan, bacaPerhatian, seriSekarang } from './ringkasanPasien.js';
import { keadaanLalu, masihBermasalah, ringkasTemuan } from './temuanSoap.js';
import { kemajuanAktivitas } from './aktivitas.js';
import { GERAK_WAJAH, ringkasUkuran } from './ukuranUtama.js';

const ADA_KELUHAN = /datang dengan|datang untuk|mengeluh|keluhan utama/i;
const PERKEMBANGAN = /(?:^|\n)Update Perkembangan:\s*([^\n]+)/i;
const NAMA_NARASI = { spasm: 'Spasme otot', tenderness: 'Nyeri tekan', swelling: 'Bengkak', neuro: 'Kesemutan atau baal' };
const titik = (t) => { const s = String(t || '').trim(); return !s || /[.!?]$/.test(s) ? s : `${s}.`; };
const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const unik = (l) => [...new Set(l.filter(Boolean))];

const tensi = (v) => (v?.systolic && v?.diastolic ? `${v.systolic}/${v.diastolic}` : '');
const pemeriksaan = (seri, vital, labels) => {
  const kini = seri[0], sesudah = [kini.setelah].flat()[0];
  const { temuan, kualitatif } = keadaanLalu(seri);
  const utama = ringkasUkuran(labels, seri), wajah = utama.some((x) => x.u.jenis === 'wajah');
  const nyeri = seri.filter((r) => r.nyeri !== null && r.nyeri !== undefined), awal = nyeri.at(-1);
  const baris = [
    tensi(vital) && `TD ${tensi(vital)} mmHg${vital.pulse ? `, nadi ${vital.pulse} x/menit` : ''}${vital.spo2 ? `, SpO2 ${Number(vital.spo2)}%` : ''}`,
    ...utama.filter((x) => x.u.jenis !== 'aktivitas').flatMap((x) => x.baris).map((b) => `${b.label}: ${b.kini.toLowerCase()}${b.awal && b.awal !== b.kini ? `, awal ${b.awal.toLowerCase()}` : ''}`),
    nyeri.length > 0 && `Nyeri (NPRS): ${nyeri[0].nyeri}/10${awal !== nyeri[0] ? `, awal ${awal.nyeri}/10` : ''}${sesudah?.nyeri != null ? `, setelah terapi ${sesudah.nyeri}/10` : ''}`,
    ...temuan.filter((t) => !(wajah && GERAK_WAJAH.some((g) => g.re.test(t.label)))).sort((a, b) => masihBermasalah(b) - masihBermasalah(a)).slice(0, 14).map((t) => `${t.label}: ${ringkasTemuan(t)}`),
    ...Object.entries(kualitatif).filter(([, k]) => k.ada).map(([key, k]) => `${NAMA_NARASI[key]}: ${k.lalu || 'ada'}${k.lokasi ? `, ${k.lokasi}` : ''}`),
    ...kemajuanAktivitas([...seri].reverse().map((r) => r.plan_data)).map((a) => `${besar(a.teks)}: ${a.kini.toLowerCase()}${a.awal && a.naik ? `, awal ${a.awal.toLowerCase()}` : ''}`),
  ].filter(Boolean);
  if (temuan.length) return baris.join('\n');
  // Objective yang diketik bebas: disalin apa adanya, tanpa baris yang sudah disebut.
  const bebas = String(kini.objective || '').replace(/\*\*/g, '').split('\n').filter((b) => b.trim() && !/^\s*(?:Vital Sign|Skala nyeri|Update Kondisi)/i.test(b)).join('\n').trim();
  return [...baris, bebas].filter(Boolean).join('\n');
};

// Nama tindakan di SOAP -> pilihan Program Terapi di resume.
const PILIHAN = [['tens', /^TENS\b/i], ['usd', /^(?:Ultrasound|USD)\b/i], ['infrared', /^(?:Infrared|IR)\b/i]];
const program = (seri, latihan) => {
  const pd = seri.map((r) => r.plan_data).filter(Boolean);
  const alat = unik(pd.flatMap((p) => p.epa || [])), manual = unik(pd.flatMap((p) => p.manual || []));
  const grup = unik(pd.flatMap((p) => Object.keys(p.exercises || {}).filter((id) => p.exercises[id])).map((id) => latihan[id]?.grp));
  const kunci = (n) => PILIHAN.find(([, re]) => re.test(n))?.[0];
  const regang = /^Peregangan/i, kuat = /penguatan|^Stabilisasi|^Plyometric/i;
  return {
    program_terapi: unik([...alat.map(kunci), grup.some((g) => regang.test(g)) && 'stretching_exercise', grup.some((g) => kuat.test(g)) && 'strengthening_exercise', manual.length > 0 && 'manual_therapy']),
    program_terapi_lainnya: [...alat.filter((n) => !kunci(n)), ...grup.filter((g) => !regang.test(g) && !kuat.test(g) && !/^(?:Tambahan klinik|Prosedur terapis)$/i.test(g)).map((g) => `Latihan ${g.toLowerCase()}`)].join(', '),
    tindakan: [...alat, ...manual, ...unik(Object.keys(pd[0]?.exercises || {}).filter((id) => pd[0].exercises[id]).map((id) => latihan[id]?.name))].join('\n'),
  };
};

/**
 * records: [{ subjective, objective, plan_data, soap_continuation, created_at, tanggal, diagnosis: [id], terapis: id, nyeri, setelah }] dalam urutan apa pun.
 * vital: baris recap_vital_signs sesi terakhir atau null. latihan: { [id]: { name, grp } }. label: (id diagnosa) => teks.
 * null bila belum ada SOAP.
 */
export const susunResume = ({ records, vital = null, latihan = {}, label = (x) => x }) => {
  const seri = seriSekarang(records || []);
  if (!seri.length) return null;
  const kini = seri[0], sumber = seri.find((r) => ADA_KELUHAN.test(r.subjective || '')) || seri.at(-1);
  const k = bacaKeluhan(sumber.subjective), kabar = PERKEMBANGAN.exec(kini.subjective || '')?.[1];
  const utama = k ? [k.utama, k.sejak && `Dirasakan sejak ${k.sejak} sebelum ${sumber.tanggal ? sumber.tanggal.split('-').reverse().join('-') : 'kunjungan pertama'}.`, ...k.rinci] : [];
  const diagnosa = kini.diagnosis?.length ? kini.diagnosis : seri.find((r) => r.diagnosis?.length)?.diagnosis || [];
  const nama = diagnosa.map((id) => [id, label(id)]).filter(([, n]) => n);
  return {
    tanggal: kini.tanggal, terapis: kini.terapis || null,
    isi: {
      anamnesa: unik([...utama, ...bacaPerhatian(sumber.subjective).map(titik), kabar && kini !== sumber ? `Perkembangan terakhir: ${titik(kabar)}` : '']).join(' '),
      pemeriksaan_fisik: pemeriksaan(seri, vital, nama.map(([, n]) => n)),
      diagnosa_id: nama.map(([id]) => id), diagnosa: nama.map(([, n]) => n).join(', '),
      ...program(seri, latihan),
      blood_pressure: tensi(vital), ...Object.fromEntries([['pulse', 'pulse'], ['respiration', 'respiration'], ['spo2', 'spo2'], ['temperature', 'temperature'], ['weight', 'weight'], ['height', 'height']].map(([a, b]) => [a, vital?.[b] == null ? '' : String(Number(vital[b]))])),
    },
  };
};
